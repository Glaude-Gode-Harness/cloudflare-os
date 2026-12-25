// The disposition ledger's D1 projection, end to end in workerd: the Overseer writes rows and
// append-only disposition events on ingest, commit, delete and publish; the D1 counts view
// asserts the invariant; the transition history is immutable; the 15 -> 16 DO migration backfills
// existing rows and stamps the sequence; the sequence survives a DO reset/recreation; and the
// projector's withheld-row retry plus the Overseer's scheduled reconciliation expose completeness
// (doMaxSeq - D1 MAX(seq)). The DO storage remains the system of record.

import { describe, expect, it, vi } from "vitest";
import { env, RpcStub as NativeRpcStub } from "cloudflare:workers";
import { abortAllDurableObjects, runInDurableObject } from "cloudflare:test";
import type {
  AiChatAuthorInfo, ChatUploadDisposition, Overseer, WorkspaceArtifact,
} from "@gadgets/workshop-shared/api";
import type { OverseerDurableObject } from "../src/overseer.js";
import {
  applyDispositionProjectionEntry, DispositionProjector, readDispositionLedger,
  readWorkspaceDispositionReconciliation,
} from "../src/disposition-projection";
import type { DispositionProjectionOutboxRecord } from "../src/storage-schema/overseer-storage";
import { makeMockStorage } from "./mock-storage.js";
import { makeOverseerStorage } from "../src/storage-schema/overseer-storage";
import {
  migrateDispositionLedgerBackfill, type OverseerMigrationHost,
} from "../src/storage-schema/overseer-migrations";
import { createWorkshopLogger } from "../src/observability";

declare module "cloudflare:workers" {
  interface ProvidedEnv {
    TEST_OVERSEER: DurableObjectNamespace<OverseerDurableObject>;
    DISPOSITION_DB: D1Database;
  }
}

const OWNER_USER_ID = "owner-user-do";
const OWNER: AiChatAuthorInfo = { type: "user", id: "owner@example.com", name: "Owner" };

type Impl = OverseerDurableObject["impl"];
type Opened = { impl: Impl; client: Overseer };

async function openWorkspace<T>(
  name: string, test: (opened: Opened & { instance: OverseerDurableObject }) => Promise<T>,
): Promise<T> {
  return runInDurableObject(env.TEST_OVERSEER.getByName(name),
    async (instance: OverseerDurableObject) => {
      const impl = instance.impl;
      const owner = {
        id: OWNER_USER_ID,
        whoami: async () => OWNER,
        getChatContext: async () => ({ profile: OWNER }),
        setWorkspaceLastActive: async () => {},
      };
      Object.assign(impl, {
        ownerId: OWNER_USER_ID,
        ensureAmbientCapsules: async () => {},
        syncDirectory: () => {},
        seedOwnerListing: () => {},
        markListingDirty: () => {},
        startAgent: () => {},
        recordGadgetAnalytics: () => {},
        joinSession: () => () => {},
        joinPresence: () => () => {},
        joinOutputsFanout: () => () => {},
        wrapUserDo: (stub: unknown) => stub,
        users: {
          idFromString: (id: string) => id,
          idFromName: () => OWNER_USER_ID,
          get: () => owner,
        },
      });
      using notifyClosed = new NativeRpcStub<() => void>(() => {});
      using client = await instance.open(OWNER_USER_ID, OWNER.id, notifyClosed);
      return test({ instance, impl, client });
    });
}

const withWorkspace = <T>(
  test: (opened: Opened & { instance: OverseerDurableObject }) => Promise<T>,
): Promise<T> => openWorkspace(crypto.randomUUID(), test);

const text = (value: string) => new TextEncoder().encode(value);

const uploadRow = (
  id: string, disposition: ChatUploadDisposition["disposition"],
): ChatUploadDisposition => ({
  id: `upload:${id}`,
  path: `${id}.txt`,
  digest: "a".repeat(40),
  oid: "a".repeat(40),
  size: 1,
  mimeType: "text/plain",
  uploadedAt: "2026-12-24T00:00:00.000Z",
  uploader: OWNER,
  classification: "document",
  disposition,
  location: "d1:record",
});

