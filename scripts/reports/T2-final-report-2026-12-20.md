# Team 2 Frontend Final Report — Runtime Trust Core L1

**Date:** 2026-12-20  
**Branch/worktree:** `feat/runtime-trust-core-l1` in `.worktree/runtime`  
**Preview:** `https://preview.life-code-os.pages.dev`  
**Staging API:** `https://life-code-api-staging.tranhatam.workers.dev`  
**Commit constraint:** Team 2 did not run `git commit` and did not edit/revert backend-owned files. During final verification, two external local commits appeared in the shared worktree: backend `ce77af86e950f7e8bbc1621259c538185c8990d6` (15:49:45+07:00) and frontend `776b3331952896ec912dda40aafb94583831d2fa` (15:57:10+07:00). At the end of this report, only this report and its evidence directory remain uncommitted; the branch is two local commits ahead of `origin/feat/runtime-trust-core-l1` and those commits have not been pushed by Team 2.

---

## 1. Executive result

The Team 2 frontend surface is implemented and verified end-to-end in two ways:

1. **Local full-stack harness:** `npm run e2e:browser` exits 0 with **chrome/webkit/firefox all PASS** after the final service-worker change. Evidence: `scripts/reports/t2-evidence-2026-12-20/lc-e2e-final.json` (16,624 bytes), `scripts/reports/t2-evidence-2026-12-20/lc-e2e-final-run.log`.
2. **Real Cloudflare integration:** the Pages preview automatically uses the staging Worker and completed the integrated browser flow with **zero** API failures, page errors, console errors, request failures, or unexpected 404s. Evidence: `scripts/reports/t2-evidence-2026-12-20/lc-staging-preview-e2e.json`.

The final Pages preview deployment is:

- Deployment ID `f3f79b1e-82b3-4e25-b2c2-7153a479fcc2`
- Direct URL `https://f3f79b1e.life-code-os.pages.dev`
- Alias `https://preview.life-code-os.pages.dev`
- Branch `preview`
- Pages-reported source `776b333` (the local frontend commit; still unpushed at report time)
- Final deploy log `scripts/reports/t2-evidence-2026-12-20/lc-deploy-preview-committed.log`

The most important remaining truth: **not every ticket is a clean PASS**. In particular:

- `T2-03` is only partial because real iOS/Android hardware evidence was not available to this agent.
- `T2-05` is only partial because the required human Editorial Reviewer signoff does not exist, and user-entered goals still do not reach report actions because of a backend contract/execution mismatch.
- `T2-08` is functionally strong for D01/D08/D09, but only partial overall because video/photo/Playwright-trace artifacts were not captured and **D10 signed export links are blocked by the currently deployed staging Worker**.
- The staging Worker itself was last deployed on **2026-12-19T12:34:29Z**, before backend commit `ce77af86` existed. This is why the newer signed-export implementation present in the local repository is not available on staging.

### Status overview

| Ticket | Status | Short result |
|---|---|---|
| T2-01 Pages preview + hostname detection | **PASS with deployment-method deviation** | Preview live, 27-file bundle, staging API auto-detected, real browser flow passed. GitHub workflow itself was not triggered because no commit/push was allowed. |
| T2-02 Four pages on API v2 | **PASS** | No legacy endpoint calls in the four pages/shared client; integrated harness covers all four pages. |
| T2-03 Browser/device matrix | **PARTIAL** | Automated Chrome/WebKit/Firefox 3/3 PASS at required widths; no physical iOS/Android/macOS/Windows device photo evidence. |
| T2-04 WCAG 2.2 AA | **PASS with disclosed measurement limits** | Axe 0 violations, Lighthouse accessibility 100/100 on all six pages, keyboard/reduced-motion/reflow assertions pass; color-contrast incomplete items manually measured; zoom test is a strict 160 CSS px proxy. |
| T2-05 Editorial 14-section A/B review | **PARTIAL / BLOCKED for formal signoff** | A/B reports are meaningfully distinct and epistemic scan is favorable, but no human Editorial Reviewer signoff exists and user-goal anchoring is broken by backend contract/execution gaps. |
| T2-06 CAS conflict recovery + semantic diff | **PASS** | Real two-tab staging CAS conflict produced the friendly modal and recovery returned analysis-run 202; semantic diff rendered with +/- coloring. |
| T2-07 Real D1 check-ins | **PASS with backend read-projection gap** | Check-in write returned 201 and exact D1 row was verified. Reload persistence passes through the disclosed local mirror because plans read projection omits check-ins. |
| T2-08 D01/D08/D09/D10 staging demos | **PARTIAL** | D01, D08, D09 have functional staging evidence. D10 is blocked: staging export response has no token/signed URL/expiry. No video/trace artifacts. |
| T2-09 VI/EN bilingual L1 | **PASS** | Shared locale runtime, persistent toggles, bilingual progress/error strings verified. |
| T2-10 Timeline 0–99 + calibration | **PASS** | Real `/api/v2/timeline/0-99` visualization, keyboard slider semantics, detail cards, convergence windows, calibration form verified locally and on staging. |
| T2-11 PWA + privacy wipe + print/PDF | **PASS** | Manifest/service worker in 27-file allowlist; offline clean-URL bug found and fixed; cache/IndexedDB/localStorage wipe asserted; print metadata/CSS and Chrome PDF generation pass. |
| T2-12–T2-14 | **OUT OF SCOPE** | Later-sprint product/pilot work not attempted. |

