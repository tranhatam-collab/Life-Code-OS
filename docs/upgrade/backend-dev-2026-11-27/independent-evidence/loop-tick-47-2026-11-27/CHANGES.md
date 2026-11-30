# Loop tick 47 — local hardening (HOLD)

## Changes
1. **Observations**: only persist explicit plain-object `payload` (never whole request body); kind charset allowlist.
2. **Plans/milestones**: accept string or `{title,due_at?}` only; drop unknown fields; reject other types.
3. **Offline batches**: each item must be plain object with scalar values, bounded keys/string length.

## Suite
79/79 pass on dirty worktree @031f7e0 (+ local edits). Inventory 41/41 unchanged.

## Still open
Assignees null; Worker/D1, real IdP, staging, provider restore NOT_CHECKED. No GO.
