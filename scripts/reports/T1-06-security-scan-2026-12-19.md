# T1-06 Security Scan — Static Scans and Staging HTTP Probes

**Ticket:** T1-06  
**Requested report date/path:** 2026-12-19, `scripts/reports/T1-06-security-scan-2026-12-19.md`  
**Probe execution time (UTC):** 2026-12-20T06:49:19Z  
**Overall verdict:** **FAIL** — the live authentication/CORS/idempotency checks passed, but (1) raw Gitleaks output is not zero, (2) Trivy reports high-severity vulnerabilities in the development/deploy dependency tree, and (3) GET requests to the legacy v1 endpoints return 404 rather than the stated 422 expectation.

> Read-only verification constraint observed by this verification session: it edited no source file and created no commit. Its only repository write was this report file (plus creation of its parent `scripts/reports/` directory). Scanner/probe working artifacts were written under `/tmp/t1-06-security-scan`. **Concurrency caveat:** unrelated uncommitted changes began appearing in the shared worktree while/after the scans ran (first observed at validation time); they were not made by this session and are outside the clean-HEAD scan baseline below.

## 1. Scope and baseline

| Item | Value |
|---|---|
| Repository | `/Users/tranhatam/Documents/Devnewproject/Life-Code-OS/.worktree/runtime` |
| Branch | `feat/runtime-trust-core-l1` |
| HEAD | `7268abfac98055eabcfdd5f9281ce62389c23f71` |
| Origin | `git@github.com:tranhatam-collab/Life-Code-OS.git` |
| Pre-report working tree | Clean (`git status --short --branch` showed no modified/untracked project files before report creation) |
| Staging worker | `https://life-code-api-staging.tranhatam.workers.dev` |
| Probe constraint | No `x-forwarded-*` header was sent by the probe harness; only the explicit headers shown in each transcript were sent. |
| Scanner config/baseline files | No `.gitleaks.toml`, `.gitleaksignore`, `.semgrepignore`, or `.trivyignore` found in the checkout. Results below are un-baselined raw scanner output. |

Relevant implementation references used only for interpretation (not modified): `workers/life-code-api/src/index.js` lines 1079-1084 (mutating disallowed-origin rejection), 1251-1291 (OPTIONS handling), 1889-1903 (Idempotency-Key validation), 2754-2757 (profile auth), 2785-2799 (non-POST v1 fallthrough), 2805-2811 and 2826-2832 (POST legacy-disable responses), 3306-3320 (life-code-data auth), and `workers/life-code-api/src/gateway/http-headers.mjs` lines 22-37 (`Access-Control-Allow-Origin` emitted only for allowed origins).

## 2. Tool availability and versions

| Tool | Path | Version / status | Used? |
|---|---|---|---|
| Semgrep | `/Users/tranhatam/.local/bin/semgrep` | `1.179.0` | Yes |
| Gitleaks | `/Users/tranhatam/.local/bin/gitleaks` | `8.30.1` | Yes |
| Trivy | `/Users/tranhatam/.local/bin/trivy` | `0.77.0`; vulnerability DB schema 2, updated `2026-12-19 19:08:14 +0000 UTC`, downloaded `2026-12-20 01:41:17 +0000 UTC` | Yes |
| curl | `/usr/bin/curl` | `curl 8.7.1 (x86_64-apple-darwin25.0)` | Yes, HTTP probes |
| jq | `/usr/bin/jq` | `jq-1.7.1-apple` | Available; parsing was done with Python instead |
| npx | `/Users/tranhatam/.volta/bin/npx` | `11.16.0` | Not needed |
| pipx | — | Missing | Not needed; nothing installed |
| brew | — | Missing | Not needed; nothing installed |

No requested scanner was `NOT_CHECKED`: Semgrep, Gitleaks, and Trivy were all present and executed. Nothing was installed globally or otherwise.

## 3. Static security scans

### 3.1 Gitleaks

Commands executed from the repository root:

````shell
gitleaks git --redact=100 --report-format json --report-path /tmp/t1-06-security-scan/gitleaks-git.json .
````

Exit code: `1`. Result: 102 commits scanned across repository refs, ~69.49 MB scanned, **42 findings**.

````shell
gitleaks git --log-opts HEAD --redact=100 --report-format json --report-path /tmp/t1-06-security-scan/gitleaks-git-head.json .
````

Exit code: `1`. Result: 80 commits reachable from the current branch HEAD scanned, ~2.06 MB scanned, **3 findings**.

````shell
gitleaks dir --redact=100 --report-format json --report-path /tmp/t1-06-security-scan/gitleaks-dir.json .
````

Exit code: `1`. Result: current working tree scan, ~1.87 MB scanned, **3 findings**.

Gitleaks was run with `--redact=100`; secret-like values are **not reproduced** in this report. The non-zero exit codes are expected whenever Gitleaks emits any finding.

#### Current HEAD / working-tree findings

| File:line in current tree | Rule | Count for file in current-branch history scan | Contextual triage (value redacted) |
|---|---:|---:|---|
| `workers/life-code-api/tests/be-p0-security.test.mjs:6976` | `generic-api-key` | 2 | Test-only monitor key assignment in security tests; no production/service credential context. |
| `workers/life-code-api/tests/be-p0-security.test.mjs:10079` | `generic-api-key` | 2 | WebSocket handshake test header fixture; no production/service credential context. |
| `workers/life-code-api/tests/wave2-l1-slice.test.mjs:232` | `generic-api-key` | 1 | Local idempotency-key test fixture in an automated test; no production/service credential context. |

The same three files account for all findings in both the current-branch history scan and the working-tree scan. They appear to be test-data false positives based on surrounding variable/header names, but they still mean the raw scanner result is **not zero**. No allowlist/baseline was added because this ticket is read-only.

#### All-refs historical scan reconciliation

| Commit | Ancestor of current HEAD? | Findings | Subject |
|---|---:|---:|---|
| `1ea8ad95250ba975bb535f0b2895c43bc11173bd` | yes | 1 | feat(report): implement Wave 3 14-section report, claim graph, outbox queue, and E2E staging suite |
| `a694af92a8c91fac51d415ffca0ceeb15626a834` | yes | 2 | feat(backend): complete BE-01..BE-10 packages, migrations 011-015, and 232 automated tests |
| `b86541e7c148aac23ddfc289bb09d88157119f10` | no | 2 | docs(planning): reconcile master plan 2026-10-30-r3, lock decisions and sprint queue (Wave 0) |
| `a0a3bd64cc20dc07c054d4979d44dafc684ee7e0` | no | 37 | Integrate complete Life Code OS plans for audit |

Interpretation: the unscoped `gitleaks git` command scanned all repository refs, not just the current branch. Thirty-nine of the 42 all-ref findings are on two commits that are **not ancestors** of the current HEAD and are mostly duplicated archived planning/OpenAPI artifacts. The three remaining findings are the current test fixtures listed above. The archived side-ref matches include JSON keys named `key`/`idempotency_key` and generated OpenAPI file hashes or checksums; because values are redacted and those files are not in HEAD, they are treated as scanner noise rather than evidence of a live credential, but the raw all-ref scan still fails the zero-finding expectation.

<details><summary>All-ref finding paths (values redacted; lines refer to blobs at their respective commits)</summary>

| File | In current HEAD? | Findings | Example reported line |
|---|---:|---:|---:|
| `docs/upgrade/2026-10-20/02_Tri_thuc_HNH/METHOD_PASSPORTS.json` | no | 1 | 233 |
| `docs/upgrade/2026-10-20/02_Tri_thuc_HNH/METHOD_RELEASE_REGISTRY_V2.json` | no | 1 | 134 |
| `docs/upgrade/2026-10-20/03_Du_lieu_Phep_tinh/examples/JobEnvelope.example.json` | no | 1 | 11 |
| `docs/upgrade/2026-10-20/04_Backend_API/openapi.resolved.json` | no | 5 | 17 |
| `docs/upgrade/2026-10-20/04_Backend_API/openapi.resolved.yaml` | no | 5 | 17 |
| `docs/upgrade/2026-10-20/INDEX.html` | no | 5 | 4 |
| `docs/upgrade/2026-10-29-r2/methods/METHOD_RESEARCH_PACKETS.json` | no | 2 | 84 |
| `docs/upgrade/2026-10-29/backend/FORMULA_METHOD_EXECUTION_MATRIX.json` | no | 2 | 91 |
| `docs/upgrade/2026-10-29/evidence/READ_COVERAGE_PRODUCT.json` | no | 1 | 368 |
| `docs/upgrade/2026-10-29/execution/TASK_DEV_CONTRACTS.json` | no | 2 | 32629 |
| `docs/upgrade/sources/2026-10-11/package/02_Tri_thuc_HNH/METHOD_PASSPORTS.json` | no | 1 | 233 |
| `docs/upgrade/sources/2026-10-11/package/03_Du_lieu_Phep_tinh/examples/JobEnvelope.example.json` | no | 1 | 10 |
| `docs/upgrade/sources/2026-10-29/v2/package/LIFE_CODE_OS_V2_2026-10-20/01_BASELINE/2026-10-11/02_Tri_thuc_HNH/METHOD_PASSPORTS.json` | no | 1 | 233 |
| `docs/upgrade/sources/2026-10-29/v2/package/LIFE_CODE_OS_V2_2026-10-20/01_BASELINE/2026-10-11/03_Du_lieu_Phep_tinh/examples/JobEnvelope.example.json` | no | 1 | 10 |
| `docs/upgrade/sources/2026-10-29/v2/package/LIFE_CODE_OS_V2_2026-10-20/04_KNOWLEDGE/METHOD_PASSPORT_UPGRADES.json` | no | 1 | 274 |
| `docs/upgrade/sources/2026-10-29/v2/package/Life_Code_OS_V2_Additive_Import_2026-10-20.patch` | no | 3 | 28318 |
| `docs/upgrade/sources/2026-10-29/v3/package/LIFE_CODE_OS_ALL_IN_ONE_V3_2026-10-29/01_BASELINES/V2_EXPORT/LIFE_CODE_OS_V2_2026-10-20/01_BASELINE/2026-10-11/02_Tri_thuc_HNH/METHOD_PASSPORTS.json` | no | 1 | 233 |
| `docs/upgrade/sources/2026-10-29/v3/package/LIFE_CODE_OS_ALL_IN_ONE_V3_2026-10-29/01_BASELINES/V2_EXPORT/LIFE_CODE_OS_V2_2026-10-20/01_BASELINE/2026-10-11/03_Du_lieu_Phep_tinh/examples/JobEnvelope.example.json` | no | 1 | 10 |
| `docs/upgrade/sources/2026-10-29/v3/package/LIFE_CODE_OS_ALL_IN_ONE_V3_2026-10-29/01_BASELINES/V2_EXPORT/LIFE_CODE_OS_V2_2026-10-20/04_KNOWLEDGE/METHOD_PASSPORT_UPGRADES.json` | no | 1 | 274 |
| `docs/upgrade/sources/2026-10-29/v3/package/LIFE_CODE_OS_ALL_IN_ONE_V3_2026-10-29/01_BASELINES/V2_EXPORT/Life_Code_OS_V2_Additive_Import_2026-10-20.patch` | no | 3 | 28318 |
| `workers/life-code-api/tests/be-p0-security.test.mjs` | yes | 2 | 6964 |
| `workers/life-code-api/tests/wave2-l1-slice.test.mjs` | yes | 1 | 280 |

