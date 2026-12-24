// The disposition ledger's D1 projection (T-705).
//
// SYSTEM OF RECORD: the Overseer Durable Object's storage collections `uploadDispositions` and
// `workspaceArtifacts`. This module writes and reads the D1 tables in
// migrations/0001_disposition_ledger.sql and migrations/0002_disposition_ledger_reconciliation.sql:
// a joinable read model for audit, NOC and trajectory consumers, and an append-only record of
// disposition transitions.
//
// Each ledger write gets a monotonic per-workspace sequence from DO storage
// (`dispositionProjectionSeq`, persisted so a DO reset/recreation continues the sequence) and an
// entry in the durable DO outbox (`dispositionOutbox`). The outbox entry carries the row snapshot
// and the transition (from_disposition is undefined only for the row's creation). The projector
// drains the outbox in sequence order: it upserts the row with INSERT ... ON CONFLICT(id) DO
// UPDATE (never INSERT OR REPLACE) and appends a disposition_event in the same D1 batch, then
// removes the outbox entry. A failed row stays in the outbox (and later rows wait behind it), so
// the projector/Overseer alarm retries it forever until it lands.
//
// COMPLETENESS (reconciliation): D1 keeps no separate head row. The D1 high-water mark is
// derived from the rows: COALESCE(MAX(seq), 0) per workspace. Comparing the DO's current sequence
// (`doMaxSeq`) with D1's MAX(seq) gives `seqDiff`; > 0 means a projected transition is missing
// even though disposition_ledger_counts.invariant_holds may still read 1. The Overseer alarm runs
// this check per workspace and logs `disposition.reconciliation.failed` when it is > 0; the admin
// read API exposes the same check across workspaces. The DO storage remains the source of truth.
//
// The ledger keeps its invariant: kept + flagged + quarantined + deleted + pending == total.

import type {
  AiChatAuthorInfo, ChatUploadDisposition, DispositionLedgerCounts, DispositionLedgerPage,
  DispositionLedgerQuery, DispositionLedgerReconciliation, DispositionLedgerRecord,
  UploadClassification, UploadDisposition, UploadLocation, UploadSecretPatternClass,
  WorkspaceArtifact, WorkspaceArtifactKind, WorkspaceArtifactProducer, WorkspaceArtifactSource,
} from "@gadgets/workshop-shared/api";
import {
  DISPOSITION_LEDGER_DEFAULT_LIMIT, DISPOSITION_LEDGER_MAX_LIMIT,
} from "@gadgets/workshop-shared/api";
import type { WorkshopLogger } from "./observability";
import type { DispositionProjectionOutboxRecord } from "./storage-schema/overseer-storage";
import { toWorkspaceArtifact } from "./workspace-artifacts";

/** The D1 table holding the projected ledger rows. */
export const DISPOSITION_LEDGER_TABLE = "disposition_ledger";
/** Per-workspace counts and the invariant's verdict (a D1 view). */
export const DISPOSITION_LEDGER_COUNTS_VIEW = "disposition_ledger_counts";
/** Flagged/quarantined rows for audit/NOC/trajectory (a D1 view). */
export const DISPOSITION_LEDGER_SECURITY_EVENTS_VIEW = "disposition_ledger_security_events";
/** The D1 high-water mark per workspace (a D1 view; no separate head row). */
export const DISPOSITION_LEDGER_WATERMARKS_VIEW = "disposition_ledger_watermarks";
/** Append-only disposition transition history. */
export const DISPOSITION_EVENT_TABLE = "disposition_event";

/** The columns of `disposition_ledger`, in insertion order. */
export const DISPOSITION_LEDGER_COLUMNS = [
  "id", "workspace_id", "seq", "kind", "name", "path", "digest", "oid", "size", "mime",
  "uploaded_at", "uploader", "uploader_kind", "uploader_id", "uploader_name", "classification",
  "disposition", "disposed_at", "disposed_by", "disposed_by_kind", "disposed_by_id",
  "disposed_by_name", "reason", "secret_pattern_class", "location", "chat_id",
  "producer", "producer_kind", "producer_id", "producer_name", "published_at",
  "source", "source_kind", "source_host", "source_url", "source_ref", "projected_at",
] as const;

export type DispositionLedgerColumn = typeof DISPOSITION_LEDGER_COLUMNS[number];
type DbValue = string | number | null;
export type DispositionLedgerValues = readonly DbValue[];

/** One row as D1 returns it (snake_case columns, JSON text for the structured fields). */
export type DispositionLedgerDbRow = Record<DispositionLedgerColumn, string | number | null>;

