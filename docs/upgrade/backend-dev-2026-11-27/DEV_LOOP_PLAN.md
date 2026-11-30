# Dev-loop Plan — Backend BE-01…BE-10

Baseline runtime: `031f7e0fdc84721dd828ebd390343bf2b6b8ab5d` trên `.worktree/runtime` (`feat/runtime-trust-core-l1`).
Release: **HOLD** cho tới BE-09 có staging evidence; loop này mặc định không GO.

## Loop rules

1. Read acceptance in `BACKEND_DEV_HANDOFF_2026-11-27.md` + ops in `API_ASSIGNMENT.json`.
2. Write failing tests for the gap first.
3. Patch runtime under `.worktree/runtime/workers/life-code-api`.
4. Run baseline + package suite; update `DEV_LOOP_BOARD.json`.
5. Mark `DONE_LOCAL` / `WAITING_PROVIDER` when staging/IdP missing — never lift HOLD from local green alone.

## Sequence

| Loop | Packages | Exit |
|---|---|---|
| 0 | Audit seal + BE-01 | Shared harness, empty+legacy migrate, 25-op diff receipt |
| 1 | BE-02…BE-05 | Auth verify, policy/tenant, CAS/ETag, formula oracles |
| 2 | BE-06…BE-08 | Async jobs/outbox, report/diff, deletion coordinator |
| 3 | BE-09 | 25-op smoke + migration rehearsal; release HOLD |
| 4 | BE-10 A→D | Schema + implement or WAITING_* receipts |

## Commands

```bash
cd .worktree/runtime
node --test workers/life-code-api/tests/{p0-containment,wave2-l1-slice,wave3-e2e-suite,wave4-portfolio,be-acceptance,be01-harness,be09-smoke}.test.mjs
node workers/life-code-api/scripts/migration-rehearsal.mjs
node workers/life-code-api/scripts/l1-route-diff.mjs
```

## DoD

- BE-01…BE-09 acceptance recorded with SHA
- 25 L1 have actual route + tests
- 74 BE-10 have schema/cases or WAITING_*
- No production GO from this loop
