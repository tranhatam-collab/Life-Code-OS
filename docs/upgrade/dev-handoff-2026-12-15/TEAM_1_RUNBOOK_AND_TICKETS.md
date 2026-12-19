# Sổ Tay Thực Thi & 15 Ticket Sẵn Chạy · Team 1 (Backend, Dữ Liệu, Bảo Mật & Phương Pháp)

> **Phạm vi sở hữu của Team 1:** `workers/life-code-api/**`, `.github/workflows/**`, `scripts/**` (ngoại trừ UI public), Migrations D1 (`001`–`016`+), 16+ bộ môn tính toán, Unified Synthesis, Universe Federation & MCP Server, CI/CD và vận hành Cloudflare Staging/Production.
> **Mốc bắt đầu:** `feat/runtime-trust-core-l1@94e750f7a21e82418c8b3828c8f6e46bed580fe3` (**180/180 tests PASS**, **40/40 bảng D1**, **25/25 L1 API**).

---

## 1. Bản Đồ Mã Nguồn Backend Hiện Có (Nhìn Là Sửa Đúng Tệp)

```text
.worktree/runtime/
├── .github/workflows/
│   ├── deploy-worker.yml                    # CI full 180 tests + Node 22 + deploy staging/prod
│   └── deploy-pages.yml                     # CI verify 25 allowlist files + deploy preview/prod
├── scripts/
│   ├── prepare-pages.sh                     # Strict 25-file allowlist builder (KHÔNG phá vỡ)
│   ├── dev-local-fullstack.mjs              # Local server: dist/ + live Worker + Strict D1 + outbox
│   └── verify-e2e-browser.mjs               # Playwright E2E Chrome + WebKit (202 -> poll -> completed)
└── workers/life-code-api/
    ├── wrangler.toml                        # Production + [env.staging] template sẵn sàng
    ├── package.json                         # astronomy-engine@2.1.19 (type: module)
    ├── migrations/001..016_*.sql            # 16 migrations -> 40 bảng D1
    ├── scripts/
    │   ├── migration-rehearsal.mjs          # Kiểm tra tạo mới & nâng cấp 40/40 bảng
    │   └── l1-route-diff.mjs                # Đối chiếu 25/25 OpenAPI L1 ops
    ├── src/
    │   ├── index.js                         # Entry fetch() + scheduled() Cron + queue() + RFC 9218 Priority
    │   ├── v2-router.mjs                    # 25 API L1 (LƯU Ý: dòng 712 đang là placeholder OIDC 501!)
    │   ├── v2-extended.mjs                  # 74 API mở rộng + 7 Synthesis/Universe/MCP + 6 Commerce (WAITING_PROVIDER)
    │   ├── jobs.mjs                         # Outbox drainer, lease, D1 db.batch() consent check, purgeStore (40 bảng)
    │   ├── policy.mjs                       # Access control, grants, tenant resolution
    │   ├── test-harness.mjs                 # createStrictD1Database() (KHÔNG có db.raw)
    │   ├── gateway/http-headers.mjs         # OWASP headers + CORS allowlist (lifecode.iai.one, universe.iai.one, *.iai.one)
    │   ├── kernels/astro-chrono-kernel.mjs  # VSOP87/ELP2000, 24 tiết khí, Âm lịch VN UTC+7, DST gap/fold, 88° Solar Arc
    │   ├── orchestrator/level1-orchestrator.mjs # canonicalizeDeep() SHA-256 + 14-section report compiler
    │   ├── synthesis/life-code-synthesizer.mjs  # 12 Life Layers, Real Timeline 0-99, Event Calibration, Synastry
    │   ├── federation/universe-bridge.mjs   # HumanBlueprint, CycleVector, CloudEvents 1.0, 5 MCP Tools
    │   └── methods/                         # method-registry.mjs + 12 module triển khai đủ 16 bộ môn chuẩn
    └── tests/                               # 12 test suites (180 tests) + fixtures/ + receipts/
```

---

## 2. Danh Sách 15 Ticket Sẵn Chạy Cho Team 1 (`T1-01` .. `T1-15`)

### SPRINT 0 (Ngày 1–2 · Kích hoạt Remote, CI & Staging)