</details>

**Gitleaks check result:** **FAIL vs the ticket expectation of zero raw leaks**. Manual contextual triage did not identify a production credential in the current tree; the raw findings are test fixtures/archival scanner noise. This distinction does not make the scanner output zero.

### 3.2 Semgrep

Commands executed:

````shell
semgrep scan --config p/javascript --metrics off --disable-version-check --json --output /tmp/t1-06-security-scan/semgrep-p-javascript.json workers/life-code-api/src/
````

Exit code: `0`. Registry pack `p/javascript`: 68 JavaScript rules run against 26/26 source files, ~100% parsed, **0 findings** and **0 scan errors**.

````shell
semgrep scan --config p/security-audit --metrics off --disable-version-check --json --output /tmp/t1-06-security-scan/semgrep-p-security-audit.json workers/life-code-api/src/
````

Exit code: `0`. Supplemental security-focused registry pack `p/security-audit`: 22 applicable JavaScript/multilang rules run against 26/26 source files, ~100% parsed, **0 findings** and **0 scan errors**.

| Ruleset | ERROR | WARNING | INFO | Total findings | Scanner errors |
|---|---:|---:|---:|---:|---:|
| `p/javascript` | 0 | 0 | 0 | 0 | 0 |
| `p/security-audit` | 0 | 0 | 0 | 0 | 0 |

**Semgrep check result:** **PASS** — no findings in either ruleset. Semgrep reported that scanning was limited to files tracked by git; all 26 files in the requested `workers/life-code-api/src/` target were scanned and parsed.

### 3.3 Trivy filesystem scan

An initial default scan was run without development dependencies:

````shell
trivy filesystem --scanners vuln,secret --format json --output /tmp/t1-06-security-scan/trivy-fs.json --no-progress --skip-dirs .wrangler --skip-dirs dist --skip-dirs node_modules --skip-dirs workers/life-code-api/.wrangler --skip-dirs workers/life-code-api/node_modules .
````

Exit code: `0`. That scan suppressed dev dependencies and therefore produced vulnerability results only for the worker production lockfile. Because the root lockfile consists of dev/deploy tooling, the authoritative scan was rerun with `--include-dev-deps`:

````shell
trivy filesystem --scanners vuln,secret --include-dev-deps --format json --output /tmp/t1-06-security-scan/trivy-fs-include-dev.json --no-progress --skip-dirs .wrangler --skip-dirs dist --skip-dirs node_modules --skip-dirs workers/life-code-api/.wrangler --skip-dirs workers/life-code-api/node_modules .
````

Exit code: `0`. Important: Trivy exits 0 here because no `--exit-code` threshold was set; exit 0 does **not** mean zero vulnerabilities.

| Lockfile target | Packages | Vulnerabilities | Secret findings |
|---|---:|---:|---:|
| `package-lock.json` | 89 | 37 | 0 |
| `workers/life-code-api/package-lock.json` | 1 | 0 | 0 |

Severity totals for the authoritative include-dev scan: CRITICAL 0, HIGH 15, MEDIUM 16, LOW 6, UNKNOWN 0; secret findings 0.

Dependency context: root `package.json` has only dev dependency `wrangler` (`^4.77.0`, locked to `4.78.0`). The vulnerable packages are development/deploy-toolchain transitive dependencies: `wrangler@4.78.0` directly uses `esbuild@0.27.3`; `wrangler` uses `miniflare@4.20260317.3`, which uses `undici@7.24.4`, `ws@8.18.0`, and `sharp@0.34.5`; `sharp` uses `semver@7.7.4`. The worker runtime lockfile (`workers/life-code-api/package-lock.json`) contains one production package (`astronomy-engine`) and had zero vulnerabilities in this scan.

<details><summary>Full Trivy vulnerability inventory (37 entries)</summary>

| Target | Severity | Package | Installed | Fixed | ID | Title |
|---|---|---|---|---|---|---|
| `package-lock.json` | HIGH | `sharp` | `0.34.5` | `0.35.0` | `GHSA-f88m-g3jw-g9cj` | sharp inherited vulnerabilities in libvips: CVE-2026-33327, CVE-2026-33328, CVE-2026-35590, CVE-2026-35591 |
| `package-lock.json` | HIGH | `sharp` | `0.34.5` | `0.35.4` | `GHSA-rgj7-g3m4-5g8c` | sharp: Vulnerabilities in libheif: GHSA-g89c-p67h-r497 and GHSA-2jg2-4ch7-h545 |
| `package-lock.json` | HIGH | `sharp` | `0.34.5` | `0.35.5` | `GHSA-wq5f-xc86-pv6w` | sharp : Vulnerability in librsvg dependency CVE-2026-96889 |
| `package-lock.json` | HIGH | `undici` | `7.24.4` | `6.29.1, 7.30.1, 8.12.2` | `CVE-2026-109383` | undici: undici: Certificate validation bypass via dropped TLS options in Agent |
| `package-lock.json` | HIGH | `undici` | `7.24.4` | `7.30.1, 8.12.2` | `CVE-2026-109829` | undici: undici: Cache poisoning and information disclosure via improper cross-origin redirect caching |
| `package-lock.json` | HIGH | `undici` | `7.24.4` | `6.29.1, 7.30.1, 8.12.2` | `CVE-2026-109869` | undici: undici: Denial of Service via unhandled stream error on excessive content encodings |
| `package-lock.json` | HIGH | `undici` | `7.24.4` | `6.27.0, 7.28.0, 8.5.0` | `CVE-2026-12151` | undici: undici: Denial of Service due to unbounded memory growth via WebSocket frames |
| `package-lock.json` | HIGH | `undici` | `7.24.4` | `7.29.0, 8.9.0` | `CVE-2026-13697` | undici: undici: Information disclosure and Denial of Service via malformed Cache-Control directives |
| `package-lock.json` | HIGH | `undici` | `7.24.4` | `6.28.1, 7.29.1, 8.10.2` | `CVE-2026-19534` | undici: undici: Denial of Service via unrequested WebSocket subprotocol |
| `package-lock.json` | HIGH | `undici` | `7.24.4` | `7.28.0, 8.2.0` | `CVE-2026-6734` | undici: undici: Information disclosure and data integrity issues due to incorrect Socks5ProxyAgent connection routing |
| `package-lock.json` | HIGH | `undici` | `7.24.4` | `7.29.1, 8.10.2` | `CVE-2026-84961` | undici: undici: TLS certificate validation bypass in BalancedPool via dropped connect options |
| `package-lock.json` | HIGH | `undici` | `7.24.4` | `6.29.1, 7.30.1, 8.12.2` | `CVE-2026-87018` | undici: undici: Denial of Service via TLS renegotiation with mismatched certificate |
| `package-lock.json` | HIGH | `undici` | `7.24.4` | `7.28.0, 8.5.0` | `CVE-2026-9697` | undici: undici: Man-in-the-Middle attack via ignored TLS options with SOCKS5 proxy |
| `package-lock.json` | HIGH | `ws` | `8.18.0` | `5.2.8, 6.2.7, 7.5.14, 8.23.0` | `CVE-2026-140009` | ws: ws: Denial of Service via unbounded Pong response buffering |
| `package-lock.json` | HIGH | `ws` | `8.18.0` | `5.2.5, 6.2.4, 7.5.11, 8.21.0` | `CVE-2026-48779` | ws: ws: Denial of Service via memory exhaustion from small WebSocket fragments |
| `package-lock.json` | MEDIUM | `semver` | `7.7.4` | `5.7.3, 6.3.2, 7.8.6` | `CVE-2026-137201` | node-semver is the semver parser for node. Prior to versions 5.7.3, 6. ... |
| `package-lock.json` | MEDIUM | `undici` | `7.24.4` | `7.30.1, 8.12.2` | `CVE-2026-109841` | undici: undici: Subresource Integrity bypass via non-lowercase algorithm tokens |
| `package-lock.json` | MEDIUM | `undici` | `7.24.4` | `6.29.1, 7.30.1, 8.12.2` | `CVE-2026-109924` | undici: undici: Denial of Service via memory exhaustion in EventSource client |
| `package-lock.json` | MEDIUM | `undici` | `7.24.4` | `6.29.1, 7.30.1, 8.12.2` | `CVE-2026-109932` | undici: undici: Denial of Service via unbounded WebSocket PONG buffering |
| `package-lock.json` | MEDIUM | `undici` | `7.24.4` | `7.29.0, 8.9.0` | `CVE-2026-14643` | undici: undici: Cross-user information disclosure due to improper Cache-Control directive parsing |
| `package-lock.json` | MEDIUM | `undici` | `7.24.4` | `6.28.0, 7.29.0, 8.9.0` | `CVE-2026-15157` | undici: undici: HTTP header injection via unvalidated blob-like body type property |
| `package-lock.json` | MEDIUM | `undici` | `7.24.4` | `6.28.0, 7.29.0, 8.9.0` | `CVE-2026-16728` | undici: undici: Response desynchronization via retry interceptor with mismatched Content-Length |
| `package-lock.json` | MEDIUM | `undici` | `7.24.4` | `6.28.0, 7.29.0, 8.9.0` | `CVE-2026-16729` | undici: Undici: Cookie attribute injection allows bypassing security protections |
| `package-lock.json` | MEDIUM | `undici` | `7.24.4` | `7.29.1, 8.10.2` | `CVE-2026-18149` | undici: undici: Denial of Service due to orphaned response body in retry handler |
| `package-lock.json` | MEDIUM | `undici` | `7.24.4` | `7.29.1, 8.10.2` | `CVE-2026-84890` | undici: undici: Denial of Service via unbounded decompression of compressed responses |
| `package-lock.json` | MEDIUM | `undici` | `7.24.4` | `7.29.1, 8.10.2` | `CVE-2026-84933` | undici: undici: Cross-user cookie disclosure via Set-Cookie caching |
| `package-lock.json` | MEDIUM | `undici` | `7.24.4` | `7.29.1, 8.10.2` | `CVE-2026-85014` | undici: undici: Denial of Service via WebSocketStream unclean close |
| `package-lock.json` | MEDIUM | `undici` | `7.24.4` | `7.30.1, 8.12.2` | `CVE-2026-87029` | undici: undici: Denial of Service via unhandled exception in decompress interceptor |
| `package-lock.json` | MEDIUM | `undici` | `7.24.4` | `7.28.0, 8.5.0` | `CVE-2026-9678` | undici: Undici: Information disclosure due to improper cache-control header parsing |
| `package-lock.json` | MEDIUM | `undici` | `7.24.4` | `6.27.0, 7.28.0, 8.5.0` | `CVE-2026-9679` | undici: undici vulnerable to HTTP header injection via Set-Cookie percent-decoding |
| `package-lock.json` | MEDIUM | `ws` | `8.18.0` | `8.20.1` | `CVE-2026-45736` | ws: ws: Uninitialized memory disclosure via `websocket.close()` with `TypedArray` |
| `package-lock.json` | LOW | `esbuild` | `0.27.3` | `0.28.1` | `GHSA-g7r4-m6w7-qqqr` | esbuild allows arbitrary file read when running the development server on Windows |
| `package-lock.json` | LOW | `undici` | `7.24.4` | `6.27.0, 7.28.0, 8.5.0` | `CVE-2026-11525` | undici: undici: Weakening of cookie SameSite policy due to incorrect parsing of Set-Cookie header |
| `package-lock.json` | LOW | `undici` | `7.24.4` | `6.28.1, 7.29.1, 8.10.2` | `CVE-2026-18540` | undici: undici: HTTP response splitting via retry interceptor |
| `package-lock.json` | LOW | `undici` | `7.24.4` | `6.27.0, 7.28.0, 8.5.0` | `CVE-2026-6733` | undici: Undici: Response queue poisoning on reused keep-alive sockets can lead to incorrect response delivery. |
| `package-lock.json` | LOW | `undici` | `7.24.4` | `7.29.1, 8.10.2` | `CVE-2026-84947` | undici: Undici: Response truncation and connection termination |
| `package-lock.json` | LOW | `undici` | `7.24.4` | `7.29.1, 8.10.2` | `CVE-2026-85008` | undici: undici: Integrity failure due to caching of unsafe HTTP method responses |