---

## 2. Verification commands and durable evidence artifacts

### Build/containment

- `npm run build:pages` — exit 0:
  - output: `OK: dist/ prepared successfully with exactly 27 verified allowlisted files.`
  - log: `scripts/reports/t2-evidence-2026-12-20/lc-build-after-sw2.log`
- `node --check sw.js` — exit 0.
- `git diff --check` — exit 0 with empty output (`scripts/reports/t2-evidence-2026-12-20/lc-git-diff-check-final.out`).
- Backend-owned P0 containment test, run without editing backend files: **9/9 pass** (`scripts/reports/t2-evidence-2026-12-20/lc-p0-final.out`), including `P0-T07` exact 27-file allowlist.
- Backend-owned signed-export tests: **3/3 pass** (`scripts/reports/t2-evidence-2026-12-20/lc-t1-10-test-final.out`); these are local-only evidence and do not close staging D10.

### Browser E2E

- `npm run e2e:browser` — exit 0 after the final service-worker update.
- `scripts/reports/t2-evidence-2026-12-20/lc-e2e-final.json`:
  - `ok: true`
  - `chrome.status: PASS`
  - `webkit.status: PASS`
  - `firefox.status: PASS`
  - per engine: `apiCallsCount: 58`, `chaptersA: 14`, `methodCardsA: 6`, `timelineCellsA: 12`, `profileA_vs_B_distinct: true`, `offlineShellOk: true`, `revokeAndDeleteClearedState: true`, `errors: 0`
  - bilingual toggles true for dashboard/account/timeline on all three engines
  - Chrome generated PDF: `printPdfBytes: 3363087`

Useful harness assertion locations in `scripts/verify-e2e-browser.mjs`:

- Focus ring: lines 196–207
- Mobile menu Escape: lines 228–232
- Reduced motion: lines 300–325
- 200%-zoom reflow proxy at 160 CSS px: lines 328–355
- Check-in write/reload persistence: lines 438–450
- CAS conflict modal + recovery + semantic diff: lines 452–470
- Print/PDF assertions: lines 482–501
- Offline shell assertion: lines 511–517
- Account modal Escape: lines 549–552
- Timeline arrow-key/aria assertion: lines 576–579
- Cache/localStorage/IndexedDB wipe assertions: lines 617–629
- Three-engine PASS assembly: lines 647–690

### Real Pages/Worker staging browser evidence

`scripts/reports/t2-evidence-2026-12-20/lc-staging-preview-e2e.json`:

- `apiBaseDetected: https://life-code-api-staging.tranhatam.workers.dev`
- `mainError: null`
- 306 API calls, 23 unique API call shapes
- `apiFailures: []`, `pageErrors: []`, `consoleErrors: []`, `requestFailures: []`, `notFoundResponses: []`
- sample A report: 14 chapters
- three action checkboxes
- check-in POST: 201
- sample B report: 14 chapters, distinct report true
- semantic diff: 118 lines, 35 additions, 35 removals
- timeline: 6 detail cards, 26 convergence windows, `ariaNow: "34"`
- calibration: 1 result card
- dashboard: 1 subject, detail visible
- account: 1 session, 2 consent rows
- deletion-job creation: **202**, job `72fa2531-2cbf-44c3-acdd-c163ab11692d`
- final `localStorage.length: 0`, final cache keys empty

Note: this full staging run happened before the final service-worker-only follow-up deployment. This does not invalidate it: `lc-v2.js` and all other application files are byte-identical between local and the final preview; only `sw.js` changed afterward. The final service worker was separately verified live on the final deployment.

### Accessibility/performance evidence

- Axe final: `scripts/reports/t2-evidence-2026-12-20/lc-axe-final.json`
  - all six pages: zero violations
  - only `color-contrast` incomplete items caused by complex/gradient backgrounds
- Lighthouse final: `scripts/reports/t2-evidence-2026-12-20/lc-lighthouse-final/*.json`
  - accessibility score **100/100** for `index`, `bat-dau`, `bao-cao-life-code`, `dashboard`, `account`, `timeline-cuoc-doi`
  - zero failing scored accessibility audits
- Manual contrast calculations: `scripts/reports/t2-evidence-2026-12-20/lc-contrast-ratios-final.json`
  - gold on bg `#d7b56d/#071018`: 9.78
  - muted on bg `#9fb0c3/#071018`: 8.64
  - muted-2 on bg `#7f91a5/#071018`: 5.93
  - muted-2 on bg-3 `#7f91a5/#101c28`: 5.33
  - ivory on bg `#eef4fb/#071018`: 17.30
  - button ink on gold `#161412/#d7b56d`: 9.38
  - home muted on navy `#a9bac9/#071018`: 9.63

### Supplemental security scans

These do not replace Team 1's report, but current frontend scans were clean:

- Gitleaks: `[]` (`scripts/reports/t2-evidence-2026-12-20/lc-gitleaks-final.json`)
- Semgrep external JS: zero results/errors (`scripts/reports/t2-evidence-2026-12-20/lc-semgrep-final.json`)
- Semgrep extracted inline page JS: zero results/errors (`scripts/reports/t2-evidence-2026-12-20/lc-semgrep-inline-final.json`)
- Trivy dependency scan: zero vulnerabilities in both package locks (`scripts/reports/t2-evidence-2026-12-20/lc-trivy-final-dev.json`)

