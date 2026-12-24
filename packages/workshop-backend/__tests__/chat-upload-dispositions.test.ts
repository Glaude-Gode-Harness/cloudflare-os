// The upload disclosure (User-Upload-Disclosure-Disposition.md, v0.1): a row per upload written at
// ingest, updated in place at disposition, its invariant, and the secrets flag that keeps the
// file and records only the path, the digest and the pattern class. A secrets match is `flagged`
// (identified, still readable, owner notified); `quarantined` (moved, read restricted) is in the
// enum as the separate future state and is renamed from the old v0.1 rows by the migration.

import { describe, expect, it } from "vitest";
import { env, RpcStub as NativeRpcStub } from "cloudflare:workers";
import { abortAllDurableObjects, runInDurableObject } from "cloudflare:test";
import type {
  AiChatAuthorInfo, ChatUploadDisposition, Overseer, WorkspaceArtifact,
} from "@gadgets/workshop-shared/api";
import type { OverseerDurableObject } from "../src/overseer.js";
import { countUploadDispositions } from "../src/chat-upload-dispositions";
import { makeOverseerStorage } from "../src/storage-schema/overseer-storage";
import {
  migrateQuarantinedToFlagged, type OverseerMigrationHost,
} from "../src/storage-schema/overseer-migrations";
import { createWorkshopLogger } from "../src/observability";
import { makeMockStorage } from "./mock-storage.js";

declare module "cloudflare:workers" {
  interface ProvidedEnv {
    TEST_OVERSEER: DurableObjectNamespace<OverseerDurableObject>;
  }
}

const OWNER_USER_ID = "owner-user-do";
const OWNER: AiChatAuthorInfo = { type: "user", id: "owner@example.com", name: "Owner" };

type Impl = OverseerDurableObject["impl"];
type Opened = { impl: Impl; client: Overseer };

/**
 * Opens a workspace's real Overseer (a fresh Durable Object per `name`) with its owner faked the
 * way the chat-reads suite does, and hands the RPC client and the impl to `test`.
 */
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

const rowsOf = (impl: Impl): ChatUploadDisposition[] =>
  [...impl.storage.uploadDispositions.list()];

const text = (value: string) => new TextEncoder().encode(value);

describe("the upload disposition row", () => {
  it("is written at ingest, before any chat message names the upload", () =>
    withWorkspace(async ({ client }) => {
      const uploadId = crypto.randomUUID();
      const bytes = text("quarterly numbers\n");
      const oid = await client.uploadBlob(bytes, {
        uploadId, name: "report.txt", mimeType: "text/plain",
      });
      const rows = await client.listUploadDispositions();
      expect(rows).toHaveLength(1);
      const row = rows[0];
      expect(row).toMatchObject({
        id: `upload:${uploadId}`,
        name: "report.txt",
        path: "report.txt",
        digest: oid,
        oid,
        size: bytes.byteLength,
        mimeType: "text/plain",
        uploader: OWNER,
        classification: "document",
        disposition: "pending",
        location: "d1:record",
      });
      expect(row.chatId).toBeUndefined();
      expect(row.disposedAt).toBeUndefined();
      // An instant in UTC, as an ISO-8601 string.
      expect(row.uploadedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    }));

  it("is updated in place when the upload is attached, and marked deleted when its chat goes", () =>
    withWorkspace(async ({ impl, client }) => {
      const uploadId = crypto.randomUUID();
      const oid = await client.uploadBlob(text("notes\n"), {
        uploadId, name: "notes.txt", mimeType: "text/plain",
      });
      const chatId = await client.newChat("Read this", null, "auto", {
        attachments: [{ oid, mimeType: "text/plain", name: "notes.txt", uploadId }],
      });
      let rows = rowsOf(impl);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        id: `upload:${uploadId}`,
        chatId,
        path: "notes.txt",
        classification: "document",
        disposition: "kept",
        disposedBy: OWNER,
        location: "d1:record",
      });
      expect(rows[0].disposedAt).toBeDefined();

      await client.deleteChat(chatId);
      rows = rowsOf(impl);
      // The row survives its chat: it is the receipt that the upload left with the chat.
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        id: `upload:${uploadId}`,
        chatId,
        disposition: "deleted",
        disposedBy: OWNER,
      });
      expect(rows[0].disposedAt).toBeDefined();
      expect(rows[0].reason).toContain("Chat deleted");
      expect(countUploadDispositions(rows)).toEqual({
        pending: 0, kept: 0, flagged: 0, quarantined: 0, deleted: 1, total: 1,
      });
    }));

  it("adopts the pending row of an upload that sent no upload id, keeping one row per upload", () =>
    withWorkspace(async ({ impl, client }) => {
      const oid = await client.uploadBlob(text("old client upload\n"));
      let rows = rowsOf(impl);
      expect(rows).toHaveLength(1);
      expect(rows[0].disposition).toBe("pending");
      const pendingId = rows[0].id;

      await client.newChat("Read this", null, "auto", {
        attachments: [{ oid, mimeType: "text/plain", name: "upload.txt" }],
      });
      rows = rowsOf(impl);
      expect(rows).toHaveLength(1);
      expect(rows[0].id).toBe(pendingId);
      expect(rows[0]).toMatchObject({
        name: "upload.txt",
        path: "upload.txt",
        mimeType: "text/plain",
        disposition: "kept",
      });
    }));

  it("keeps a pending upload's row across a Durable Object restart (an abandoned session)", async () => {
    const name = crypto.randomUUID();
    const uploadId = crypto.randomUUID();
    let oid: string;
    await openWorkspace(name, async ({ impl, client }) => {
      oid = await client.uploadBlob(text("abandoned upload\n"), {
        uploadId, name: "abandoned.txt", mimeType: "text/plain",
      });
      await impl.ctx.storage.sync();
    });
    await abortAllDurableObjects();
    await openWorkspace(name, async ({ impl }) => {
      const rows = rowsOf(impl);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        id: `upload:${uploadId}`,
        path: "abandoned.txt",
        oid,
        disposition: "pending",
      });
    });
  });
});

