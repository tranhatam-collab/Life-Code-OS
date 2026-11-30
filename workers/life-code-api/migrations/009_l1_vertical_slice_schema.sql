-- Migration 009: Complete Level 1 Vertical Slice Entities
-- Supports AF-07 (Trust Core), AF-08 (Subjects & Consents), AF-09 (Profile Versions & Hypotheses), AF-13 (Analysis Runs & Reports)

CREATE TABLE IF NOT EXISTS subjects (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  owner_user_id TEXT NOT NULL REFERENCES user_profiles(id),
  head_version_id TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_subjects_owner ON subjects(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_subjects_tenant ON subjects(tenant_id);

CREATE TABLE IF NOT EXISTS subject_consents (
  id TEXT PRIMARY KEY,
  subject_id TEXT NOT NULL REFERENCES subjects(id),
  purpose TEXT NOT NULL,
  granted INTEGER NOT NULL DEFAULT 1,
  granted_at TEXT NOT NULL,
  revoked_at TEXT,
  evidence_ref TEXT
);

CREATE INDEX IF NOT EXISTS idx_subject_consents_lookup ON subject_consents(subject_id, purpose);

CREATE TABLE IF NOT EXISTS profile_versions (
  id TEXT PRIMARY KEY,
  subject_id TEXT NOT NULL REFERENCES subjects(id),
  version_num INTEGER NOT NULL,
  base_version_id TEXT,
  full_name TEXT NOT NULL,
  birth_date TEXT NOT NULL,
  birth_time TEXT,
  birth_place TEXT,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  gender TEXT,
  metadata_json TEXT,
  created_at TEXT NOT NULL,
  created_by TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_profile_versions_subject ON profile_versions(subject_id, version_num);

CREATE TABLE IF NOT EXISTS subject_hypotheses (
  id TEXT PRIMARY KEY,
  subject_id TEXT NOT NULL REFERENCES subjects(id),
  label TEXT NOT NULL,
  birth_date TEXT NOT NULL,
  birth_time TEXT,
  confidence REAL DEFAULT 1.0,
  source_ref TEXT,
  metadata_json TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_subject_hypotheses_subject ON subject_hypotheses(subject_id);

CREATE TABLE IF NOT EXISTS analysis_runs (
  id TEXT PRIMARY KEY,
  subject_id TEXT NOT NULL REFERENCES subjects(id),
  profile_version_id TEXT,
  hypothesis_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  method_ids_json TEXT NOT NULL,
  results_json TEXT,
  error_json TEXT,
  created_at TEXT NOT NULL,
  completed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_analysis_runs_subject ON analysis_runs(subject_id);

CREATE TABLE IF NOT EXISTS l1_reports (
  id TEXT PRIMARY KEY,
  subject_id TEXT NOT NULL REFERENCES subjects(id),
  analysis_run_id TEXT NOT NULL REFERENCES analysis_runs(id),
  level INTEGER NOT NULL DEFAULT 1,
  content_markdown TEXT NOT NULL,
  provenance_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_l1_reports_subject ON l1_reports(subject_id);

CREATE TABLE IF NOT EXISTS deletion_jobs (
  id TEXT PRIMARY KEY,
  subject_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'completed',
  created_at TEXT NOT NULL,
  completed_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS subject_action_plans (
  id TEXT PRIMARY KEY,
  subject_id TEXT NOT NULL REFERENCES subjects(id),
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  milestones_json TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS action_checkins (
  id TEXT PRIMARY KEY,
  action_id TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  status TEXT NOT NULL,
  notes TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_grants (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES user_profiles(id),
  resource TEXT NOT NULL,
  action TEXT NOT NULL,
  created_at TEXT NOT NULL,
  revoked_at TEXT
);