---

## 3. Ticket-by-ticket report

### T2-01 — Cloudflare Pages preview, strict bundle, hostname-based API detection

**Status: PASS with deployment-method deviation.**

Implementation/evidence:

- `scripts/prepare-pages.sh:15-43` explicitly allowlists 27 root files, including `manifest.webmanifest` and `sw.js`; lines 55–89 fail the build on unexpected/hidden/symlinked files.
- `.github/workflows/deploy-pages.yml` now validates the 27-file bundle and requires `dist/manifest.webmanifest`, `dist/sw.js`, and `dist/_headers`.
- `package.json` and the workflow use wrangler `4.176.0`.
- `lc-v2.js:162-175` selects API base by hostname:
  - localhost/127.0.0.1 → same origin
  - `*.life-code-os.pages.dev` → staging Worker
  - `*.lifecode.iai.one` → production Worker
- Final deployed hash equality evidence is in `scripts/reports/t2-evidence-2026-12-20/lc-preview-final-hashes.json`. Examples:
  - `lc-v2.js`: local and remote SHA-256 `de0d9bfbc8694f3d1f3b9600b5d50b7a772e256f84f218f8b807b9f6822491d1`, 31,350 bytes
  - `sw.js`: local and remote SHA-256 `dae0b837c01ae81f24a8051638d4fff85d8a86d4d1662b41eac21ed232f7aa63`, 4,841 bytes
  - `manifest.webmanifest`: SHA-256 `a6148567ae25d5491047dfc6928d07e46fda6dd2897248514311d866d7be7986`, 644 bytes
  - `armillary.jpg`: SHA-256 `a03c6b72b29966b268f5352c0724f4894d256bd11a5a502190b1649c6f69891a`, 223,957 bytes
- Final live routes returned 200 (`scripts/reports/t2-evidence-2026-12-20/lc-final-preview-routes.txt`):
  - `/`, `/bat-dau`, `/bao-cao-life-code`, `/dashboard`, `/account`, `/timeline-cuoc-doi`
