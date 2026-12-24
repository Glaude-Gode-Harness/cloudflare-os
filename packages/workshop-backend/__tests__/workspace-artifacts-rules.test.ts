// The workspace artifact ledger's pure rules: the reference, the clone-URL recognition (and its
// credential refusal), the artifact row, the deterministic tar writer and the GitHub / Artifacts
// clone floor with an injected fetch. No Worker runtime is needed for these.

import { describe, expect, it } from "vitest";
import type { AiChatAuthorInfo, ChatUploadDisposition } from "@gadgets/workshop-shared/api";
import {
  findWorkspaceArtifactReferences, parseWorkspaceArtifactReference, workspaceArtifactReference,
} from "@gadgets/workshop-shared/workspace-artifacts";
import {
  buildArtifactRecord, buildTarArchive, cloneRepository, cloneToArtifact, CloneUrlError,
  countWorkspaceArtifacts, findArtifactRow, parseCloneUrl, resolveCloneCredential,
  toWorkspaceArtifact,
} from "../src/workspace-artifacts";

const OWNER: AiChatAuthorInfo = { type: "user", id: "owner@example.com", name: "Owner" };
const AGENT: AiChatAuthorInfo = { type: "agent", id: "model-x", name: "Model X" };
const bytes = (value: string) => new TextEncoder().encode(value);

describe("workspace artifact references", () => {
  it("formats and parses workspace://artifact/<id>, and never treats a URL as a reference", () => {
    expect(workspaceArtifactReference("abc-123")).toBe("workspace://artifact/abc-123");
    expect(parseWorkspaceArtifactReference("  workspace://artifact/abc-123  ")).toBe("abc-123");
    expect(parseWorkspaceArtifactReference("https://github.com/o/r")).toBeUndefined();
    expect(parseWorkspaceArtifactReference("workspace://artifact/")).toBeUndefined();
    expect(parseWorkspaceArtifactReference("workspace://artifact/abc 123")).toBeUndefined();
  });

  it("finds every distinct reference in a message in order", () => {
    const text = "use workspace://artifact/a1 and workspace://artifact/b2; then a1 again " +
      "workspace://artifact/a1";
    expect(findWorkspaceArtifactReferences(text)).toEqual(["a1", "b2"]);
  });
});

