// The ambient-capsule reconcile an open() starts, and the readiness the chat waits on after turning
// a tool on (AddConnection awaits `listSlashCommands()` after reopening the workspace): a first
// open waits for the reconcile before it returns; a later open returns while it runs in the
// background, and `listSlashCommands()` answers only once it has settled. Runs against the real
// OverseerDurableObject.
//
// Gatekeeper facets and the user's Durable Object are fakes: the reconcile itself is replaced by a
// promise the test controls, since what is pinned here is when open() and listSlashCommands() wait
// for it, not what a gatekeeper's catalog holds.

import { describe, expect, it } from "vitest";
import { env, RpcStub as NativeRpcStub } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import type { AiChatAuthorInfo, Overseer } from "@gadgets/workshop-shared/api";
import type { OverseerDurableObject } from "../src/overseer.js";
// Load the whole backend (the pool's `main`) up front, so its slow load does not count against the
// first test's timeout.
import "./test-worker.js";

declare module "cloudflare:workers" {
  interface ProvidedEnv {
    TEST_OVERSEER: DurableObjectNamespace<OverseerDurableObject>;
  }
}

const OWNER_USER_ID = "owner-user-do";
const OWNER: AiChatAuthorInfo = { type: "user", id: "owner@example.test", name: "Owner" };

// Flush pending microtasks so a promise waiting on the reconcile is observably not settled.
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

type Controls = {
  /** How many times open() started the reconcile. */
  reconciles: () => number;
  /** Lets the reconcile that open() started finish. */
  finish: () => void;
  /** Opens the workspace as the owner, as AuthenticatedApi.openWorkspace() does. */
  open: () => Promise<Overseer>;
};

// A workspace whose ambient reconcile is held open until `controls.finish()`. `existing` says the
// workspace has been opened before (it knows its owner), which is the path AddConnection takes when
// it reopens the workspace to reconcile a tool just turned on.
async function withReconcileWorkspace(
    existing: boolean,
    fn: (impl: any, controls: Controls) => Promise<void>): Promise<void> {
  let stub = env.TEST_OVERSEER.getByName(`ambient-reconcile-${crypto.randomUUID()}`);
  await runInDurableObject(stub, async (instance: OverseerDurableObject) => {
    let impl = (instance as unknown as { impl: any }).impl;
    if (existing) impl.ownerId = OWNER_USER_ID;
    impl.users = {
      idFromString: (id: string) => id,
      get: (id: string) => ({
        id,
        whoami: async () => OWNER,
        getWorkspace: async (workspaceId: string) => ({ id: workspaceId }),
        // open()'s seedOwnerListing queues a listing push, which the fake user takes as a no-op.
        syncWorkspaceListing: async () => {},
      }),
    };
    impl.wrapUserDo = (user: unknown) => user;
    impl.syncDirectory = () => {};
    impl.markListingDirty = () => {};
    impl.authorizeCollaborator = async () => ({ role: "build" });
    // A real restart would abort the test's Durable Object.
    impl.scheduleAccessRestart = async () => {};
    let reconciles = 0;
    let finish: (() => void) | undefined;
    impl.ensureAmbientCapsules = () => {
      reconciles += 1;
      return new Promise<void>((resolve) => { finish = resolve; });
    };
    await fn(impl, {
      reconciles: () => reconciles,
      finish: () => {
        if (finish === undefined) throw new Error("open() did not start the ambient reconcile");
        finish();
      },
      open: () => instance.open(
          OWNER_USER_ID, OWNER.id, new NativeRpcStub<() => void>(() => {})),
    });
  });
}

describe("ambient capsule reconcile readiness", () => {
  it("lets a later open return before the reconcile settles, and has listSlashCommands() wait for it", async () => {
    await withReconcileWorkspace(true, async (impl, controls) => {
      let listed = false;
      impl.listSlashCommands = async () => {
        listed = true;
        return [];
      };

      let client: Overseer | undefined;
      let openSettled = false;
      const opening = controls.open().then((opened) => {
        openSettled = true;
        return opened;
      });
      await flush();
      // The later open returns while the reconcile it started is still running...
      expect(openSettled).toBe(true);
      expect(controls.reconciles()).toBe(1);
      client = await opening;

      // ...and listSlashCommands() is the readiness that waits for it, so commands are not read
      // (and a caller awaiting it is not told the workspace is ready) before the reconcile settles.
      let settled = false;
      const pending = client.listSlashCommands().then((commands) => {
        settled = true;
        return commands;
      });
      await flush();
      expect(settled).toBe(false);
      expect(listed).toBe(false);

      controls.finish();
      await expect(pending).resolves.toEqual([]);
      expect(settled).toBe(true);
      expect(listed).toBe(true);
    });
  });

  it("waits for the reconcile before a first open returns", async () => {
    await withReconcileWorkspace(false, async (impl, controls) => {
      impl.listSlashCommands = async () => [];

      let settled = false;
      const opening = controls.open().then((opened) => {
        settled = true;
        return opened;
      });
      await flush();
      // The first open blocks on the reconcile, so the agent's first turn sees the capsules.
      expect(controls.reconciles()).toBe(1);
      expect(settled).toBe(false);

      controls.finish();
      const client = await opening;
      expect(settled).toBe(true);
      expect(controls.reconciles()).toBe(1);
      // The readiness it carries is settled by the time the open returns.
      await expect(client.listSlashCommands()).resolves.toEqual([]);
    });
  });
});
