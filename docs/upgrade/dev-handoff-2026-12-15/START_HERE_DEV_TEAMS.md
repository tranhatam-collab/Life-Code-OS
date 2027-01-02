# Cổng Khởi Động Nhanh Cho Đội DEV · Life Code OS (`START_HERE_DEV_TEAMS`)

> **Trạng thái hiện tại (2026-12-19):** **Sẵn sàng nhận việc ngay (Turnkey DEV Ready)** · **Phát hành Production: `HOLD` (`DEC15-06`)**.
> Toàn bộ 5 hạng mục kỹ thuật cục bộ (`DEC15-01`..`DEC15-05`), CI workflow Node 22, server dev fullstack cục bộ không cần cloud (`npm run dev:local`) và kiểm thử đa trình duyệt Chrome + WebKit đã hoàn thiện và xác minh `100% PASS` trên commit ứng viên mới nhất. **Hai đội DEV chỉ việc nhận ticket theo Sprint 0 → Sprint 3 và triển khai ngay, KHÔNG làm lại các phần đã đóng cục bộ.**

---

## 1. Bản Đồ Nhánh & Ứng Viên Đã Khóa (Source of Truth)

| Nhánh | Thư mục làm việc | Commit HEAD đã xác minh | Vai trò & Quy tắc |
|---|---|---|---|
| **Runtime (Code ứng dụng)** | `.worktree/runtime` (`feat/runtime-trust-core-l1`) | `94e750f7a21e82418c8b3828c8f6e46bed580fe3` | Toàn bộ code Worker API, Migrations `001`–`016`, 16 bộ môn, Unified Synthesis, Universe Bridge, UI 25 tệp allowlist, CI/CD. **Tuyệt đối không merge gói ZIP/tài liệu kế hoạch vào nhánh này.** |
| **Kế hoạch & Kiểm định** | Thư mục gốc repo (`codex/complete-upgrade-plan-2026-10-20`) | Mới nhất (xem `git rev-parse HEAD`) | Lưu toàn bộ kế hoạch tổng, bộ tài liệu bàn giao DEV này, ma trận giao việc và biên nhận kiểm định. |
| **Production (`main`)** | Remote `origin/main` | `99b402764437f81859fa0cd3a3af860125f7bd52` | **Đóng băng (`HOLD`)**. Chỉ merge sau khi qua đầy đủ Staging + `DEC15-06` + `G01–G12` + `RG0–RG13` và Founder ký duyệt. |

