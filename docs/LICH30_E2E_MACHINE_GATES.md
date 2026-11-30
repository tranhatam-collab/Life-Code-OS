# LICH30 FULL E2E → Release — Machine gates

**Scope:** máy only (automated / public).  
**Out of scope:** deploy · self-GO · secrets · DEPOSIT · MONITOR_KEY ops payload.

**Audit date:** 2026-11-30  
**Base SHA:** `99b4027` (main)  
**Branch:** `cursor/lich30-e2e-audit-e08f`

## Gate board

| ID | Gate | Command / check | Status |
|----|------|-----------------|--------|
| M1 | Engine unit/smoke | `npm run engine:test` | **CLOSED** |
| M2 | Report render smoke | `npm run report:test` | **CLOSED** |
| M3 | Local API smoke | `npm run api:test` | **CLOSED** |
| M4 | Pages build (`dist/`) | `npm run build:pages` | **CLOSED** (portable prepare-pages) |
| M5 | Contract hardening (live API) | `npm run qa:contract` | **CLOSED** |
| M6 | Rate-limit smoke (live API) | `npm run qa:rate-limit` | **CLOSED** |
| M7 | E2E smoke session→report→logout | `npm run e2e:smoke` | **CLOSED** |
| M8 | Live public site HTTP | `npm run qa:live-probe` | **CLOSED** |
| M9 | Live API `/health` + public POST `/lci` | `npm run qa:live-probe` | **CLOSED** |
| M10 | Ops auth wall (no key → 401) | `npm run qa:live-probe` | **CLOSED** |
| M11 | CI machine workflow (no deploy) | `.github/workflows/qa-machine.yml` | **CLOSED** |

## Explicitly open (human / secrets — not máy)

| ID | Gate | Why open |
|----|------|----------|
| H1 | Ops summary payload | needs `MONITOR_KEY` (secrets forbidden this run) |
| H2 | Alert webhook production | needs webhook URL / secrets |
| H3 | Deploy / Pages+Worker release | deploy forbidden this run |
| H4 | self-GO / DEPOSIT | out of scope |

## Aggregators

- Local máy: `npm run qa:machine` → engine + report + api + pages build  
- Live máy: `npm run qa:live` → live-probe + contract + e2e smoke  
- Full máy (no deploy): `npm run qa:lich30`
