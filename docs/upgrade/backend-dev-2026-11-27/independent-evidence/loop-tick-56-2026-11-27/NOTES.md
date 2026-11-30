# Loop tick 56 — HOLD

Local suite 88/88.

Hardening:
- birth_place: string trim + control-char reject; store sanitized value
- plan milestone titles reject control chars
- check-in notes reject control chars (allow tab/LF/CR)
- requireNameDate (NUM23/names/lifetime) rejects control chars in full_name

Assignees/reviewers: null.
NOT_CHECKED: Worker/D1 provider, real IdP, staging, provider restore.
No GO.