#### `T1-01` · P0 · Push Nhánh Ứng Viên & Xác Minh GitHub Actions CI Xanh 100%
- **Đóng cổng:** `DEC15-06`, `AF-01`, `G01`, `RG0`, `RG5`.
- **Thao tác thực hiện:**
  1. Đẩy nhánh `feat/runtime-trust-core-l1` (`94e750f`) và nhánh kế hoạch `codex/complete-upgrade-plan-2026-10-20` lên `origin`.
  2. Cập nhật hoặc mở PR từ `feat/runtime-trust-core-l1` vào `main` (**KHÔNG merge** khi `HOLD` còn bật; gắn nhãn `DO-NOT-MERGE-HOLD`).
  3. Theo dõi 2 workflow `.github/workflows/deploy-worker.yml` (`Validate and Test Worker`) và `.github/workflows/deploy-pages.yml` (`Validate and Build Pages Bundle`).
- **Tiêu chí nghiệm thu (DoD):** Toàn bộ CI checks trên đúng SHA `94e750f` (hoặc commit mới nhất) đạt `SUCCESS`; lưu URL PR, Run ID và `artifact_sha256.txt` vào biên nhận nộp bài.

#### `T1-02` · P0 · Khởi Tạo Cloudflare D1 Staging & Triển Khai Worker `life-code-api-staging`
- **Đóng cổng:** `DEC15-06`, `BE-01`, `RG4`, `RG9`.
- **Tệp liên quan:** `workers/life-code-api/wrangler.toml`, `workers/life-code-api/migrations/001..016_*.sql`.
- **Lệnh triển khai chuẩn:**
  ```bash
  cd .worktree/runtime
  # 1. Tạo D1 staging cô lập hoàn toàn khỏi production life-code-db
  npx wrangler d1 create life-code-db-staging
  # 2. Dán database_id vào khối [[env.staging.d1_databases]] trong workers/life-code-api/wrangler.toml
  # 3. Áp dụng tuần tự toàn bộ 16 migrations lên D1 staging
  npx wrangler d1 migrations apply life-code-db-staging --remote --config workers/life-code-api/wrangler.toml --env staging
  # 4. Nạp secrets staging (tuyệt đối không commit vào git)
  npx wrangler secret put OPS_TOKEN --config workers/life-code-api/wrangler.toml --env staging
  npx wrangler secret put MONITOR_KEY --config workers/life-code-api/wrangler.toml --env staging
  npx wrangler secret put OIDC_CLIENT_ID --config workers/life-code-api/wrangler.toml --env staging
  # 5. Deploy Worker staging
  npm run deploy:worker:staging
  ```
- **Tiêu chí nghiệm thu (DoD):** `GET https://<staging-worker>/health` trả `200`, `GET /api/v2/methods` trả `16` bộ môn; truy vấn `sqlite_master` trên `life-code-db-staging` xác nhận đủ **40 bảng**; xác nhận `life-code-db` production chưa bị chạm tới.

---

### SPRINT 1 (Tuần 1–2 · Khép Toàn Bộ P0 Backend Trên Staging Thật)

#### `T1-03` · P0 · Triển Khai Real OIDC Token Exchange & JWKS Verification (`BE-02`)
- **Đóng cổng:** `BE-02`, `AF-07`, `G02`, `Q15`.
- **Tệp cần sửa:** `workers/life-code-api/src/v2-router.mjs` (tại **dòng 649** `authorization_url` và **dòng 712–720** khối `else if (idpMode === "oidc")` hiện đang trả `501 Oidc Adapter Incomplete`), `workers/life-code-api/wrangler.toml` (thêm vars `OIDC_ISSUER`, `OIDC_TOKEN_URL`, `OIDC_JWKS_URL`, `OIDC_AUTH_URL` và secret `OIDC_CLIENT_SECRET`), và `workers/life-code-api/tests/be-acceptance.test.mjs`.
- **Yêu cầu kỹ thuật bắt buộc:**
  1. Đổi `GET /api/v2/auth/login` sinh `authorization_url` trỏ đúng `OIDC_AUTH_URL` kèm `client_id`, `redirect_uri`, `state`, `nonce`, `code_challenge` (PKCE S256).
  2. Trong `GET /api/v2/auth/callback`: đổi `code` lấy `id_token` từ `OIDC_TOKEN_URL`; tải & cache JWKS từ `OIDC_JWKS_URL`; xác thực chữ ký RSA/EC bằng Web Crypto API (`crypto.subtle.verify`); kiểm tra nghiêm ngặt `iss`, `aud === OIDC_CLIENT_ID`, `exp`, `iat`, và `nonce` khớp bảng `auth_login_states`.
  3. Tiêu thụ `state` một lần duy nhất (`UPDATE auth_login_states ... WHERE consumed_at IS NULL`) rồi mới phát hành phiên SHA-256 digest-only (`lc_s2_...`) và ghi ánh xạ vào `iai_federated_identities` (Migration `016`).
  4. Mọi lỗi chữ ký/hết hạn/sai `nonce`/`aud` phải trả `401` với **0 bản ghi phiên mới**.
