# Loop tick 53 — local hardening (HOLD)

## Changes
1. Observation payload: shallow scalars only (no nested objects).
2. Profile `base_version_id` id-format validation.
3. Path id validation for certificates/orgs/partners/country/product/territory/claims.
4. Support ticket subject rejects control characters.

## Suite
85/85 pass on dirty worktree @031f7e0 (+ local edits). Inventory 41/41 unchanged.

## Still open
Assignees null; Worker/D1, real IdP, staging, provider restore NOT_CHECKED. No GO.
