-- The disposition ledger's D1 projection (T-705 item 1).
--
-- SYSTEM OF RECORD: the Overseer Durable Object's storage collections `uploadDispositions`
-- (`upload:<id>`) and `workspaceArtifacts` (`artifact:<id>`) are the source of truth. This D1
-- database is a joinable, read-only projection for audit, NOC and trajectory consumers, written by
-- the Overseer on ingest, commit, delete and publish and backfilled once from the DO rows by the
-- storage migration 15 -> 16. If the two ever disagree, the DO wins: the next ledger write or the
-- backfill upsert repairs the projected row here.
--
-- The row shape is the unified ledger row (WorkspaceArtifact): the upload-disclosure row plus the
-- artifact fields. `workspace_id` is the owning Overseer DO's id (ctx.id.toString()); it is an
-- extra projection key so the ledger can be joined and counted per workspace. `disposition` is
-- genuinely one of the five states: flagged = identified, still readable, owner notified;
-- quarantined = moved, read restricted (no v0.1 path emits it).
--
-- Invariant, checked by the view below: kept + flagged + quarantined + deleted + pending == total.

CREATE TABLE IF NOT EXISTS disposition_ledger (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('upload', 'artifact')),
  name TEXT,
  path TEXT NOT NULL,
  digest TEXT NOT NULL,
  oid TEXT,
  size INTEGER NOT NULL,
  mime TEXT NOT NULL,
  uploaded_at TEXT NOT NULL,
  uploader TEXT NOT NULL,
  uploader_kind TEXT NOT NULL,
  uploader_id TEXT NOT NULL,
  uploader_name TEXT,
  classification TEXT NOT NULL,
  disposition TEXT NOT NULL CHECK (
    disposition IN ('pending', 'kept', 'flagged', 'quarantined', 'deleted')
  ),
  disposed_at TEXT,
  disposed_by TEXT,
  disposed_by_kind TEXT,
  disposed_by_id TEXT,
  disposed_by_name TEXT,
  reason TEXT,
  secret_pattern_class TEXT,
  location TEXT NOT NULL,
  chat_id INTEGER,
  producer TEXT,
  producer_kind TEXT,
  producer_id TEXT,
  producer_name TEXT,
  published_at TEXT,
  source TEXT,
  source_kind TEXT,
  source_host TEXT,
  source_url TEXT,
  source_ref TEXT,
  projected_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS disposition_ledger_workspace_disposition_idx
  ON disposition_ledger (workspace_id, disposition);
CREATE INDEX IF NOT EXISTS disposition_ledger_workspace_path_idx
  ON disposition_ledger (workspace_id, path);
CREATE INDEX IF NOT EXISTS disposition_ledger_workspace_kind_idx
  ON disposition_ledger (workspace_id, kind);

-- Per-workspace counts and the invariant, for audit/NOC dashboards and invariant checks.
CREATE VIEW IF NOT EXISTS disposition_ledger_counts AS
SELECT
  workspace_id,
  count(*) AS total,
  sum(CASE WHEN disposition = 'pending' THEN 1 ELSE 0 END) AS pending,
  sum(CASE WHEN disposition = 'kept' THEN 1 ELSE 0 END) AS kept,
  sum(CASE WHEN disposition = 'flagged' THEN 1 ELSE 0 END) AS flagged,
  sum(CASE WHEN disposition = 'quarantined' THEN 1 ELSE 0 END) AS quarantined,
  sum(CASE WHEN disposition = 'deleted' THEN 1 ELSE 0 END) AS deleted,
  CASE
    WHEN sum(CASE WHEN disposition IN ('pending', 'kept', 'flagged', 'quarantined', 'deleted')
                  THEN 1 ELSE 0 END) = count(*) THEN 1 ELSE 0
  END AS invariant_holds
FROM disposition_ledger
GROUP BY workspace_id;

-- The security-relevant view for audit/NOC/trajectory: every flagged or quarantined row, naming
-- the pattern class and location, never the matched value.
CREATE VIEW IF NOT EXISTS disposition_ledger_security_events AS
SELECT
  id, workspace_id, kind, name, path, digest, oid, size, mime, uploaded_at,
  uploader_kind, uploader_id, uploader_name, classification, disposition,
  disposed_at, disposed_by_kind, disposed_by_id, disposed_by_name, reason,
  secret_pattern_class, location, chat_id, producer_kind, producer_id, producer_name,
  published_at, source_kind, source_host, source_url, source_ref, projected_at
FROM disposition_ledger
WHERE disposition IN ('flagged', 'quarantined');
