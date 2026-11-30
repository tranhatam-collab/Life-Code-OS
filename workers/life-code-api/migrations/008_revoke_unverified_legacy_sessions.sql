-- Migration 008: Revoke unverified legacy plaintext sessions
-- Closes LC-AUD-01 & NEW-AUD-01 by cutting over legacy non-64-hex tokens
UPDATE user_sessions
SET revoked_at = CURRENT_TIMESTAMP
WHERE revoked_at IS NULL AND length(session_token) != 64;