### Bộ Bằng Chứng Gốc & Bản Cập Nhật (Không Mất Dữ Liệu)
- **Cập nhật QA Audit Backend & Release-Prep `03/01/2027` (Draft PR #10 `60d02b0`, Sprint 2–3 `28229cb`, đóng `QA-BE-01..04, 06..10`, `HOLD/L0`):** [evidence/QA_AUDIT_BE_AND_REMEDIATION_2027-01-03.md](evidence/QA_AUDIT_BE_AND_REMEDIATION_2027-01-03.md) · [evidence/qa-audit-be-remediation-2027-01-03.json](evidence/qa-audit-be-remediation-2027-01-03.json).
- **Cập nhật quét `G11` & Sprint 2–3 `01/01/2027`:** [evidence/G11_AND_SPRINT2_RECEIPT_2027-01-01.md](evidence/G11_AND_SPRINT2_RECEIPT_2027-01-01.md) · [evidence/g11-and-sprint2-receipt-2027-01-01.json](evidence/g11-and-sprint2-receipt-2027-01-01.json).
- **Cập nhật đối chiếu đa nhánh `01/01/2027` (D9 = `c3f91339`, Mail = `bd92047`, Draft PR #8 `05aa123` & Draft PR #9 `c877c15`, `HOLD/L0`):** [evidence/MAIL_AND_DEPFIX_AUDIT_2027-01-01.md](evidence/MAIL_AND_DEPFIX_AUDIT_2027-01-01.md) · [evidence/mail-and-depfix-audit-2027-01-01.json](evidence/mail-and-depfix-audit-2027-01-01.json).
- Biên bản kiểm duyệt nền `15/12`: [README.md](README.md) · [evidence/RECEIPT.json](evidence/RECEIPT.json) · [DELIVERY_MATRIX.json](DELIVERY_MATRIX.json) *(giữ nguyên byte lịch sử)*.
- Báo cáo hoàn thiện cục bộ `DEC15-01..05`: [COMPLETION_AND_VERIFICATION_2026-12-15.md](COMPLETION_AND_VERIFICATION_2026-12-15.md) · [evidence/RECEIPT_AFTER_COMPLETION.json](evidence/RECEIPT_AFTER_COMPLETION.json).
- Biên nhận Turnkey Ready `19/12` (commit `94e750f`): [evidence/RECEIPT_2026-12-19_TURNKEY_READY.json](evidence/RECEIPT_2026-12-19_TURNKEY_READY.json) · [DELIVERY_MATRIX_STATUS_OVERLAY_2026-12-19.json](DELIVERY_MATRIX_STATUS_OVERLAY_2026-12-19.json).

---

## 2. Khởi Chạy Trong 5 Phút (Ngày 1 — Không Cần Tài Khoản Cloud)

Yêu cầu môi trường: **Node.js `>= 22.12`** (khuyến nghị `v22.22.3` khớp chuẩn kiểm định, hỗ trợ sẵn `node:sqlite`), Git, Bash.

```bash
# Bước 1: Đi vào nhánh runtime (hoặc checkout feat/runtime-trust-core-l1 trên máy mới)
cd .worktree/runtime

# Bước 2: Cài đúng dependency từ lockfile (astronomy-engine@2.1.19 + wrangler)
npm ci
npm ci --prefix workers/life-code-api

# Bước 3: Chạy trọn bộ kiểm thử nền tảng (180 tests + engine + report + build 25 tệp + 40 bảng D1 + 25/25 L1 API)
npm run test:all

# Bước 4: Khởi chạy hệ thống Fullstack cục bộ (UI 25 tệp + Live Worker API v2 + Strict D1 + Outbox Drainer)
npm run dev:local
# -> Mở trình duyệt tại:
#    Trang chủ:        http://127.0.0.1:8788/
#    Báo cáo API v2:   http://127.0.0.1:8788/bao-cao-life-code.html
#    Health & Methods: http://127.0.0.1:8788/health  |  http://127.0.0.1:8788/api/v2/methods

# Bước 5: Chạy kiểm thử tự động trình duyệt E2E (Chrome + WebKit, 4 cỡ màn hình + 20 lệnh API v2 async 202->poll)
npm run e2e:browser
```

> **Lưu ý an toàn:** Không bao giờ nhập dữ liệu cá nhân thật khi chạy cục bộ hoặc staging; chỉ dùng hai hồ sơ giả lập chuẩn (**Hồ sơ A — AN BINH** và **Hồ sơ B — LAN**) có sẵn nút điền mẫu trên `bao-cao-life-code.html`.

---

## 3. Phân Định Rõ: Đã Xong Cục Bộ vs Việc Hai Đội Nhận Làm Ngay

| Hạng mục | Trạng thái `2026-12-19` | Đội DEV có phải làm lại? | Việc tiếp theo cần làm ngay |
|---|---|---|---|
| **Phase 1 Security Reset** (gỡ `x-*-gate` giả, OWASP headers, bỏ 100% `db.raw`, Strict D1 `db.batch()`) | `LOCAL_VERIFIED` (`fba58c4`) | **KHÔNG** | Xác minh trên Cloudflare D1 staging thật (`T1-04`). |
| **`DEC15-01`** (Hợp đồng Bát Cực 64+36, `modifier` + `modifier_detail`, bridge ngoài coverage) | `LOCAL_VERIFIED` (`175f18c`) | **KHÔNG** | Chạy Demo `D07` trên staging (`T1-07`). |
| **`DEC15-02`** (Astro-Chrono Kernel VSOP87/Âm lịch VN/DST fold & gap + 16 bộ môn chuẩn, cấm tự điền `12:00`) | `LOCAL_VERIFIED` (`175f18c`) | **KHÔNG** | Bổ sung bộ vector JPL/HKO/Astrodienst (`T1-08`) và mở rộng 46 bộ môn nghiên cứu còn lại (`T1-13`). |
| **`DEC15-03`** (Consent & Subject predicate trong `db.batch()`, Idempotency payload digest `409 Conflict`) | `LOCAL_VERIFIED` (`175f18c`) | **KHÔNG** | Chạy thử tranh chấp, Cron `*/5 * * * *`, và Restore trên D1 staging thật (`T1-04`, `T1-05`). |
| **`DEC15-04`** (`canonicalizeDeep()` SHA-256 nhạy trường lồng + Báo cáo 14 mục tách nguồn + `user_can_disagree`) | `LOCAL_VERIFIED` (`175f18c`) | **KHÔNG** | Biên tập ngôn ngữ & thẩm định A/B bởi con người (`T2-05`). |
| **`DEC15-05`** (Port giao diện duyệt `armillary.jpg`, `lc-home.css`, `index.html`, nối `lc-v2.js` + `bao-cao-life-code.html` + vá lỗi header `Priority` Safari/WebKit) | `LOCAL_VERIFIED` (`a5fb15f`, `94e750f`) | **KHÔNG** | Nâng cấp 4 trang còn lại sang `lc-v2.js` (`T2-02`), chạy Firefox + thiết bị iOS/Android thật (`T2-03`), kiểm WCAG 2.2 (`T2-04`). |
| **Unified Synthesis 12 Lớp + Timeline 0–99 Thực + 5 Hợp Đồng `Universe.iai.one` (Migration `016`)** | `LOCAL_VERIFIED` (`175f18c`) | **KHÔNG** | Đấu nối UI Timeline 0–99 trực quan (`T2-10`) và đấu nối OIDC/Queues thật với `Universe.iai.one` ở Sprint 3 (`T1-14`). |
| **CI/CD GitHub Actions (`deploy-worker.yml`, `deploy-pages.yml`) & `wrangler.toml` Staging Template** | `LOCAL_VERIFIED` (`94e750f`) | **KHÔNG** | Push nhánh lên remote, kích hoạt CI và tạo D1 staging (`T1-01`, `T1-02`). |
| **`DEC15-06` (Remote Push, CI/PR, Staging D1, Real OIDC IdP, Provider Restore, 12 Demos, Founder Sign-off)** | **`OPEN / HOLD`** | **VIỆC TRỌNG TÂM NGAY BÂY GIỜ** | Thực thi **Sprint 0 & Sprint 1** theo lộ trình bên dưới! |

---

## 4. Điều Hướng Bộ Tài Liệu Thực Thi (Mỗi Vai Trò Đọc Đúng 1–2 Tệp Chính)

| Vai trò | Đọc ngay tệp này | Mục đích |
|---|---|---|
| **PM / Tech Lead / Cả hai đội** | [SPRINT_EXECUTION_ROADMAP.md](SPRINT_EXECUTION_ROADMAP.md) | Lộ trình 4 Sprint (Sprint 0 → Sprint 3) ánh xạ đủ 28 AF, 10 BE, 12 Demos, 12 Release Gates, 14 FPOS Gates. |
| **Team 1 — Backend, Data & Methods** | [TEAM_1_RUNBOOK_AND_TICKETS.md](TEAM_1_RUNBOOK_AND_TICKETS.md) | Bản đồ mã nguồn Worker, danh sách **15 Ticket sẵn chạy (`T1-01`..`T1-15`)** kèm tệp cần sửa, lệnh chạy, tiêu chí nghiệm thu. |
| **Team 2 — Product, UI/UX & Content** | [TEAM_2_RUNBOOK_AND_TICKETS.md](TEAM_2_RUNBOOK_AND_TICKETS.md) | Bản đồ 25 tệp Pages allowlist, danh sách **14 Ticket sẵn chạy (`T2-01`..`T2-14`)** kèm ma trận thiết bị, WCAG 2.2 và rubric biên tập. |
| **Team 1 ↔ Team 2 (Hợp đồng giao tiếp)** | [API_AND_DTO_CONTRACT_QUICKREF.md](API_AND_DTO_CONTRACT_QUICKREF.md) | Hợp đồng request/response, mã lỗi RFC 7807, schema Bát Cực/NUM23/25 L1 API/7 Synthesis & Universe API/6 Commerce API. |
| **Hệ sinh thái `Universe.iai.one`** | [UNIVERSE_FEDERATION_CONTRACT_V1.md](UNIVERSE_FEDERATION_CONTRACT_V1.md) | Đặc tả 5 hợp đồng tích hợp (`HumanBlueprint`, `CycleVector`, CloudEvents 1.0, MCP Tool Server, Migration `016`). |
| **Founder / Product Owner** | [FOUNDER_DECISION_FASTTRACK.md](FOUNDER_DECISION_FASTTRACK.md) | Phiếu chốt nhanh 15 phút: phân loại đủ `Q1–Q53`, tách rõ **8 quyết định cần chốt trước Staging/Pilot** kèm đề xuất mặc định. |
| **Nhận việc & Nộp bài kiểm duyệt** | [SUBMISSION_AND_ROSTER_TEMPLATE.md](SUBMISSION_AND_ROSTER_TEMPLATE.md) | Bảng điền tên nhân sự hai đội, mẫu nộp bài chuẩn cho Independent Reviewer (Codex) và bảng kiểm mở `HOLD` (`DEC15-06`). |

---

## 5. Quy Tắc Bắt Buộc Khi Thực Thi (Zero-Regression Rules)

1. **Nhánh làm việc:** Mỗi ticket tạo nhánh con từ `feat/runtime-trust-core-l1` theo quy ước `feat/t1-03-oidc-adapter` hoặc `feat/t2-02-v2-pages-migration`, mở PR vào `feat/runtime-trust-core-l1` trước; chỉ merge vào `main` khi có đủ bằng chứng mở `HOLD`.
2. **Kiểm tra bắt buộc trước mọi PR:**
   - Team 1: `npm run ci:check` (chạy `npm ci --prefix workers/life-code-api` + `npm run test:all` — phải đạt `0` fail, `0` skip, `40+` bảng rehearsal, `25/25` L1 routes).
   - Team 2: `npm run build:pages` (kiểm tra danh sách allowlist chính xác) + `npm run e2e:browser` (0 lỗi console, `0px` tràn ngang).
3. **Không phá vỡ danh sách trắng Cloudflare Pages:** Mọi script dev/test phải nằm trong `scripts/` hoặc `workers/`, **không** tự thêm tệp nội bộ vào `ALLOWLIST` trong `scripts/prepare-pages.sh`. Khi thêm tài nguyên public hợp lệ (CSS/JS/ảnh), phải đồng thời cập nhật `scripts/prepare-pages.sh`, `.github/workflows/deploy-pages.yml` và test `P0-T07` trong `workers/life-code-api/tests/p0-containment.test.mjs`.
4. **Trung thực bằng chứng:** Mọi báo cáo nộp bài phải đính kèm đúng **commit SHA**, **lệnh đã chạy**, **exit code**, **môi trường (`LOCAL` vs `STAGING`)** và nêu thẳng các phần chưa thử (`NOT_CHECKED`). Không tự đánh dấu `GO` khi `DEC15-06` còn hạng mục mở.
