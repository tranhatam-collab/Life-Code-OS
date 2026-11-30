# Loop tick 80 — HOLD

Local suite 112/112.

Hardening:
- profile-versions, hypotheses, plans, analysis-runs, reports, grants: unknown-key reject
- deletion-jobs, restore, cancel: empty-body only
- restore-from-backup: backup|job_id only
- subjects create still ignores body (tenant from principal)

Assignees/reviewers: null.
NOT_CHECKED: Worker/D1 provider, real IdP, staging, provider restore.
No GO.
