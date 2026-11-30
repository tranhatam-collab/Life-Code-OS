-- Migration 012: Outbox lease/claim + ops principals (BE-06 / BE-03)

ALTER TABLE analysis_jobs_outbox ADD COLUMN lease_owner TEXT;
ALTER TABLE analysis_jobs_outbox ADD COLUMN lease_expires_at TEXT;
ALTER TABLE analysis_jobs_outbox ADD COLUMN attempt_count INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS ops_principals (
  token_digest TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  created_at TEXT NOT NULL,
  revoked_at TEXT
);
