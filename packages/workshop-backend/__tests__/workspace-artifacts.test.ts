// The workspace artifact ledger in the real Overseer: a producer publishes an artifact (or clones
// a GitHub/Artifacts URL with a credential reference), a chat message names it by
// workspace://artifact/<id>, and a consumer resolves it by id — never by a URL or a token.

import { describe, expect, it } from "vitest";
import { env, RpcStub as NativeRpcStub } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import type { AiChatAuthorInfo, Overseer, WorkspaceArtifact } from "@gadgets/workshop-shared/api";
import type { OverseerDurableObject } from "../src/overseer.js";

declare module "cloudflare:workers" {
  interface ProvidedEnv {
    TEST_OVERSEER: DurableObjectNamespace<OverseerDurableObject>;
  }
}

const OWNER_USER_ID = "owner-user-do";
const OWNER: AiChatAuthorInfo = { type: "user", id: "owner@example.com", name: "Owner" };
const text = (value: string) => new TextEncoder().encode(value);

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

const artifactRows = (impl: Impl): WorkspaceArtifact[] =>
  [...impl.storage.workspaceArtifacts.list()];

function fakeGithubTarball(body: Uint8Array): {
  fetch: (url: string, init?: { headers?: Record<string, string> }) => Promise<Response>;
  seen: { url: string; authorization?: string }[];
} {
  const seen: { url: string; authorization?: string }[] = [];
  return {
    seen,
    fetch: async (url, init) => {
      seen.push({ url, ...(init?.headers?.authorization !== undefined
        ? { authorization: init.headers.authorization } : {}) });
      return new Response(body, { status: 200 });
    },
  };
}

describe("the artifact shared object", () => {
  it("publishes an artifact with id + digest + producer, and the consumer resolves it by id", () =>
    withWorkspace(async ({ client }) => {
      const content = text("hello artifact\n");
      const published = await client.publishArtifact({
        path: "notes.md", mimeType: "text/markdown", content,
      });
      expect(published.reference).toBe(`workspace://artifact/${published.artifact.id.slice("artifact:".length)}`);
      expect(published.artifact).toMatchObject({
        kind: "artifact", path: "notes.md", size: content.byteLength, mimeType: "text/markdown",
        producer: { kind: "user", id: OWNER.id, name: OWNER.name },
        uploader: OWNER, classification: "document", disposition: "kept", location: "d1:record",
      });
      expect(published.artifact.digest).toMatch(/^[0-9a-f]{40}$/);
      expect(published.artifact.kind).toBe("artifact");

      const resolved = await client.resolveArtifact(published.reference);
      expect(resolved).toMatchObject({ id: published.artifact.id, digest: published.artifact.digest });
      expect(await client.resolveArtifact(published.artifact.id)).toMatchObject({ id: published.artifact.id });
      const read = await client.readArtifact(published.reference);
      expect(read?.content).toEqual(content);
      expect(read?.artifact.digest).toBe(published.artifact.digest);

      const listed = await client.listWorkspaceArtifacts();
      expect(listed.map(row => row.id)).toContain(published.artifact.id);
      const metadata = await client.getMetadata();
      expect(metadata.artifacts).toEqual({
        pending: 0, kept: 1, flagged: 0, quarantined: 0, deleted: 0, total: 1,
      });
      expect(metadata.uploads).toEqual({
        pending: 0, kept: 0, flagged: 0, quarantined: 0, deleted: 0, total: 0,
      });
    }));

  it("flags a published secrets match without the value and without deleting it", () =>
    withWorkspace(async ({ impl, client }) => {
      const secret = "correct-horse-battery-staple";
      const content = text(`DATABASE_PASSWORD=${secret}\n`);
      const published = await client.publishArtifact({
        path: ".env.local", mimeType: "text/plain", content,
      });
      expect(published.artifact).toMatchObject({
        classification: "credential-match", disposition: "flagged",
        secretMatch: { patternClass: "dotenv-secret-assignment" },
      });
      expect(JSON.stringify(published)).not.toContain(secret);
      expect(JSON.stringify(await client.listWorkspaceArtifacts())).not.toContain(secret);
      // Kept, readable, never deleted.
      expect((await client.readArtifact(published.reference))?.content).toEqual(content);
      expect(impl.gitCache.readBlob(published.artifact.digest)).toEqual(content);
    }));

  it("refuses a chat message whose artifact reference does not resolve", () =>
    withWorkspace(async ({ impl, client }) => {
      await expect(client.newChat("please use workspace://artifact/does-not-exist", null, "auto"))
        .rejects.toThrow(/does not exist/);
      expect([...impl.storage.chatMeta.list()]).toHaveLength(0);
    }));

  it("accepts a message naming a published artifact and keeps the reference in the chat", () =>
    withWorkspace(async ({ client }) => {
      const published = await client.publishArtifact({
        path: "report.txt", mimeType: "text/plain", content: text("quarterly\n"),
      });
      const chatId = await client.newChat(`Read ${published.reference}`, null, "auto");
      const page = await client.getChatHistory(chatId);
      const message = page.messages.find(candidate => candidate.type === "message");
      expect(message?.type).toBe("message");
      if (message?.type === "message") {
        expect(message.message).toBe(`Read ${published.reference}`);
      }
    }));
});