- `sw.js` is served as `application/javascript; charset=utf-8` with `cache-control: no-cache` (`scripts/reports/t2-evidence-2026-12-20/lc-final-preview-sw-headers.txt`).
- `_headers` is live: `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
- Real browser flow passed as detailed in section 2.

Deviation:

- The deploy was performed with the repository's own `npm run deploy:preview` script, not through GitHub Actions. The final manual deployment happened after external frontend commit `776b333` existed, so Pages metadata now correctly shows source `776b333` and the byte-for-byte hashes above match that exact working tree. Nevertheless the commit is still local/unpushed, the script is dirty-deploy-capable, and the **GitHub workflow was edited but not actually triggered**; workflow/provenance evidence therefore remains incomplete.
- The ticket text mentions a 25-file bundle. The correct final count is intentionally **27** because T2-11 adds exactly two public PWA files.

### T2-02 — Port `bat-dau`, `dashboard`, `account`, `timeline` to API v2

**Status: PASS.**

Evidence:

- Final grep over `bat-dau.html`, `dashboard.html`, `account.html`, `timeline-cuoc-doi.html`, and `lc-v2.js` finds no `/api/v1/life-code-data`, `/api/v1/timeline`, or `life-code-data` call. The only "legacy" match is the user-facing error copy for `422` in `lc-v2.js:63`.
- `bat-dau.html:127-139` implements explicit purpose-scoped consent and accessible status/error regions; lines 169–197 hold bilingual required/success/progress copy; the submit path calls `V2.runLevel1Flow` and redirects to the report page.
- `lc-v2.js:370-556` implements the complete v2 flow: session, subject, consent, CAS profile write, asynchronous analysis run, polling, report creation/read, synthesis, and local profile snapshot.
- Dashboard/account/timeline are exercised in the harness, not merely statically inspected:
  - dashboard rows/detail and data-coverage labels: `scripts/verify-e2e-browser.mjs:519-540`
  - account sessions/consent rows/modal/bilingual toggle: lines 542–560
  - timeline real API, keyboard, calibration: lines 562–608
- Staging evidence: dashboard subject/detail and account sessions/consents all passed in `scripts/reports/t2-evidence-2026-12-20/lc-staging-preview-e2e.json`.

### T2-03 — Firefox and physical device matrix

**Status: PARTIAL.**

What passed:

- `npm run e2e:browser` final result: chrome PASS, webkit PASS, firefox PASS.
- Required widths 320/390/768/1440 all have zero horizontal overflow for index and the ported pages.
- Dynamic report/dashboard/timeline viewport checks also have zero overflow.
- The WebKit run uses the cached shared Playwright module fallback path when the bare `playwright` package is not installed locally; this is a module-resolution detail, not a skipped browser. WebKit still actually launched and passed.

What is missing:

- No physical iPhone/iOS Safari evidence.
- No physical Android Chrome evidence.
- No physical macOS/Windows desktop browser screenshots.
- The ticket specifically requires device receipts plus screenshots. Those cannot be fabricated by this agent.

### T2-04 — WCAG 2.2 AA audit/remediation

**Status: PASS with disclosed measurement limits.**

Evidence:

- Keyboard/focus:
  - focus ring assertion `scripts/verify-e2e-browser.mjs:196-207`
  - menu Escape lines 228–232
  - deletion modal Escape lines 549–552
  - timeline slider keyboard behavior lines 576–579
  - CAS modal focus/inert/Escape/focus trap implemented in `bao-cao-life-code.html:596-676`
- Reduced motion:
  - harness lines 300–325 verifies media state, `scrollBehavior: auto`, orb animation `0s`, and skip-link transition `0s`.
- Reflow/zoom:
  - harness lines 328–355 tests all six core pages at **160 CSS px**, the strict layout analogue of 320 px at 200% zoom; all overflow values are zero.
- Async status/error live regions:
  - `bat-dau.html:138-139` uses `role="status"`/`role="alert"` with `aria-live="polite"`.
  - equivalent patterns exist in report/dashboard/account/timeline forms.
- Axe: zero violations on all six pages (`scripts/reports/t2-evidence-2026-12-20/lc-axe-final.json`).
- Lighthouse accessibility: 100/100 on all six pages (`scripts/reports/t2-evidence-2026-12-20/lc-lighthouse-final`).
- Color contrast: all measured foreground/background pairs meet or exceed 4.5:1 (`scripts/reports/t2-evidence-2026-12-20/lc-contrast-ratios-final.json`).

Disclosed limits:

- Axe reported `color-contrast` as *incomplete*, not as a violation, because gradients/complex backgrounds require manual review. The manual measurements above close those cases as far as static color pairs can.
- The browser zoom evidence is a layout-equivalent 160 CSS px proxy, not a literal operating-system/browser zoom UI gesture.
- This was automated/manual code review, not a screen-reader user study.

### T2-05 — Editorial review of 14-section Level 1 A/B content

**Status: PARTIAL / formal DoD blocked.**

Positive evidence:

- Staging D1 contains two distinct reports for the same subject/profile-update flow:
  - `b92f8723-e858-4ef6-b542-f5384d6785c3` — AN BINH, Life Path trace `22 → 4`
  - `0fa85e8c-5db2-41c6-bfdf-4566a669aa71` — LAN, Life Path trace `31 → 4`
- `scripts/reports/t2-evidence-2026-12-20/lc-staging-d01-goal-evidence.json` confirms:
  - AN BINH appears only in the first report; LAN only in the second.
  - the traces differ materially.
  - karmic missing-number groups and Personal Year values differ.
- `scripts/reports/t2-evidence-2026-12-20/lc-staging-editorial-scan.json` confirms both reports have exactly 14 chapter headings.
- The report markdown explicitly separates self-declared facts, deterministic formula/version traces, and reflection/action suggestions.
- The keyword scan's only sensitive hits were benign in context:
  - `định mệnh` occurs in the negation “Không dự đoán định mệnh…”
  - `chẩn đoán` occurs as the numerology-table label “bảng phụ chẩn đoán”, not as medical advice.
- The UI has the required agency controls: `bao-cao-life-code.html:750-751` implements “agree/disagree” feedback, and report actions are limited with `actions.slice(0, 3)` at line 331.

Blocking/partial items:

1. **No human Editorial Reviewer signoff exists.** The DoD explicitly requires a signed editorial review artifact; this agent cannot sign as that reviewer.
2. The 30-day actions are **not actually anchored to the user-entered goal** because of the backend contract/execution mismatch detailed in section 4. Both staging reports contain the fallback sentence “Vì hồ sơ chưa ghi nhận mục tiêu cá nhân…” even though the harness submitted a goal. This is directly visible in `scripts/reports/t2-evidence-2026-12-20/lc-staging-d01-goal-evidence.json`.
3. The editorial scan is supportive evidence only; it is not a substitute for reviewer judgment.

### T2-06 — CAS conflict recovery and visual semantic diff

**Status: PASS.**

Implementation:

- `bao-cao-life-code.html:583-587` detects `V2.isCasConflict(err)` and opens the conflict modal instead of showing a raw error.
- `bao-cao-life-code.html:596-676` implements modal focus, inert background, cancel, Escape, and focus trap.
- `bao-cao-life-code.html:635-649` implements “load latest & save again” by refreshing CAS state and re-executing the pending submission.
- `bao-cao-life-code.html:678-708` fetches and renders semantic diff rows with head/add/remove classes.
- `lc-v2.js:353-355` classifies 409/412/428 as CAS conflicts only for the profile-version operation.

Local evidence:

- Harness injects one CAS conflict and verifies modal, recovery, distinct provenance hashes, and colored diff rows: `scripts/verify-e2e-browser.mjs:452-470`.

Real staging evidence:

- `scripts/reports/t2-evidence-2026-12-20/lc-staging-cas-conflict.json`
  - two tabs shared the same subject on the real preview
  - one profile write was deliberately paused after its CAS read while the second tab wrote first
  - conflict modal became visible with the friendly Vietnamese explanation
  - recovery closed the modal and produced `analysisRunStatus: 202`
  - `apiErrors: []`, `pageErrors: []`
  - disposable subject `6cec279c-e092-4db5-bfaa-3c1987e97544` was tombstoned afterward; deletion job `da22bebb-986a-43bd-82c0-e24d21da8ffa` is pending
- The artifact field `reportEventuallyVisible: false` is not a product failure: the probe intentionally cleaned up immediately after the 202 recovery instead of waiting several minutes for the cron-driven report.

Snapshot immutability evidence:

- Both earlier A/B reports remain separate rows with separate IDs/content (`b92f8723…` and `0fa85e8c…`); updating a profile did not rewrite the old report row.

### T2-07 — Persist 30-day checklist check-ins to D1

**Status: PASS for user-visible behavior and write persistence; backend read-projection gap remains.**

Implementation:

- `bao-cao-life-code.html:358-394` lists/creates action plans and synchronizes up to three report actions.
- `bao-cao-life-code.html:408-429` writes checkbox changes through `V2.createCheckin` and reverts/displays an error on failure.
- `lc-v2.js:574-586` implements plan list/create.
- `lc-v2.js:596-616` writes the API check-in and maintains a clearly disclosed local mirror fallback.
- `bao-cao-life-code.html:334-348` is prepared to consume several possible future backend read shapes (`checkins`, `check_ins`, `latest_checkin`, milestone-level check-ins).
- The 403 copy is explicit at `bao-cao-life-code.html:282` and used at lines 391/426.

Evidence:

- Local harness verifies the checkbox survives a real page reload: `scripts/verify-e2e-browser.mjs:438-450`; final result `checkinPersistedAfterReload: true` on all three engines.
- Staging integrated flow saw `POST /api/v2/actions/{id}/check-ins` return 201.
- Dedicated staging proof `scripts/reports/t2-evidence-2026-12-20/lc-staging-checkin-probe.json`:
  - subject `26e2f910-74ab-4265-b795-27dbfaf193fc`
  - plan `a626fbce-2254-4a60-a2fa-39c57a6a20cc`
  - check-in `6e7bd1ba-d46c-44c3-aa4a-17b8c019ff49`
  - write status 201, status `completed`
  - exact row then verified in remote D1 with action ID, subject ID, notes, and timestamp.
- The same probe shows `GET /api/v2/subjects/{id}/plans` status 200 but `hasCheckins: false`; plan keys are only `id`, `subject_id`, `title`, `status`, `milestones`, `created_at`.

Backend gap behind the fallback:

- `workers/life-code-api/src/v2-router.mjs:2262-2284` does insert into `action_checkins`.
- `workers/life-code-api/src/v2-extended.mjs:2852-2878` reads only plan rows/milestones and never joins or projects `action_checkins`.
- Therefore the API is currently write-only for check-ins. The UI copy discloses this and the mirror fallback is intentional, but a backend read projection is still required for authoritative multi-device reload.

### T2-08 — Four frontend demos D01/D08/D09/D10 on staging

**Status: PARTIAL.**

| Demo | Functional evidence | Status |
|---|---|---|
| D01 — A/B profiles differ materially | `scripts/reports/t2-evidence-2026-12-20/lc-staging-preview-e2e.json` distinct report + 118-line semantic diff; `scripts/reports/t2-evidence-2026-12-20/lc-staging-d01-goal-evidence.json` distinct names/traces/content | **PASS functionally** |
| D08 — simultaneous edit/CAS recovery, old snapshot retained | `scripts/reports/t2-evidence-2026-12-20/lc-staging-cas-conflict.json`; report rows `b92f8723…` and `0fa85e8c…` remain separate | **PASS functionally** |
| D09 — mobile/desktop/keyboard/offline consistency | 3-engine local matrix, mobile-width zero overflow, keyboard assertions, offline shell; final live clean-URL offline proof `scripts/reports/t2-evidence-2026-12-20/lc-preview-offline-cleanurl.json` | **PASS functionally, but no physical-device photos** |
| D10 — export/revoke/expiry/access control | `scripts/reports/t2-evidence-2026-12-20/lc-staging-d10-export-probe2.json` proves export creation but no signed/download URL on staging | **BLOCKED** |

D10 precise staging result:

- Fresh fictional subject `26bf791b-c69e-44d9-93b4-3b856d518fc9`
- Run `b0e4c1e0-c96d-4f27-a514-e40ee667b3c0` completed in 208 seconds
- Report `0abb0015-b3fe-412b-870d-4f46cced2785` created and read; markdown SHA-256 `06e162c71fe5573bf159bb98dc6f407440fadfa56fdeb6dd003c690191019bfa`
- Export `9fe9d130-4e96-48f5-a759-cfe818e02ad4` returned 201 with only these keys: `artifact_id`, `bytes`, `format`, `id`, `release_status`, `status`
- No token, no expiry, no `signed_url`, no `download_url`, no `artifact_download_url`, no `export_download_url`
- Report withdrawal itself returned 200/`withdrawn`
- The unsigned artifact row itself does match the report content tree exactly in D1: `scripts/reports/t2-evidence-2026-12-20/lc-staging-d10-artifact-compare.json` shows both are 5,879 characters with SHA-256 `06e162c71fe5573bf159bb98dc6f407440fadfa56fdeb6dd003c690191019bfa` and `exact_match: true`.
- Because no signed URL exists on staging, signed download, missing-token rejection, post-revoke signed-link rejection, and expiry cannot be demonstrated there.

Why this is blocked:

- The currently deployed staging Worker is old. `wrangler deployments list --env staging` shows latest deployment activity on **2026-12-19T12:32–12:34Z**, before backend commit `ce77af86` existed.
- The pre-commit backend implementation exported only an unsigned artifact row (visible in the previous `7268abf` backend state around `workers/life-code-api/src/v2-extended.mjs` lines 1985–2054).
- The current committed backend implementation does contain signed export logic at `workers/life-code-api/src/v2-extended.mjs:2100-2217` and `workers/life-code-api/src/export-tokens.mjs`; its local tests now pass 3/3 (`scripts/reports/t2-evidence-2026-12-20/lc-t1-10-test-final.out`), including minting, expiry, consent revocation, and report withdrawal. However that implementation is not live on staging and is backend-owned/outside Team 2's permission to deploy or edit.
- The frontend report page currently implements local Blob Markdown/JSON export (`bao-cao-life-code.html:720-744`) and print/PDF, but it does not expose the unavailable signed-backend flow as a completed user feature.

Artifact-format deviation for all of T2-08:

- The ticket asks for video/photo plus Playwright trace. This session produced structured JSON/browser evidence but did not capture video or `.zip` traces. Therefore even the functionally passing demos should not be represented as fully satisfying the artifact-format portion of the ticket.

### T2-09 — VI/EN bilingual Level 1 flow

**Status: PASS.**

Implementation/evidence:

- Shared runtime `lc-v2.js:27-78` defines VI/EN progress and HTTP-error strings including 401/403/409/413/422/428/429/500.
- `lc-v2.js:115-151` applies static `data-en`, placeholder, and aria-label translations, updates `<html lang>`, persists `lc_locale`, and emits `lc:localechange`.
- Index locale persistence is asserted at `scripts/verify-e2e-browser.mjs:239-242`.
- Dashboard/account/timeline bilingual toggles pass on all three engines in `scripts/reports/t2-evidence-2026-12-20/lc-e2e-final.json`.
- Dedicated probe `scripts/reports/t2-evidence-2026-12-20/lc-bilingual-check.json`:
  - onboarding `<html lang>` switches to `en` and back to `vi`
  - onboarding English error: “Please enter your name, birth date, and explicitly consent before continuing.”
  - report English error: “Please enter name, birth date, and explicit consent.”
  - no page errors

### T2-10 — Real 0–99 multi-system timeline and calibration form

**Status: PASS** (implemented ahead of its Sprint-2 position).

Implementation/evidence:

- `timeline-cuoc-doi.html` copy explicitly says the chart uses `POST /api/v2/timeline/0-99` and is not a fixed-fate prediction.
- SVG chart has `role="slider"`, `aria-valuemin/max/now/text`, and keyboard support:
  - markup around line 105
  - `aria-valuenow` update at lines 268–270
  - keyboard arrows/Home/End at lines 378–392
- `timeline-cuoc-doi.html:332-364` calls `V2.fetchTimeline099`; lines 277–321 render six detail cards, convergence windows, and calibration comparisons.
- Local harness verifies three SVG lines, detail cards, three window columns, slider/arrow/click selection, event add/recalculate, dynamic overflow, and bilingual labels: `scripts/verify-e2e-browser.mjs:562-608`.
- Real staging evidence:
  - timeline detail cards 6
  - convergence windows 26
  - `ariaNow: "34"`
  - calibration cards 1

### T2-11 — PWA, self-erasing privacy cache, print/PDF

**Status: PASS.**

Implementation/evidence:

- `manifest.webmanifest` is present and linked from the six core pages.
- `lc-v2.js:771-788` registers `/sw.js` automatically on HTTPS/localhost.
- `sw.js:10-25` caches only static shell assets; line 109 explicitly bypasses API traffic.
- Consented report snapshots are separately written only after consent by `lc-v2.js:618-639`.
- `lc-v2.js:666-708` clears localStorage, sessionStorage, Cache Storage, IndexedDB, and notifies the service worker; `lc-v2.js:722-747` combines backend consent revocation/deletion-job creation with that local wipe.
- Harness assertions prove the wipe: `scripts/verify-e2e-browser.mjs:617-629`; final result `revokeAndDeleteClearedState: true` on all engines.
- Print metadata is populated at `bao-cao-life-code.html:503-515`; print button/beforeprint expansion at lines 745–748; print CSS at `style.css:1977-2035`.
- Harness print evidence includes metadata, hidden intake, expanded chapters, and a 3,363,087-byte Chrome PDF.

Important live bug found and fixed during final verification:

1. Cloudflare Pages redirects `/bat-dau.html` to clean `/bat-dau`.
2. The initial service worker cached redirected response objects; offline reload of the clean URL failed on preview even though it passed locally.
3. `sw.js` was fixed to:
   - use cache version `lc-shell-v2` (`sw.js:8`)
   - sanitize redirected shell responses before caching (`sw.js:27-40`)
   - map extensionless clean URLs back to `.html` cache keys (`sw.js:71-85`)
   - use that alias during offline navigation fallback (`sw.js:111-124`)
4. Final live proof `scripts/reports/t2-evidence-2026-12-20/lc-preview-offline-cleanurl.json` (rerun successfully against the final `f3f79b1e` deployment):
   - online URL became `https://preview.life-code-os.pages.dev/bat-dau`
   - cache `lc-shell-v2` contained all expected shell keys
   - with the browser offline, direct navigation to `/bat-dau` still rendered `#onboardingForm`
   - title/heading were the real onboarding shell
   - zero page errors