describe("the disposition ledger D1 projection", () => {
  it("projects transitions, keeps the full row, and records append-only events", () =>
    withWorkspace(async ({ impl, client }) => {
      const workspaceId = impl.ctx.id.toString();

      // Ingest: pending row + creation event (from_disposition NULL).
      const uploadId = crypto.randomUUID();
      const oid = await client.uploadBlob(text("quarterly numbers\n"), {
        uploadId, name: "report.txt", mimeType: "text/plain",
      });
      await impl.flushDispositionProjection();
      let page = await readDispositionLedger(env.DISPOSITION_DB, {workspaceId});
      expect(page.total).toBe(1);
      expect(page.records[0]).toMatchObject({
        id: `upload:${uploadId}`,
        workspaceId,
        seq: 1,
        kind: "upload",
        name: "report.txt",
        path: "report.txt",
        disposition: "pending",
        classification: "document",
        location: "d1:record",
      });
      let events = await env.DISPOSITION_DB.prepare(
          "SELECT seq, id, from_disposition, to_disposition FROM disposition_event " +
          "WHERE workspace_id = ? ORDER BY seq")
        .bind(workspaceId)
        .all<{
          seq: number; id: string; from_disposition: string | null; to_disposition: string;
        }>();
      expect(events.results).toEqual([{
        seq: 1, id: `upload:${uploadId}`, from_disposition: null, to_disposition: "pending",
      }]);
      expect(page.counts).toEqual([{
        workspaceId, pending: 1, kept: 0, flagged: 0, quarantined: 0, deleted: 0, total: 1,
        invariantHolds: true,
      }]);

      // Commit: pending -> kept, same row kept whole (no column reverts), a second event.
      const chatId = await client.newChat("Read this", null, "auto", {
        attachments: [{ oid, mimeType: "text/plain", name: "report.txt", uploadId }],
      });
      await impl.flushDispositionProjection();
      page = await readDispositionLedger(env.DISPOSITION_DB, {workspaceId});
      expect(page.records[0]).toMatchObject({
        id: `upload:${uploadId}`, seq: 2, disposition: "kept", chatId,
        name: "report.txt", path: "report.txt", mimeType: "text/plain",
        digest: oid, location: "d1:record",
      });

      // A secrets match is flagged (never quarantined): creation event NULL -> flagged, class only.
      const secretId = crypto.randomUUID();
      const secretValue = "correct-horse-battery-staple";
      await client.uploadBlob(text(`DATABASE_PASSWORD=${secretValue}\n`), {
        uploadId: secretId, name: ".env.local", mimeType: "text/plain",
      });
      await impl.flushDispositionProjection();
      page = await readDispositionLedger(env.DISPOSITION_DB, {workspaceId});
      const flagged = page.records.find(row => row.id === `upload:${secretId}`);
      expect(flagged).toMatchObject({
        seq: 3, kind: "upload", classification: "credential-match", disposition: "flagged",
        secretMatch: { patternClass: "dotenv-secret-assignment" }, location: "d1:record",
      });
      expect(JSON.stringify(page)).not.toContain(secretValue);
      expect(page.records.some(row => row.disposition === "quarantined")).toBe(false);

      // Publish: an agent artifact joins the same ledger with its producer.
      const published = await client.publishArtifact({
        path: "notes.md", mimeType: "text/markdown", content: text("# Notes\n"),
      });
      await impl.flushDispositionProjection();
      page = await readDispositionLedger(env.DISPOSITION_DB, {workspaceId});
      expect(page.total).toBe(3);
      expect(page.records.find(row => row.id === published.artifact.id)).toMatchObject({
        seq: 4,
        workspaceId,
        kind: "artifact",
        path: "notes.md",
        mimeType: "text/markdown",
        classification: "document",
        disposition: "kept",
        producer: { kind: "user", id: OWNER.id, name: OWNER.name },
        publishedAt: published.artifact.publishedAt,
        location: "d1:record",
      });

      // Delete: the chat's upload row becomes deleted in both the DO and the projection; every
      // transition remains in disposition_event.
      await client.deleteChat(chatId);
      await impl.flushDispositionProjection();
      page = await readDispositionLedger(env.DISPOSITION_DB, {workspaceId});
      expect(page.total).toBe(3);
      expect(page.records.find(row => row.id === `upload:${uploadId}`))
        .toMatchObject({ seq: 5, disposition: "deleted" });
      expect(page.records.find(row => row.id === `upload:${secretId}`))
        .toMatchObject({ seq: 3, disposition: "flagged" });
      expect(page.counts).toEqual([{
        workspaceId, pending: 0, kept: 1, flagged: 1, quarantined: 0, deleted: 1, total: 3,
        invariantHolds: true,
      }]);
      events = await env.DISPOSITION_DB.prepare(
          "SELECT seq, id, from_disposition, to_disposition FROM disposition_event " +
          "WHERE workspace_id = ? ORDER BY seq")
        .bind(workspaceId)
        .all<{
          seq: number; id: string; from_disposition: string | null; to_disposition: string;
        }>();
      expect(events.results).toEqual([
        { seq: 1, id: `upload:${uploadId}`, from_disposition: null, to_disposition: "pending" },
        { seq: 2, id: `upload:${uploadId}`, from_disposition: "pending", to_disposition: "kept" },
        { seq: 3, id: `upload:${secretId}`, from_disposition: null, to_disposition: "flagged" },
        { seq: 4, id: published.artifact.id, from_disposition: null, to_disposition: "kept" },
        { seq: 5, id: `upload:${uploadId}`, from_disposition: "kept", to_disposition: "deleted" },
      ]);
      // No matched secret value is ever recorded in the event history either.
      const eventText = await env.DISPOSITION_DB.prepare(
          "SELECT * FROM disposition_event WHERE workspace_id = ?")
        .bind(workspaceId)
        .all();
      expect(JSON.stringify(eventText.results)).not.toContain(secretValue);

      // History is evidence: UPDATE and DELETE are refused by the table's triggers.
      await expect(env.DISPOSITION_DB.prepare(
          "UPDATE disposition_event SET reason = 'tampered' WHERE workspace_id = ?")
        .bind(workspaceId).run()).rejects.toThrow(/append-only/);
      await expect(env.DISPOSITION_DB.prepare(
          "DELETE FROM disposition_event WHERE workspace_id = ?")
        .bind(workspaceId).run()).rejects.toThrow(/append-only/);
      const afterTamper = await env.DISPOSITION_DB.prepare(
          "SELECT count(*) AS count FROM disposition_event WHERE workspace_id = ?")
        .bind(workspaceId)
        .first<{ count: number }>();
      expect(Number(afterTamper?.count)).toBe(5);

      // The counts view and security-events view still work; reconciliation is complete.
      const counts = await env.DISPOSITION_DB.prepare(
          "SELECT pending, kept, flagged, quarantined, deleted, total, invariant_holds " +
          "FROM disposition_ledger_counts WHERE workspace_id = ?")
        .bind(workspaceId)
        .first<Record<string, number>>();
      expect(counts).toEqual({
        pending: 0, kept: 1, flagged: 1, quarantined: 0, deleted: 1, total: 3,
        invariant_holds: 1,
      });
      const security = await env.DISPOSITION_DB.prepare(
          "SELECT id, disposition, secret_pattern_class, location FROM " +
          "disposition_ledger_security_events WHERE workspace_id = ?")
        .bind(workspaceId)
        .all<Record<string, string>>();
      expect(security.results).toEqual([{
        id: `upload:${secretId}`, disposition: "flagged",
        secret_pattern_class: "dotenv-secret-assignment", location: "d1:record",
      }]);
      expect(await readWorkspaceDispositionReconciliation(
        env.DISPOSITION_DB, workspaceId, impl.storage.dispositionProjectionSeq.get()))
        .toMatchObject({ doMaxSeq: 5, d1MaxSeq: 5, seqDiff: 0, reconciled: true });
    }));

  it("counts every disposition and asserts the invariant across all five states", async () => {
    const workspaceId = `ws-counts-${crypto.randomUUID()}`;
    const dispositions = ["pending", "kept", "flagged", "quarantined", "deleted"] as const;
    for (let i = 0; i < dispositions.length; i++) {
      const row = uploadRow(crypto.randomUUID(), dispositions[i]);
      await applyDispositionProjectionEntry(env.DISPOSITION_DB, workspaceId, {
        seq: i + 1,
        id: row.id,
        row,
        toDisposition: dispositions[i],
        at: row.uploadedAt,
        by: OWNER,
      });
    }
    const page = await readDispositionLedger(env.DISPOSITION_DB, {workspaceId});
    expect(page.total).toBe(5);
    expect(page.counts).toEqual([{
      workspaceId, pending: 1, kept: 1, flagged: 1, quarantined: 1, deleted: 1, total: 5,
      invariantHolds: true,
    }]);
    expect(page.counts[0].kept + page.counts[0].flagged + page.counts[0].quarantined +
      page.counts[0].deleted + page.counts[0].pending).toBe(page.counts[0].total);
    const events = await env.DISPOSITION_DB.prepare(
        "SELECT seq, from_disposition, to_disposition FROM disposition_event " +
        "WHERE workspace_id = ? ORDER BY seq")
      .bind(workspaceId)
      .all<{ seq: number; from_disposition: string | null; to_disposition: string }>();
    expect(events.results).toEqual(dispositions.map((disposition, index) => ({
      seq: index + 1, from_disposition: null, to_disposition: disposition,
    })));
    const security = await env.DISPOSITION_DB.prepare(
        "SELECT disposition FROM disposition_ledger_security_events WHERE workspace_id = ? " +
        "ORDER BY disposition")
      .bind(workspaceId)
      .all<{ disposition: string }>();
    expect(security.results.map(row => row.disposition)).toEqual(["flagged", "quarantined"]);
  });

  it("backfills existing DO rows with seq 1..N, creation events, and the DO counter", async () => {
    const workspaceId = `ws-backfill-${crypto.randomUUID()}`;
    const mock = makeMockStorage();
    const storage = makeOverseerStorage(mock);
    const upload = uploadRow(crypto.randomUUID(), "flagged");
    const artifact: WorkspaceArtifact = {
      ...uploadRow(crypto.randomUUID(), "quarantined"),
      id: `artifact:${crypto.randomUUID()}`,
      kind: "artifact",
      producer: { kind: "agent", id: "model-x", name: "Model X" },
      publishedAt: "2026-12-24T05:00:00.000Z",
      secretMatch: { patternClass: "private-key" },
    };
    storage.uploadDispositions.put(upload);
    storage.workspaceArtifacts.put(artifact);
    storage.version.put(15);
    const host = {
      ctx: { id: { toString: () => workspaceId }, storage: mock } as unknown as DurableObjectState,
      storage,
      env: { DISPOSITION_DB: env.DISPOSITION_DB } as unknown as Cloudflare.Env,
      logger: createWorkshopLogger("test.disposition-ledger"),
    } as unknown as OverseerMigrationHost;

    await migrateDispositionLedgerBackfill(host);
    expect(storage.version.get()).toBe(16);
    // The backfill stamps the sequence: seq 1..N on the projected rows and N in the DO counter, so
    // later transitions continue from N+1 rather than restarting at 1 (a restart would falsely
    // read as reconciled while rows are missing).
    expect(storage.dispositionProjectionSeq.get()).toBe(2);
    const rows = await env.DISPOSITION_DB.prepare(
        "SELECT id, seq, disposition FROM disposition_ledger WHERE workspace_id = ? " +
        "ORDER BY seq")
      .bind(workspaceId)
      .all<{ id: string; seq: number; disposition: string }>();
    expect(rows.results).toEqual([
      { id: upload.id, seq: 1, disposition: "flagged" },
      { id: artifact.id, seq: 2, disposition: "quarantined" },
    ]);
    const events = await env.DISPOSITION_DB.prepare(
        "SELECT id, seq, from_disposition, to_disposition FROM disposition_event " +
        "WHERE workspace_id = ? ORDER BY seq")
      .bind(workspaceId)
      .all<{
        id: string; seq: number; from_disposition: string | null; to_disposition: string;
      }>();
    expect(events.results).toEqual([
      { id: upload.id, seq: 1, from_disposition: null, to_disposition: "flagged" },
      { id: artifact.id, seq: 2, from_disposition: null, to_disposition: "quarantined" },
    ]);
    const page = await readDispositionLedger(env.DISPOSITION_DB, {workspaceId});
    expect(page.records.find(row => row.id === upload.id)).toMatchObject({ seq: 1 });
    expect(page.counts).toEqual([{
      workspaceId, pending: 0, kept: 0, flagged: 1, quarantined: 1, deleted: 0, total: 2,
      invariantHolds: true,
    }]);
    expect(await readWorkspaceDispositionReconciliation(env.DISPOSITION_DB, workspaceId, 2))
      .toMatchObject({ doMaxSeq: 2, d1MaxSeq: 2, seqDiff: 0, reconciled: true });
    // The DO rows themselves are untouched by the backfill.
    expect(storage.uploadDispositions.get(upload.id)).toEqual(upload);
    expect(storage.workspaceArtifacts.get(artifact.id)).toEqual(artifact);
    // A second call at version 16 changes nothing (the migration is idempotent).
    await migrateDispositionLedgerBackfill(host);
    expect((await readDispositionLedger(env.DISPOSITION_DB, {workspaceId})).total).toBe(2);
  });

  it("continues the sequence across a DO reset/recreation (never restarts at 1)", async () => {
    const name = crypto.randomUUID();
    let firstSeq = 0;
    await openWorkspace(name, async ({ impl, client }) => {
      await client.uploadBlob(text("first\n"), {
        uploadId: crypto.randomUUID(), name: "first.txt", mimeType: "text/plain",
      });
      await impl.flushDispositionProjection();
      firstSeq = impl.storage.dispositionProjectionSeq.get();
      expect(firstSeq).toBe(1);
    });
    await abortAllDurableObjects();
    await openWorkspace(name, async ({ impl, client }) => {
      const workspaceId = impl.ctx.id.toString();
      // The persisted DO counter is still 1 after the reset.
      expect(impl.storage.dispositionProjectionSeq.get()).toBe(firstSeq);
      await client.uploadBlob(text("second\n"), {
        uploadId: crypto.randomUUID(), name: "second.txt", mimeType: "text/plain",
      });
      await impl.flushDispositionProjection();
      const secondSeq = impl.storage.dispositionProjectionSeq.get();
      expect(secondSeq).toBe(firstSeq + 1);
      const page = await readDispositionLedger(env.DISPOSITION_DB, {workspaceId});
      expect(page.records.map(row => row.seq).toSorted((a, b) => a - b))
        .toEqual([firstSeq, secondSeq]);
      expect(await readWorkspaceDispositionReconciliation(env.DISPOSITION_DB, workspaceId, secondSeq))
        .toMatchObject({ doMaxSeq: secondSeq, d1MaxSeq: secondSeq, seqDiff: 0, reconciled: true });
    });
  });

  it("keeps a withheld row queued: reconciliation reports the gap, retry lands it and closes it", async () => {
    const workspaceId = `ws-withheld-${crypto.randomUUID()}`;
    const rows = [
      uploadRow(crypto.randomUUID(), "pending"),
      uploadRow(crypto.randomUUID(), "kept"),
      uploadRow(crypto.randomUUID(), "flagged"),
    ];
    const entries: DispositionProjectionOutboxRecord[] = rows.map((row, index) => ({
      seq: index + 1,
      id: row.id,
      row,
      toDisposition: row.disposition,
      at: row.uploadedAt,
      by: OWNER,
    }));
    let outbox = [...entries];
    const doMaxSeq = 3;
    const store = {
      listOutbox: () => [...outbox],
      deleteOutbox: (seq: number) => { outbox = outbox.filter(entry => entry.seq !== seq); },
      doMaxSeq: () => doMaxSeq,
    };
    // Withhold the second row's D1 batch while the first lands; later rows must wait behind it.
    let withholdId: string | undefined = rows[1].id;
    const base = env.DISPOSITION_DB;
    const db = {
      prepare(sql: string) {
        const prepared = base.prepare(sql);
        if (!sql.startsWith("INSERT INTO disposition_ledger")) return prepared;
        return {
          bind: (...args: unknown[]) => ({
            withheld: args[0] === withholdId,
            statement: prepared.bind(...args),
          }),
        };
      },
      async batch(statements: D1PreparedStatement[]) {
        const wrapped = statements as unknown as {
          withheld?: boolean; statement?: D1PreparedStatement;
        }[];
        if (wrapped.some(statement => statement.withheld)) {
          throw new Error("withheld D1 row for test");
        }
        return await base.batch(wrapped.map(statement => statement.withheld !== undefined ? statement.statement! : statement as unknown as D1PreparedStatement));
      },
    } as unknown as D1Database;
    const projector = new DispositionProjector(
      { waitUntil: () => {} }, { DISPOSITION_DB: db }, workspaceId,
      createWorkshopLogger("test.disposition-projector"), store);

    await expect(projector.flush()).rejects.toThrow(/withheld/);
    // Seq 1 landed; seq 2 (withheld) and seq 3 wait in the outbox. D1 MAX(seq)=1, DO seq=3.
    const gap = await readWorkspaceDispositionReconciliation(base, workspaceId, doMaxSeq);
    expect(gap).toMatchObject({
      workspaceId, doMaxSeq: 3, d1MaxSeq: 1, seqDiff: 2, reconciled: false,
    });
    expect(outbox.map(entry => entry.seq)).toEqual([2, 3]);

    // Retry: the withheld row lands, then seq 3; the gap closes.
    withholdId = undefined;
    await projector.flush();
    expect(outbox).toEqual([]);
    expect(await readWorkspaceDispositionReconciliation(base, workspaceId, doMaxSeq))
      .toMatchObject({ doMaxSeq: 3, d1MaxSeq: 3, seqDiff: 0, reconciled: true });
    const page = await readDispositionLedger(base, {workspaceId});
    expect(page.total).toBe(3);
    const events = await base.prepare(
        "SELECT seq FROM disposition_event WHERE workspace_id = ? ORDER BY seq")
      .bind(workspaceId)
      .all<{ seq: number }>();
    expect(events.results.map(row => row.seq)).toEqual([1, 2, 3]);
  });

  it("the scheduled reconciliation logs a gap when a projected row is missing", () =>
    withWorkspace(async ({ impl, client }) => {
      const workspaceId = impl.ctx.id.toString();
      const uploadId = crypto.randomUUID();
      await client.uploadBlob(text("lost later\n"), {
        uploadId, name: "lost.txt", mimeType: "text/plain",
      });
      await impl.flushDispositionProjection();
      expect(await readWorkspaceDispositionReconciliation(
        env.DISPOSITION_DB, workspaceId, impl.storage.dispositionProjectionSeq.get()))
        .toMatchObject({ seqDiff: 0, reconciled: true });

      // Simulate a projected row lost after its write (D1 is short, invariant_holds still 1).
      await env.DISPOSITION_DB.prepare(
          "DELETE FROM disposition_ledger WHERE workspace_id = ? AND id = ?")
        .bind(workspaceId, `upload:${uploadId}`).run();
      const counts = await env.DISPOSITION_DB.prepare(
          "SELECT count(*) AS count FROM disposition_ledger WHERE workspace_id = ?")
        .bind(workspaceId)
        .first<{ count: number }>();
      expect(Number(counts?.count)).toBe(0);

      const error = vi.spyOn(impl.logger, "error");
      try {
        const report = await impl.reconcileDispositionLedger();
        expect(report).toMatchObject({
          workspaceId, doMaxSeq: 1, d1MaxSeq: 0, seqDiff: 1, reconciled: false,
        });
        const call = error.mock.calls.find(args =>
          (args[1] as { event?: string } | undefined)?.event ===
          "disposition.reconciliation.failed");
        expect(call).toBeTruthy();
        expect(call?.[0]).toContain("missing 1 sequence");
      } finally {
        error.mockRestore();
      }
    }));
});
