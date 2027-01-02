# Life Code OS — Trạng thái tổng hợp & tỷ lệ hoàn thành

**Cập nhật ngày 03/01/2027 — Hoàn tất QA Audit Backend độc lập, đóng 9/10 lỗ hổng mã nguồn (`QA-BE-01..04`, `QA-BE-06..10`) & mở Draft PR #10 chuẩn bị Release · Phát hành giữ `HOLD/L0`.**
- **Bản vá chuẩn bị Release trên D9 (`fix/qa-be-release-prep-20270103` @ `60d02b0` → [Draft PR #10](https://github.com/tranhatam-collab/Life-Code-OS/pull/10) vào `feat/runtime-trust-core-l1`):** giữ nguyên `main` (`99b4027`) và D9 RC gốc (`c3f91339`), đóng triệt để `QA-BE-01` (restore-from-backup kiểm tra vô điều kiện `deletion_purge_receipts` & chỉ khôi phục subject `deleted`), `QA-BE-02` (thu hồi nguyên tử toàn bộ bí danh `ANALYSIS_CONSENT_PURPOSES`), `QA-BE-03` (MCP fail-closed access + consent cho mọi tool kể cả `compare_subjects`), `QA-BE-04` (OIDC `code` chuẩn Google/Entra tới 2048 ký tự + `aud` mảng/`azp`/`nbf` + timeout 8s + cache 32 issuer), `QA-BE-07` (rate limit 20/60s + `rejectUnknownKeys` cho 6 route VSOP87/Universe/MCP), `QA-BE-08` (blueprint `iai_account_id` gắn chủ subject), `QA-BE-09` (đủ 21 bảng con trong `verifySubjectInventoryEmpty` + claim nguyên tử `advanceDeletionJob`), và `QA-BE-10` (`ws@^8.23.4` + `.gitleaks.toml` hẹp cho 3 fixture test). Đạt **221/221 tests PASS**, **40/40 bảng D1**, **25/25 L1 routes**, **27 tệp allowlist**, **3/3 trình duyệt Chrome/WebKit/Firefox PASS**, **Trivy `--include-dev-deps` `0` CVE**, **Semgrep `0`**, **Gitleaks `0`**.
- **Nhánh Sprint 2–3 cô lập `.worktree/sprint2` (`feat/sprint2-3-portfolio` @ `28229cb`, local-only):** đã port đầy đủ bản vá `QA-BE-01..04, 07..10` và đóng **`QA-BE-06`** (bảo vệ đồng thời D1 Commerce Sandbox bằng `UNIQUE` replay, `WHERE EXISTS` theo `commerce_entitlements`, điều kiện trạng thái hoàn tiền và chặn `409` trên subject đã xóa). Đạt **233/233 tests PASS**, **46/46 bảng D1**, **28 tệp allowlist**, **3/3 trình duyệt PASS** (`59` API v2 calls, `0` lỗi), **Trivy `0` CVE**, **Semgrep `0`**, **Gitleaks `0`**.
- **Cổng mở `HOLD/L0` còn lại (thuộc Founder):** gộp PR #10 vào `feat/runtime-trust-core-l1`, xử lý `G01`/`Q14`/`Q15`, đặt secret riêng `REPORT_EXPORT_SIGNING_SECRET`, deploy & xác minh Staging, rồi phê duyệt SHA `RG10/RG13` để nâng Production (`QA-BE-05`).
- Xem hồ sơ & biên nhận đầy đủ: [QA_AUDIT_BE_AND_REMEDIATION_2027-01-03.md](docs/upgrade/dev-handoff-2026-12-15/evidence/QA_AUDIT_BE_AND_REMEDIATION_2027-01-03.md) · [qa-audit-be-remediation-2027-01-03.json](docs/upgrade/dev-handoff-2026-12-15/evidence/qa-audit-be-remediation-2027-01-03.json).

**Cập nhật tối 01/01/2027 — Hoàn tất quét bảo mật `G11` trên D9 (`c3f91339`) & Tách/hoàn thiện nhánh Sprint 2–3 (`feat/sprint2-3-portfolio` @ `7050749`) · Phát hành giữ `HOLD/L0`.**
- **Bảo toàn D9 sạch 100%:** `.worktree/runtime` (`feat/runtime-trust-core-l1@c3f91339`, PR #7) đã được dọn sạch WIP sang nhánh riêng; quét `G11` trên `c3f91339` xác nhận Semgrep `0` findings (`84` rules), Trivy prod `0` vulns (4 HIGH dev dep `ws@8.23.1` đã có bản vá ở Draft PR #9 `c877c15`), Gitleaks `0` bí mật thật (3 cảnh báo đều là chuỗi test tổng hợp).
- **Nhánh Sprint 2–3 cô lập `.worktree/sprint2` (`feat/sprint2-3-portfolio` @ `7050749`, local-only):** hoàn tất `T1-09` Commerce Sandbox 6 API + Migration `019` + Demo `D12` (mặc định fail-closed `503 WAITING_PROVIDER`), `T1-13` Method Admission Gate (`7/7`), `T2-12` `trac-nghiem-ipip.html` (sửa link 404, vào allowlist `28` tệp), `T1-15` ops script và vá `ws@8.23.4`. Đạt **226/226 tests PASS**, **46/46 bảng D1**, **3/3 trình duyệt Chrome/WebKit/Firefox PASS** (`59` API v2 calls, `0` lỗi), Trivy `--include-dev-deps` **`0` vulns**, Semgrep `0`, Gitleaks `0`.
- Xem biên nhận: [G11_AND_SPRINT2_RECEIPT_2027-01-01.md](docs/upgrade/dev-handoff-2026-12-15/evidence/G11_AND_SPRINT2_RECEIPT_2027-01-01.md) · [g11-and-sprint2-receipt-2027-01-01.json](docs/upgrade/dev-handoff-2026-12-15/evidence/g11-and-sprint2-receipt-2027-01-01.json).

**Cập nhật ngày 01/01/2027 — Đối chiếu nhánh Mail (`bd92047`) & Đẩy 2 Draft PR sửa 27 cảnh báo Dependabot (`#8`, `#9`) · Phát hành giữ `HOLD/L0`, D9 giữ `c3f91339`.**
- **Ứng viên D9 (`feat/runtime-trust-core-l1` @ `c3f91339`, PR #7):** không thay đổi; `main` (`99b4027`) giữ nguyên không merge/deploy.
- **Kiểm định cô lập nhánh mail `mail/lifecode-sale-email-20261230` (`bd92047`, 13 tệp trên `c3f91339`, chưa có PR):** **24/24** test mail PASS, **239/239** `npm run test:all` PASS, `27` tệp allowlist Pages, Gitleaks `0 leaks`. Chưa thuộc SHA D9; lưu ý cờ `compatibility_flags = ["enhanced_error_serialization"]` cần chạy full staging regression trước khi tích hợp.
- **2 nhánh depfix (giữ nguyên thư mục cục bộ `~/Dev/lifecode-depfix-20261231`, đẩy kèm `[CF-Pages-Skip]` ở chế độ Draft HOLD):**
  - [Draft PR #8](https://github.com/tranhatam-collab/Life-Code-OS/pull/8) (`deps/dependabot-wrangler-20261231` @ `05aa123` → `main`): `npm audit = 0` lỗ hổng, `engine:test`/`report:test`/`build:pages` PASS, `0` leaks.
  - [Draft PR #9](https://github.com/tranhatam-collab/Life-Code-OS/pull/9) (`deps/ws-override-c3f91339-20261231` @ `c877c15` → `feat/runtime-trust-core-l1`): `npm audit = 0` lỗ hổng, **215/215** `test:all` PASS, `0` leaks.
- Xem hồ sơ đối chiếu đầy đủ: [MAIL_AND_DEPFIX_AUDIT_2027-01-01.md](docs/upgrade/dev-handoff-2026-12-15/evidence/MAIL_AND_DEPFIX_AUDIT_2027-01-01.md) · [mail-and-depfix-audit-2027-01-01.json](docs/upgrade/dev-handoff-2026-12-15/evidence/mail-and-depfix-audit-2027-01-01.json).

**Cập nhật ngày 19/12/2026 — Bộ Kế Hoạch Bàn Giao DEV Sẵn Sàng Nhận Việc Ngay (`Turnkey Ready`) · Phát hành giữ `HOLD` (`DEC15-06`).**
- **Nhánh runtime `feat/runtime-trust-core-l1` @ `94e750f`** (`.worktree/runtime`, sạch hoàn toàn): đã khóa CI GitHub Actions Node 22 chạy trọn **180/180 tests + 40/40 bảng D1 + 25/25 L1 API + 25 tệp Pages allowlist**, bổ sung mẫu `[env.staging]` trong `wrangler.toml`, server fullstack cục bộ không cần cloud (`npm run dev:local`), và bộ kiểm thử đa trình duyệt lặp lại (`npm run e2e:browser` — xác minh **PASS 100% trên cả Chrome và WebKit** theo đúng luồng hàng đợi bất đồng bộ `HTTP 202 → poll → completed`).
- **Bộ tài liệu nhận việc ngay cho 2 đội DEV:** Bắt đầu từ **[START_HERE_DEV_TEAMS.md](docs/upgrade/dev-handoff-2026-12-15/START_HERE_DEV_TEAMS.md)** → [SPRINT_EXECUTION_ROADMAP.md](docs/upgrade/dev-handoff-2026-12-15/SPRINT_EXECUTION_ROADMAP.md) · [TEAM_1_RUNBOOK_AND_TICKETS.md](docs/upgrade/dev-handoff-2026-12-15/TEAM_1_RUNBOOK_AND_TICKETS.md) (15 tickets `T1-01..15`) · [TEAM_2_RUNBOOK_AND_TICKETS.md](docs/upgrade/dev-handoff-2026-12-15/TEAM_2_RUNBOOK_AND_TICKETS.md) (14 tickets `T2-01..14`) · [API_AND_DTO_CONTRACT_QUICKREF.md](docs/upgrade/dev-handoff-2026-12-15/API_AND_DTO_CONTRACT_QUICKREF.md) · [FOUNDER_DECISION_FASTTRACK.md](docs/upgrade/dev-handoff-2026-12-15/FOUNDER_DECISION_FASTTRACK.md) · [SUBMISSION_AND_ROSTER_TEMPLATE.md](docs/upgrade/dev-handoff-2026-12-15/SUBMISSION_AND_ROSTER_TEMPLATE.md) · [RECEIPT_2026-12-19_TURNKEY_READY.json](docs/upgrade/dev-handoff-2026-12-15/evidence/RECEIPT_2026-12-19_TURNKEY_READY.json).

**Cập nhật sau hoàn thiện ngày 15/12/2026 — `HOLD` (Đóng sạch `DEC15-01..05` cục bộ; giữ `HOLD` cho cổng remote/provider `DEC15-06`).** Nhánh runtime `feat/runtime-trust-core-l1` (tại `.worktree/runtime`, HEAD mới: `a5fb15f`, gồm 3 commit liên tiếp `fba58c4` → `175f18c` → `a5fb15f`) đã vượt qua **180/180 test Worker/Oracle/Federation** (`0` fail, `0` skip) trên Strict D1 SQLite harness không dùng `db.raw`, **40/40 bảng D1** qua Migration Rehearsal (tới Migration `016`), **25/25 thao tác OpenAPI L1** (`0` missing), **25 tệp allowlist** bản build Pages (đã port giao diện duyệt `armillary.jpg`, `lc-home.css`, `index.html`, nối client `lc-v2.js` và `bao-cao-life-code.html` vào API v2 thực). Kiểm thử trình duyệt E2E tự động vượt qua **100% trên Google Chrome và WebKit (Safari engine)** ở 4 cỡ màn hình (`320`, `390`, `768`, `1440 px`) cùng 18 lệnh API v2 thực tế (đã phát hiện và khắc phục lỗi chặn header RFC 9218 `Priority` trên Safari/WebKit). Firefox, thiết bị vật lý, remote push, CI/PR, D1 staging thực tế, Real OIDC IdP, diễn tập restore/rollback và phê duyệt Founder vẫn ở trạng thái **`NOT_CHECKED` / `HOLD`**. Xem [Báo cáo hoàn thiện & tái kiểm định](docs/upgrade/dev-handoff-2026-12-15/COMPLETION_AND_VERIFICATION_2026-12-15.md) · [Biên nhận sau hoàn thiện](docs/upgrade/dev-handoff-2026-12-15/evidence/RECEIPT_AFTER_COMPLETION.json) · [Hợp đồng liên kết Universe.iai.one](docs/upgrade/dev-handoff-2026-12-15/UNIVERSE_FEDERATION_CONTRACT_V1.md).

**Kiểm duyệt nền ngày 15/12/2026 — HOLD.** Commit runtime Phase 1 tại `fba58c4` đạt 173/173 test Worker local. Snapshot có phần kernel/method chưa commit đạt 172/173, còn một ca hồi quy hợp đồng Bát Cực. Mẫu local đạt lại ở bốn viewport Chrome. Các tuyên bố và số test trong các mục lịch sử bên dưới giữ phạm vi snapshot ghi tại thời điểm đó. [Kế hoạch DEV hai đội và biên nhận kiểm duyệt](docs/upgrade/dev-handoff-2026-12-15/README.md).

**Bổ sung `2026-11-30` — Hoàn tất Gói Backend BE-01..BE-10 & Mở rộng Kiểm thử Toàn diện 232/232 Tests:**
- Nhánh runtime `feat/runtime-trust-core-l1` (tại `.worktree/runtime`) đã đạt trạng thái sạch hoàn toàn (HEAD: `4211be0`), đóng kín toàn bộ gói backend `BE-01..BE-10` và 5 bản migration mới (`011` đến `015`).
- Cơ sở dữ liệu Cloudflare D1 đạt 36 bảng chuẩn mực, vượt qua 100% diễn tập chuyển đổi (Migration Rehearsal từ schema rỗng và từ schema nâng cấp).
- Bộ kiểm thử backend & bảo mật đạt **232/232 tests pass (100% GREEN)** chỉ trong 1.3 giây, bao gồm 194 bài test phòng thủ tick-114..tick-167, 9 bài test nghiệp vụ acceptance, 25/25 thao tác OpenAPI L1 slice khớp tuyệt đối (0 missing).
- Giao diện người dùng `bao-cao-life-code.html` đã được nâng cấp hoàn chỉnh: hiển thị 14 chương dạng accordion có thể mở/đóng, huy hiệu Provenance Digest bảo chứng thuật toán tất định, danh sách 3 hành động trọng tâm tương tác (checklist), và hỗ trợ xuất bản Markdown, JSON, In/PDF.
- Lệnh phát hành giữ **HOLD** đối với production cloud thực tế cho đến khi có cấu hình thông tin IdP và snapshot restore nhà cung cấp được cấp phép.

**Bổ sung `2026-11-18` — Hoàn thành Vòng lặp Phát triển Tự động (Autonomous Dev Loop Waves 0–4):**
Đã hoàn thành 100% toàn bộ 5 Chặng phát triển (Waves 0, 1, 2, 3, 4) trên nhánh mã nguồn tách biệt `feat/runtime-trust-core-l1` (tại `.worktree/runtime`, HEAD commit: `7fa7fcc`), giải quyết triệt để **26/26 phát hiện kiểm toán** (`LC-AUD-01..14`, `V2-AUD-01..07`, `NEW-AUD-01..05`) và phủ kín **28/28 gói Action Framework** (`AF-01..AF-28`). Toàn bộ 62/62 tiêu chuẩn kiểm tra (40 unit/E2E tests + 22 allowlist files) đều **100% PASSED**. Xem báo cáo bàn giao chi tiết tại [AUTONOMOUS_DEV_LOOP_COMPLETION_REPORT.md](docs/upgrade/2026-10-30-r3/AUTONOMOUS_DEV_LOOP_COMPLETION_REPORT.md). Khuyến nghị: **ĐỦ ĐIỀU KIỆN DỠ BỎ LỆNH HOLD CHO LÁT CẮT LEVEL 1 VÀ TIẾN HÀNH MERGE VÀO MAIN**.

**Bổ sung `2026-10-30.r3`:** đã hoàn tất đối chiếu xuyên 6 thế hệ kế hoạch và ban hành [bản điều phối hợp nhất `2026-10-30-r3`](docs/upgrade/2026-10-30-r3/MASTER_PLAN_RECONCILED.md) kèm [đặc tả Chặng 1 P0](docs/upgrade/2026-10-30-r3/backend/P0_CONTAINMENT_IMPLEMENTATION_SPEC.md), 25 API lát cắt L1, 53 quyết định thống nhất và 26 finding kiểm soát. Toàn bộ byte của các bộ nguồn cũ và 29 tệp runtime tại `a0a3bd64` được giữ nguyên trên nhánh kế hoạch; phát hành giữ **HOLD** cho tới khi nhánh code tách biệt hoàn tất kiểm thử và đóng cổng.

**Bổ sung 2026-10-30:** [kế hoạch sau audit a0a3bd64](docs/upgrade/2026-10-29-r2/MASTER_PLAN.md) đã bổ sung phương án xử lý 14 finding, 28 gói DEV, nghiên cứu nguồn chính thức, hợp đồng L1 và mẫu báo cáo. Đây là kế hoạch và kiểm tra cấu trúc/schema; chưa sửa 14 finding runtime hoặc xác nhận triển khai. Các bản nền và receipt nhập nguồn được bảo toàn. Xem [báo cáo nghiên cứu](docs/upgrade/2026-10-29-r2/RESEARCH_AND_HANDOFF_REPORT.md) để phân biệt phần đã làm với nghiên cứu/triển khai còn thiếu.

**Bổ sung 2026-10-29:** đã hợp nhất V2/V3 với bộ kế hoạch local r2 tại [tổng kế hoạch hiện tại](docs/upgrade/2026-10-29/MASTER_PLAN.md), kèm [báo cáo và bàn giao DEV](docs/upgrade/2026-10-29/INTEGRATION_AND_DEV_HANDOFF_REPORT.md). 316 bản ghi kế hoạch và 407 dòng trace là chỉ mục phạm vi, không phải phần trăm hoàn thành. Test reference local, app worktree, staging/deployment/runtime/restore và approval được tách riêng. Các thay đổi app sẵn có được giữ nguyên. Chưa có receipt hiện hành đủ để bỏ HOLD phát hành.

**Bổ sung 2026-10-20 — phạm vi trạng thái hiện hành:** các phần trăm và nhãn hoàn thành phía dưới là snapshot lịch sử 31/03, không dùng để chứng nhận hiện trạng. Kế hoạch mới, source, local worktree, test reference, deployment, runtime, operations và approval có receipt riêng tại [bộ nâng cấp](docs/upgrade/README.md). Release giữ HOLD; không gán phần trăm mới khi chưa có denominator và maturity transition được duyệt. Nội dung lịch sử được giữ nguyên.

**Cập nhật:** 2026-03-31  
**Repo:** `https://github.com/tranhatam-collab/Life-Code-OS`  
**Site:** `https://lifecode.iai.one`  
**Cloudflare Pages:** `life-code-os` → `life-code-os.pages.dev`  
**Worker API:** `https://life-code-api.tranhatam.workers.dev`

### Trục A — đã xác nhận

GitHub Actions **Deploy Life Code OS to Cloudflare Pages** đã **Success**. **Trục A (hạ tầng + CI deploy) = 100%.**

---

## 1. Phạm vi đo tiến độ

| Trục | Mô tả |
|------|--------|
| **A — Hạ tầng & triển khai** | Git, GitHub Actions, Wrangler, project Pages đúng tên, domain, build `dist/` |
| **B — Sản phẩm theo README** | Khóa chuẩn A–F (mục 30), thứ tự mục 31, engine, API, app, báo cáo tự động |

---

## 2. Tỷ lệ hoàn thành (ước lượng)

### Trục A — Hạ tầng & deploy

| Hạng mục | Trạng thái | % |
|----------|------------|---|
| Repo Git + nhánh `main` | Có | 100% |
| Secret `CF_API_TOKEN` trên GitHub | Đã thêm | 100% |
| Workflow `.github/workflows/deploy-pages.yml` | Đã có, target `life-code-os` | 100% |
| Workflow `.github/workflows/deploy-worker.yml` | Đã có, target `life-code-api` | 100% |
| Script `prepare-pages` / `deploy-pages` | Đã có | 100% |
| Domain `lifecode.iai.one` trên Pages | Đã gắn | 100% |
| Push `main` + Actions Success | Đã xác nhận | **100%** |

**Trục A:** **100%.**

### Trục B — Nội dung sản phẩm / code sâu (README mục 30–31)

| Giai đoạn | Trạng thái | % |
|-----------|------------|---|
| Khóa chuẩn ngôn ngữ / glossary / contract (mục 30) | **~85–90%** (đã có glossary + data model + report layers + engine output contract v1 + kiến trúc 9 level + report generator templates/pipeline v1) |
| Công thức LCI, timeline, risk/wealth/mission (mục 31) | **~75–85%** (đã chốt LCI, Timeline 0–99, Risk/Wealth/Mission formulas v1) |
| Engine + API + web app + report system | **~90–95%** (engine v1 ✅, Worker API deployed ✅, D1 persistence ✅, session token auth ✅, edit profile ✅, avatar/locale/notification prefs ✅, session list + per-session revoke/label ✅, audit logs account ✅, rate-limit session/profile ✅, contract tests ✅, rate-limit smoke tests ✅, monitoring endpoint `/api/v1/ops/summary` ✅, endpoint `/api/v1/ops/alert-check` ✅, MONITOR_KEY production rotated ✅, monitor page nội bộ `/monitor` ✅, cảnh báo ngưỡng audit/rate-limit spike ✅, form nhập liệu ✅, dashboard động ✅, account page riêng ✅, report UI level selector ✅, report API level 1-9 ✅, templates 1-9 ✅, PDF export ✅; còn webhook URL production + QA production cuối) |

**Ước lượng thực tế:** toàn bộ **tầm nhìn README** còn khoảng **~1–4%** công việc sản phẩm.

---

## 3. Một dòng tóm tắt tỷ lệ

- **Chỉ hạ tầng + deploy tự động:** **100%**.  
- **Toàn bộ dự án Life Code OS "đầy đủ" theo README:** còn **~8–15%** (CRUD/profile settings hoàn chỉnh, report production polish, QA/E2E mở rộng).

---

## 4. Đã gói trong các commit gần đây

### Commit `7fa7fcc` — Wave 4: Portfolio Expansion & Canonical Adapters
- Triển khai 4 Canonical Method Adapters: BaZi (Tứ Trụ Can Chi ngũ hành), Tử Vi Đẩu Số (12 cung + 14 chính tinh), Mayan Dreamspell (Kin 1..260), Human Design (Type, Strategy, Authority, Profile).
- Mở rộng Method Registry lên 6 phương pháp chuẩn; kích hoạt `GET /api/v2/methods` và `GET /api/v2/methods/{id}`.
- 5/5 bài test mở rộng danh mục vượt qua (`npm run wave4:test`).

### Commit `1ea8ad9` — Wave 3: 14-Section Report, Outbox Queue, & E2E UX
- Migration 010: `analysis_jobs_outbox` và `claim_graph_entries`.
- Cấu trúc cây báo cáo 14 chương chuẩn hóa Level 1 với $\le 3$ hành động trọng tâm.
- Hỗ trợ `Idempotency-Key` bất biến chống lặp tác vụ.
- Semantic Diff Engine tại `/api/v2/reports/{id}/diff/{prevId}`.
- Tombstone Deletion tại `/api/v2/subjects/{id}/deletion-jobs`.
- Giao diện báo cáo tương tác `bao-cao-life-code.html` hỗ trợ xuất Markdown, HTML Print và JSON.
- Bộ kiểm thử E2E 8 bước hoàn thành trong 24.7ms (`npm run e2e:test`).

### Commit `33ccb6d` — Wave 2: Identity, Consent & L1 OpenAPI Slice
- Migration 009: 9 bảng quản trị danh tính và kết quả Level 1 (`subjects`, `consents`, `profile_versions`, `hypotheses`, `analysis_runs`, `l1_reports`, `deletion_jobs`, `action_plans`, `user_grants`).
- Method Engine NUM23 (23 chỉ số + dynamic Y policy + Master 11/22/33).
- Method Engine Bát Cực Linh Số (8 sao bảo toàn 0/5 sliding window, xóa bỏ lỗi `/5/g`).
- Core Method Registry chống Prototype Pollution.
- Deterministic Level 1 Orchestrator sinh băm xuất xứ nguồn `provenance_hash`.
- Router v2 định tuyến 25 thao tác typed OpenAPI 3.1 tại `/api/v2/...`.
- 5/5 bài test lát cắt L1 vượt qua (`npm run wave2:test`).

### Commit `c5778db` — Wave 1: P0 Security Containment & Trust Core Hardening
- Chuyển đổi xác thực sang SHA-256 Digest-Only (tiền tố `lc_s2_`), xóa `token_tail`, triệt tiêu lỗ hổng Pass-the-Hash.
- Migrations 007 (`007_token_digest_index.sql`) và 008 (`008_revoke_unverified_legacy_sessions.sql`).
- Siết chặt CORS: loại bỏ wildcard `*`, luôn trả về `Vary: Origin`, chặn 403 với origin lạ.
- Chặn ghi ẩn danh vào DB tại `/api/v1/life-code-data`.
- Tách biệt `session/start` với cập nhật hồ sơ, bảo toàn trường ngày sinh khi tái khởi động phiên.
- Cô lập hoàn toàn LCI và Timeline legacy với mã `422 LEGACY_METHOD_DISABLED`.
- Thay thế rsync build Pages bằng danh sách trắng 22 tệp an toàn (`scripts/prepare-pages.sh`).
- 9/9 bài test bảo mật P0 vượt qua (`npm run p0:test`).

### Commit `4fd6585` — API validation
- Validation cho `POST /api/v1/life-code-data` khi thiếu `layers`

### Commit `dbe0690` — Report API level 1-9 + smoke test
- Tách report renderer thành module `report.mjs`
- `POST /api/v1/report` hỗ trợ `level` từ 1 đến 9
- Thêm `npm run report:test`

### Commit mới nhất — Session auth + UI report + E2E smoke
- Session token auth qua `POST /api/v1/session/start`
- Endpoint `GET /api/v1/me` theo session
- Dashboard có chọn level report + tải `.md` / PDF
- Thêm `npm run e2e:smoke` cho flow `bat-dau -> D1 -> dashboard -> report`

### Commit `0c8c875` — PDF export
- Thêm export PDF trong `engine-lab.html` bằng `html2pdf.js`

### Commit `99362ff` — Report templates 2–9
- Bổ sung templates Level 2–9 trong `site-templates/`

### Commit `f0fd12b` — Report API Level 1
- Thêm endpoint `POST /api/v1/report`
- Tăng chất lượng template Level 1

### Commit `1fa3a62` — D1 integration
- Tạo D1 database `life-code-db`
- Lưu `user_profiles` + `life_code_results`
- Thêm `GET /api/v1/profile/:id`

### Commit `a43fc15` — Web integration
- Form nhập liệu `bat-dau.html` → kết nối Worker API
- Dashboard động hiển thị dữ liệu engine từ localStorage / D1 fallback
- Engine Lab mặc định dùng Worker API production URL
- Mở rộng engine test coverage (LCI, Timeline, RWM, buildLifeCodeData)
- `app.js` đồng bộ với engine v1 + thêm `apiBase` + `coverageRules`

### Commit `49432d1` — Worker API + CI/CD
- Worker API `life-code-api` deployed
- CI workflow `deploy-worker.yml`
- Engine lab page cho local API testing

---

## 5. Việc làm ngay sau deploy

1. GitHub → **Actions** → workflow **Deploy Life Code OS to Cloudflare Pages** → run mới nhất → **Success**.  
2. Cloudflare → **Workers & Pages → life-code-os → Deployments** → thời gian deployment **mới**.  
3. Mở `https://lifecode.iai.one/bat-dau` → điền form → kiểm tra kết quả API + D1 persistence.  
4. Mở `https://lifecode.iai.one/dashboard` → xem dữ liệu đã lưu từ D1/local fallback.  
5. Mở `https://lifecode.iai.one/engine-lab.html` → test Worker API production + render report/PDF.  
6. Gọi `POST /api/v1/report` với `level` từ `1..9` để kiểm tra render markdown theo level.

---

## 6. File tham chiếu khác

| File | Mục đích |
|------|----------|
| `README.md` | Single source of truth sản phẩm & triết lý |
| `docs/GIT_CLOUDFLARE_LIFECODE.md` | Chi tiết Git + Cloudflare + secrets |
| `docs/PRE_CODE_LOCK_CHECKLIST.md` | Checklist A–F + mục 31–32 (đánh dấu tiến độ Trục B) |
| `docs/GLOSSARY.md` | Khóa ngôn ngữ v1 (README 6–8 + đồng bộ `app.js`) |
| `docs/schemas/engine-output-v1.schema.json` | JSON output engine — khớp README §17 |
| `docs/DATA_MODEL.md` | 5 profile — README §16 |
| `docs/REPORT_LAYERS.md` | 4 lớp report — README §11 |
| `docs/OUTPUT_CONTRACT_V1.md` | Output contract v1 — README §17 |
| `docs/CORE_OUTPUT_CODES.md` | Core output codes — README §18 |
| `docs/LEVELS_ARCHITECTURE_V1.md` | Kiến trúc Input/Engine/Output 9 level + widgets + unlock flow |
| `docs/REPORT_GENERATOR_ARCHITECTURE_V1.md` | Report generator pipeline + placeholder + templates system (README §21) |
| `docs/ETHICS_GUARDRAILS_V1.md` | Ethics guardrails (README §4 + §26) |
| `docs/LCI_FORMULA_V1.md` | Life Code Index formula v1 (README §19) |
| `docs/TIMELINE_ALGORITHM_V1.md` | Timeline 0–99 algorithm v1 (Level 6) |
| `docs/RISK_WEALTH_MISSION_FORMULAS_V1.md` | Risk/Wealth/Mission formulas v1 |
| `docs/AUTOMATIC_REPORT_APP_V1.md` | Automatic report app v1 |

---

## 7. Bước tiếp theo — Trục B (sản phẩm / dev)

Ưu tiên theo **README mục 30 → 31**; dùng **[docs/PRE_CODE_LOCK_CHECKLIST.md](./docs/PRE_CODE_LOCK_CHECKLIST.md)** để tick từng mục:

1. **CRUD profile/settings hoàn chỉnh** — cập nhật hồ sơ người dùng theo từng level input trong app UI.  
2. **Report production flow polish** — lưu report generated (nếu cần), tối ưu UI đọc report dài.  
3. **Tích hợp sâu hơn** — từng level form nhập liệu chi tiết, tăng confidence scores và mapping dữ liệu thật cho level 2-9.  
4. **QA/validation** — test E2E, error handling, edge cases, smoke test deploy.

Làm **từng phần, commit từng phần**; deploy marketing site vẫn qua push `main` như hiện tại.

---

*Cập nhật khi khóa thêm mục 30–31 hoặc khi ship engine/API.*
