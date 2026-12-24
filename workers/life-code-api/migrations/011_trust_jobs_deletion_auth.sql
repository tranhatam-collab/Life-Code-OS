-- Migration 011: Auth login states, principal tenancy, grant expiry, deletion stores
-- Supports BE-02, BE-03, BE-04, BE-06, BE-08 acceptance gaps

CREATE TABLE IF NOT EXISTS auth_login_states (
  state TEXT PRIMARY KEY,
  nonce TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  consumed_at TEXT,
  redirect_uri TEXT
);

CREATE TABLE IF NOT EXISTS principal_tenants (
  user_id TEXT PRIMARY KEY REFERENCES user_profiles(id),
  tenant_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_principal_tenants_tenant ON principal_tenants(tenant_id);

ALTER TABLE user_grants ADD COLUMN expires_at TEXT;
ALTER TABLE user_grants ADD COLUMN subject_id TEXT;
ALTER TABLE user_grants ADD COLUMN purpose TEXT;

-- Rebuild deletion_jobs so completed_at may be null while pending
CREATE TABLE IF NOT EXISTS deletion_jobs_v2 (
  id TEXT PRIMARY KEY,
  subject_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL,
  completed_at TEXT,
  scope_json TEXT,
  error_json TEXT
);

INSERT OR IGNORE INTO deletion_jobs_v2 (id, subject_id, status, created_at, completed_at, scope_json, error_json)
SELECT id, subject_id, status, created_at, completed_at, NULL, NULL FROM deletion_jobs;

DROP TABLE IF EXISTS deletion_jobs;
ALTER TABLE deletion_jobs_v2 RENAME TO deletion_jobs;

CREATE TABLE IF NOT EXISTS deletion_job_stores (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL REFERENCES deletion_jobs(id),
  store_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  updated_at TEXT NOT NULL,
  completed_at TEXT,
  UNIQUE(job_id, store_name)
);

CREATE INDEX IF NOT EXISTS idx_deletion_stores_job ON deletion_job_stores(job_id);

CREATE TABLE IF NOT EXISTS deletion_purge_receipts (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL,
  store_name TEXT NOT NULL,
  purged_at TEXT NOT NULL,
  irreversible INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS analysis_job_locks (
  lock_key TEXT PRIMARY KEY,
  run_id TEXT NOT NULL,
  actor_user_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);
