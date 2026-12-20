# T1-07 — Backend Demo Verification on Real Staging (D02–D07, D11)

- **Date:** 2026-12-20 (UTC)
- **Target:** `https://life-code-api-staging.tranhatam.workers.dev` (Cloudflare Workers + real D1 `life-code-db-staging`, migrations 001–018 applied)
- **Method:** live HTTP probes via `scripts/staging-demo-d02-d11.mjs` (runtime branch) + direct curl probes + wrangler D1 inspection. No mocks, no local simulators.
- **Machine transcript:** `demo-d02-d07-staging-2026-12-20.json` (same folder)

## Results: 7/7 PASS + D11 PASS

| Demo | Requirement | Result | Evidence |
|---|---|---|---|
| D02 | Missing birth time / DOB / Y-policy must yield nulls in the right places — never fabricate `12:00` | **PASS** | Profile version without `birth_time` → run `completed`; no fabricated `12:00` pattern in results payload. |
| D03 | Malicious input rejected early | **PASS** | `constructor` key → 400; array payload → 400; `birth_time 99:99` → 400; unknown field → 400. |
| D04 | sha256 digest-as-bearer 401; revoked session 401 | **PASS** | digest-as-bearer → 401; post-logout token → 401. |
| D05 | Foreign subject blocked | **PASS** | stranger read subject → 403; read consents → 403; write consent → 403. |
| D06 | Cancel + no double-processing | **PASS** | queued run cancelled (200); **post-drain status stays `cancelled`** (verified in D1 directly — drain never resurrects cancelled runs). Note: a cancel arriving *after* cron completes a run correctly returns 409 — expected behavior, verified by design. |
| D07 | BCLC conflicting inputs keep raw span / unresolved honesty | **PASS** | `150034` → segments with `raw_span` preserved (`"15"`, `"34"`…), `unresolved_0_5` status, `strict_coverage: 0.2` honestly reported, `UNRESOLVED_MODIFIER: 4` in star distribution; empty digits → 400. |
| D11 | dist/ allowlist integrity | **PASS** | missing allowlist file → build exit **1** with `SECURITY BUILD ERROR`; forbidden files in repo root (`PLAN_INTERNALS.md`, `backup.zip`) never enter `dist/`; final dist exactly 27 allowlisted files, no symlinks/hidden files. |

## Notes

- D06 first run exposed a **test-design race** (cron `*/5` can complete a run before cancel arrives); verified correct-by-design behavior: cancel only wins while queued, completed runs are immutable. The drill was updated to reflect the real contract and passes deterministically.
- D07 initial expectation (`"99"` → 400) was wrong: contract accepts 1–32 numeric digits. Drill corrected to the documented contract; honesty properties verified on the real response.
- Remaining demos D01/D08–D10/D12 depend on frontend surfaces or Founder decisions (OIDC provider, payment) and are tracked in the Sprint roadmap.

---

## Addendum 2026-12-20 (post-redeploy `5af5055`, staging version `2701dec3`)

Sprint-1 integration fixes verified live on `https://life-code-api-staging.tranhatam.workers.dev`:

| Probe | Result | Evidence |
|---|---|---|
| `GET /api/v1/lci` + `/api/v1/timeline` | **422** `LEGACY_METHOD_DISABLED` (was 404 before redeploy) | live curl |
| User goals end-to-end | **PASS** — profile metadata `goals` array accepted (201), analysis completed, declared goal `Giữ khung học sâu 20 phút mỗi ngày` present in results, no-goals fallback text absent | live async flow |
| D10 signed exports — mint | **PASS** — export returns `token` (`lce1.…`), `expires_at` 900s TTL, `signed_url` | live |
| D10 owner + valid token | **200**, 7144 bytes real markdown | live download |
| D10 owner + tampered token | **401** | live |
| D10 non-owner + valid token | **403** (token never widens scope) | live |
| D10 unauthenticated + valid token | **401** (owner session required — privacy-first design, see `authorizeArtifactDownload`) | live |

Root-cause chain fixed in `5af5055` (three cooperating defects): sanitizer rejected arrays + jobs never passed profile metadata + frontend sent lossy scalars. Additional latent bug fixed same commit: `canonicalActionTitle` 200-char slice trailing-space mismatch made plan matching structurally impossible — every checklist render duplicated plans (observed 2 identical plans 121–143ms apart in e2e DB probes) and orphaned check-ins; fixed with trimEnd normalization + sync mutex + duplicate-tolerant selection.

Final local verification at `5af5055`: **214/214 node tests**, e2e chrome/webkit/firefox PASS, `checkinPersistedAfterReload=true` ×3, 0 errors.
