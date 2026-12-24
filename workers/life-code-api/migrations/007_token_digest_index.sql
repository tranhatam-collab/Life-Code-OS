-- Migration 007: Index optimization for session token SHA-256 digest lookup
CREATE INDEX IF NOT EXISTS idx_user_sessions_digest ON user_sessions(session_token);