---

## 4. Backend gaps/root causes requiring Team 1/ops action

### 4.1 User-entered goals cannot reach report actions end-to-end

This is now precisely root-caused; it is not a frontend rendering bug.

1. The report form collects a goal array at `bao-cao-life-code.html:550`.
2. The frontend currently sends it in two scalar-compatible forms:
   - `metadata.goals` becomes a joined string, not an array: `lc-v2.js:425-429`
   - analysis options contain `goal_1`, not `user_goals`: `lc-v2.js:460-464`
3. The orchestrator only reads:
   - `options.user_goals` if it is an array, or
   - `profile.metadata.goals` if it is an array  
   at `workers/life-code-api/src/orchestrator/level1-orchestrator.mjs:127-131`.
4. The backend shallow-object sanitizer accepts scalar values only and rejects arrays with 400: `workers/life-code-api/src/v2-router.mjs:483-514`. It is used for profile metadata at lines 1563–1566 and analysis options at lines 2464–2467. Thus the exact array shapes the orchestrator expects cannot currently be submitted through those API surfaces.
5. Even if metadata somehow survived, the async job does not pass profile metadata to the orchestrator at all. `workers/life-code-api/src/jobs.mjs:148-157` passes only `id`, `full_name`, `birth_date`, `birth_time`, and `gender`, plus `options`.
6. Smoking-gun staging evidence: `scripts/reports/t2-evidence-2026-12-20/lc-staging-d01-goal-evidence.json` shows both reports contain the fallback text “Vì hồ sơ chưa ghi nhận mục tiêu cá nhân…” and neither submitted goal string appears.