</details>

**Trivy check result:** **FAIL / remediation required** — 15 HIGH, 16 MEDIUM, and 6 LOW vulnerability entries in the root development/deploy dependency tree. **PASS** for the narrower secret-scan portion and for the worker production dependency lockfile (zero vulnerabilities, zero secrets).

## 4. Live HTTP probes against staging

Base URL: `https://life-code-api-staging.tranhatam.workers.dev`. Probe-generated profile id: `t1062031ed85aac5f79c`; probe idempotency nonce: `t106-<REDACTED_DISPOSABLE_PROBE_NONCE>` (a disposable non-secret nonce). No x-forwarded-* headers were sent by the probe harness.

All probes were unauthenticated. For `POST /api/v1/life-code-data`, the body was the valid minimal non-synthetic payload `{"layers":[{}]}`; this matters because an empty/invalid body can fail validation before authentication and would not be a meaningful auth probe.

### 4.1 Result matrix

| Probe | Request | Expectation | Actual | Verdict | Notes |
|---|---|---|---|---|---|
| `P01-profile-no-token` | `GET /api/v1/profile/t1062031ed85aac5f79c` | 401 Unauthorized | 401 / error=Unauthorized | **PASS** | Returned 401 without a bearer token. |
| `P02-life-code-data-no-token` | `POST /api/v1/life-code-data` | 401 Unauthorized | 401 / error=Unauthorized: authentication required to compute and persist life code data | **PASS** | Returned 401 for a valid minimal non-synthetic mutating payload without a bearer token. |
| `P03-get-legacy-lci` | `GET /api/v1/lci` | 422 LEGACY_METHOD_DISABLED (or document actual) | 404 / error=Not found | **FAIL** | Returned 404 Not found, not the expected 422 LEGACY_METHOD_DISABLED. |
| `P04-get-legacy-timeline` | `GET /api/v1/timeline` | 422 LEGACY_METHOD_DISABLED (or document actual) | 404 / error=Not found | **FAIL** | Returned 404 Not found, not the expected 422 LEGACY_METHOD_DISABLED. |
| `P05-post-legacy-lci` | `POST /api/v1/lci` | 422 LEGACY_METHOD_DISABLED | 422 / error=LEGACY_METHOD_DISABLED | **PASS** | POST returned 422 LEGACY_METHOD_DISABLED. |
| `P06-post-legacy-timeline` | `POST /api/v1/timeline` | 422 LEGACY_METHOD_DISABLED | 422 / error=LEGACY_METHOD_DISABLED | **PASS** | POST returned 422 LEGACY_METHOD_DISABLED. |
| `P07-evil-origin-post` | `POST /api/v1/life-code-data` | 403 ORIGIN_DENIED or documented behavior | 403 / error=ORIGIN_DENIED | **PASS** | Mutating request from https://evil.example returned 403 ORIGIN_DENIED. |
| `P08-health` | `GET /health` | 200 and no response header name matching x-*-gate | 200 / JSON body | **PASS** | Returned 200; zero response header names matched x-*-gate. |
| `P09-v2-methods` | `GET /api/v2/methods` | 200 | 200 / method catalog JSON | **PASS** | Returned 200. |
| `P10-idempotency-no-auth` | `POST /api/v1/life-code-data` | 401 before any authenticated idempotency behavior | 401 / error=Unauthorized: authentication required to compute and persist life code data | **PASS** | Valid Idempotency-Key without auth returned 401; no authenticated idempotency path was reached. |
| `P11-options-evil-origin` | `OPTIONS /api/v1/life-code-data` | 403 and no Access-Control-Allow-Origin for evil origin | 403 / empty body | **PASS** | Preflight from the evil origin returned 403 and did not emit Access-Control-Allow-Origin. |
| `P12-options-allowed-origin` | `OPTIONS /api/v1/life-code-data` | 204 and Access-Control-Allow-Origin echoes allowed origin | 204 / empty body | **PASS** | Preflight from https://lifecode.iai.one returned 204 and echoed that exact allowed origin. |
| `P13-evil-origin-get-methods` | `GET /api/v2/methods` | Document actual behavior; browser exposure should still be prevented by omitting ACAO | 200 / method catalog JSON | **PASS (documented)** | Safe public GET returned 200 rather than 403, but Access-Control-Allow-Origin was omitted, so browser cross-origin reads remain blocked. Mutating requests are hard-failed with 403 (P07). |

### 4.2 Key CORS observation

A safe public GET to `/api/v2/methods` with `Origin: https://evil.example` returned 200 rather than 403, but the response did **not** contain `Access-Control-Allow-Origin`. Therefore a browser from that origin still cannot read the response through CORS. Mutating requests and preflights from the same origin are hard-failed with 403. This split behavior matches the implementation and is documented here as required; it is not counted as a failure because the required mutating/preflight enforcement was present.

### 4.3 Full probe transcripts

Transcripts include complete response header blocks as received by curl. Secret-looking values are redacted even when disposable: the long opaque Cloudflare Network Error Logging upload parameter in `report-to` is marked `<REDACTED_CLOUDFLARE_NEL_TOKEN>`, and the randomly generated probe idempotency nonce is marked `<REDACTED_DISPOSABLE_PROBE_NONCE>`. No application secret was present in any response body reproduced here. Body excerpts are capped at 2,500 characters as requested/appropriate for large JSON payloads, with byte count and SHA-256 recorded for the complete body.

#### 1. `P01-profile-no-token` — GET v1 profile without bearer token

**Verdict:** **PASS** — Returned 401 without a bearer token.

**Expectation:** 401 Unauthorized

**Request:** `GET https://life-code-api-staging.tranhatam.workers.dev/api/v1/profile/t1062031ed85aac5f79c`

**Explicit request headers:**

- `Accept: application/json`

**Request body:** none

**Exact curl invocation used by the harness** (header/body capture paths included):

````shell
curl -sS --max-time 20 -D /tmp/t1-06-security-scan/probes/01-P01-profile-no-token.headers -o /tmp/t1-06-security-scan/probes/01-P01-profile-no-token.body -w '%{http_code}' --request GET -H 'Accept: application/json' https://life-code-api-staging.tranhatam.workers.dev/api/v1/profile/t1062031ed85aac5f79c
````

**curl exit:** `0`; **HTTP status:** `401`; **elapsed:** `0.238s`

**Response status and complete headers (redacting only the Cloudflare NEL upload token):**

````http
HTTP/2 401 
date: Sun, 20 Dec 2026 06:49:16 GMT
content-type: application/json; charset=utf-8
content-length: 58
cache-control: no-store
expires: 0
vary: Origin, Authorization
pragma: no-cache
access-control-allow-headers: Content-Type, Authorization, Idempotency-Key, If-Match, X-Drain-Jobs, X-Ops-Token, X-Worker-Id, X-IAI-Federation-Token
access-control-allow-methods: GET,HEAD,POST,DELETE,OPTIONS
access-control-expose-headers: ETag, Retry-After, X-Release-Status, X-Request-Id, X-Robots-Tag
access-control-max-age: 86400
content-security-policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'
cross-origin-embedder-policy: require-corp
cross-origin-opener-policy: same-origin
cross-origin-resource-policy: same-site
permissions-policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=(), browsing-topics=(), accelerometer=(), gyroscope=(), magnetometer=(), display-capture=(), screen-wake-lock=(), clipboard-read=(), clipboard-write=()
referrer-policy: no-referrer
x-content-type-options: nosniff
x-dns-prefetch-control: off
x-frame-options: DENY
x-permitted-cross-domain-policies: none
x-release-status: HOLD
x-robots-tag: noindex, nofollow
report-to: {"group":"cf-nel","max_age":604800,"endpoints":[{"url":"https://a.nel.cloudflare.com/report/v4?s=<REDACTED_CLOUDFLARE_NEL_TOKEN>"}]}
nel: {"report_to":"cf-nel","success_fraction":0.0,"max_age":604800}
server: cloudflare
cf-ray: a6ccb4c5b927c7b1-HKG
alt-svc: h3=":443"; ma=86400
````

