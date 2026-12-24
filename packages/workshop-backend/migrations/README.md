# D1 migrations (disposition ledger projection)

- `0001_disposition_ledger.sql` creates the D1 projection of the workspace disposition ledger at
  the Workshop Worker's `DISPOSITION_DB` binding (`gadgets-disposition-ledger`): the
  `disposition_ledger` table, its indexes, the `disposition_ledger_counts` view (per-workspace
  counts and `invariant_holds`) and the `disposition_ledger_security_events` view.
- `0002_disposition_ledger_reconciliation.sql` adds `disposition_ledger.seq`, the append-only
  `disposition_event` table (with BEFORE UPDATE and BEFORE DELETE triggers that ABORT), and the
  `disposition_ledger_watermarks` view (`MAX(seq)` per workspace).

## System of record

The Overseer Durable Object's `uploadDispositions` and `workspaceArtifacts` storage collections
are the source of truth. D1 is a read model, written from the Overseer's durable outbox on ingest,
commit, delete and publish, and backfilled once from the DO rows by the DO storage migration
15 -> 16 (`migrateDispositionLedgerBackfill()` in
`src/storage-schema/overseer-migrations.ts`). If they disagree, the DO wins.

## Sequence and reconciliation (no head row)

Every ledger write gets a monotonic per-workspace sequence from DO storage
(`dispositionProjectionSeq`, persisted so a DO reset/recreation continues the sequence) and an
outbox row in the same DO storage transaction as the ledger row. The projector upserts the D1 row
with `INSERT ... ON CONFLICT(id) DO UPDATE SET <explicit columns>` (never `INSERT OR REPLACE`) and
appends the `disposition_event` in one D1 batch, then removes the outbox entry. A failed write
stays in the durable outbox (later transitions wait behind it) and is retried forever.

D1 keeps **no separate head row**: the D1 high-water mark is derived from the rows,
`SELECT COALESCE(MAX(seq), 0) FROM disposition_ledger WHERE workspace_id = ?`. The read API and
the scheduled check compare the DO's current sequence (`do_max_seq`, from the DO singleton) with
that `d1_max_seq`: `do_max_seq - d1_max_seq > 0` means a projected transition is missing, even
while `disposition_ledger_counts.invariant_holds` still reads 1; `< 0` means D1 is ahead of the
DO sequence (the DO counter was lost — must not happen).

The check is **scheduled**, not only on suspicion: each Overseer's alarm runs
`reconcileDispositionLedger()` every 15 minutes (its constructor also resumes any pending outbox
drain immediately), retries the durable outbox, and logs `disposition.reconciliation.failed` when
`do_max_seq - d1_max_seq > 0` (or `disposition.reconciliation.ahead` when negative). The Worker has
no cron trigger; the alarm is the repo's existing scheduled path.
`AdminApi.listDispositionLedgerReconciliation()` exposes the same check across directory
workspaces for audit/NOC pages.

`disposition_event` is evidence: the first event for a row has `from_disposition IS NULL`
(creation); every later transition names the previous disposition. UPDATE/DELETE triggers ABORT,
so history is immutable.

## Applying

From `packages/workshop-backend`:

- `wrangler d1 migrations apply DISPOSITION_DB --local` for local development.
- `wrangler d1 migrations apply DISPOSITION_DB --remote` for a deployment.

Apply both migrations before deploying the code that projects rows; the DO migration backfill
does not create the schema. The test setup applies both committed SQL files with a parser that
understands comments, quoted text and trigger bodies (`__tests__/sql-split.ts`).

## Deploy fail-closed (owner roles and milestone)

- Roles: **rt/owner** for the decision; the **release-pipeline seat** for the implementation.
- Milestone: **the first customer release** (the existing gate), before T-705 acceptance.
- The release step refuses a deployable config carrying the local-dev zero-UUID `database_id` or
  an unsubstituted `$` placeholder (`assertDeployableConfig` in `scripts/release/manifest-lib.ts`,
  called by `scripts/release/build-release.ts`). D1 would otherwise fail only at query time.
- The deploy-side manifest renderer (outside cloudflare-os) must recognize the manifest's
  `{ type: "d1_database", name: "DISPOSITION_DB", database_name: "$D1_DISPOSITION_DB_NAME" }`
  binding and the `$D1_<BINDING>_NAME` placeholder, and must ERROR on an unknown binding type or
  placeholder — never skip one. A skipped binding is absent at runtime and the projection fails
  from day one.
