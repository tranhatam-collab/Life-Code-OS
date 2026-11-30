# Loop tick 51 — local hardening (HOLD)

## Changes
1. Consent `evidence_ref` charset allowlist.
2. Academy `course_id` id charset.
3. Admin `method_id` charset; ops freeze/impact `release_id` charset.
4. Analysis compare: authz first, then same-subject requirement.
5. Hypothesis resolve: `hypothesis_id` id-format.

## Suite
83/83 pass on dirty worktree @031f7e0 (+ local edits). Inventory 41/41 unchanged.

## Still open
Assignees null; Worker/D1, real IdP, staging, provider restore NOT_CHECKED. No GO.
