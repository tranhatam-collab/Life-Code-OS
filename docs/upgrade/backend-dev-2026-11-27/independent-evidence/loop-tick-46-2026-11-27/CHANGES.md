# Loop tick 46 — local hardening (HOLD)

## Scope
Continue all-loop local remediation under Founder HOLD. No assignees invented. No commit/push/deploy. No GO.

## Changes
1. **Idempotency create/replay shaping** (`v2-router.mjs`): client responses for POST `/analysis-runs` omit `actor_user_id`, `tenant_id`, and `options`; binding fields remain in outbox storage. Replay returns a shaped payload with `idempotent: true` and never leaks `consent_id`/`consent_purpose` from processed outbox.
2. **Check-in status allowlist**: `completed|skipped|partial|blocked|in_progress`; reject free-form values with 400.
3. **Failed-run GET**: exposes safe `error` string from `error_json.error` only; no stack/`error_json` dump.
4. **Tests**: new P0 hardening case; align BE acceptance / BE-09 / L1 HTTP fixtures to allowlisted statuses.

## Suite
78/78 pass on dirty worktree `@031f7e0` (+ local edits). Inventory snapshot 41/41 remains valid at its hash; not contradicted.

## Still NOT_CHECKED / open
Worker/D1 provider, real IdP, staging, provider restore; assignees/reviewers null; commerce WAITING_PROVIDER; psychomatrix 501; Founder gates.
