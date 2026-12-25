import {
  CAPNWEB_VALIDATE_BUILD, OBSERVABILITY, bindings, defineGadgetsWorker,
  type DurableObjectMigration, type WranglerExtras,
} from "@gadgets/scripts/worker-config";

export default defineGadgetsWorker({
  name: "gatekeeper-context",
  entrypoint: ".wrangler/validate/src/index.ts",
  compatibilityFlags: ["nodejs_compat", "allow_irrevocable_stub_storage"],

  env: {
    // Public-collections snapshot KV. The preview id in `wrangler` preserves existing dev data.
    CONTEXT_COLLECTIONS: bindings.kv(),
    // The ARTIFACTS binding is declared through the `wrangler` export because @cloudflare/config
    // has no field for it. It enables Git-backed collections where Artifacts is available; the
    // customer release manifest cuts the closed-beta binding and the gatekeeper degrades gracefully.
  },

  observability: OBSERVABILITY,
});

export const wrangler = {
  build: CAPNWEB_VALIDATE_BUILD,
  kvPreviewIds: { CONTEXT_COLLECTIONS: "gadgets-context-collections" },
  artifacts: [{ binding: "ARTIFACTS", namespace: "default" }],
} satisfies WranglerExtras;

/** DO classes are reached via ctx.exports; no durable_objects binding needed. */
export const migrations: DurableObjectMigration[] = [
  {
    tag: "v0",
    new_sqlite_classes: [
      "ContextCollectionDurableObject",
      "UserLibraryDurableObject",
      "LibraryRegistryDurableObject",
      "ContextGatekeeper",
    ],
  },
];