The same core mismatch exists both in the pre-commit backend state and in current commit `ce77af86` (`workers/life-code-api/src/jobs.mjs` lines 148–157 and the same orchestrator logic), so it is not an artifact of the concurrent backend commit.

Required backend contract decision: either accept a bounded `user_goals` array in analysis options and pass it through, or define a scalar/delimited goal contract and update the orchestrator to consume it; then pass profile metadata into the job if metadata is intended as a fallback.

### 4.2 Check-ins are durable but write-only

- Write path exists and inserts rows: `workers/life-code-api/src/v2-router.mjs:2188-2284`.
- Read projection omits them: `workers/life-code-api/src/v2-extended.mjs:2852-2878`.
- Verified live with `scripts/reports/t2-evidence-2026-12-20/lc-staging-checkin-probe.json` and direct D1 query.

Required backend addition: include latest check-in or bounded check-in collection in `GET /subjects/{id}/plans` (or add a dedicated read endpoint), with the same owner/grant authorization semantics.

### 4.3 Signed export links are not deployed to staging

- The backend implementation now exists in local commit `ce77af86` (`workers/life-code-api/src/export-tokens.mjs`, `workers/life-code-api/src/v2-extended.mjs:2100-2217`), and `node --test workers/life-code-api/tests/t1-10-signed-exports.test.mjs` passes 3/3 (`scripts/reports/t2-evidence-2026-12-20/lc-t1-10-test-final.out`).
- The live staging Worker is still the older deployment from 2026-12-19 and returns no signed URL/token/expiry, proven by `scripts/reports/t2-evidence-2026-12-20/lc-staging-d10-export-probe2.json`.
- Therefore D10 cannot be completed on staging until backend/ops deploys the current signed-export implementation and migration/configuration.

