// The disposition ledger's D1 projection, end to end in workerd: the Overseer writes rows on
// ingest, commit, delete and publish; the D1 counts view asserts the invariant; the read API sees
// the projected rows and refuses a broken invariant; the 15 -> 16 DO migration backfills existing
// rows. The DO storage remains the system of record.

import { describe, expect, it } from "vitest";
import { env, RpcStub as NativeRpcStub } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import type {
  AiChatAuthorInfo, ChatUploadDisposition, Overseer, WorkspaceArtifact,
} from "@gadgets/workshop-shared/api";
import type { OverseerDurableObject } from "../src/overseer.js";
import {
  readDispositionLedger, upsertDispositionLedgerRow,
} from "../src/disposition-projection";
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
  it("projects ingest, commit, publish and delete; the read API and views see them", () =>
    withWorkspace(async ({ impl, client }) => {
      const workspaceId = impl.ctx.id.toString();

      // Ingest: a pending row is projected when the bytes land.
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
        kind: "upload",
        name: "report.txt",
        path: "report.txt",
        disposition: "pending",
        classification: "document",
        location: "d1:record",
      });
      expect(page.records[0].projectedAt).toBeTruthy();
      expect(page.counts).toEqual([{
        workspaceId, pending: 1, kept: 0, flagged: 0, quarantined: 0, deleted: 0, total: 1,
        invariantHolds: true,
      }]);

      // Commit: the same projected row becomes kept with its chat.
      const chatId = await client.newChat("Read this", null, "auto", {
        attachments: [{ oid, mimeType: "text/plain", name: "report.txt", uploadId }],
      });
      await impl.flushDispositionProjection();
      page = await readDispositionLedger(env.DISPOSITION_DB, {workspaceId});
      expect(page.total).toBe(1);
      expect(page.records[0]).toMatchObject({
        id: `upload:${uploadId}`, disposition: "kept", chatId,
      });

      // A secrets match is flagged, with its pattern class and location, never its value.
      const secretId = crypto.randomUUID();
      const secretValue = "correct-horse-battery-staple";
      await client.uploadBlob(text(`DATABASE_PASSWORD=${secretValue}\n`), {
        uploadId: secretId, name: ".env.local", mimeType: "text/plain",
      });
      await impl.flushDispositionProjection();
      page = await readDispositionLedger(env.DISPOSITION_DB, {workspaceId});
      const flagged = page.records.find(row => row.id === `upload:${secretId}`);
      expect(flagged).toMatchObject({
        kind: "upload", classification: "credential-match", disposition: "flagged",
        secretMatch: { patternClass: "dotenv-secret-assignment" }, location: "d1:record",
      });
      expect(JSON.stringify(page)).not.toContain(secretValue);
      expect(page.records.some(row => row.disposition === "quarantined")).toBe(false);
      // The security-events view names the flagged row by pattern class, never the value.
      const events = await env.DISPOSITION_DB.prepare(
          "SELECT id, disposition, secret_pattern_class, location FROM " +
          "disposition_ledger_security_events WHERE workspace_id = ?")
        .bind(workspaceId)
        .all<{ id: string; disposition: string; secret_pattern_class: string; location: string }>();
      expect(events.results).toEqual([{
        id: `upload:${secretId}`,
        disposition: "flagged",
        secret_pattern_class: "dotenv-secret-assignment",
        location: "d1:record",
      }]);
      expect(JSON.stringify(events.results)).not.toContain(secretValue);

      // Publish: an agent artifact joins the same projected ledger with its producer.
      const published = await client.publishArtifact({
        path: "notes.md", mimeType: "text/markdown", content: text("# Notes\n"),
      });
      await impl.flushDispositionProjection();
      page = await readDispositionLedger(env.DISPOSITION_DB, {workspaceId});
      expect(page.total).toBe(3);
      expect(page.records.find(row => row.id === published.artifact.id)).toMatchObject({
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

      // Delete: the chat's upload row becomes deleted in both the DO and the projection; the
      // row is never deleted from the ledger.
      await client.deleteChat(chatId);
      await impl.flushDispositionProjection();
      page = await readDispositionLedger(env.DISPOSITION_DB, {workspaceId});
      expect(page.total).toBe(3);
      expect(page.records.find(row => row.id === `upload:${uploadId}`))
        .toMatchObject({ disposition: "deleted" });
      expect(page.records.find(row => row.id === `upload:${secretId}`))
        .toMatchObject({ disposition: "flagged" });
      expect(page.counts).toEqual([{
        workspaceId, pending: 0, kept: 1, flagged: 1, quarantined: 0, deleted: 1, total: 3,
        invariantHolds: true,
      }]);
      const counts = await env.DISPOSITION_DB.prepare(
          "SELECT pending, kept, flagged, quarantined, deleted, total, invariant_holds " +
          "FROM disposition_ledger_counts WHERE workspace_id = ?")
        .bind(workspaceId)
        .first<{
          pending: number; kept: number; flagged: number; quarantined: number; deleted: number;
          total: number; invariant_holds: number;
        }>();
      expect(counts).toEqual({
        pending: 0, kept: 1, flagged: 1, quarantined: 0, deleted: 1, total: 3,
        invariant_holds: 1,
      });

      // Filters narrow the records, not the per-workspace counts or the total's meaning.
      const flaggedPage = await readDispositionLedger(env.DISPOSITION_DB, {
        workspaceId, disposition: "flagged",
      });
      expect(flaggedPage.total).toBe(1);
      expect(flaggedPage.records.map(row => row.id)).toEqual([`upload:${secretId}`]);
      expect(flaggedPage.counts[0].total).toBe(3);
      const artifactsPage = await readDispositionLedger(env.DISPOSITION_DB, {
        workspaceId, kind: "artifact",
      });
      expect(artifactsPage.total).toBe(1);
      expect(artifactsPage.records[0].id).toBe(published.artifact.id);
      await expect(readDispositionLedger(env.DISPOSITION_DB, { limit: 0 }))
        .rejects.toThrow(TypeError);
      await expect(readDispositionLedger(env.DISPOSITION_DB, {
        disposition: "vanished" as ChatUploadDisposition["disposition"],
      })).rejects.toThrow(TypeError);
    }));

  it("counts every disposition and asserts the invariant for all five states", async () => {
    const workspaceId = `ws-counts-${crypto.randomUUID()}`;
    for (const disposition of ["pending", "kept", "flagged", "quarantined", "deleted"] as const) {
      await upsertDispositionLedgerRow(
        env.DISPOSITION_DB, workspaceId, uploadRow(crypto.randomUUID(), disposition));
    }
    const page = await readDispositionLedger(env.DISPOSITION_DB, {workspaceId});
    expect(page.total).toBe(5);
    expect(page.counts).toEqual([{
      workspaceId, pending: 1, kept: 1, flagged: 1, quarantined: 1, deleted: 1, total: 5,
      invariantHolds: true,
    }]);
    expect(page.counts[0].kept + page.counts[0].flagged + page.counts[0].quarantined +
      page.counts[0].deleted + page.counts[0].pending).toBe(page.counts[0].total);
    const view = await env.DISPOSITION_DB.prepare(
        "SELECT total, pending, kept, flagged, quarantined, deleted, invariant_holds " +
        "FROM disposition_ledger_counts WHERE workspace_id = ?")
      .bind(workspaceId)
      .first<{
        total: number; pending: number; kept: number; flagged: number; quarantined: number;
        deleted: number; invariant_holds: number;
      }>();
    expect(view).toEqual({
      total: 5, pending: 1, kept: 1, flagged: 1, quarantined: 1, deleted: 1, invariant_holds: 1,
    });
    const security = await env.DISPOSITION_DB.prepare(
        "SELECT disposition FROM disposition_ledger_security_events WHERE workspace_id = ? " +
        "ORDER BY disposition")
      .bind(workspaceId)
      .all<{ disposition: string }>();
    expect(security.results.map(row => row.disposition)).toEqual(["flagged", "quarantined"]);
  });

  it("backfills the existing DO rows into D1 once (15 -> 16) without deleting them", async () => {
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
    const page = await readDispositionLedger(env.DISPOSITION_DB, {workspaceId});
    expect(page.total).toBe(2);
    expect(page.records.find(row => row.id === upload.id)).toMatchObject({
      workspaceId, kind: "upload", disposition: "flagged",
    });
    expect(page.records.find(row => row.id === artifact.id)).toMatchObject({
      workspaceId, kind: "artifact", disposition: "quarantined",
      producer: artifact.producer, secretMatch: { patternClass: "private-key" },
    });
    expect(page.counts).toEqual([{
      workspaceId, pending: 0, kept: 0, flagged: 1, quarantined: 1, deleted: 0, total: 2,
      invariantHolds: true,
    }]);
    // The DO rows themselves are untouched by the backfill.
    expect(storage.uploadDispositions.get(upload.id)).toEqual(upload);
    expect(storage.workspaceArtifacts.get(artifact.id)).toEqual(artifact);
    // A second call at version 16 changes nothing (the migration is idempotent).
    await migrateDispositionLedgerBackfill(host);
    expect((await readDispositionLedger(env.DISPOSITION_DB, {workspaceId})).total).toBe(2);
  });
});