**Body:** 58 bytes, SHA-256 `bd120f48721c7c007df9c6a1852cdb6db4235e2abe91a36952e8a58d4f911f38`, excerpt complete:

````json
{
  "error": "Unauthorized",
  "release_status": "HOLD"
}

````

#### 2. `P02-life-code-data-no-token` — POST v1 life-code-data without bearer token, valid minimal non-synthetic payload

**Verdict:** **PASS** — Returned 401 for a valid minimal non-synthetic mutating payload without a bearer token.

**Expectation:** 401 Unauthorized

**Request:** `POST https://life-code-api-staging.tranhatam.workers.dev/api/v1/life-code-data`

**Explicit request headers:**

- `Accept: application/json`
- `Content-Type: application/json`

**Request body:**

````json
{"layers":[{}]}
````

**Exact curl invocation used by the harness** (header/body capture paths included):

````shell
curl -sS --max-time 20 -D /tmp/t1-06-security-scan/probes/02-P02-life-code-data-no-token.headers -o /tmp/t1-06-security-scan/probes/02-P02-life-code-data-no-token.body -w '%{http_code}' --request POST -H 'Accept: application/json' -H 'Content-Type: application/json' --data-raw '{"layers":[{}]}' https://life-code-api-staging.tranhatam.workers.dev/api/v1/life-code-data
````

**curl exit:** `0`; **HTTP status:** `401`; **elapsed:** `0.253s`

**Response status and complete headers (redacting only the Cloudflare NEL upload token):**

````http
HTTP/2 401 
date: Sun, 20 Dec 2026 06:49:16 GMT
content-type: application/json; charset=utf-8
content-length: 121
cache-control: no-store
expires: 0
vary: Origin, Authorization
pragma: no-cache
access-control-allow-headers: Content-Type, Authorization, Idempotency-Key, If-Match, X-Drain-Jobs, X-Ops-Token, X-Worker-Id, X-IAI-Federation-Token
access-control-allow-methods: GET,HEAD,POST,DELETE,OPTIONS
access-control-expose-headers: ETag, Retry-After, X-Release-Status, X-Request-Id, X-Robots-Tag
access-control-max-age: 86400
content-security-policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'
cross-origin-embedder-policy: require-corp
cross-origin-opener-policy: same-origin
cross-origin-resource-policy: same-site
permissions-policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=(), browsing-topics=(), accelerometer=(), gyroscope=(), magnetometer=(), display-capture=(), screen-wake-lock=(), clipboard-read=(), clipboard-write=()
referrer-policy: no-referrer
x-content-type-options: nosniff
x-dns-prefetch-control: off
x-frame-options: DENY
x-permitted-cross-domain-policies: none
x-release-status: HOLD
x-robots-tag: noindex, nofollow
report-to: {"group":"cf-nel","max_age":604800,"endpoints":[{"url":"https://a.nel.cloudflare.com/report/v4?s=<REDACTED_CLOUDFLARE_NEL_TOKEN>"}]}
nel: {"report_to":"cf-nel","success_fraction":0.0,"max_age":604800}
server: cloudflare
cf-ray: a6ccb4c71a5804cb-HKG
alt-svc: h3=":443"; ma=86400
````

**Body:** 121 bytes, SHA-256 `26a01d50a2386ce999d74aed1fa2054e6c1a09f30f648647c866214c798a1d35`, excerpt complete:

````json
{
  "error": "Unauthorized: authentication required to compute and persist life code data",
  "release_status": "HOLD"
}

````

#### 3. `P03-get-legacy-lci` — GET legacy LCI endpoint

**Verdict:** **FAIL** — Returned 404 Not found, not the expected 422 LEGACY_METHOD_DISABLED.

**Expectation:** 422 LEGACY_METHOD_DISABLED (or document actual)

**Request:** `GET https://life-code-api-staging.tranhatam.workers.dev/api/v1/lci`

**Explicit request headers:**

- `Accept: application/json`

**Request body:** none

**Exact curl invocation used by the harness** (header/body capture paths included):

````shell
curl -sS --max-time 20 -D /tmp/t1-06-security-scan/probes/03-P03-get-legacy-lci.headers -o /tmp/t1-06-security-scan/probes/03-P03-get-legacy-lci.body -w '%{http_code}' --request GET -H 'Accept: application/json' https://life-code-api-staging.tranhatam.workers.dev/api/v1/lci
````

**curl exit:** `0`; **HTTP status:** `404`; **elapsed:** `0.2s`

**Response status and complete headers (redacting only the Cloudflare NEL upload token):**

````http
HTTP/2 404 
date: Sun, 20 Dec 2026 06:49:16 GMT
content-type: application/json; charset=utf-8
content-length: 55
cache-control: no-store
expires: 0
vary: Origin, Authorization
pragma: no-cache
access-control-allow-headers: Content-Type, Authorization, Idempotency-Key, If-Match, X-Drain-Jobs, X-Ops-Token, X-Worker-Id, X-IAI-Federation-Token
access-control-allow-methods: GET,HEAD,POST,DELETE,OPTIONS
access-control-expose-headers: ETag, Retry-After, X-Release-Status, X-Request-Id, X-Robots-Tag
access-control-max-age: 86400
content-security-policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'
cross-origin-embedder-policy: require-corp
cross-origin-opener-policy: same-origin
cross-origin-resource-policy: same-site
permissions-policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=(), browsing-topics=(), accelerometer=(), gyroscope=(), magnetometer=(), display-capture=(), screen-wake-lock=(), clipboard-read=(), clipboard-write=()
referrer-policy: no-referrer
x-content-type-options: nosniff
x-dns-prefetch-control: off
x-frame-options: DENY
x-permitted-cross-domain-policies: none
x-release-status: HOLD
x-robots-tag: noindex, nofollow
report-to: {"group":"cf-nel","max_age":604800,"endpoints":[{"url":"https://a.nel.cloudflare.com/report/v4?s=<REDACTED_CLOUDFLARE_NEL_TOKEN>"}]}
nel: {"report_to":"cf-nel","success_fraction":0.0,"max_age":604800}
server: cloudflare
cf-ray: a6ccb4c8bb006e49-HKG
alt-svc: h3=":443"; ma=86400
````

**Body:** 55 bytes, SHA-256 `d5641b74c6d8a870598ff131fdb25a4cabbb81d1d371b5865422bd9f6f59c3cf`, excerpt complete:

````json
{
  "error": "Not found",
  "release_status": "HOLD"
}

````

#### 4. `P04-get-legacy-timeline` — GET legacy timeline endpoint

**Verdict:** **FAIL** — Returned 404 Not found, not the expected 422 LEGACY_METHOD_DISABLED.

**Expectation:** 422 LEGACY_METHOD_DISABLED (or document actual)

**Request:** `GET https://life-code-api-staging.tranhatam.workers.dev/api/v1/timeline`

**Explicit request headers:**

- `Accept: application/json`

**Request body:** none

**Exact curl invocation used by the harness** (header/body capture paths included):

````shell
curl -sS --max-time 20 -D /tmp/t1-06-security-scan/probes/04-P04-get-legacy-timeline.headers -o /tmp/t1-06-security-scan/probes/04-P04-get-legacy-timeline.body -w '%{http_code}' --request GET -H 'Accept: application/json' https://life-code-api-staging.tranhatam.workers.dev/api/v1/timeline
````

**curl exit:** `0`; **HTTP status:** `404`; **elapsed:** `0.253s`

**Response status and complete headers (redacting only the Cloudflare NEL upload token):**

````http
HTTP/2 404 
date: Sun, 20 Dec 2026 06:49:17 GMT
content-type: application/json; charset=utf-8
content-length: 55
cache-control: no-store
expires: 0
vary: Origin, Authorization
pragma: no-cache
access-control-allow-headers: Content-Type, Authorization, Idempotency-Key, If-Match, X-Drain-Jobs, X-Ops-Token, X-Worker-Id, X-IAI-Federation-Token
access-control-allow-methods: GET,HEAD,POST,DELETE,OPTIONS
access-control-expose-headers: ETag, Retry-After, X-Release-Status, X-Request-Id, X-Robots-Tag
access-control-max-age: 86400
content-security-policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'
cross-origin-embedder-policy: require-corp
cross-origin-opener-policy: same-origin
cross-origin-resource-policy: same-site
permissions-policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=(), browsing-topics=(), accelerometer=(), gyroscope=(), magnetometer=(), display-capture=(), screen-wake-lock=(), clipboard-read=(), clipboard-write=()
referrer-policy: no-referrer
x-content-type-options: nosniff
x-dns-prefetch-control: off
x-frame-options: DENY
x-permitted-cross-domain-policies: none
x-release-status: HOLD
x-robots-tag: noindex, nofollow
report-to: {"group":"cf-nel","max_age":604800,"endpoints":[{"url":"https://a.nel.cloudflare.com/report/v4?s=<REDACTED_CLOUDFLARE_NEL_TOKEN>"}]}
nel: {"report_to":"cf-nel","success_fraction":0.0,"max_age":604800}
server: cloudflare
cf-ray: a6ccb4c9f998097b-HKG
alt-svc: h3=":443"; ma=86400
````

**Body:** 55 bytes, SHA-256 `d5641b74c6d8a870598ff131fdb25a4cabbb81d1d371b5865422bd9f6f59c3cf`, excerpt complete:

````json
{
  "error": "Not found",
  "release_status": "HOLD"
}

````

#### 5. `P05-post-legacy-lci` — POST legacy LCI endpoint (method for which legacy handler is implemented)

**Verdict:** **PASS** — POST returned 422 LEGACY_METHOD_DISABLED.

**Expectation:** 422 LEGACY_METHOD_DISABLED

