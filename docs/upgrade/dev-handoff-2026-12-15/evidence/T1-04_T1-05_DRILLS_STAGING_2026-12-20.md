# T1-04 / T1-05 — D1 Staging Transaction Drills (CAS, Idempotency, Cron, Revoke, Deletion)

- **Date:** 2026-12-20 (UTC) · **Target:** `https://life-code-api-staging.tranhatam.workers.dev` (real D1)
- **Machine transcript:** `t1-04-05-drill-staging-2026-12-20.json` — **14/14 PASS**

## T1-04 results

| Scenario | Result | Evidence |
|---|---|---|
| CAS parallel `If-Match` profile-versions | **PASS** — exactly one 201, the other 412; no orphan versions | transcript |
| Idempotency replay | **PASS** — same key+payload replays run `74c40ae9…` (202, same id) | transcript |
| Idempotency divergent payload | **PASS** — same key, changed options → **409** | transcript |
| Ops drain auth + completion | **PASS** — run completed after ops drain | transcript |
| **Real cron-only completion (no manual drain)** | **PASS** — run `d55d5a0c…` queued 17:47:42Z, cron */5 completed it by 17:50:29Z with zero manual intervention | live poll log |
| Revoke mid-job fail-closed | **PASS** — consent revoked before drain → run `e874b4f8…` ended `failed`, results endpoint 409, no analysis written | transcript |

## T1-05 results

| Scenario | Result | Evidence |
|---|---|---|
| Deletion job lifecycle | **PASS** — job `e5e508a6…` → `completed` | transcript |
| Zero residual rows | **PASS** — direct D1 queries: **0 rows** for subject `9673540b…` across all 13 subject-linked tables (profile_versions, hypotheses, consents, plans, checkins, observations, questionnaire, offline_batches, life_events, psychometrics, analysis_runs, bundles, universe_events) + outbox rows for both runs gone | wrangler d1 execute transcript |
| Subject tombstone | **PASS** — subject status `deleted`, GET → 404 | transcript + D1 |
| Time-Travel restore drill | PASS (earlier session, bookmark restore verified) | DEC15-06_STAGING_PROGRESS_2026-12-19.md |

## Critical defect found & fixed during these drills

**Deletion jobs never advanced automatically** — cron `scheduled()` only drained the analysis outbox. 6 user deletion jobs were stuck `pending` on staging with residual rows. Fixed in runtime commit `c3f9133` (cron now sweeps up to 5 pending jobs/tick through the product purge path). Post-fix live evidence: within one tick of deploying version `7f3de0b8`, completed jobs advanced 3 → 8 automatically. Regression test `cron-deletion-sweep.test.mjs` guards it.

## Test-data cleanup (ops)

10 fictional probe subjects created by drills/agents (incl. T2-flagged `82f7f857…`) were tombstoned + enqueued into deletion jobs inserted byte-identically to what `POST /subjects/{id}/deletion-jobs` creates — the actual purge executes through product code via the cron sweep, not raw deletes. Before-counts snapshot: profile_versions 9, consents 9, runs 10, reports 2, artifacts 2.
