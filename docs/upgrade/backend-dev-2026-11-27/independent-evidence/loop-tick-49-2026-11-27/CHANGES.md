# Loop tick 49 — local hardening (HOLD)

## Changes
1. **Method preview**: require explicit plain-object `input` (never whole request body).
2. **Legacy transfers**: seal only scalar user payload; GET returns user payload without meta keys.
3. **Analysis bundles**: `run_ids` must be id-format strings.
4. **Hypotheses**: validate `birth_time` like profile versions.

## Suite
81/81 pass on dirty worktree @031f7e0 (+ local edits). Inventory 41/41 unchanged.

## Still open
Assignees null; Worker/D1, real IdP, staging, provider restore NOT_CHECKED. No GO.