**Request:** `POST https://life-code-api-staging.tranhatam.workers.dev/api/v1/lci`

**Explicit request headers:**

- `Accept: application/json`
- `Content-Type: application/json`

**Request body:**

````json
{"layers":[]}
````

**Exact curl invocation used by the harness** (header/body capture paths included):

````shell
curl -sS --max-time 20 -D /tmp/t1-06-security-scan/probes/05-P05-post-legacy-lci.headers -o /tmp/t1-06-security-scan/probes/05-P05-post-legacy-lci.body -w '%{http_code}' --request POST -H 'Accept: application/json' -H 'Content-Type: application/json' --data-raw '{"layers":[]}' https://life-code-api-staging.tranhatam.workers.dev/api/v1/lci
````

**curl exit:** `0`; **HTTP status:** `422`; **elapsed:** `0.227s`

**Response status and complete headers (redacting only the Cloudflare NEL upload token):**

````http
HTTP/2 422 
date: Sun, 20 Dec 2026 06:49:17 GMT
content-type: application/json; charset=utf-8
content-length: 116
cache-control: no-store
expires: 0
vary: Origin, Authorization
pragma: no-cache
access-control-allow-headers: Content-Type, Authorization, Idempotency-Key, If-Match, X-Drain-Jobs, X-Ops-Token, X-Worker-Id, X-IAI-Federation-Token
access-control-allow-methods: GET,HEAD,POST,DELETE,OPTIONS
access-control-expose-headers: ETag, Retry-After, X-Release-Status, X-Request-Id, X-Robots-Tag
access-control-max-age: 86400
content-security-policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'
cross-origin-embedder-policy: require-corp
cross-origin-opener-policy: same-origin
cross-origin-resource-policy: same-site
permissions-policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=(), browsing-topics=(), accelerometer=(), gyroscope=(), magnetometer=(), display-capture=(), screen-wake-lock=(), clipboard-read=(), clipboard-write=()
referrer-policy: no-referrer
x-content-type-options: nosniff
x-dns-prefetch-control: off
x-frame-options: DENY
x-permitted-cross-domain-policies: none
x-release-status: HOLD
x-robots-tag: noindex, nofollow
report-to: {"group":"cf-nel","max_age":604800,"endpoints":[{"url":"https://a.nel.cloudflare.com/report/v4?s=<REDACTED_CLOUDFLARE_NEL_TOKEN>"}]}
nel: {"report_to":"cf-nel","success_fraction":0.0,"max_age":604800}
server: cloudflare
cf-ray: a6ccb4cbae6d09c0-HKG
alt-svc: h3=":443"; ma=86400
````

**Body:** 116 bytes, SHA-256 `600567df0d7a5d27a6f052de9c1d52098bde7ff1292404faa8560249dd0678f3`, excerpt complete:

````json
{
  "error": "LEGACY_METHOD_DISABLED",
  "message": "Legacy LCI endpoint is disabled",
  "release_status": "HOLD"
}

````

#### 6. `P06-post-legacy-timeline` — POST legacy timeline endpoint (method for which legacy handler is implemented)

**Verdict:** **PASS** — POST returned 422 LEGACY_METHOD_DISABLED.

**Expectation:** 422 LEGACY_METHOD_DISABLED

**Request:** `POST https://life-code-api-staging.tranhatam.workers.dev/api/v1/timeline`

**Explicit request headers:**

- `Accept: application/json`
- `Content-Type: application/json`

**Request body:**

````json
{}
````

**Exact curl invocation used by the harness** (header/body capture paths included):

````shell
curl -sS --max-time 20 -D /tmp/t1-06-security-scan/probes/06-P06-post-legacy-timeline.headers -o /tmp/t1-06-security-scan/probes/06-P06-post-legacy-timeline.body -w '%{http_code}' --request POST -H 'Accept: application/json' -H 'Content-Type: application/json' --data-raw '{}' https://life-code-api-staging.tranhatam.workers.dev/api/v1/timeline
````

**curl exit:** `0`; **HTTP status:** `422`; **elapsed:** `0.199s`

**Response status and complete headers (redacting only the Cloudflare NEL upload token):**

````http
HTTP/2 422 
date: Sun, 20 Dec 2026 06:49:17 GMT
content-type: application/json; charset=utf-8
content-length: 121
cache-control: no-store
expires: 0
vary: Origin, Authorization
pragma: no-cache
access-control-allow-headers: Content-Type, Authorization, Idempotency-Key, If-Match, X-Drain-Jobs, X-Ops-Token, X-Worker-Id, X-IAI-Federation-Token
access-control-allow-methods: GET,HEAD,POST,DELETE,OPTIONS
access-control-expose-headers: ETag, Retry-After, X-Release-Status, X-Request-Id, X-Robots-Tag
access-control-max-age: 86400
content-security-policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'
cross-origin-embedder-policy: require-corp
cross-origin-opener-policy: same-origin
cross-origin-resource-policy: same-site
permissions-policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=(), browsing-topics=(), accelerometer=(), gyroscope=(), magnetometer=(), display-capture=(), screen-wake-lock=(), clipboard-read=(), clipboard-write=()
referrer-policy: no-referrer
x-content-type-options: nosniff
x-dns-prefetch-control: off
x-frame-options: DENY
x-permitted-cross-domain-policies: none
x-release-status: HOLD
x-robots-tag: noindex, nofollow
report-to: {"group":"cf-nel","max_age":604800,"endpoints":[{"url":"https://a.nel.cloudflare.com/report/v4?s=<REDACTED_CLOUDFLARE_NEL_TOKEN>"}]}
nel: {"report_to":"cf-nel","success_fraction":0.0,"max_age":604800}
server: cloudflare
cf-ray: a6ccb4ccfefb0436-HKG
alt-svc: h3=":443"; ma=86400
````

**Body:** 121 bytes, SHA-256 `9387fc19275cc79ede4cbf2e92f97420c41b279b6754ccf562838c4546523da1`, excerpt complete:

````json
{
  "error": "LEGACY_METHOD_DISABLED",
  "message": "Legacy timeline endpoint is disabled",
  "release_status": "HOLD"
}

````

#### 7. `P07-evil-origin-post` — Mutating request from disallowed Origin

**Verdict:** **PASS** — Mutating request from https://evil.example returned 403 ORIGIN_DENIED.

**Expectation:** 403 ORIGIN_DENIED or documented behavior

**Request:** `POST https://life-code-api-staging.tranhatam.workers.dev/api/v1/life-code-data`

**Explicit request headers:**

- `Accept: application/json`
- `Content-Type: application/json`
- `Origin: https://evil.example`

**Request body:**

````json
{"layers":[{}]}
````

**Exact curl invocation used by the harness** (header/body capture paths included):

````shell
curl -sS --max-time 20 -D /tmp/t1-06-security-scan/probes/07-P07-evil-origin-post.headers -o /tmp/t1-06-security-scan/probes/07-P07-evil-origin-post.body -w '%{http_code}' --request POST -H 'Accept: application/json' -H 'Content-Type: application/json' -H 'Origin: https://evil.example' --data-raw '{"layers":[{}]}' https://life-code-api-staging.tranhatam.workers.dev/api/v1/life-code-data
````

**curl exit:** `0`; **HTTP status:** `403`; **elapsed:** `0.259s`

**Response status and complete headers (redacting only the Cloudflare NEL upload token):**

````http
HTTP/2 403 
date: Sun, 20 Dec 2026 06:49:17 GMT
content-type: application/json; charset=utf-8
content-length: 94
cache-control: no-store
expires: 0
vary: Origin, Authorization
pragma: no-cache
access-control-allow-headers: Content-Type, Authorization, Idempotency-Key, If-Match, X-Drain-Jobs, X-Ops-Token, X-Worker-Id, X-IAI-Federation-Token
access-control-allow-methods: GET,HEAD,POST,DELETE,OPTIONS
access-control-expose-headers: ETag, Retry-After, X-Release-Status, X-Request-Id, X-Robots-Tag
access-control-max-age: 86400
content-security-policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'
cross-origin-embedder-policy: require-corp
cross-origin-opener-policy: same-origin
cross-origin-resource-policy: same-site
permissions-policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=(), browsing-topics=(), accelerometer=(), gyroscope=(), magnetometer=(), display-capture=(), screen-wake-lock=(), clipboard-read=(), clipboard-write=()
referrer-policy: no-referrer
x-content-type-options: nosniff
x-dns-prefetch-control: off
x-frame-options: DENY
x-permitted-cross-domain-policies: none
x-release-status: HOLD
x-robots-tag: noindex, nofollow
report-to: {"group":"cf-nel","max_age":604800,"endpoints":[{"url":"https://a.nel.cloudflare.com/report/v4?s=<REDACTED_CLOUDFLARE_NEL_TOKEN>"}]}
nel: {"report_to":"cf-nel","success_fraction":0.0,"max_age":604800}
server: cloudflare
cf-ray: a6ccb4ce9decdd48-HKG
alt-svc: h3=":443"; ma=86400
````

**Body:** 94 bytes, SHA-256 `dfcbe6e7dee46e83421e57202afd2c3b29f8ff780ba385412e884989d027b6a0`, excerpt complete:

````json
{
  "error": "ORIGIN_DENIED",
  "message": "Origin not allowed",
  "release_status": "HOLD"
}

````

#### 8. `P08-health` — GET health and inspect response headers for x-*-gate names

**Verdict:** **PASS** — Returned 200; zero response header names matched x-*-gate.

**Expectation:** 200 and no response header name matching x-*-gate

**Request:** `GET https://life-code-api-staging.tranhatam.workers.dev/health`

**Explicit request headers:**

- `Accept: application/json`

**Request body:** none

**Exact curl invocation used by the harness** (header/body capture paths included):

````shell
curl -sS --max-time 20 -D /tmp/t1-06-security-scan/probes/08-P08-health.headers -o /tmp/t1-06-security-scan/probes/08-P08-health.body -w '%{http_code}' --request GET -H 'Accept: application/json' https://life-code-api-staging.tranhatam.workers.dev/health
````

**curl exit:** `0`; **HTTP status:** `200`; **elapsed:** `0.224s`

**Response status and complete headers (redacting only the Cloudflare NEL upload token):**

