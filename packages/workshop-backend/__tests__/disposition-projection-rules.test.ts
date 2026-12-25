// The disposition ledger's pure projection rules: how one unified ledger row maps to the D1
// projection's columns and back, for uploads and agent artifacts, with flagged and quarantined
// kept distinct. No Worker runtime is needed for these.

import { describe, expect, it } from "vitest";
import type {
  AiChatAuthorInfo, ChatUploadDisposition, WorkspaceArtifact,
} from "@gadgets/workshop-shared/api";
import {
  DISPOSITION_LEDGER_COLUMNS, dispositionLedgerRecord, dispositionLedgerValues,
  type DispositionLedgerDbRow,
} from "../src/disposition-projection";

const OWNER: AiChatAuthorInfo = { type: "user", id: "owner@example.com", name: "Owner" };
const NOW = new Date("2026-12-24T12:00:00.000Z");

const upload = (overrides: Partial<ChatUploadDisposition> = {}): ChatUploadDisposition => ({
  id: "upload:11111111-1111-4111-8111-111111111111",
  chatId: 3,
  name: ".env.local",
  path: ".env.local",
  digest: "a".repeat(40),
  oid: "a".repeat(40),
  size: 42,
  mimeType: "text/plain",
  uploadedAt: "2026-12-24T00:00:00.000Z",
  uploader: OWNER,
  classification: "credential-match",
  disposition: "flagged",
  disposedAt: "2026-12-24T00:00:01.000Z",
  disposedBy: OWNER,
  reason: "Matched secrets pattern class dotenv-secret-assignment.",
  secretMatch: { patternClass: "dotenv-secret-assignment" },
  location: "d1:record",
  ...overrides,
});

const artifact: WorkspaceArtifact = {
  id: "artifact:22222222-2222-4222-8222-222222222222",
  chatId: 4,
  name: "Repo.tar.gz",
  path: "Repo.tar.gz",
  digest: "b".repeat(40),
  oid: "b".repeat(40),
  size: 100,
  mimeType: "application/gzip",
  uploadedAt: "2026-12-24T05:00:00.000Z",
  uploader: OWNER,
  kind: "artifact",
  producer: { kind: "agent", id: "model-x", name: "Model X" },
  publishedAt: "2026-12-24T05:00:00.000Z",
  classification: "archive",
  disposition: "quarantined",
  disposedAt: "2026-12-24T05:00:01.000Z",
  disposedBy: OWNER,
  reason: "Moved and read restricted.",
  secretMatch: { patternClass: "private-key" },
  location: "r2://disposition-ledger",
  source: {
    kind: "clone", host: "github.com", url: "https://github.com/Owner/Repo",
    ref: "c".repeat(40),
  },
};

const asDbRow = (values: readonly (string | number | null)[]): DispositionLedgerDbRow =>
  Object.fromEntries(DISPOSITION_LEDGER_COLUMNS.map((column, index) => [column, values[index]])) as
    DispositionLedgerDbRow;

describe("the disposition ledger D1 row mapping", () => {
  it("maps an upload row into the full projection shape and back", () => {
    const values = dispositionLedgerValues("workspace-1", upload(), 7, NOW);
    expect(values).toHaveLength(DISPOSITION_LEDGER_COLUMNS.length);
    const db = asDbRow(values);
    expect(db).toMatchObject({
      id: "upload:11111111-1111-4111-8111-111111111111",
      workspace_id: "workspace-1",
      seq: 7,
      kind: "upload",
      name: ".env.local",
      path: ".env.local",
      digest: "a".repeat(40),
      oid: "a".repeat(40),
      size: 42,
      mime: "text/plain",
      uploaded_at: "2026-12-24T00:00:00.000Z",
      uploader_kind: "user",
      uploader_id: "owner@example.com",
      uploader_name: "Owner",
      classification: "credential-match",
      disposition: "flagged",
      disposed_at: "2026-12-24T00:00:01.000Z",
      secret_pattern_class: "dotenv-secret-assignment",
      location: "d1:record",
      chat_id: 3,
      // For an upload, publishedAt is the same instant as uploadedAt (normalized by
      // toWorkspaceArtifact).
      published_at: "2026-12-24T00:00:00.000Z",
      projected_at: NOW.toISOString(),
    });
    // The pattern class is recorded, never a matched value (there is no value column at all).
    expect(DISPOSITION_LEDGER_COLUMNS).not.toContain("secret_value");
    expect(db.source_url).toBeNull();

    const record = dispositionLedgerRecord(db);
    expect(record).toMatchObject({
      id: "upload:11111111-1111-4111-8111-111111111111",
      workspaceId: "workspace-1",
      seq: 7,
      projectedAt: NOW.toISOString(),
      kind: "upload",
      chatId: 3,
      name: ".env.local",
      path: ".env.local",
      digest: "a".repeat(40),
      oid: "a".repeat(40),
      size: 42,
      mimeType: "text/plain",
      uploadedAt: "2026-12-24T00:00:00.000Z",
      uploader: OWNER,
      classification: "credential-match",
      disposition: "flagged",
      disposedAt: "2026-12-24T00:00:01.000Z",
      disposedBy: OWNER,
      secretMatch: { patternClass: "dotenv-secret-assignment" },
      location: "d1:record",
      producer: { kind: "user", id: "owner@example.com", name: "Owner" },
    });
  });

  it("maps an agent artifact, its producer, publication and sanitized clone source", () => {
    const values = dispositionLedgerValues("workspace-2", artifact, 9, NOW);
    const db = asDbRow(values);
    expect(db).toMatchObject({
      id: "artifact:22222222-2222-4222-8222-222222222222",
      workspace_id: "workspace-2",
      seq: 9,
      kind: "artifact",
      path: "Repo.tar.gz",
      mime: "application/gzip",
      classification: "archive",
      disposition: "quarantined",
      producer_kind: "agent",
      producer_id: "model-x",
      producer_name: "Model X",
      published_at: "2026-12-24T05:00:00.000Z",
      source_kind: "clone",
      source_host: "github.com",
      source_url: "https://github.com/Owner/Repo",
      source_ref: "c".repeat(40),
      chat_id: 4,
    });
    const record = dispositionLedgerRecord(db);
    expect(record).toMatchObject({
      id: artifact.id,
      workspaceId: "workspace-2",
      seq: 9,
      kind: "artifact",
      producer: artifact.producer,
      publishedAt: artifact.publishedAt,
      source: artifact.source,
      disposition: "quarantined",
      secretMatch: { patternClass: "private-key" },
    });
    expect(record.uploader).toEqual(OWNER);
  });

  it("keeps flagged and quarantined as distinct dispositions across every state", () => {
    for (const disposition of ["pending", "kept", "flagged", "quarantined", "deleted"] as const) {
      const db = asDbRow(dispositionLedgerValues(
        "workspace-3", upload({ disposition, secretMatch: undefined }), 1, NOW));
      expect(db.seq).toBe(1);
      expect(db.disposition).toBe(disposition);
      expect(dispositionLedgerRecord(db).disposition).toBe(disposition);
    }
  });
});