- **Tiêu chí nghiệm thu (DoD):** Thêm test OIDC thực (mock JWKS keypair thật ký RS256/ES256, test sai chữ ký, test hết hạn, test replay state) đạt 100% + kiểm chứng đăng nhập OIDC thật trên Staging với nhà cung cấp Founder chốt ở `Q15`.

#### `T1-04` · P0 · Diễn Tập Giao Dịch D1 Staging Thật: CAS, Cron Outbox, Thu Hồi Quyền & Idempotency
- **Đóng cổng:** `DEC15-03`, `BE-03`, `BE-04`, `BE-06`, `AF-14`, `G03`.
- **Tệp liên quan:** `workers/life-code-api/src/v2-router.mjs`, `workers/life-code-api/src/jobs.mjs`, `workers/life-code-api/src/index.js` (hàm `scheduled()`).
- **Kịch bản bắt buộc chạy trên `life-code-api-staging` (D1 thật):**
  1. **CAS Profile Version:** Gửi 2 request `POST /subjects/{id}/profile-versions` song song cùng `If-Match` -> đúng 1 request trả `201`, request kia trả `409`/`412`, không có version mồ côi.
  2. **Idempotency Payload Digest:** Gửi `POST /analysis-runs` với `Idempotency-Key: k1` -> lặp lại đúng payload trả replay `202`; đổi `options` giữ nguyên `k1` trả **`409 Conflict`**.
  3. **Cron Outbox thật:** Xác nhận trigger `crons = ["*/5 * * * *"]` tự kéo job `queued -> completed` trên D1 thật (ghi log `wrangler tail --env staging`).
  4. **Revoke giữa chừng:** Xếp hàng job -> thu hồi consent trước khi Cron chạy -> job kết thúc fail-closed, **không** ghi kết quả phân tích.
- **Tiêu chí nghiệm thu (DoD):** Nộp log `wrangler tail`, lệnh `curl`/script và bảng đếm số dòng D1 trước/sau.

#### `T1-05` · P0 · Diễn Tập Xóa Toàn Bộ 40 Bảng & Cloudflare D1 Time-Travel Restore Drill (`BE-08`)
- **Đóng cổng:** `BE-08`, `AF-20`, `G05`, `G07`.
- **Tệp liên quan:** `workers/life-code-api/src/jobs.mjs` (`purgeStore`, `verifySubjectInventoryEmpty`, `DELETION_INVENTORY`).
- **Kịch bản bắt buộc chạy trên `life-code-db-staging`:**
  1. Tạo chủ thể giả lập đầy đủ dữ liệu qua tất cả các bảng chính (kể cả 4 bảng mới Migration `016`).
  2. Gọi `POST /api/v2/subjects/{id}/deletion-jobs` -> chạy xóa toàn inventory -> kiểm tra `GET /api/v2/deletion-jobs/{jobId}` trả `completed` và **0 dòng tồn dư** trên toàn bộ bảng của chủ thể đó.
  3. Chụp bookmark Cloudflare D1 Time Travel (`wrangler d1 time-travel info life-code-db-staging`), thử khôi phục sang nhánh/DB kiểm chứng và xác nhận cơ chế chặn restore sau purge tombstone hoạt động đúng.
- **Tiêu chí nghiệm thu (DoD):** Nộp biên nhận Time-Travel bookmark, lệnh restore, thời gian RTO đo thực tế và log kiểm tra 0 dòng dư.

#### `T1-06` · P0 · Quét Bảo Mật Tĩnh (Semgrep/Gitleaks/Trivy) & Live Probe Staging
- **Đóng cổng:** `AF-02`, `AF-04`, `G11`, `RG8`.
- **Lệnh & kiểm tra bắt buộc:**
  1. Chạy `semgrep`, `gitleaks`, `trivy` trên toàn bộ `.worktree/runtime` (báo rõ số finding; 0 Critical/High chưa xử lý).
  2. Chạy live HTTP probe trên `life-code-api-staging`:
     - `GET /api/v1/profile/<any-id>` (không token) -> **`401`** (đóng lỗ hổng IDOR cũ).
     - `POST /api/v1/life-code-data` (không token) -> **`401`**.
     - `GET /api/v1/lci` / `timeline` legacy -> **`422 LEGACY_METHOD_DISABLED`**.
     - Origin lạ `https://evil.example` -> **`403`**; không có bất kỳ header `x-*-gate` nào.
