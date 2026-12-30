-- Outbox for sale and contact email. Additive only: no existing table is touched.
-- Number 025 leaves room for the commerce/payment migrations after 018.
CREATE TABLE IF NOT EXISTS sale_mail_outbox (
  id TEXT PRIMARY KEY,
  dedupe_key TEXT NOT NULL UNIQUE,
  event TEXT NOT NULL,
  to_address TEXT NOT NULL,
  reply_to TEXT,
  locale TEXT NOT NULL CHECK (locale IN ('vi', 'en')),
  payload_json TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sent', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at INTEGER NOT NULL,
  first_attempt_at INTEGER,
  lease_owner TEXT,
  lease_until INTEGER,
  provider_id TEXT,
  last_error TEXT,
  created_at TEXT NOT NULL,
  sent_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_sale_mail_outbox_due
  ON sale_mail_outbox (status, next_attempt_at);