describe("the upload disposition invariant", () => {
  it("kept + flagged + quarantined + deleted + pending == total uploads across every disposition", () =>
    withWorkspace(async ({ impl, client }) => {
      // pending: uploaded, never attached.
      await client.uploadBlob(text("pending\n"), {
        uploadId: crypto.randomUUID(), name: "pending.txt", mimeType: "text/plain",
      });
      // kept: attached without a secrets match.
      const keptId = crypto.randomUUID();
      const keptOid = await client.uploadBlob(text("kept\n"), {
        uploadId: keptId, name: "kept.txt", mimeType: "text/plain",
      });
      await client.newChat("Read this", null, "auto", {
        attachments: [{ oid: keptOid, mimeType: "text/plain", name: "kept.txt", uploadId: keptId }],
      });
      // flagged: attached, matched a secrets pattern, kept and still readable.
      const secretId = crypto.randomUUID();
      const secretBytes = text("DATABASE_PASSWORD=correct-horse-battery-staple\n");
      const secretOid = await client.uploadBlob(secretBytes, {
        uploadId: secretId, name: ".env.local", mimeType: "text/plain",
      });
      const secretChat = await client.newChat("Read this", null, "auto", {
        attachments: [{
          oid: secretOid, mimeType: "text/plain", name: ".env.local", uploadId: secretId,
        }],
      });
      // The flagged file is still there, byte for byte: never deleted.
      expect(await impl.getChatAttachmentData(secretChat, secretId)).toEqual(secretBytes);
      // deleted: attached, then its chat was deleted.
      const deletedId = crypto.randomUUID();
      const deletedOid = await client.uploadBlob(text("deleted\n"), {
        uploadId: deletedId, name: "deleted.txt", mimeType: "text/plain",
      });
      const deletedChat = await client.newChat("Read this", null, "auto", {
        attachments: [{ oid: deletedOid, mimeType: "text/plain", name: "deleted.txt", uploadId: deletedId }],
      });
      await client.deleteChat(deletedChat);

      const rows = rowsOf(impl);
      const counts = countUploadDispositions(rows);
      expect(counts).toEqual({
        pending: 1, kept: 1, flagged: 1, quarantined: 0, deleted: 1, total: 4,
      });
      expect(counts.kept + counts.flagged + counts.quarantined + counts.deleted + counts.pending)
        .toBe(counts.total);
      const metadata = await client.getMetadata();
      expect(metadata.uploads).toEqual(counts);
      expect(await client.listUploadDispositions()).toHaveLength(counts.total);
      // Every row is in exactly one of the dispositions this test created.
      expect(new Set(rows.map((row) => row.disposition)))
        .toEqual(new Set(["pending", "kept", "flagged", "deleted"]));
    }));

  it("renames the old v0.1 quarantined rows to flagged in both ledger collections", () => {
    const mock = makeMockStorage();
    const storage = makeOverseerStorage(mock);
    const base = {
      path: "secret.txt",
      digest: "a".repeat(40),
      size: 1,
      mimeType: "text/plain",
      uploadedAt: "2026-12-24T00:00:00.000Z",
      uploader: OWNER,
      classification: "credential-match" as const,
      location: "d1:record" as const,
    };
    storage.uploadDispositions.put({
      id: "upload:u1", ...base, disposition: "quarantined",
      secretMatch: { patternClass: "dotenv-secret-assignment" },
    });
    storage.uploadDispositions.put({ id: "upload:u2", ...base, disposition: "kept" });
    const artifact: WorkspaceArtifact = {
      id: "artifact:a1", ...base, disposition: "quarantined", kind: "artifact",
      producer: { kind: "agent", id: "model-x" }, secretMatch: { patternClass: "private-key" },
    };
    storage.workspaceArtifacts.put(artifact);
    storage.version.put(14);
    migrateQuarantinedToFlagged({
      storage, ctx: { storage: mock }, logger: createWorkshopLogger("test.flagged"),
    } as unknown as OverseerMigrationHost);
    expect(storage.version.get()).toBe(15);
    expect(storage.uploadDispositions.get("upload:u1")?.disposition).toBe("flagged");
    expect(storage.uploadDispositions.get("upload:u1")?.secretMatch)
      .toEqual({ patternClass: "dotenv-secret-assignment" });
    expect(storage.uploadDispositions.get("upload:u2")?.disposition).toBe("kept");
    expect(storage.workspaceArtifacts.get("artifact:a1")?.disposition).toBe("flagged");
    // A second run at the new version changes nothing.
    migrateQuarantinedToFlagged({
      storage, ctx: { storage: mock }, logger: createWorkshopLogger("test.flagged"),
    } as unknown as OverseerMigrationHost);
    expect(storage.workspaceArtifacts.get("artifact:a1")?.disposition).toBe("flagged");
  });
});