- **Tiêu chí nghiệm thu (DoD):** Báo cáo scanner đầy đủ (che sạch secret nếu có) + HTTP response transcript từ staging.

#### `T1-07` · P1 · Chạy & Ghi Biên Nhận 7 Demo Backend (`D02, D03, D04, D05, D06, D07, D11`) Trên Staging
- **Đóng cổng:** `AF-11`, `AF-12`, `AF-13`, `AF-05`, `BE-05`.
- **Thao tác:** Viết script tự động chạy 7 kịch bản `D02`–`D07` và `D11` (xem bảng Demos trong [SPRINT_EXECUTION_ROADMAP.md](SPRINT_EXECUTION_ROADMAP.md)) trực tiếp vào URL `life-code-api-staging` và lưu kết quả JSON/HTTP vào thư mục evidence của đợt nộp bài.
- **Tiêu chí nghiệm thu (DoD):** `7/7` Demo PASS trên staging với đúng SHA commit đã triển khai.

---

### SPRINT 2 (Tuần 3–6 · Golden Oracles, Commerce Sandbox & 74 API Mở Rộng)

#### `T1-08` · P1 · Mở Rộng Bộ Vector Golden Oracle Độc Lập (JPL Horizons / HKO / Astrodienst)
- **Đóng cổng:** `DEC15-02` (mức học thuật nâng cao), `G06`, `Q22`, `Q24`.
- **Tệp cần thêm/sửa:** `workers/life-code-api/tests/fixtures/ephemeris-golden-vectors.json`, `workers/life-code-api/tests/golden-oracle-synthesis.test.mjs`.
- **Yêu cầu:** Nạp tối thiểu **20 mốc thời gian đối chiếu độc lập** từ JPL Horizons (kinh độ Mặt Trời/Mặt Trăng/8 hành tinh sai số `< 0.01°`), Hong Kong Observatory + chênh lệch múi giờ VN `UTC+7` (các năm nhuận `1985, 2020, 2023, 2025`, giao thừa lệch ngày `1985-01-21`), Astrodienst (Lahiri Ayanamsa, Ascendant, 88° Solar Arc), và ranh giới Lập Xuân `±1 phút`.
- **Tiêu chí nghiệm thu (DoD):** Mỗi vector ghi rõ `source_url`, `frame`, `time_scale`, `expected`, `tolerance` và đạt `100% PASS` trong `npm run test:all`.

#### `T1-09` · P1 · Triển Khai Commerce Sandbox Cho 6 API `WAITING_PROVIDER` & Demo `D12`
- **Đóng cổng:** `AF-26`, `G09`, `D12`, `Q4`, `Q15`.
- **Tệp liên quan:** `workers/life-code-api/src/v2-extended.mjs` (các tuyến `/orders`, `/orders/{id}/checkout`, `/orders/{id}/refund-requests`, `/webhooks/payments/{providerId}`, `/entitlements` hiện đang trả `WAITING_PROVIDER`), thêm Migration `017_commerce_ledger_and_webhooks.sql`.
- **Yêu cầu:**
  - Dùng số nguyên theo đơn vị tiền tệ nhỏ nhất (`amount_minor`, `currency` ISO-4217), **không cộng lẫn ngoại tệ**.
  - Xác thực chữ ký webhook nhà cung cấp (Stripe / VNPay / PayOS theo chốt `Q15` của Founder).
  - Xử lý an toàn: webhook gửi trùng (idempotent by `provider_event_id`), đến sai thứ tự (`refund` trước `captured`), hoàn tiền và thu hồi entitlement tự động.
- **Tiêu chí nghiệm thu (DoD):** Demo `D12` PASS trên môi trường sandbox nhà cung cấp + đối soát ledger `sum(entries) === balance`.

#### `T1-10` · P1 · Triển Khai Signed Export URLs Kiểm Soát Thu Hồi (`AF-19`, Demo `D10`)
- **Đóng cổng:** `AF-19`, `D10`.
- **Tệp liên quan:** `workers/life-code-api/src/v2-extended.mjs` (`/reports/{id}/exports`), Cloudflare R2 binding (nếu kích hoạt) hoặc HMAC-SHA256 signed download token ngắn hạn (`TTL <= 15 phút`).
- **Yêu cầu:** Link tải phải kiểm tra lại quyền truy cập & trạng thái `withdrawn`/`revoked`/`deleted` tại thời điểm tải về; link hết hạn trả `401/410`.
- **Tiêu chí nghiệm thu (DoD):** Test tự động + Demo `D10` chứng minh link hết hạn và link sau khi revoke đều bị từ chối.

