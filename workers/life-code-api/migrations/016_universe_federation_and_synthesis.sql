-- Migration 016: Universe.iai.one Federation, Empirical Psychometrics & Event Calibration
-- Extends D1 schema to support:
--   1. Federated Identity mapping (iai_account_id <-> local_user_id)
--   2. Real Life Event Calibration history
--   3. Empirical K17 Psychometric assessment snapshots
--   4. CloudEvents 1.0 federation outbox/inbox (including cross-ecosystem purge receipts)

CREATE TABLE IF NOT EXISTS iai_federated_identities (
  id TEXT PRIMARY KEY,
  iai_account_id TEXT NOT NULL UNIQUE,
  local_user_id TEXT NOT NULL REFERENCES user_profiles(id),
  issuer TEXT NOT NULL DEFAULT 'https://id.iai.one',
  linked_at TEXT NOT NULL,
  revoked_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_iai_fed_local_user ON iai_federated_identities(local_user_id);

CREATE TABLE IF NOT EXISTS life_events_calibration (
  id TEXT PRIMARY KEY,
  subject_id TEXT NOT NULL REFERENCES subjects(id),
  event_year INTEGER NOT NULL,
  event_age INTEGER,
  category TEXT NOT NULL,
  label TEXT NOT NULL,
  intensity INTEGER DEFAULT 3,
  created_at TEXT NOT NULL,
  created_by TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_life_events_subject ON life_events_calibration(subject_id, event_year);

CREATE TABLE IF NOT EXISTS psychometric_assessments (
  id TEXT PRIMARY KEY,
  subject_id TEXT NOT NULL REFERENCES subjects(id),
  instrument_id TEXT NOT NULL,
  instrument_version TEXT NOT NULL,
  results_json TEXT NOT NULL,
  completion_ratio REAL NOT NULL,
  created_at TEXT NOT NULL,
  created_by TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_psychometric_subject ON psychometric_assessments(subject_id, instrument_id);

CREATE TABLE IF NOT EXISTS universe_federation_events (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  direction TEXT NOT NULL DEFAULT 'outbound',
  subject_id TEXT,
  iai_account_id TEXT,
  envelope_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  created_at TEXT NOT NULL,
  processed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_universe_events_status ON universe_federation_events(status, created_at);