### 4.4 Staging asynchronous latency and deletion-job execution

- Real staging analysis latency observed:
  - integrated run A: about 4 minutes 3 seconds
  - integrated run B: about 4 minutes 52 seconds
  - D10 probe run: 208 seconds (about 3 minutes 28 seconds)
- The frontend tolerated this correctly; polling did not break and the staging E2E passed. `lc-v2.js:473-480` now treats staging as legitimately asynchronous with a 6.5-minute bound and bilingual explanatory copy.
- Deletion jobs do not self-complete on staging. They remain `pending` unless an operator/consumer advances them. The UI correctly reports pending status; local browser data is wiped immediately.

---

## 5. Remaining deviations and limitations

1. **No push/workflow run.** Team 2 did not commit, but external local backend/frontend commits now exist and remain unpushed. The Pages deploy used the project's dirty-deploy-capable preview script, not the GitHub Actions workflow.
2. **No physical-device receipts.** iOS Safari/Android hardware and screenshot evidence remain open.
3. **No video/photo/Playwright trace artifacts for T2-08.** JSON evidence is detailed, but the artifact format requested by the ticket is incomplete.
4. **No human Editorial Reviewer signoff.** T2-05 cannot be formally closed.
5. **User-goal actions are not yet correct.** Backend contract/execution must be fixed before editorial item 4 can pass.
6. **200% zoom evidence is a strict 160 CSS px layout proxy**, not a physical browser-chrome zoom gesture capture.
7. **D10 natural 15-minute expiry was not waited out.** More importantly, staging does not yet expose signed tokens/URLs at all.
8. **WebKit uses the shared cached Playwright module fallback path** when bare `playwright` is unavailable, but it is still a real WebKit run and it passed.
9. **The full staging E2E predates the final service-worker-only deployment.** This is acceptable because final hash comparison proves every application file except `sw.js` is identical, and the final sw was separately verified live; it is disclosed for exactness.
10. **No screen-reader user study.** Accessibility evidence is automated/manual code verification, not lived assistive-technology testing.

---

## 6. Staging test-data disclosure

All Team 2-created personal data used fictional sample identities such as `AN BINH` / `LAN`, birth date `1990-01-02`, and probe labels. No real user data was intentionally created.