describe("the secrets flag", () => {
  it("flags at ingest, records path, digest and pattern class, never the value", () =>
    withWorkspace(async ({ impl, client }) => {
      const uploadId = crypto.randomUUID();
      const secretValue = "correct-horse-battery-staple";
      const bytes = text(`DATABASE_PASSWORD=${secretValue}\n`);
      const oid = await client.uploadBlob(bytes, {
        uploadId, name: ".env.local", mimeType: "text/plain",
      });
      const rows = rowsOf(impl);
      expect(rows).toHaveLength(1);
      const row = rows[0];
      expect(row).toMatchObject({
        id: `upload:${uploadId}`,
        path: ".env.local",
        digest: oid,
        classification: "credential-match",
        disposition: "flagged",
        location: "d1:record",
        secretMatch: { patternClass: "dotenv-secret-assignment" },
        disposedBy: OWNER,
      });
      expect(row.reason).toContain("dotenv-secret-assignment");
      // The value appears nowhere in the record or the list.
      expect(JSON.stringify(row)).not.toContain(secretValue);
      expect(JSON.stringify(await client.listUploadDispositions())).not.toContain(secretValue);
      // It was not deleted: the bytes are still stored under the digest.
      expect(impl.gitCache.readBlob(oid)).toEqual(bytes);
    }));

  it("stays flagged and kept, still readable (never deleted), when attached to a chat", () =>
    withWorkspace(async ({ impl, client }) => {
      const uploadId = crypto.randomUUID();
      const secretValue = "sk-proj-abcdefghijklmnopqrstuvwxyz012345";
      const bytes = text(`OPENAI_API_KEY=${secretValue}\n`);
      const oid = await client.uploadBlob(bytes, {
        uploadId, name: "keys.txt", mimeType: "text/plain",
      });
      const chatId = await client.newChat("Read this", null, "auto", {
        attachments: [{ oid, mimeType: "text/plain", name: "keys.txt", uploadId }],
      });
      const rows = rowsOf(impl);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        chatId,
        path: "keys.txt",
        classification: "credential-match",
        disposition: "flagged",
        secretMatch: { patternClass: "openai-anthropic-key" },
      });
      expect(JSON.stringify(rows[0])).not.toContain(secretValue);
      expect(countUploadDispositions(rows)).toEqual({
        pending: 0, kept: 0, flagged: 1, quarantined: 0, deleted: 0, total: 1,
      });
      // Kept: the chat can still read the flagged upload's bytes.
      expect(await impl.getChatAttachmentData(chatId, uploadId)).toEqual(bytes);
    }));

  it("also scans a direct attachment handle that never went through uploadBlob", () =>
    withWorkspace(async ({ impl, client }) => {
      const bytes = text("-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAKCAQEA\n");
      const oid = impl.gitCache.writeBlob(bytes).oid;
      await client.newChat("Read this", null, "auto", {
        attachments: [{ oid, mimeType: "text/plain", name: "server.pem" }],
      });
      const rows = rowsOf(impl);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        classification: "credential-match",
        disposition: "flagged",
        secretMatch: { patternClass: "private-key" },
        location: "d1:record",
      });
      expect(rows[0].digest).toBe(oid);
      // Not deleted.
      expect(impl.gitCache.readBlob(oid)).toEqual(bytes);
    }));
});
