# Loop tick 58 — HOLD

Local suite 90/90.

Hardening:
- logout: revoke_all_sessions must be boolean true; propagate 413/400 from body parse
- X-Worker-Id: charset/length allowlist before drain
- report review decision must be string before allowlist

Assignees/reviewers: null.
NOT_CHECKED: Worker/D1 provider, real IdP, staging, provider restore.
No GO.