Rows/subjects created by this final verification effort:

| Subject | State | Notes |
|---|---|---|
| `82f7f857-183d-49d0-8927-1dbeefeb3bbc` | **active** | First staging harness subject; cleanup did not complete. Should be removed by ops/backend owner. |
| `9da1cca5-2aec-4cc3-856e-879e233054f7` | `deleted` tombstone | Integrated preview E2E subject; deletion job `72fa2531-2cbf-44c3-acdd-c163ab11692d` pending. Reports `b92f8723-e858-4ef6-b542-f5384d6785c3` and `0fa85e8c-5db2-41c6-bfdf-4566a669aa71` still present pending deletion execution. |
| `1f1041e9-2787-4a7b-b6af-7acd8b37772b` | `deleted` tombstone | First CAS probe iteration; deletion job `7404ae2b-4fe3-4f36-a9e6-58d1e4167118` pending. |
| `6cec279c-e092-4db5-bfaa-3c1987e97544` | `deleted` tombstone | Final clean CAS conflict probe; deletion job `da22bebb-986a-43bd-82c0-e24d21da8ffa` pending. |
| `26e2f910-74ab-4265-b795-27dbfaf193fc` | `deleted` tombstone | Check-in persistence probe; deletion job `cc871da8-62b8-4e25-9eb0-4362a1d9179f` pending. Check-in row `6e7bd1ba-d46c-44c3-aa4a-17b8c019ff49` was verified before deletion execution. |
| `c2409d19-8442-425f-9cb1-f646f2272b43` | `deleted` tombstone | First D10 probe; deletion job `8ae19b86-9049-42cb-9925-716cec6ca150` pending. Report `cd662c4a-360f-496c-ad96-35898843d092` remains draft because the first probe errored before withdrawal. |
| `26bf791b-c69e-44d9-93b4-3b856d518fc9` | `deleted` tombstone | Final D10 probe; deletion job `a10451bd-a96a-4db9-affa-7f6a3cd4cab4` pending. Report `0abb0015-b3fe-412b-870d-4f46cced2785` is withdrawn; export `9fe9d130-4e96-48f5-a759-cfe818e02ad4` has no signed URL. |

There are also several active subjects created before 08:02 UTC by other agents/processes. Team 2 did not touch or clean those because ownership could not be established.

Ops follow-up: advance or otherwise process the pending deletion jobs above, especially the accidental active subject `82f7f857-183d-49d0-8927-1dbeefeb3bbc`.

---

## 7. Uncommitted file inventory and ownership boundary

### Team 2 implementation files — now locally committed externally, not dirty

The final frontend implementation is contained in local commit `776b3331952896ec912dda40aafb94583831d2fa` (`feat(ui): sprint 1 frontend — page ports, WCAG 2.2 AA, bilingual, PWA, extended multi-engine e2e`, 2026-12-20T15:57:10+07:00). Team 2 did not run the commit command, but the shared worktree now contains that commit. It includes:

- `.github/workflows/deploy-pages.yml`
- `_headers`
- `account.html`
- `app.js`
- `bao-cao-life-code.html`
- `bat-dau.html`
- `dashboard.html`
- `index.html`
- `lc-home.css`
- `lc-v2.js`
- `manifest.webmanifest`
- `scripts/prepare-pages.sh`
- `scripts/verify-e2e-browser.mjs`
- `site.js`
- `style.css`
- `sw.js`
- `timeline-cuoc-doi.html`

### Actually uncommitted at final report time

Only the report deliverables remain uncommitted:

- `scripts/reports/T2-final-report-2026-12-20.md`
- `scripts/reports/t2-evidence-2026-12-20/` — copied evidence artifacts referenced by this report (about 1.2 MB, mostly Lighthouse JSON)

### Backend/other-team-owned files

There are **no backend-owned uncommitted files left in `git status` after the concurrent backend commit**. Commit `ce77af86e950f7e8bbc1621259c538185c8990d6` (2026-12-20T15:49:45+07:00, message `feat(api): sprint 1 backend — real OIDC+PKCE, signed exports, golden oracles, security baseline`) captured the backend source/tests/migrations, Team 1 scripts/report, and the root `package.json`/`package-lock.json` wrangler alignment. Team 2 did not create that commit and must not revert it.

The branch is currently **ahead of origin by 2 local commits** (`ce77af86`, then `776b333`). Neither commit has been pushed by Team 2.

---

## 8. Recommended handoff actions

1. **Backend/Team 1:** decide and implement the authoritative user-goal contract, then pass it through analysis jobs; verify report actions quote the submitted goal on staging.
2. **Backend/Team 1:** add a check-in read projection or endpoint so reload/multi-device state is authoritative rather than mirror-backed.
3. **Backend/ops:** deploy the signed-export Worker implementation and migration/config to staging, then rerun D10. Do not mark D10 complete from local tests alone.
4. **Ops:** process pending deletion jobs and remove the accidental active fictional subject listed in section 6.
5. **QA/human reviewer:** perform the real-device matrix, capture screenshots/traces/video, and provide the Editorial Reviewer signoff required by T2-05/T2-08.
6. **Release owner:** only after the above, decide whether to commit the report/evidence artifacts, push the existing backend/frontend commits as appropriate, deploy the backend Worker to staging, and trigger the GitHub Pages workflow so future deployment provenance is remote-commit-backed rather than manually deployed.