/** One row of the `disposition_ledger_counts` view, as D1 returns it. */
export type DispositionLedgerCountDbRow = {
  workspace_id: string | number | null;
  total: string | number | null;
  pending: string | number | null;
  kept: string | number | null;
  flagged: string | number | null;
  quarantined: string | number | null;
  deleted: string | number | null;
  invariant_holds: string | number | null;
};

const INSERT_SQL = `INSERT INTO ${DISPOSITION_LEDGER_TABLE} ` +
  `(${DISPOSITION_LEDGER_COLUMNS.join(", ")}) ` +
  `VALUES (${DISPOSITION_LEDGER_COLUMNS.map(() => "?").join(", ")}) ` +
  // Explicit column updates: never REPLACE, which would delete-and-insert and could revert omitted
  // columns to defaults. Every non-primary-key column is listed.
  `ON CONFLICT(id) DO UPDATE SET ` +
  DISPOSITION_LEDGER_COLUMNS.filter((column) => column !== "id")
    .map((column) => `${column} = excluded.${column}`).join(", ");
const EVENT_SQL =
  `INSERT OR IGNORE INTO ${DISPOSITION_EVENT_TABLE} ` +
  `(id, workspace_id, seq, from_disposition, to_disposition, at, by, by_id, by_name, reason) ` +
  `VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
const SELECT_COLUMNS = DISPOSITION_LEDGER_COLUMNS.join(", ");
const COUNT_COLUMNS = "workspace_id, total, pending, kept, flagged, quarantined, deleted, " +
  "invariant_holds";
const DISPOSITIONS: ReadonlySet<UploadDisposition> = new Set([
  "pending", "kept", "flagged", "quarantined", "deleted",
]);
const KINDS: ReadonlySet<WorkspaceArtifactKind> = new Set(["upload", "artifact"]);

const jsonOrNull = (value: unknown): string | null =>
  value === undefined ? null : JSON.stringify(value);

/**
 * The D1 values for one unified ledger row, in DISPOSITION_LEDGER_COLUMNS order. Pure: the row's
 * JSON fields are serialized and the scalar join columns derived from the same row. `seq` is the
 * DO's monotonic transition sequence; `now` is the projection write's UTC instant.
 */
export function dispositionLedgerValues(
  workspaceId: string, row: ChatUploadDisposition | WorkspaceArtifact, seq: number,
  now: Date = new Date(),
): DispositionLedgerValues {
  const artifact = toWorkspaceArtifact(row);
  const uploader = artifact.uploader;
  const disposedBy = artifact.disposedBy;
  const producer = artifact.producer;
  const source = artifact.source;
  return [
    artifact.id,
    workspaceId,
    seq,
    artifact.kind,
    artifact.name ?? null,
    artifact.path,
    artifact.digest,
    artifact.oid ?? null,
    artifact.size,
    artifact.mimeType,
    artifact.uploadedAt,
    JSON.stringify(uploader),
    uploader.type,
    uploader.id,
    uploader.name ?? null,
    artifact.classification,
    artifact.disposition,
    artifact.disposedAt ?? null,
    jsonOrNull(disposedBy),
    disposedBy?.type ?? null,
    disposedBy?.id ?? null,
    disposedBy?.name ?? null,
    artifact.reason ?? null,
    artifact.secretMatch?.patternClass ?? null,
    artifact.location,
    artifact.chatId ?? null,
    jsonOrNull(producer),
    producer.kind,
    producer.id,
    producer.name ?? null,
    artifact.publishedAt ?? null,
    jsonOrNull(source),
    source?.kind ?? null,
    source?.host ?? null,
    source?.url ?? null,
    source?.ref ?? null,
    now.toISOString(),
  ];
}

function parseJson<T>(value: string | number | null, column: string): T | undefined {
  if (value === null || value === undefined) return undefined;
  if (typeof value !== "string") {
    throw new Error(`Disposition ledger column ${column} is not JSON text.`);
  }
  return JSON.parse(value) as T;
}

/** Rebuild the unified WorkspaceArtifact row from one projected D1 row. */
export function dispositionLedgerRecord(row: DispositionLedgerDbRow): DispositionLedgerRecord {
  const uploader = parseJson<AiChatAuthorInfo>(row.uploader, "uploader");
  if (uploader === undefined) throw new Error("Disposition ledger row is missing its uploader.");
  const disposedBy = parseJson<AiChatAuthorInfo>(row.disposed_by, "disposed_by");
  const producer = parseJson<WorkspaceArtifactProducer>(row.producer, "producer");
  if (producer === undefined) throw new Error("Disposition ledger row is missing its producer.");
  const source = parseJson<WorkspaceArtifactSource>(row.source, "source");
  const artifact: WorkspaceArtifact = {
    id: String(row.id),
    ...(row.chat_id !== null && row.chat_id !== undefined ? { chatId: Number(row.chat_id) } : {}),
    ...(row.name !== null && row.name !== undefined ? { name: String(row.name) } : {}),
    path: String(row.path),
    digest: String(row.digest),
    ...(row.oid !== null && row.oid !== undefined ? { oid: String(row.oid) } : {}),
    size: Number(row.size),
    mimeType: String(row.mime),
    uploadedAt: String(row.uploaded_at),
    uploader,
    classification: row.classification as UploadClassification,
    disposition: row.disposition as UploadDisposition,
    ...(row.disposed_at !== null && row.disposed_at !== undefined
      ? { disposedAt: String(row.disposed_at) } : {}),
    ...(disposedBy !== undefined ? { disposedBy } : {}),
    ...(row.reason !== null && row.reason !== undefined ? { reason: String(row.reason) } : {}),
    ...(row.secret_pattern_class !== null && row.secret_pattern_class !== undefined
      ? { secretMatch: { patternClass: row.secret_pattern_class as UploadSecretPatternClass } }
      : {}),
    location: row.location as UploadLocation,
    kind: row.kind as WorkspaceArtifactKind,
    producer,
    ...(row.published_at !== null && row.published_at !== undefined
      ? { publishedAt: String(row.published_at) } : {}),
    ...(source !== undefined ? { source } : {}),
  };
  return {
    ...artifact,
    workspaceId: String(row.workspace_id),
    seq: Number(row.seq ?? 0),
    projectedAt: String(row.projected_at),
  };
}

/**
 * Apply one outbox transition to D1 in one batch: upsert the row (explicit ON CONFLICT update) and
 * append the disposition_event (`INSERT OR IGNORE` so a retry of the same seq does not duplicate).
 * Either both land or neither does; the outbox keeps the entry until this resolves.
 */
export async function applyDispositionProjectionEntry(
  db: D1Database, workspaceId: string, entry: DispositionProjectionOutboxRecord,
  now: Date = new Date(),
): Promise<void> {
  const rowStatement = db.prepare(INSERT_SQL)
    .bind(...dispositionLedgerValues(workspaceId, entry.row, entry.seq, now));
  const eventStatement = db.prepare(EVENT_SQL).bind(
    entry.id,
    workspaceId,
    entry.seq,
    entry.fromDisposition ?? null,
    entry.toDisposition,
    entry.at,
    jsonOrNull(entry.by),
    entry.by?.type ?? null,
    entry.by?.id ?? null,
    entry.by?.name ?? null,
    entry.reason ?? null,
  );
  await db.batch([rowStatement, eventStatement]);
}

export interface ReadDispositionLedgerQuery extends DispositionLedgerQuery {}

function validateQuery(query: ReadDispositionLedgerQuery): {
  where: string; params: DbValue[]; workspaceWhere: string; workspaceParams: DbValue[];
  limit: number; offset: number;
} {
  const { workspaceId, disposition, kind, limit, offset } = query;
  const filters: string[] = [];
  const params: DbValue[] = [];
  const workspaceFilters: string[] = [];
  const workspaceParams: DbValue[] = [];
  if (workspaceId !== undefined) {
    if (typeof workspaceId !== "string" || workspaceId.length === 0 || workspaceId.length > 128) {
      throw new TypeError("workspaceId must be a non-empty string of at most 128 characters.");
    }
    filters.push("workspace_id = ?");
    params.push(workspaceId);
    workspaceFilters.push("workspace_id = ?");
    workspaceParams.push(workspaceId);
  }
  if (disposition !== undefined) {
    if (!DISPOSITIONS.has(disposition)) {
      throw new TypeError(`Unknown disposition: ${String(disposition)}.`);
    }
    filters.push("disposition = ?");
    params.push(disposition);
  }
  if (kind !== undefined) {
    if (!KINDS.has(kind)) {
      throw new TypeError(`Unknown kind: ${String(kind)}.`);
    }
    filters.push("kind = ?");
    params.push(kind);
  }
  if (limit !== undefined && (typeof limit !== "number" || !Number.isInteger(limit) ||
      limit < 1 || limit > DISPOSITION_LEDGER_MAX_LIMIT)) {
    throw new TypeError(
      `limit must be a whole number from 1 to ${DISPOSITION_LEDGER_MAX_LIMIT}.`);
  }
  if (offset !== undefined && (typeof offset !== "number" || !Number.isInteger(offset) ||
      offset < 0)) {
    throw new TypeError("offset must be a non-negative whole number.");
  }
  return {
    where: filters.length > 0 ? ` WHERE ${filters.join(" AND ")}` : "",
    params,
    workspaceWhere: workspaceFilters.length > 0 ? ` WHERE ${workspaceFilters.join(" AND ")}` : "",
    workspaceParams,
    limit: limit ?? DISPOSITION_LEDGER_DEFAULT_LIMIT,
    offset: offset ?? 0,
  };
}

/**
 * Read the D1 projection: matching rows, per-workspace counts (with the invariant checked), and
 * the total matching count. Throws if any returned counts row fails the invariant. This proves D1
 * is internally consistent; `readWorkspaceDispositionReconciliation` proves it is complete.
 */
export async function readDispositionLedger(
  db: D1Database, query: ReadDispositionLedgerQuery = {},
): Promise<DispositionLedgerPage> {
  const { where, params, workspaceWhere, workspaceParams, limit, offset } = validateQuery(query);
  const totalRow = await db.prepare(
      `SELECT count(*) AS total FROM ${DISPOSITION_LEDGER_TABLE}${where}`)
    .bind(...params)
    .first<{ total: number }>();
  const total = Number(totalRow?.total ?? 0);
  const recordRows = await db.prepare(
      `SELECT ${SELECT_COLUMNS} FROM ${DISPOSITION_LEDGER_TABLE}${where} ` +
      `ORDER BY uploaded_at DESC, id ASC LIMIT ? OFFSET ?`)
    .bind(...params, limit, offset)
    .all<DispositionLedgerDbRow>();
  const records = (recordRows.results ?? []).map(dispositionLedgerRecord);
  const countRows = await db.prepare(
      `SELECT ${COUNT_COLUMNS} FROM ${DISPOSITION_LEDGER_COUNTS_VIEW}${workspaceWhere} ` +
      `ORDER BY workspace_id ASC`)
    .bind(...workspaceParams)
    .all<DispositionLedgerCountDbRow>();
  const counts: DispositionLedgerCounts[] = [];
  for (const row of countRows.results ?? []) {
    const workspaceId = String(row.workspace_id);
    const totalForWorkspace = Number(row.total ?? 0);
    const pending = Number(row.pending ?? 0);
    const kept = Number(row.kept ?? 0);
    const flagged = Number(row.flagged ?? 0);
    const quarantined = Number(row.quarantined ?? 0);
    const deleted = Number(row.deleted ?? 0);
    const invariantHolds = Number(row.invariant_holds ?? 0) === 1 &&
      kept + flagged + quarantined + deleted + pending === totalForWorkspace;
    if (!invariantHolds) {
      throw new Error(
        `Disposition ledger invariant failed for workspace ${workspaceId}: ` +
        `${kept}+${flagged}+${quarantined}+${deleted}+${pending} != ${totalForWorkspace}.`);
    }
    counts.push({
      workspaceId, pending, kept, flagged, quarantined, deleted, total: totalForWorkspace,
      invariantHolds: true,
    });
  }
  return { records, counts, total };
}

/**
 * Completeness of one workspace's projection: the DO's current sequence (`doMaxSeq`) minus D1's
 * COALESCE(MAX(seq), 0). > 0 means at least one projected transition is missing; 0 means every
 * sequence through the DO's high-water is present; < 0 means D1 is ahead of the DO's persisted
 * sequence (the counter was lost/reset, which must not happen).
 */
export async function readWorkspaceDispositionReconciliation(
  db: D1Database, workspaceId: string, doMaxSeq: number,
): Promise<DispositionLedgerReconciliation> {
  if (typeof workspaceId !== "string" || workspaceId.length === 0 ||
      workspaceId.length > 128) {
    throw new TypeError("workspaceId must be a non-empty string of at most 128 characters.");
  }
  if (typeof doMaxSeq !== "number" || !Number.isInteger(doMaxSeq) || doMaxSeq < 0) {
    throw new TypeError("doMaxSeq must be a non-negative whole number.");
  }
  const row = await db.prepare(
      `SELECT COALESCE(MAX(seq), 0) AS d1_max_seq FROM ${DISPOSITION_LEDGER_TABLE} ` +
      `WHERE workspace_id = ?`)
    .bind(workspaceId)
    .first<{ d1_max_seq: number }>();
  const d1MaxSeq = Number(row?.d1_max_seq ?? 0);
  const seqDiff = doMaxSeq - d1MaxSeq;
  return { workspaceId, doMaxSeq, d1MaxSeq, seqDiff, reconciled: seqDiff === 0 };
}

/**
 * Completeness across workspaces for the admin read API. `doMaxSeqs` maps each workspace id to
 * the current sequence read from its Overseer (the scheduled check is per-Overseer, in the alarm).
 * Workspaces only present in D1 are also returned (with doMaxSeq 0) so orphaned rows are visible.
 */
export async function readDispositionReconciliation(
  db: D1Database, doMaxSeqs: ReadonlyMap<string, number>,
): Promise<DispositionLedgerReconciliation[]> {
  const rows = await db.prepare(
      `SELECT workspace_id, d1_max_seq FROM ${DISPOSITION_LEDGER_WATERMARKS_VIEW} ` +
      `ORDER BY workspace_id ASC`)
    .all<{ workspace_id: string | number | null; d1_max_seq: string | number | null }>();
  const d1Max = new Map<string, number>();
  for (const row of rows.results ?? []) {
    d1Max.set(String(row.workspace_id), Number(row.d1_max_seq ?? 0));
  }
  const workspaceIds = new Set([...doMaxSeqs.keys(), ...d1Max.keys()]);
  return [...workspaceIds].toSorted().map((workspaceId) => {
    const doMaxSeq = doMaxSeqs.get(workspaceId) ?? 0;
    const d1MaxSeq = d1Max.get(workspaceId) ?? 0;
    const seqDiff = doMaxSeq - d1MaxSeq;
    return { workspaceId, doMaxSeq, d1MaxSeq, seqDiff, reconciled: seqDiff === 0 };
  });
}

/** What the projector reads from the Overseer DO's storage: the durable outbox and the counter. */
export interface DispositionProjectionStore {
  listOutbox(): DispositionProjectionOutboxRecord[];
  deleteOutbox(seq: number): void;
  doMaxSeq(): number;
}

/**
 * The Overseer's D1 projection drain. The durable outbox in DO storage is the queue; `requestDrain`
 * hands a drain to `waitUntil`, `flush` awaits/retries it (rejecting if D1 refuses a row, with the
 * entry left queued), and `resume` schedules a drain on DO start when the outbox is non-empty. A
 * failed row blocks later entries so D1's MAX(seq) lags the DO's sequence until it is retried and
 * the reconciliation gap stays positive for the alarm/read.
 */
export class DispositionProjector {
  #drain: Promise<void> | undefined;

  constructor(
    private readonly ctx: Pick<ExecutionContext, "waitUntil">,
    private readonly env: Pick<Cloudflare.Env, "DISPOSITION_DB">,
    private readonly workspaceId: string,
    private readonly logger: WorkshopLogger,
    private readonly store: DispositionProjectionStore,
  ) {}

  /** Schedule a drain of whatever is in the durable outbox (a no-op when it is empty). */
  requestDrain(): void {
    if (this.store.listOutbox().length === 0) return;
    this.ctx.waitUntil(this.#drainOnce().catch((error: unknown) => this.#logFailure(error)));
  }

  /** Resume a drain left queued across a DO reset/restart. */
  resume(): void {
    this.requestDrain();
  }

  /** Wait for every queued transition; rejects on D1 failure with the entries left in the outbox. */
  async flush(): Promise<void> {
    while (this.#drain !== undefined || this.store.listOutbox().length > 0) {
      await this.#drainOnce();
    }
  }

  #logFailure(error: unknown): void {
    this.logger.error("failed to project a disposition ledger row into D1", {
      event: "disposition.projection.failed",
      error: error instanceof Error ? error.message : String(error),
    });
  }

  #drainOnce(): Promise<void> {
    if (this.#drain !== undefined) return this.#drain;
    const drain = this.#runDrain();
    this.#drain = drain;
    void drain.then(() => {
      if (this.#drain === drain) this.#drain = undefined;
      if (this.store.listOutbox().length > 0) this.requestDrain();
    }, () => {
      if (this.#drain === drain) this.#drain = undefined;
    }).catch(() => {});
    return drain;
  }

  async #runDrain(): Promise<void> {
    for (;;) {
      const entries = this.store.listOutbox();
      if (entries.length === 0) return;
      let failure: unknown;
      let processed = 0;
      for (const entry of entries) {
        try {
          await applyDispositionProjectionEntry(this.env.DISPOSITION_DB, this.workspaceId, entry);
        } catch (error) {
          failure = error;
          break;
        }
        processed++;
      }
      // Remove only the entries whose D1 batch landed. A failed entry and everything after it
      // stay in the outbox (the sequence stays ordered) for the next drain/retry.
      for (let i = 0; i < processed; i++) this.store.deleteOutbox(entries[i].seq);
      if (failure !== undefined) throw failure;
      if (this.store.listOutbox().length === 0) return;
    }
  }
}
