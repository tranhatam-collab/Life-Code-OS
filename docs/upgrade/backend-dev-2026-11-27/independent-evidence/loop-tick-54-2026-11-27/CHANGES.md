# Loop tick 54 — local hardening (HOLD)

## Changes
1. Auth `redirect_uri`: reject control chars, backslash, userinfo, and `://` in relative paths.
2. Method path ids validated on detail/preview/deps/vectors/conflicts/versions.
3. Automation name rejects control characters; practice case path id validated.
4. Report GET provenance shaped to hash + claims_count (no raw claims dump).

## Suite
86/86 pass on dirty worktree @031f7e0 (+ local edits). Inventory 41/41 unchanged.

## Still open
Assignees null; Worker/D1, real IdP, staging, provider restore NOT_CHECKED. No GO.
