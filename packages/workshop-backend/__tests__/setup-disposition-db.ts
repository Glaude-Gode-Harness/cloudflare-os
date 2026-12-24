// Applies the disposition-ledger D1 migrations (the schema, its indexes, views, the event table
// and its immutability triggers) to the test Worker's DISPOSITION_DB before every suite. The real
// Worker's schema is applied by `wrangler d1 migrations apply`, never at runtime; tests use the
// same committed SQL files, split by a parser that understands comments, string literals and
// trigger bodies (see sql-split.ts).

import { env } from "cloudflare:workers";
import DISPOSITION_LEDGER_SQL from "../migrations/0001_disposition_ledger.sql";
import DISPOSITION_LEDGER_RECONCILIATION_SQL from
  "../migrations/0002_disposition_ledger_reconciliation.sql";
import { splitSqlStatements } from "./sql-split";

declare module "cloudflare:workers" {
  interface ProvidedEnv {
    DISPOSITION_DB: D1Database;
  }
}

for (const migration of [DISPOSITION_LEDGER_SQL, DISPOSITION_LEDGER_RECONCILIATION_SQL]) {
  for (const statement of splitSqlStatements(migration)) {
    await env.DISPOSITION_DB.prepare(statement).run();
  }
}
