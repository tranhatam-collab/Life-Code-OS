-- Migration 017: OIDC authorization-code PKCE login state
-- Stores transient server-side verifier material needed for exactly one token exchange.
ALTER TABLE auth_login_states ADD COLUMN code_verifier TEXT;
ALTER TABLE auth_login_states ADD COLUMN code_challenge TEXT;
ALTER TABLE auth_login_states ADD COLUMN oidc_redirect_uri TEXT;
