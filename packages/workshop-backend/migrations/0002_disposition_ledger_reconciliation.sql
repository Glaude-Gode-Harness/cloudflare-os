-- T-705 owner review (2026-12-24), part 2: the ledger stops being a snapshot and becomes a record,
-- and the projection carries the sequence that makes completeness checkable.
--
-- SYSTEM OF RECORD: still the Overseer Durable Object's `uploadDispositions` and
-- `workspaceArtifacts` collections. D1 is the read projection. The Overseer stores a monotonic
-- per-workspace sequence in DO storage (survives DO resets) and stamps the projected row's `seq`
-- with the transition's sequence. There is deliberately NO separate head row: the D1 high-water
-- mark is derived from the rows themselves, `SELECT COALESCE(MAX(seq), 0) FROM disposition_ledger
-- WHERE workspace_id = ?`. A separate head row would be a second write that could be lost.
--
-- Reconciliation: the Overseer's alarm and AdminApi.listDispositionLedgerReconciliation() read the
-- DO's current sequence (`do_max_seq`) and D1's MAX(seq) (`d1_max_seq`); `do_max_seq - d1_max_seq`
-- > 0 means a projected transition is missing (lost row), while `disposition_ledger_counts`
-- invariant_holds can still be 1. A row stays in the DO's durable outbox until its D1 write
-- succeeds, so the alarm retries the flush before reporting.

ALTER TABLE disposition_ledger ADD COLUMN seq INTEGER NOT NULL DEFAULT 0;

-- The append-only transition history. The first event for a row is `from_disposition IS NULL`
-- (creation), which keeps "created" distinguishable from "transitioned". `id` is the ledger row id
-- (`upload:<id>` or `artifact:<id>`); `seq` is the transition's DO sequence (one event per
-- transition; retries insert the same (workspace_id, seq) only once).
CREATE TABLE IF NOT EXISTS disposition_event (
  event_id INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  from_disposition TEXT CHECK (
    from_disposition IS NULL OR
    from_disposition IN ('pending', 'kept', 'flagged', 'quarantined', 'deleted')
  ),
  to_disposition TEXT NOT NULL CHECK (
    to_disposition IN ('pending', 'kept', 'flagged', 'quarantined', 'deleted')
  ),
  at TEXT NOT NULL,
  by TEXT,
  by_id TEXT,
  by_name TEXT,
  reason TEXT,
  UNIQUE (workspace_id, seq)
);

CREATE INDEX IF NOT EXISTS disposition_event_workspace_row_idx
  ON disposition_event (workspace_id, id);
CREATE INDEX IF NOT EXISTS disposition_event_workspace_seq_idx
  ON disposition_event (workspace_id, seq);

-- History is evidence: update and delete are refused at the database layer.
CREATE TRIGGER IF NOT EXISTS disposition_event_immutable_update
BEFORE UPDATE ON disposition_event
BEGIN
  SELECT RAISE(ABORT, 'disposition_event is append-only');
END;

CREATE TRIGGER IF NOT EXISTS disposition_event_immutable_delete
BEFORE DELETE ON disposition_event
BEGIN
  SELECT RAISE(ABORT, 'disposition_event is append-only');
END;

-- The D1 high-water mark (the authority; no cached head row).
CREATE VIEW IF NOT EXISTS disposition_ledger_watermarks AS
SELECT workspace_id, COALESCE(MAX(seq), 0) AS d1_max_seq
FROM disposition_ledger
GROUP BY workspace_id;