#### `T1-11` · P1 · Khép Sạch Hợp Đồng 74 API Mở Rộng (`BE-10` & `AF-22`)
- **Đóng cổng:** `BE-10`, `AF-22`.
- **Tệp liên quan:** `workers/life-code-api/src/v2-extended.mjs`, `workers/life-code-api/tests/be10-waves.test.mjs`.
- **Yêu cầu:** Rà lại từng endpoint trong 74 API mở rộng (bao gồm Migration `013`), chuẩn hóa dứt điểm các ca phân xử `401/403/200` trong `be10-waves.test.mjs`, thay mọi số finding gán tĩnh bằng truy vấn có nguồn thực, xuất tài liệu schema cho Team 2.
- **Tiêu chí nghiệm thu (DoD):** `100%` 99/99 API (`25 L1 + 74 mở rộng`) có test hợp đồng rõ status/body/authz.

#### `T1-12` · P2 · Mở API Lưu Trữ D1 Cho K17 IPIP Psychometrics & Hiệu Chuẩn Biến Cố Đời Thực
- **Đóng cổng:** Migration `016` persistence, `K17`, `Timeline Calibration`.
- **Tệp liên quan:** `workers/life-code-api/src/v2-extended.mjs`, `workers/life-code-api/src/methods/empirical-psychometrics.mjs`, `workers/life-code-api/migrations/016_universe_federation_and_synthesis.sql`.
- **Yêu cầu:** Mở `POST/GET /api/v2/subjects/{id}/psychometrics` (lưu vào `psychometric_assessments`, giữ nguyên `completion_ratio`, cấm tự điền câu thiếu) và `POST/GET/DELETE /api/v2/subjects/{id}/life-events` (lưu vào `life_events_calibration` và nạp tự động vào `/api/v2/timeline/0-99`).
- **Tiêu chí nghiệm thu (DoD):** Kiểm soát quyền chủ sở hữu + tự động xóa sạch qua `purgeStore` (`BE-08`).

---

### SPRINT 3 (Tuần 7–12 · Mở Rộng 62 Bộ Môn, Universe.iai.one Live & Vận Hành)

#### `T1-13` · P2 · Quy Trình Admission Cho 46/62 Phương Pháp Nghiên Cứu Còn Lại (`AF-23`)
- **Tệp liên quan:** `workers/life-code-api/src/methods/method-registry.mjs` và bảng 62 phương pháp trong `DELIVERY_MATRIX.json`.
- **Yêu cầu:** Không mở ồ ạt; chỉ chuyển từng phương pháp từ `research` sang `available` khi đủ 4 điều kiện: (1) Nguồn & bản quyền rõ (`copyright_scope`), (2) Input/Output JSON Schema + `missing_time_policy`, (3) Bộ kiểm thử Golden Oracle độc lập, (4) Phê duyệt từ Method Council (`Q12`).

#### `T1-14` · P2 · Đấu Nối Sống Hệ Sinh Thái `Universe.iai.one`
- **Tài liệu đặc tả:** [UNIVERSE_FEDERATION_CONTRACT_V1.md](UNIVERSE_FEDERATION_CONTRACT_V1.md).
- **Tệp liên quan:** `workers/life-code-api/src/federation/universe-bridge.mjs`, `workers/life-code-api/src/index.js` (`queue()`), `wrangler.toml`.
- **Yêu cầu:** Kết nối OIDC Issuer `https://id.iai.one`, cấu hình Cloudflare Queue thật phát/nhận **CloudEvents 1.0** (`one.iai.lifecode.analysis.completed`, `one.iai.lifecode.privacy.purged`, nhận `account.deletion_requested` từ Universe để kích hoạt `deletion-jobs` tự động), và xác thực token phạm vi cho Universe AI Copilot gọi `/api/v2/mcp/call`.

#### `T1-15` · P2 · Quan Sát Vận Hành, Cảnh Báo, Tải SLO & Tự Động Rollback (`AF-06`, `G10`)
- **Tệp liên quan:** `workers/life-code-api/src/index.js` (`/api/v1/ops/summary`, `/api/v1/ops/alert-check`, `tail()`), `.github/workflows/deploy-worker.yml`.
- **Yêu cầu:** Cấu hình `ALERT_WEBHOOK_URL` thật cho staging/prod; chạy đo tải SLO (`p95 < 500ms` cho L1 API đọc, kiểm tra ngân sách truy vấn D1); diễn tập rollback Worker (`wrangler rollback`) và Pages có biên nhận đo thời gian thực tế (`RG9`, `RG11`).
