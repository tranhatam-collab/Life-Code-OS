-- Migration 018: signed report export download metadata (T1-10 / D10)
-- Additive-only extension of the migration 013 report_exports ledger.
-- artifact_id binds one export row to the exact artifact stream; expires_at and
-- revoked_at are rechecked at download time so signed links cannot outlive policy.

ALTER TABLE report_exports ADD COLUMN artifact_id TEXT;
ALTER TABLE report_exports ADD COLUMN expires_at TEXT;
ALTER TABLE report_exports ADD COLUMN revoked_at TEXT;
ALTER TABLE report_exports ADD COLUMN created_by TEXT;

CREATE INDEX IF NOT EXISTS idx_report_exports_artifact ON report_exports(artifact_id);
CREATE INDEX IF NOT EXISTS idx_report_exports_report_state ON report_exports(report_id, status, revoked_at);
