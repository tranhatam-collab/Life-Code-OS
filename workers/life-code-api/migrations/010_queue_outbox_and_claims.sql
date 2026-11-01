-- Migration 010: Queue Outbox, Claim Graph and Provenance Chain
-- Supports AF-14 (Queue DAG & Outbox), AF-15 (Claim Graph & HNH Provenance), AF-16 (14-Section Report)

CREATE TABLE IF NOT EXISTS analysis_jobs_outbox (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES analysis_runs(id),
  event_type TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  idempotency_key TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'queued',
  retry_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  processed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_outbox_status ON analysis_jobs_outbox(status);
CREATE INDEX IF NOT EXISTS idx_outbox_run ON analysis_jobs_outbox(run_id);

CREATE TABLE IF NOT EXISTS claim_graph_entries (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES analysis_runs(id),
  claim_type TEXT NOT NULL,
  source_method TEXT NOT NULL,
  component_key TEXT NOT NULL,
  statement TEXT NOT NULL,
  confidence REAL NOT NULL DEFAULT 1.0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_claims_run ON claim_graph_entries(run_id);
CREATE INDEX IF NOT EXISTS idx_claims_method ON claim_graph_entries(source_method, component_key);
