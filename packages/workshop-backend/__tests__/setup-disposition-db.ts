// Applies the disposition-ledger D1 migration (the schema, its indexes and the two views) to the
// test Worker's DISPOSITION_DB before every suite. The real Worker's schema is applied by
// `wrangler d1 migrations apply`, never at runtime; tests use the same committed SQL file so the
// projection and its views are tested as they ship.

import { env } from "cloudflare:workers";
import DISPOSITION_LEDGER_SQL from "../migrations/0001_disposition_ledger.sql";

declare module "cloudflare:workers" {
  interface ProvidedEnv {
    DISPOSITION_DB: D1Database;
  }
}

// Apply each statement separately: D1's `exec` splits on newlines, while a migration statement
// (and its leading `--` comments) spans several lines. Strip line comments first: the schema
// comments contain `;` (e.g. `(ctx.id.toString()); it is an`), so splitting raw SQL tears a
// comment into a fragment the D1 parser rejects. The schema has no `;` inside literals.
const statements = DISPOSITION_LEDGER_SQL.replace(/--[^\n]*/g, "").split(";")
  .map(statement => statement.trim())
  .filter(statement => statement.split(/\r?\n/)
    .some(line => line.trim() !== "" && !line.trim().startsWith("--")));
for (const statement of statements) {
  await env.DISPOSITION_DB.prepare(statement).run();
}
