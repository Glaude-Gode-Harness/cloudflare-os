// The disposition ledger's D1 projection (T-705 item 1; see migrations/0001_disposition_ledger.sql
// and migrations/README.md).
//
// SYSTEM OF RECORD: the Overseer Durable Object's storage collections `uploadDispositions` and
// `workspaceArtifacts`. This module writes and reads the D1 table `disposition_ledger`, a joinable
// read model for audit, NOC and trajectory consumers. The Overseer records a row here after every
// ledger write (ingest, commit, delete, publish); the DO storage migration 15 -> 16 backfills the
// existing rows once. If the projection and the DO ever disagree, the DO wins: the next write or a
// backfill's upsert repairs the projected row. The projection never deletes a row (a chat deletion
// marks its rows `deleted`).
//
// The projection keeps the same invariant as the ledger:
//   kept + flagged + quarantined + deleted + pending == total.

import type {
  AiChatAuthorInfo, ChatUploadDisposition, DispositionLedgerCounts, DispositionLedgerPage,
  DispositionLedgerQuery, DispositionLedgerRecord, UploadClassification, UploadDisposition,
  UploadLocation, UploadSecretPatternClass, WorkspaceArtifact, WorkspaceArtifactKind,
  WorkspaceArtifactProducer, WorkspaceArtifactSource,
} from "@gadgets/workshop-shared/api";
import {
  DISPOSITION_LEDGER_DEFAULT_LIMIT, DISPOSITION_LEDGER_MAX_LIMIT,
} from "@gadgets/workshop-shared/api";
import type { WorkshopLogger } from "./observability";
import { toWorkspaceArtifact } from "./workspace-artifacts";

/** The D1 table holding the projected ledger rows. */
export const DISPOSITION_LEDGER_TABLE = "disposition_ledger";
/** Per-workspace counts and the invariant's verdict (a D1 view). */
export const DISPOSITION_LEDGER_COUNTS_VIEW = "disposition_ledger_counts";
/** Flagged/quarantined rows for audit/NOC/trajectory (a D1 view). */
export const DISPOSITION_LEDGER_SECURITY_EVENTS_VIEW = "disposition_ledger_security_events";

/** The columns of `disposition_ledger`, in insertion order. */
export const DISPOSITION_LEDGER_COLUMNS = [
  "id", "workspace_id", "kind", "name", "path", "digest", "oid", "size", "mime", "uploaded_at",
  "uploader", "uploader_kind", "uploader_id", "uploader_name", "classification", "disposition",
  "disposed_at", "disposed_by", "disposed_by_kind", "disposed_by_id", "disposed_by_name",
  "reason", "secret_pattern_class", "location", "chat_id",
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

const INSERT_SQL = `INSERT OR REPLACE INTO ${DISPOSITION_LEDGER_TABLE} ` +
  `(${DISPOSITION_LEDGER_COLUMNS.join(", ")}) ` +
  `VALUES (${DISPOSITION_LEDGER_COLUMNS.map(() => "?").join(", ")})`;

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
 * JSON fields are serialized and the scalar join columns are derived from the same row. `now` is
 * the projection write's UTC instant.
 */
export function dispositionLedgerValues(
  workspaceId: string, row: ChatUploadDisposition | WorkspaceArtifact, now: Date = new Date(),
): DispositionLedgerValues {
  const artifact = toWorkspaceArtifact(row);
  const uploader = artifact.uploader;
  const disposedBy = artifact.disposedBy;
  const producer = artifact.producer;
  const source = artifact.source;
  return [
    artifact.id,
    workspaceId,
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
    projectedAt: String(row.projected_at),
  };
}

/** One upsert of one unified ledger row into the projection. */
export async function upsertDispositionLedgerRow(
  db: D1Database, workspaceId: string, row: ChatUploadDisposition | WorkspaceArtifact,
  now: Date = new Date(),
): Promise<void> {
  await db.prepare(INSERT_SQL)
    .bind(...dispositionLedgerValues(workspaceId, row, now))
    .run();
}

/**
 * Upsert many rows (backfill and batched projection). Uses D1 batch in bounded chunks so one
 * backfill does not exceed a statement's bind budget.
 */
export async function upsertDispositionLedgerRows(
  db: D1Database, workspaceId: string,
  rows: Iterable<ChatUploadDisposition | WorkspaceArtifact>, now: Date = new Date(),
): Promise<void> {
  const statements: D1PreparedStatement[] = [];
  for (const row of rows) {
    statements.push(db.prepare(INSERT_SQL).bind(...dispositionLedgerValues(workspaceId, row, now)));
  }
  for (let i = 0; i < statements.length; i += 50) {
    await db.batch(statements.slice(i, i + 50));
  }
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
 * the total matching count. Throws if any returned counts row fails the invariant.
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
 * The Overseer's write-through queue into the D1 projection. `record` is synchronous and safe
 * inside a DO storage transaction (it only updates memory and hands a promise to waitUntil);
 * `flush` awaits every queued write and rejects on a D1 failure, leaving the failed rows queued
 * for the next attempt. A failed background write is logged, never swallowed as success; the DO
 * remains the source of record.
 */
export class DispositionProjector {
  readonly #pending = new Map<string, ChatUploadDisposition | WorkspaceArtifact>();
  #drain: Promise<void> | undefined;

  constructor(
    private readonly ctx: Pick<ExecutionContext, "waitUntil">,
    private readonly env: Pick<Cloudflare.Env, "DISPOSITION_DB">,
    private readonly workspaceId: string,
    private readonly logger: WorkshopLogger,
  ) {}

  /** Queue one row's latest state for the projection; a newer state of the same id replaces it. */
  record(row: ChatUploadDisposition | WorkspaceArtifact): void {
    this.#pending.set(row.id, row);
    this.ctx.waitUntil(this.#drainQueue().catch((error: unknown) => this.#logFailure(error)));
  }

  /** Wait for every queued write; rejects if D1 refuses one, with the rows left queued. */
  async flush(): Promise<void> {
    while (this.#drain !== undefined || this.#pending.size > 0) {
      await this.#drainQueue();
    }
  }

  #logFailure(error: unknown): void {
    this.logger.error("failed to project a disposition ledger row into D1", {
      event: "disposition.projection.failed",
      error: error instanceof Error ? error.message : String(error),
    });
  }

  #drainQueue(): Promise<void> {
    if (this.#drain !== undefined) return this.#drain;
    const drain = (async () => {
      while (this.#pending.size > 0) {
        const batch = [...this.#pending.values()];
        this.#pending.clear();
        try {
          await upsertDispositionLedgerRows(this.env.DISPOSITION_DB, this.workspaceId, batch);
        } catch (error) {
          // Keep the failed rows queued (unless a newer state arrived meanwhile) for the next
          // attempt; the error is rethrown so an explicit flush sees the failure.
          for (const row of batch) {
            if (!this.#pending.has(row.id)) this.#pending.set(row.id, row);
          }
          throw error;
        }
      }
    })();
    this.#drain = drain;
    void drain.then(() => {
      if (this.#drain === drain) this.#drain = undefined;
      // A row recorded in the gap after the loop saw an empty queue but before the in-flight slot
      // cleared: hand its drain to waitUntil like any other background write.
      if (this.#pending.size > 0) {
        this.ctx.waitUntil(this.#drainQueue().catch((error: unknown) => this.#logFailure(error)));
      }
    }, () => {
      // A failed drain leaves its rows queued for the next record/flush; do not spin retrying.
      if (this.#drain === drain) this.#drain = undefined;
    }).catch(() => {});
    return drain;
  }
}
