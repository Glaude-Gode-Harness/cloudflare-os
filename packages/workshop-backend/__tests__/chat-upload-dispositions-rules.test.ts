// The upload disclosure's pure rules: classification, secrets pattern classes (never the value),
// and the counts + invariant. No Worker runtime is needed for these.

import { describe, expect, it } from "vitest";
import type { ChatUploadDisposition } from "@gadgets/workshop-shared/api";
import {
  classifyUpload,
  countUploadDispositions,
  scanUploadText,
  uploadDispositionSummary,
  UploadSecretScanner,
} from "../src/chat-upload-dispositions";

const row = (id: string, disposition: ChatUploadDisposition["disposition"]): ChatUploadDisposition => ({
  id: `upload:${id}`,
  path: `${id}.txt`,
  digest: "a".repeat(40),
  size: 1,
  mimeType: "text/plain",
  uploadedAt: "2026-12-24T00:00:00.000Z",
  uploader: { type: "user", id: "owner@example.com", name: "Owner" },
  classification: "document",
  disposition,
  location: "d1:record",
});

describe("upload classification", () => {
  it.each([
    ["report.pdf", "application/pdf", "document"],
    ["notes.txt", "text/plain", "document"],
    ["photo.png", "image/png", "image"],
    ["archive.zip", "application/zip", "archive"],
    [".env.local", "application/octet-stream", "config"],
    ["settings.toml", "application/toml", "config"],
    ["data.bin", "application/octet-stream", "unknown"],
  ] as const)("classifies %s (%s) as %s", (name, mimeType, expected) => {
    expect(classifyUpload({ name, mimeType })).toBe(expected);
  });

  it("a secrets match outranks the type classification", () => {
    expect(classifyUpload({ name: "notes.txt", mimeType: "text/plain" }, "aws-access-key-id"))
      .toBe("credential-match");
  });
});

describe("secrets patterns", () => {
  it.each([
    ["aws-access-key-id", `key ${"AKIA"}${"ABCDEFGHIJKLMNOP"}`],
    ["github-token", `${"ghp"}${"_"}${"a".repeat(36)}`],
    ["openai-anthropic-key", `sk-proj-${"b".repeat(24)}`],
    ["stripe-key", `${"sk"}${"_live_"}${"c".repeat(20)}`],
    ["google-api-key", `AIza${"D".repeat(35)}`],
    ["slack-token", `xoxb-${"1234567890"}-abcdefghijkl`],
    ["private-key", "-----BEGIN RSA PRIVATE KEY-----"],
    ["dotenv-secret-assignment", "API_KEY=abcdefgh12345678"],
  ] as const)("recognizes a %s pattern by its class, never its value", (patternClass, content) => {
    const matched = scanUploadText(content);
    expect(matched).toBe(patternClass);
    expect(String(matched)).not.toContain("ABCDEFGHIJKLMNOP");
  });

  it("finds a pattern split across stream chunks", () => {
    const scanner = new UploadSecretScanner();
    scanner.write("prefix sk-proj-");
    scanner.write("b".repeat(24));
    expect(scanner.patternClass).toBe("openai-anthropic-key");
  });

  it("finds nothing in ordinary text", () => {
    expect(scanUploadText("The quarterly report is in the folder.\n")).toBeUndefined();
  });
});

describe("upload disposition counts", () => {
  it("counts every disposition and asserts the invariant", () => {
    const counts = countUploadDispositions([
      row("1", "pending"), row("2", "kept"), row("3", "kept"),
      row("4", "flagged"), row("5", "quarantined"), row("6", "deleted"),
    ]);
    expect(counts).toEqual({
      pending: 1, kept: 2, flagged: 1, quarantined: 1, deleted: 1, total: 6,
    });
    expect(counts.kept + counts.flagged + counts.quarantined + counts.deleted + counts.pending)
      .toBe(counts.total);
  });

  it("keeps flagged and quarantined as separate counts", () => {
    const counts = countUploadDispositions([row("1", "flagged"), row("2", "quarantined")]);
    expect(counts.flagged).toBe(1);
    expect(counts.quarantined).toBe(1);
    expect(counts.total).toBe(2);
  });

  it("refuses an unknown disposition rather than undercounting it", () => {
    const unknown = { ...row("1", "kept"), disposition: "vanished" } as unknown as ChatUploadDisposition;
    expect(() => countUploadDispositions([unknown])).toThrow(/unknown disposition/i);
  });

  it("summarizes flagged always and quarantined only when present", () => {
    expect(uploadDispositionSummary({
      pending: 0, kept: 3, flagged: 1, quarantined: 0, deleted: 0, total: 4,
    })).toBe("3 files kept, 1 flagged, 0 deleted");
    expect(uploadDispositionSummary({
      pending: 0, kept: 3, flagged: 1, quarantined: 2, deleted: 0, total: 6,
    })).toBe("3 files kept, 1 flagged, 2 quarantined, 0 deleted");
  });
});