describe("the clone-URL floor", () => {
  it("clones a GitHub URL with a credential reference and returns id + digest", () =>
    withWorkspace(async ({ impl, client }) => {
      const tarball = text("fake-tar-gz-bytes");
      const fake = fakeGithubTarball(tarball);
      impl.cloneFetch = fake.fetch;
      const published = await client.cloneArtifactFromUrl({
        url: "https://github.com/Owner/Repo", credentialRef: "github-token",
      });
      expect(published.artifact).toMatchObject({
        kind: "artifact", path: "Repo.tar.gz", mimeType: "application/gzip",
        classification: "archive", disposition: "kept",
        source: { kind: "clone", host: "github.com", url: "https://github.com/Owner/Repo" },
      });
      expect(published.artifact.digest).toMatch(/^[0-9a-f]{40}$/);
      expect((await client.readArtifact(published.reference))?.content).toEqual(tarball);
      expect(fake.seen).toHaveLength(1);
      expect(fake.seen[0].url).toBe("https://api.github.com/repos/Owner/Repo/tarball");
      expect(fake.seen[0].url).not.toContain("github-token");
      expect(fake.seen[0].authorization).toBeUndefined();
    }));

  it("refuses a URL carrying a token and stores no row, no chat and no token", () =>
    withWorkspace(async ({ impl, client }) => {
      const token = "ghp_aTokenValueThatMustNeverBeStored";
      impl.cloneFetch = async () => { throw new Error("fetch must not be called"); };
      let caught: unknown;
      try {
        await client.newChat(
          `clone https://x-access-token:${token}@github.com/Owner/Repo.git`, null, "auto");
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(Error);
      expect((caught as Error).message).not.toContain(token);
      expect([...impl.storage.chatMeta.list()]).toHaveLength(0);
      expect(artifactRows(impl)).toHaveLength(0);
      for (const row of impl.storage.workspaceArtifacts.list()) {
        expect(JSON.stringify(row)).not.toContain(token);
      }
    }));

  it("recognizes a GitHub URL in a chat message and rewrites it to the artifact reference", () =>
    withWorkspace(async ({ impl, client }) => {
      const fake = fakeGithubTarball(text("repo-archive"));
      impl.cloneFetch = fake.fetch;
      const chatId = await client.newChat(
        "please use https://github.com/Owner/Repo for this", null, "auto");
      const rows = artifactRows(impl);
      expect(rows).toHaveLength(1);
      expect(rows[0].source).toMatchObject({
        kind: "clone", host: "github.com", url: "https://github.com/Owner/Repo",
      });
      const reference = `workspace://artifact/${rows[0].id.slice("artifact:".length)}`;
      const page = await client.getChatHistory(chatId);
      const message = page.messages.find(candidate => candidate.type === "message");
      expect(message?.type).toBe("message");
      if (message?.type === "message") {
        expect(message.message).toBe(`please use ${reference} for this`);
        expect(message.message).not.toContain("github.com");
      }
      expect(await client.resolveArtifact(reference)).toMatchObject({ id: rows[0].id });
    }));

  it("refuses an Artifacts clone with no credential configured", () =>
    withWorkspace(async ({ client }) => {
      await expect(client.cloneArtifactFromUrl({
        url: "https://acct.artifacts.cloudflare.net/git/default/repo.git",
        credentialRef: "artifacts-token",
      })).rejects.toThrow(/credential/i);
    }));
});
