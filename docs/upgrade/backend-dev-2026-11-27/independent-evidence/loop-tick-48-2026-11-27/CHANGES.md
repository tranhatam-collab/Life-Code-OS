# Loop tick 48 — local hardening (HOLD)

## Changes
1. **sanitizeShallowObject** for profile metadata, hypothesis metadata, and analysis options (plain object, scalar values, key/length bounds).
2. **Questionnaire answers**: plain object + scalar values; instrument_id charset.
3. **Extended subject GET fallback**: shaped fields only (no raw row dump).

## Suite
80/80 pass on dirty worktree @031f7e0 (+ local edits). Inventory 41/41 unchanged.

## Still open
Assignees null; Worker/D1, real IdP, staging, provider restore NOT_CHECKED. No GO.
