# Loop tick 50 — local hardening (HOLD)

## Changes
1. **y_policy** allowlist `auto|vowel|consonant` on numerology-full and lifetime/compose.
2. **Idempotency-Key** charset `^[a-zA-Z0-9._:-]+$` (1–128).
3. **restore-from-backup**: reject arrays; 64KiB cap; job_id format; only pass `{subject.id, head_version_id}`.
4. **analysis compare** run ids must be id strings; **hypothesis_id/profile_version_id** validated; hyp must belong to subject.
5. **admin country_id** charset 2–32.

## Suite
82/82 pass on dirty worktree @031f7e0 (+ local edits). Inventory 41/41 unchanged.

## Still open
Assignees null; Worker/D1, real IdP, staging, provider restore NOT_CHECKED. No GO.