````http
HTTP/2 200 
date: Sun, 20 Dec 2026 06:49:18 GMT
content-type: application/json; charset=utf-8
content-length: 3434
cache-control: no-store
expires: 0
vary: Origin, Authorization
pragma: no-cache
access-control-allow-headers: Content-Type, Authorization, Idempotency-Key, If-Match, X-Drain-Jobs, X-Ops-Token, X-Worker-Id, X-IAI-Federation-Token
access-control-allow-methods: GET,HEAD,POST,DELETE,OPTIONS
access-control-expose-headers: ETag, Retry-After, X-Release-Status, X-Request-Id, X-Robots-Tag
access-control-max-age: 86400
content-security-policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'
cross-origin-embedder-policy: require-corp
cross-origin-opener-policy: same-origin
cross-origin-resource-policy: same-site
permissions-policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=(), browsing-topics=(), accelerometer=(), gyroscope=(), magnetometer=(), display-capture=(), screen-wake-lock=(), clipboard-read=(), clipboard-write=()
referrer-policy: no-referrer
x-content-type-options: nosniff
x-dns-prefetch-control: off
x-frame-options: DENY
x-permitted-cross-domain-policies: none
x-release-status: HOLD
x-robots-tag: noindex, nofollow
report-to: {"group":"cf-nel","max_age":604800,"endpoints":[{"url":"https://a.nel.cloudflare.com/report/v4?s=<REDACTED_CLOUDFLARE_NEL_TOKEN>"}]}
nel: {"report_to":"cf-nel","success_fraction":0.0,"max_age":604800}
server: cloudflare
cf-ray: a6ccb4cfec5dbc74-HKG
alt-svc: h3=":443"; ma=86400
````

**Body:** 3434 bytes, SHA-256 `9ef27656cdbb6272a24b7e09d93c94a772c8e0f4245f86a40afb4849d9a5040b`, excerpt truncated:

