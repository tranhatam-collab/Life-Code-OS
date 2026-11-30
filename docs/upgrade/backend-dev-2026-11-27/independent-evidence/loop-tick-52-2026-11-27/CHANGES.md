# Loop tick 52 — local hardening (HOLD)

## Changes
1. Hypothesis `source_ref` charset allowlist.
2. `subject_id` / `analysis_run_id` / advance `job_id` id-format on create paths.
3. `/analysis-runs/{id}/results` and `/results/{id}` return shaped L1 result object only.
4. `/internal/advance-deletion` shapes `store_results` (no raw dump).

## Suite
84/84 pass on dirty worktree @031f7e0 (+ local edits). Inventory 41/41 unchanged.

## Still open
Assignees null; Worker/D1, real IdP, staging, provider restore NOT_CHECKED. No GO.