describe("clone URL recognition", () => {
  it("recognizes GitHub https, .git and git@ forms as sanitized https targets", () => {
    expect(parseCloneUrl("https://github.com/Owner/Repo")).toMatchObject({
      kind: "github", host: "github.com", owner: "Owner", repo: "Repo",
      url: "https://github.com/Owner/Repo",
    });
    expect(parseCloneUrl("https://github.com/Owner/Repo.git?tab=readme")).toMatchObject({
      kind: "github", owner: "Owner", repo: "Repo", url: "https://github.com/Owner/Repo",
    });
    expect(parseCloneUrl("git@github.com:Owner/Repo.git")).toMatchObject({
      kind: "github", owner: "Owner", repo: "Repo", url: "https://github.com/Owner/Repo",
    });
  });

  it("recognizes a Cloudflare Artifacts git URL on an account host", () => {
    expect(parseCloneUrl("https://acct.artifacts.cloudflare.net/git/default/repo.git")).toMatchObject({
      kind: "artifacts", host: "acct.artifacts.cloudflare.net", namespace: "default", repo: "repo",
      url: "https://acct.artifacts.cloudflare.net/git/default/repo.git",
    });
  });

  it("refuses a URL carrying credentials without echoing the token", () => {
    const token = "ghp_thisisthetokenvalueandmustnotappear";
    let caught: unknown;
    try {
      parseCloneUrl(`https://x-access-token:${token}@github.com/Owner/Repo.git`);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(CloneUrlError);
    expect((caught as CloneUrlError).code).toBe("credentials_in_url");
    expect((caught as CloneUrlError).message).not.toContain(token);
    expect((caught as CloneUrlError).message).not.toContain("github.com/Owner");
  });

  it("rejects unsupported hosts as unsupported_clone_host, not as a clone target", () => {
    expect(() => parseCloneUrl("https://example.com/o/r")).toThrowError(
      expect.objectContaining({ code: "unsupported_clone_host" }),
    );
    expect(() => parseCloneUrl("http://github.com/o/r")).toThrowError(
      expect.objectContaining({ code: "unsupported_clone_host" }),
    );
  });
});

describe("clone credentials are references, never URL tokens", () => {
  it("resolves only allowlisted references from env", () => {
    expect(resolveCloneCredential(undefined, "github", {})).toEqual({ ref: "github-token" });
    expect(resolveCloneCredential("github-token", "github", { CLONE_GITHUB_TOKEN: "secret" }))
      .toEqual({ ref: "github-token", token: "secret" });
    expect(() => resolveCloneCredential("github-token", "artifacts", {})).toThrowError(
      expect.objectContaining({ code: "unknown_credential_ref" }),
    );
    expect(() => resolveCloneCredential("raw-token-value", "github", {})).toThrowError(
      expect.objectContaining({ code: "unknown_credential_ref" }),
    );
  });

  it("sends the GitHub token only in an Authorization header, never the URL", async () => {
    const seen: { url: string; auth: string | undefined }[] = [];
    const clone = await cloneRepository(
      parseCloneUrl("https://github.com/Owner/Repo"),
      {
        token: "secret-token-value",
        fetch: async (url, init) => {
          seen.push({ url, auth: init?.headers?.authorization });
          return new Response(bytes("tarball"), { status: 200 });
        },
      },
    );
    expect(seen).toEqual([{
      url: "https://api.github.com/repos/Owner/Repo/tarball",
      auth: "Bearer secret-token-value",
    }]);
    expect(seen[0].url).not.toContain("secret-token-value");
    expect(clone).toMatchObject({
      mimeType: "application/gzip", path: "Repo.tar.gz",
      source: { kind: "clone", host: "github.com", url: "https://github.com/Owner/Repo" },
    });
    expect(new TextDecoder().decode(clone.bytes)).toBe("tarball");
  });

  it("refuses an Artifacts clone with no credential configured", async () => {
    await expect(cloneRepository(
      parseCloneUrl("https://acct.artifacts.cloudflare.net/git/default/repo.git"),
      { fetch: async () => new Response("unused") },
    )).rejects.toMatchObject({ code: "credential_unavailable" });
  });

  it("clones a Cloudflare Artifacts repo through the content API into a tar", async () => {
    const calls: string[] = [];
    const fetch = async (url: string) => {
      calls.push(url);
      if (url.includes("/refs")) {
        return new Response(JSON.stringify({
          result: { head: { target: "refs/heads/main", hash: "a".repeat(40) },
            refs: [{ name: "refs/heads/main", short_name: "main", kind: "branch", hash: "a".repeat(40) }] },
        }), { status: 200 });
      }
      if (url.includes("/tree")) {
        return new Response(JSON.stringify({
          result: { tree_hash: "t", truncated: false, entries: [
            { name: "README.md", path: "README.md", mode: "100644", hash: "b".repeat(40),
              type: "blob", size: 5 },
          ] },
        }), { status: 200 });
      }
      if (url.includes("/file")) return new Response("hello", { status: 200 });
      throw new Error(`unexpected ${url}`);
    };
    const clone = await cloneRepository(
      parseCloneUrl("https://acct.artifacts.cloudflare.net/git/default/repo.git"),
      { token: "repo-token", fetch },
    );
    expect(clone.mimeType).toBe("application/x-tar");
    expect(clone.path).toBe("repo.tar");
    expect(clone.source).toMatchObject({
      kind: "clone", host: "acct.artifacts.cloudflare.net",
      url: "https://acct.artifacts.cloudflare.net/git/default/repo.git", ref: "a".repeat(40),
    });
    // The token never appears in a URL.
    expect(calls.every(url => !url.includes("repo-token"))).toBe(true);
    // The tar holds README.md and its bytes.
    const archive = new TextDecoder("latin1").decode(clone.bytes);
    expect(archive).toContain("README.md");
    expect(archive).toContain("hello");
  });
});

describe("the artifact row", () => {
  it("records the producer, digest, classification and kept disposition", () => {
    const row = buildArtifactRecord({
      artifactId: "art-1", path: "notes.md", mimeType: "text/markdown",
      oid: "c".repeat(40), size: 10, producer: { kind: "agent", id: "model-x", name: "Model X" },
      author: AGENT, now: new Date("2026-12-24T00:00:00.000Z"),
    });
    expect(row).toMatchObject({
      id: "artifact:art-1", kind: "artifact", path: "notes.md",
      digest: "c".repeat(40), oid: "c".repeat(40), size: 10,
      producer: { kind: "agent", id: "model-x", name: "Model X" },
      uploader: AGENT, classification: "document", disposition: "kept", location: "d1:record",
      uploadedAt: "2026-12-24T00:00:00.000Z", publishedAt: "2026-12-24T00:00:00.000Z",
    });
  });

  it("flags a secrets match with the pattern class, never the value", () => {
    const row = buildArtifactRecord({
      artifactId: "art-2", path: ".env.local", mimeType: "text/plain",
      oid: "d".repeat(40), size: 10, producer: { kind: "user", id: "owner@example.com" },
      author: OWNER, secretPatternClass: "dotenv-secret-assignment",
    });
    expect(row).toMatchObject({
      classification: "credential-match", disposition: "flagged",
      secretMatch: { patternClass: "dotenv-secret-assignment" },
    });
    expect(row.disposedBy).toEqual(OWNER);
  });
});

describe("the unified lookup and counts", () => {
  const upload: ChatUploadDisposition = {
    id: "upload:u1", path: "u1.txt", digest: "e".repeat(40), size: 1, mimeType: "text/plain",
    uploadedAt: "2026-12-24T00:00:00.000Z", uploader: OWNER,
    classification: "document", disposition: "kept", location: "d1:record",
  };
  const artifact = buildArtifactRecord({
    artifactId: "a1", path: "a1.txt", mimeType: "text/plain", oid: "f".repeat(40), size: 2,
    producer: { kind: "agent", id: "model-x" }, author: AGENT,
  });

  it("resolves by reference, bare id and row key, and prefers an artifact of the same id", () => {
    expect(findArtifactRow([upload, artifact], "workspace://artifact/u1")).toBe(upload);
    expect(findArtifactRow([upload, artifact], "u1")).toBe(upload);
    expect(findArtifactRow([upload, artifact], "upload:u1")).toBe(upload);
    expect(findArtifactRow([upload, artifact], "workspace://artifact/a1")).toBe(artifact);
    expect(findArtifactRow([upload, artifact], "not-there")).toBeUndefined();
  });

  it("normalizes upload rows to the unified artifact shape", () => {
    expect(toWorkspaceArtifact(upload)).toMatchObject({
      kind: "upload", producer: { kind: "user", id: "owner@example.com", name: "Owner" },
      publishedAt: "2026-12-24T00:00:00.000Z",
    });
  });

  it("counts the unified ledger with the disposition invariant", () => {
    expect(countWorkspaceArtifacts([upload, artifact])).toEqual({
      pending: 0, kept: 2, flagged: 0, quarantined: 0, deleted: 0, total: 2,
    });
  });
});

describe("the deterministic tar writer", () => {
  it("writes a tar with sorted entries and supports long paths", () => {
    const one = buildTarArchive([
      { path: "b.txt", content: bytes("bb") },
      { path: `dir/${"x".repeat(120)}.txt`, content: bytes("long") },
    ]);
    const two = buildTarArchive([
      { path: `dir/${"x".repeat(120)}.txt`, content: bytes("long") },
      { path: "b.txt", content: bytes("bb") },
    ]);
    expect(one).toEqual(two);
    const text = new TextDecoder("latin1").decode(one);
    expect(text).toContain("././@LongLink");
    expect(text).toContain("b.txt");
    expect(text).toContain("long");
    // 512-byte blocks, two zero blocks at the end.
    expect(one.byteLength % 512).toBe(0);
    expect(new Set(one.slice(-1024))).toEqual(new Set([0]));
  });

  it("refuses an unsafe path", () => {
    expect(() => buildTarArchive([{ path: "../escape", content: bytes("x") }]))
      .toThrowError(expect.objectContaining({ code: "clone_failed" }));
  });
});

describe("cloneToArtifact", () => {
  it("refuses a credential-bearing URL before any fetch", async () => {
    let called = false;
    await expect(cloneToArtifact(
      { url: "https://x-access-token:ghp_secret@github.com/Owner/Repo.git" },
      { kind: "user", id: "owner@example.com" }, OWNER, {}, async () => {
        called = true;
        return new Response("unused");
      },
    )).rejects.toMatchObject({ code: "credentials_in_url" });
    expect(called).toBe(false);
  });
});