````json
{
  "ok": true,
  "service": "life-code-api",
  "version": "1",
  "release_status": "HOLD",
  "release_gate": "BLOCKED",
  "hold_gate": "ACTIVE",
  "local_suite_implies_go": false,
  "audit_gate": "BLOCKED",
  "inventory_gate": "BLOCKED",
  "be_gate": "BLOCKED",
  "api_gate": "BLOCKED",
  "candidate_gate": "BLOCKED",
  "evidence_gate": "BLOCKED",
  "decision_gate": "BLOCKED",
  "maturity_gate": "BLOCKED",
  "worktree_gate": "BLOCKED",
  "content_gate": "BLOCKED",
  "cost_gate": "BLOCKED",
  "ops_gate": "BLOCKED",
  "domain_gate": "BLOCKED",
  "privacy_gate": "BLOCKED",
  "email_gate": "BLOCKED",
  "secret_gate": "BLOCKED",
  "method_gate": "BLOCKED",
  "migration_gate": "BLOCKED",
  "l1_gate": "BLOCKED",
  "finding_gate": "BLOCKED",
  "ownership_gate": "BLOCKED",
  "gates_gate": "BLOCKED",
  "extended_gate": "BLOCKED",
  "abuse_gate": "BLOCKED",
  "backlog_gate": "BLOCKED",
  "demo_gate": "BLOCKED",
  "af_gate": "BLOCKED",
  "p0_gate": "BLOCKED",
  "openapi_gate": "BLOCKED",
  "signoff_gate": "BLOCKED",
  "release12_gate": "BLOCKED",
  "commerce6_gate": "BLOCKED",
  "reqlink_gate": "BLOCKED",
  "proposal_gate": "BLOCKED",
  "p1_gate": "BLOCKED",
  "method62_gate": "BLOCKED",
  "surface_gate": "BLOCKED",
  "local_evidence_implies_go": false,
  "provider_staging": "NOT_CHECKED",
  "provider_gate": "BLOCKED",
  "staging_gate": "BLOCKED",
  "restore_gate": "BLOCKED",
  "idp_gate": "BLOCKED",
  "d1_gate": "BLOCKED",
  "commerce_status": "WAITING_PROVIDER",
  "commerce_gate": "BLOCKED",
  "assignee_gate": "BLOCKED",
  "reviewer_gate": "BLOCKED",
  "founder_gate": "BLOCKED",
  "immutable_gate": "BLOCKED",
  "assignees": null,
  "reviewers": null,
  "founder_signoff": "NOT_CHECKED",
  "immutable_candidate": "NOT_CHECKED",
  "gates": {
    "release_gate": "BLOCKED",
    "hold_gate": "ACTIVE",
    "local_suite_implies_go": false,
    "audit_gate": "BLOCKED",
    "inventory_gate": "BLOCKED",
    "be_gate": "BLOCKED",
    "api_gate": "BLOCKED",
    "candidate_gate": "BLOCKED",
    "evidence_gate": "BLOCKED",
    "decision_gate": "BLOCKED",
    "maturity_gate": "BLOCKED",
    "worktree_gate": "BLOCKED",
    "content_gate": "BLOCKED",
    "cost_gate": "BLOCKED",
    "ops_gate": "BLOCKED",
    "domain_gate": "BLOCKED",
    "privacy_gate": "BLOCKED",
    "email_gate": "BLOCKED",
    "secret_gate": "BLOCKED",
    "method_gate": "BLOCKED",
    "migration_gate": "BLOCKED",
    "l1_gate": "BLOCKED",
    "finding_gate": "BLOCKED",
    "ownership_gate": "BLOCKED",
    "gates_ga
````

Body excerpt truncated at 2,500 characters; hash above covers the complete response body.

#### 9. `P09-v2-methods` — GET public v2 method catalog

**Verdict:** **PASS** — Returned 200.

**Expectation:** 200

**Request:** `GET https://life-code-api-staging.tranhatam.workers.dev/api/v2/methods`

**Explicit request headers:**

- `Accept: application/json`

**Request body:** none

**Exact curl invocation used by the harness** (header/body capture paths included):

````shell
curl -sS --max-time 20 -D /tmp/t1-06-security-scan/probes/09-P09-v2-methods.headers -o /tmp/t1-06-security-scan/probes/09-P09-v2-methods.body -w '%{http_code}' --request GET -H 'Accept: application/json' https://life-code-api-staging.tranhatam.workers.dev/api/v2/methods
````

**curl exit:** `0`; **HTTP status:** `200`; **elapsed:** `0.218s`

**Response status and complete headers (redacting only the Cloudflare NEL upload token):**

````http
HTTP/2 200 
date: Sun, 20 Dec 2026 06:49:18 GMT
content-type: application/json; charset=utf-8
content-length: 12184
cache-control: no-store
expires: 0
vary: Origin, Authorization
pragma: no-cache
access-control-allow-headers: Content-Type, Authorization, Idempotency-Key, If-Match, X-Drain-Jobs, X-Ops-Token, X-Worker-Id, X-IAI-Federation-Token
access-control-allow-methods: GET,HEAD,POST,DELETE,OPTIONS
access-control-expose-headers: ETag, Retry-After, X-Release-Status, X-Request-Id, X-Robots-Tag
access-control-max-age: 86400
content-security-policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'
cross-origin-embedder-policy: require-corp
cross-origin-opener-policy: same-origin
cross-origin-resource-policy: same-site
permissions-policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=(), browsing-topics=(), accelerometer=(), gyroscope=(), magnetometer=(), display-capture=(), screen-wake-lock=(), clipboard-read=(), clipboard-write=()
referrer-policy: no-referrer
x-content-type-options: nosniff
x-dns-prefetch-control: off
x-frame-options: DENY
x-permitted-cross-domain-policies: none
x-release-status: HOLD
x-robots-tag: noindex, nofollow
report-to: {"group":"cf-nel","max_age":604800,"endpoints":[{"url":"https://a.nel.cloudflare.com/report/v4?s=<REDACTED_CLOUDFLARE_NEL_TOKEN>"}]}
nel: {"report_to":"cf-nel","success_fraction":0.0,"max_age":604800}
server: cloudflare
cf-ray: a6ccb4d13a699ed4-HKG
alt-svc: h3=":443"; ma=86400
````

**Body:** 12184 bytes, SHA-256 `565b5b8ea85ffb77dfb8c7419e4f5e91781735507a5bd35807e06344d770f0fe`, excerpt truncated:

````json
{
  "methods": [
    {
      "id": "NUM23",
      "family_id": "K10",
      "name": "Western Pythagorean Numerology (23 Components)",
      "version": "2026.2.0",
      "tier": "tier_1_identity",
      "availability_status": "available_local_verified",
      "missing_time_policy": "not_required",
      "supported_variants": [
        "reduced_components",
        "all_digits"
      ],
      "copyright_scope": "open_arithmetic_original_hnh_text",
      "description": "23-component Pythagorean system with both life-path variants, explicit Y policy, NFC name preservation, and reduction paths.",
      "required_inputs": [
        "full_name",
        "birth_date"
      ],
      "optional_inputs": [
        "y_policy",
        "life_path_variant",
        "allow_master",
        "reference_date"
      ]
    },
    {
      "id": "BAT_CUC",
      "family_id": "K11",
      "name": "Bat Cuc Linh So (64 Base Pairs + Diagnostic 0/5 Bridges)",
      "version": "2026.2.0-lock04",
      "tier": "tier_1_identity",
      "availability_status": "available_local_verified",
      "missing_time_policy": "not_required",
      "supported_variants": [
        "LOCK-04-STRICT-64"
      ],
      "copyright_scope": "open_pair_matrix_original_hnh_text",
      "description": "Strict 64 base-pair sliding window preserving 0 and 5 as unresolved modifiers; diagnostic bridges kept strictly outside coverage.",
      "required_inputs": [
        "digits"
      ],
      "optional_inputs": [
        "label"
      ]
    },
    {
      "id": "PSYCHO17",
      "family_id": "K10",
      "name": "Pythagorean Psychomatrix (17 Positions: 9 Cells + 8 Arrows)",
      "version": "2026.2.0",
      "tier": "tier_1_identity",
      "availability_status": "available_local_verified",
      "missing_time_policy": "not_required",
      "supported_variants": [
        "alexandrov_working_numbers",
        "birth_digits_only"
      ],
      "copyright_scope": "open_counting_convention",
      "description": "Deterministic 9-cell Lo Shu/Pythagorean frequency matrix plus 8 structural arrows (Q36 symbolic counting convention).",
      "required_inputs": [
        "birth_date"
      ],
      "optional_inputs": [
        "include_working_numbers"
      ]
    },
    {
      "id": "TAIL80",
      "family_id": "K11",
      "name": "Tail 80 Residue Numerology (Mã Đuôi 80)",
      "version": "2026.2.0-lock03",
      "tier": "tier_1_identity",
      "availability_status": "available_local_verified",
      "missing_time_p
````

Body excerpt truncated at 2,500 characters; hash above covers the complete response body.

#### 10. `P10-idempotency-no-auth` — Mutating request carrying a valid Idempotency-Key but no bearer token

**Verdict:** **PASS** — Valid Idempotency-Key without auth returned 401; no authenticated idempotency path was reached.

**Expectation:** 401 before any authenticated idempotency behavior

**Request:** `POST https://life-code-api-staging.tranhatam.workers.dev/api/v1/life-code-data`

**Explicit request headers:**

- `Accept: application/json`
- `Content-Type: application/json`
- `Idempotency-Key: t106-<REDACTED_DISPOSABLE_PROBE_NONCE>`

**Request body:**

````json
{"layers":[{}]}
````

**Exact curl invocation structure used by the harness** (header/body capture paths included; disposable nonce redacted as secret-looking):

````shell
curl -sS --max-time 20 -D /tmp/t1-06-security-scan/probes/10-P10-idempotency-no-auth.headers -o /tmp/t1-06-security-scan/probes/10-P10-idempotency-no-auth.body -w '%{http_code}' --request POST -H 'Accept: application/json' -H 'Content-Type: application/json' -H 'Idempotency-Key: t106-<REDACTED_DISPOSABLE_PROBE_NONCE>' --data-raw '{"layers":[{}]}' https://life-code-api-staging.tranhatam.workers.dev/api/v1/life-code-data
````

**curl exit:** `0`; **HTTP status:** `401`; **elapsed:** `0.193s`

**Response status and complete headers (redacting only the Cloudflare NEL upload token):**

````http
HTTP/2 401 
date: Sun, 20 Dec 2026 06:49:18 GMT
content-type: application/json; charset=utf-8
content-length: 121
cache-control: no-store
expires: 0
vary: Origin, Authorization
pragma: no-cache
access-control-allow-headers: Content-Type, Authorization, Idempotency-Key, If-Match, X-Drain-Jobs, X-Ops-Token, X-Worker-Id, X-IAI-Federation-Token
access-control-allow-methods: GET,HEAD,POST,DELETE,OPTIONS
access-control-expose-headers: ETag, Retry-After, X-Release-Status, X-Request-Id, X-Robots-Tag
access-control-max-age: 86400
content-security-policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'
cross-origin-embedder-policy: require-corp
cross-origin-opener-policy: same-origin
cross-origin-resource-policy: same-site
permissions-policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=(), browsing-topics=(), accelerometer=(), gyroscope=(), magnetometer=(), display-capture=(), screen-wake-lock=(), clipboard-read=(), clipboard-write=()
referrer-policy: no-referrer
x-content-type-options: nosniff
x-dns-prefetch-control: off
x-frame-options: DENY
x-permitted-cross-domain-policies: none
x-release-status: HOLD
x-robots-tag: noindex, nofollow
report-to: {"group":"cf-nel","max_age":604800,"endpoints":[{"url":"https://a.nel.cloudflare.com/report/v4?s=<REDACTED_CLOUDFLARE_NEL_TOKEN>"}]}
nel: {"report_to":"cf-nel","success_fraction":0.0,"max_age":604800}
server: cloudflare
cf-ray: a6ccb4d27c22d76d-HKG
alt-svc: h3=":443"; ma=86400
````

**Body:** 121 bytes, SHA-256 `26a01d50a2386ce999d74aed1fa2054e6c1a09f30f648647c866214c798a1d35`, excerpt complete:

````json
{
  "error": "Unauthorized: authentication required to compute and persist life code data",
  "release_status": "HOLD"
}

````

#### 11. `P11-options-evil-origin` — CORS preflight from disallowed Origin

**Verdict:** **PASS** — Preflight from the evil origin returned 403 and did not emit Access-Control-Allow-Origin.

**Expectation:** 403 and no Access-Control-Allow-Origin for evil origin

**Request:** `OPTIONS https://life-code-api-staging.tranhatam.workers.dev/api/v1/life-code-data`

**Explicit request headers:**

- `Origin: https://evil.example`
- `Access-Control-Request-Method: POST`
- `Access-Control-Request-Headers: content-type,authorization,idempotency-key`

**Request body:** none

**Exact curl invocation used by the harness** (header/body capture paths included):

````shell
curl -sS --max-time 20 -D /tmp/t1-06-security-scan/probes/11-P11-options-evil-origin.headers -o /tmp/t1-06-security-scan/probes/11-P11-options-evil-origin.body -w '%{http_code}' --request OPTIONS -H 'Origin: https://evil.example' -H 'Access-Control-Request-Method: POST' -H 'Access-Control-Request-Headers: content-type,authorization,idempotency-key' https://life-code-api-staging.tranhatam.workers.dev/api/v1/life-code-data
````

**curl exit:** `0`; **HTTP status:** `403`; **elapsed:** `0.208s`

**Response status and complete headers (redacting only the Cloudflare NEL upload token):**

````http
HTTP/2 403 
date: Sun, 20 Dec 2026 06:49:18 GMT
content-length: 0
cache-control: no-store
expires: 0
vary: Origin
pragma: no-cache
content-security-policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'
cross-origin-embedder-policy: require-corp
cross-origin-opener-policy: same-origin
cross-origin-resource-policy: same-site
permissions-policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=(), browsing-topics=(), accelerometer=(), gyroscope=(), magnetometer=(), display-capture=(), screen-wake-lock=(), clipboard-read=(), clipboard-write=()
referrer-policy: no-referrer
x-content-type-options: nosniff
x-dns-prefetch-control: off
x-frame-options: DENY
x-permitted-cross-domain-policies: none
x-release-status: HOLD
x-robots-tag: noindex, nofollow
report-to: {"group":"cf-nel","max_age":604800,"endpoints":[{"url":"https://a.nel.cloudflare.com/report/v4?s=<REDACTED_CLOUDFLARE_NEL_TOKEN>"}]}
nel: {"report_to":"cf-nel","success_fraction":0.0,"max_age":604800}
server: cloudflare
cf-ray: a6ccb4d3dec89590-HKG
alt-svc: h3=":443"; ma=86400
````

**Body:** 0 bytes, SHA-256 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`, excerpt complete:

````
(empty body)
````

#### 12. `P12-options-allowed-origin` — CORS preflight from allowed Origin https://lifecode.iai.one

**Verdict:** **PASS** — Preflight from https://lifecode.iai.one returned 204 and echoed that exact allowed origin.

**Expectation:** 204 and Access-Control-Allow-Origin echoes allowed origin

**Request:** `OPTIONS https://life-code-api-staging.tranhatam.workers.dev/api/v1/life-code-data`

**Explicit request headers:**

- `Origin: https://lifecode.iai.one`
- `Access-Control-Request-Method: POST`
- `Access-Control-Request-Headers: content-type,authorization,idempotency-key`

**Request body:** none

**Exact curl invocation used by the harness** (header/body capture paths included):

````shell
curl -sS --max-time 20 -D /tmp/t1-06-security-scan/probes/12-P12-options-allowed-origin.headers -o /tmp/t1-06-security-scan/probes/12-P12-options-allowed-origin.body -w '%{http_code}' --request OPTIONS -H 'Origin: https://lifecode.iai.one' -H 'Access-Control-Request-Method: POST' -H 'Access-Control-Request-Headers: content-type,authorization,idempotency-key' https://life-code-api-staging.tranhatam.workers.dev/api/v1/life-code-data
````

**curl exit:** `0`; **HTTP status:** `204`; **elapsed:** `0.261s`

**Response status and complete headers (redacting only the Cloudflare NEL upload token):**

````http
HTTP/2 204 
date: Sun, 20 Dec 2026 06:49:19 GMT
access-control-allow-origin: https://lifecode.iai.one
cache-control: no-store
expires: 0
vary: Origin, Authorization
pragma: no-cache
access-control-allow-headers: Content-Type, Authorization, Idempotency-Key, If-Match, X-Drain-Jobs, X-Ops-Token, X-Worker-Id, X-IAI-Federation-Token
access-control-allow-methods: GET,HEAD,POST,DELETE,OPTIONS
access-control-expose-headers: ETag, Retry-After, X-Release-Status, X-Request-Id, X-Robots-Tag
access-control-max-age: 86400
content-security-policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'
cross-origin-embedder-policy: require-corp
cross-origin-opener-policy: same-origin
cross-origin-resource-policy: same-site
permissions-policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=(), browsing-topics=(), accelerometer=(), gyroscope=(), magnetometer=(), display-capture=(), screen-wake-lock=(), clipboard-read=(), clipboard-write=()
referrer-policy: no-referrer
x-content-type-options: nosniff
x-dns-prefetch-control: off
x-frame-options: DENY
x-permitted-cross-domain-policies: none
x-release-status: HOLD
x-robots-tag: noindex, nofollow
report-to: {"group":"cf-nel","max_age":604800,"endpoints":[{"url":"https://a.nel.cloudflare.com/report/v4?s=<REDACTED_CLOUDFLARE_NEL_TOKEN>"}]}
nel: {"report_to":"cf-nel","success_fraction":0.0,"max_age":604800}
server: cloudflare
cf-ray: a6ccb4d56c18a0b0-HKG
alt-svc: h3=":443"; ma=86400
````

**Body:** 0 bytes, SHA-256 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`, excerpt complete:

````
(empty body)
````

#### 13. `P13-evil-origin-get-methods` — Safe GET from disallowed Origin, documenting non-mutating CORS behavior

**Verdict:** **PASS (documented)** — Safe public GET returned 200 rather than 403, but Access-Control-Allow-Origin was omitted, so browser cross-origin reads remain blocked. Mutating requests are hard-failed with 403 (P07).

**Expectation:** Document actual behavior; browser exposure should still be prevented by omitting ACAO

**Request:** `GET https://life-code-api-staging.tranhatam.workers.dev/api/v2/methods`

**Explicit request headers:**

- `Accept: application/json`
- `Origin: https://evil.example`

**Request body:** none

**Exact curl invocation used by the harness** (header/body capture paths included):

````shell
curl -sS --max-time 20 -D /tmp/t1-06-security-scan/probes/13-P13-evil-origin-get-methods.headers -o /tmp/t1-06-security-scan/probes/13-P13-evil-origin-get-methods.body -w '%{http_code}' --request GET -H 'Accept: application/json' -H 'Origin: https://evil.example' https://life-code-api-staging.tranhatam.workers.dev/api/v2/methods
````

**curl exit:** `0`; **HTTP status:** `200`; **elapsed:** `0.206s`

**Response status and complete headers (redacting only the Cloudflare NEL upload token):**

````http
HTTP/2 200 
date: Sun, 20 Dec 2026 06:49:19 GMT
content-type: application/json; charset=utf-8
content-length: 12184
cache-control: no-store
expires: 0
vary: Origin, Authorization
pragma: no-cache
access-control-allow-headers: Content-Type, Authorization, Idempotency-Key, If-Match, X-Drain-Jobs, X-Ops-Token, X-Worker-Id, X-IAI-Federation-Token
access-control-allow-methods: GET,HEAD,POST,DELETE,OPTIONS
access-control-expose-headers: ETag, Retry-After, X-Release-Status, X-Request-Id, X-Robots-Tag
access-control-max-age: 86400
content-security-policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'
cross-origin-embedder-policy: require-corp
cross-origin-opener-policy: same-origin
cross-origin-resource-policy: same-site
permissions-policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=(), browsing-topics=(), accelerometer=(), gyroscope=(), magnetometer=(), display-capture=(), screen-wake-lock=(), clipboard-read=(), clipboard-write=()
referrer-policy: no-referrer
x-content-type-options: nosniff
x-dns-prefetch-control: off
x-frame-options: DENY
x-permitted-cross-domain-policies: none
x-release-status: HOLD
x-robots-tag: noindex, nofollow
report-to: {"group":"cf-nel","max_age":604800,"endpoints":[{"url":"https://a.nel.cloudflare.com/report/v4?s=<REDACTED_CLOUDFLARE_NEL_TOKEN>"}]}
nel: {"report_to":"cf-nel","success_fraction":0.0,"max_age":604800}
server: cloudflare
cf-ray: a6ccb4d6ade5c162-HKG
alt-svc: h3=":443"; ma=86400
````

**Body:** 12184 bytes, SHA-256 `565b5b8ea85ffb77dfb8c7419e4f5e91781735507a5bd35807e06344d770f0fe`, excerpt truncated:

````json
{
  "methods": [
    {
      "id": "NUM23",
      "family_id": "K10",
      "name": "Western Pythagorean Numerology (23 Components)",
      "version": "2026.2.0",
      "tier": "tier_1_identity",
      "availability_status": "available_local_verified",
      "missing_time_policy": "not_required",
      "supported_variants": [
        "reduced_components",
        "all_digits"
      ],
      "copyright_scope": "open_arithmetic_original_hnh_text",
      "description": "23-component Pythagorean system with both life-path variants, explicit Y policy, NFC name preservation, and reduction paths.",
      "required_inputs": [
        "full_name",
        "birth_date"
      ],
      "optional_inputs": [
        "y_policy",
        "life_path_variant",
        "allow_master",
        "reference_date"
      ]
    },
    {
      "id": "BAT_CUC",
      "family_id": "K11",
      "name": "Bat Cuc Linh So (64 Base Pairs + Diagnostic 0/5 Bridges)",
      "version": "2026.2.0-lock04",
      "tier": "tier_1_identity",
      "availability_status": "available_local_verified",
      "missing_time_policy": "not_required",
      "supported_variants": [
        "LOCK-04-STRICT-64"
      ],
      "copyright_scope": "open_pair_matrix_original_hnh_text",
      "description": "Strict 64 base-pair sliding window preserving 0 and 5 as unresolved modifiers; diagnostic bridges kept strictly outside coverage.",
      "required_inputs": [
        "digits"
      ],
      "optional_inputs": [
        "label"
      ]
    },
    {
      "id": "PSYCHO17",
      "family_id": "K10",
      "name": "Pythagorean Psychomatrix (17 Positions: 9 Cells + 8 Arrows)",
      "version": "2026.2.0",
      "tier": "tier_1_identity",
      "availability_status": "available_local_verified",
      "missing_time_policy": "not_required",
      "supported_variants": [
        "alexandrov_working_numbers",
        "birth_digits_only"
      ],
      "copyright_scope": "open_counting_convention",
      "description": "Deterministic 9-cell Lo Shu/Pythagorean frequency matrix plus 8 structural arrows (Q36 symbolic counting convention).",
      "required_inputs": [
        "birth_date"
      ],
      "optional_inputs": [
        "include_working_numbers"
      ]
    },
    {
      "id": "TAIL80",
      "family_id": "K11",
      "name": "Tail 80 Residue Numerology (Mã Đuôi 80)",
      "version": "2026.2.0-lock03",
      "tier": "tier_1_identity",
      "availability_status": "available_local_verified",
      "missing_time_p
````

Body excerpt truncated at 2,500 characters; hash above covers the complete response body.

## 5. Discrepancies and risk interpretation

1. **Legacy GET discrepancy:** `GET /api/v1/lci` and `GET /api/v1/timeline` returned 404 `Not found`, while the ticket expectation was 422 `LEGACY_METHOD_DISABLED`. The corresponding POST endpoints do return the expected 422 responses. The implementation currently places those legacy handlers behind the POST-only portion of the v1 router, so safe-method requests fall through to 404.
2. **Gitleaks zero expectation not met:** current tree/current-branch scans emit three `generic-api-key` findings in test files. Context indicates test fixtures rather than production secrets, but no allowlist exists and the raw expectation of zero is not satisfied. The all-ref scan additionally finds 39 archived/side-ref matches not reachable from current HEAD.
3. **Dependency vulnerabilities:** the root development/deploy toolchain lockfile contains vulnerable transitive versions of `undici`, `ws`, `sharp`, `semver`, and `esbuild` through `wrangler`/`miniflare`. This is not direct evidence of exploitable staging runtime exposure—the worker production lockfile is clean—but it is a development/deploy supply-chain risk and fails a clean security-scan standard.
4. **No authenticated positive-path testing:** probes were intentionally unauthenticated. They verify denial behavior and public endpoints, not whether valid bearer sessions or idempotency replay work correctly.

## 6. Final verdict table

| Check | Result | Evidence |
|---|---|---|
| Gitleaks raw zero-leak expectation | **FAIL** | 3 current working-tree/current-branch findings; 42 across all refs. Contextual triage: test fixtures/archive noise, values redacted. |
| Semgrep `p/javascript` on `workers/life-code-api/src/` | **PASS** | 68 rules, 26 files, 0 findings, 0 errors. |
| Semgrep `p/security-audit` supplemental | **PASS** | 22 applicable rules, 26 files, 0 findings, 0 errors. |
| Trivy secret scanner | **PASS** | 0 secret findings in filesystem scan. |
| Trivy dependency scan | **FAIL** | 37 entries in root dev/deploy lockfile: 15 HIGH, 16 MEDIUM, 6 LOW; worker production lockfile clean. |
| `GET /api/v1/profile/<random-id>` without token | **PASS** | 401. |
| `POST /api/v1/life-code-data` without token | **PASS** | 401 with valid minimal non-synthetic payload. |
| `GET /api/v1/lci` legacy behavior | **FAIL** | Actual 404 `Not found`; expected 422 `LEGACY_METHOD_DISABLED`. |
| `GET /api/v1/timeline` legacy behavior | **FAIL** | Actual 404 `Not found`; expected 422 `LEGACY_METHOD_DISABLED`. |
| `POST` legacy endpoints supplemental | **PASS** | Both return 422 `LEGACY_METHOD_DISABLED`. |
| Evil origin on mutating request | **PASS** | 403 `ORIGIN_DENIED`. |
| Evil/allowed CORS preflights | **PASS** | Evil origin 403/no ACAO; allowed origin 204 with exact ACAO. |
| `/health` gate headers | **PASS** | HTTP 200; zero response header names matching `x-*-gate`. Gate fields exist only in the JSON body, which is outside this header-specific check. |
| `GET /api/v2/methods` | **PASS** | HTTP 200. |
| Idempotency-Key without auth | **PASS** | HTTP 401; no authenticated replay behavior reached. |
| **Overall T1-06 verdict** | **FAIL** | Live denial/CORS controls pass, but scanner hygiene/dependency findings and the GET legacy status discrepancy prevent an overall pass. |

## 7. Non-actions and follow-up observations

- No code, config, dependency lockfile, scanner baseline, or commit was changed as part of this ticket.
- Any remediation—such as updating deploy-tool dependencies, deliberately annotating/allowlisting test fixtures after security review, or deciding whether legacy GET methods should return 422 instead of 404—must be handled in a separate authorized change task.
- The scan outputs under `/tmp/t1-06-security-scan` are temporary evidence artifacts. This markdown report is the durable project artifact requested by T1-06.

## 8. Validation-time worktree concurrency note

At validation time (`2026-12-20 13:57:58 +0700`), after the scan/probe evidence above had been captured, `git status` showed unrelated concurrent working-tree activity that was **not** performed by this verification session. Modified paths included `.github/workflows/deploy-pages.yml`, `_headers`, several HTML/CSS/JS site files, `workers/life-code-api/src/policy.mjs`, `workers/life-code-api/src/v2-router.mjs`, tests, and `workers/life-code-api/wrangler.toml`; unrelated untracked files included `manifest.webmanifest`, `sw.js`, `scripts/staging-drill-t1-04-05.mjs`, a new migration, export-token source, and OIDC test fixtures/tests. The only untracked path attributable to this session is `scripts/reports/` containing this report.

Those concurrent files were not reverted, edited, or incorporated into this report. Static-scan evidence should therefore be read against the initially clean HEAD `7268abfac98055eabcfdd5f9281ce62389c23f71` recorded above, not against any later uncommitted concurrent state.

As a final redaction validation, the completed markdown report itself was scanned with:

````shell
gitleaks dir --redact=100 --report-format json --report-path /tmp/t1-06-security-scan/gitleaks-report-selfcheck.json scripts/reports/T1-06-security-scan-2026-12-19.md
````

Result: exit code `0`, no leaks found. This self-check validates redaction hygiene for the report artifact only; it does not supersede the repository scan results in section 3.
