# D1 migrations (disposition ledger projection)

`0001_disposition_ledger.sql` creates the D1 projection of the workspace disposition ledger at the
Workshop Worker's `DISPOSITION_DB` binding (`gadgets-disposition-ledger`).

- **System of record:** the Overseer Durable Object's `uploadDispositions` and `workspaceArtifacts`
  storage collections. The D1 table `disposition_ledger` is a read model written by the Overseer on
  ingest, commit, delete and publish, and backfilled once from the DO rows by the Durable Object
  storage migration 15 -> 16 (`migrateDispositionLedgerBackfill()` in
  `src/storage-schema/overseer-migrations.ts`). If they disagree, the DO wins.
- **Read surfaces:** the `disposition_ledger` table, the `disposition_ledger_counts` view (per
  workspace counts plus `invariant_holds` for `kept + flagged + quarantined + deleted + pending ==
  total`), the `disposition_ledger_security_events` view (flagged/quarantined rows with pattern
  class and location, never a matched value), and `AdminApi.listDispositionLedger()` (read-only).
- **Apply:** `wrangler d1 migrations apply DISPOSITION_DB --local` for local development and
  `wrangler d1 migrations apply DISPOSITION_DB --remote` for a deployment (from
  `packages/workshop-backend`). The DO migration backfill does not create the schema; apply this
  migration before deploying the code that projects rows.
- **No delete path:** a row is marked `deleted` when its chat is deleted; the ledger never deletes
  a row.
