# Loop tick 65 — HOLD

Local suite 97/97.

Hardening:
- avatar_url typed; no credentials in URL; control reject
- locale typed string
- nickname typed + control reject
- profile_metadata scalar/key/control bounds
- report /review body drains with 413/400

Assignees/reviewers: null.
NOT_CHECKED: Worker/D1 provider, real IdP, staging, provider restore.
No GO.
