# Bảng Nhận Việc (Team Roster), Mẫu Nộp Bài & Checklist Mở `HOLD` (`SUBMISSION_AND_ROSTER_TEMPLATE`)

> Tệp này giải quyết trực tiếp yêu cầu còn trống từ biên bản kiểm duyệt 15/12: **chốt tên người nhận việc cụ thể**, chuẩn hóa **mẫu nộp bài cho Independent Reviewer (Codex)** và cung cấp **bảng kiểm mở cổng `HOLD` (`DEC15-06`)** duy nhất.

---

## 1. Bảng Phân Công Nhân Sự Cụ Thể (Điền Trước Khi Bắt Đầu Sprint 0)

| Vai trò | Đội | Họ và tên / Handle GitHub | Phạm vi chịu trách nhiệm chính | Xác nhận nhận việc |
|---|---|---|---|---|
| **Founder / Release Authority** | Governance | `Trần Hà Tâm (@tranhatam-collab)` | Chốt `Q1–Q53`, duyệt mở `HOLD` (`RG10`, `RG13`) | `[ ] Đã xác nhận` |
| **Team 1 Lead (Backend & Platform)** | Team 1 | `________________ (@________)` | `T1-01..T1-07`, CI/CD, D1 Staging, Real OIDC, `G01/G02/G07` | `[ ] Đã nhận` |
| **Backend / Security & Data Engineer** | Team 1 | `________________ (@________)` | `T1-04..T1-06`, `T1-09..T1-11`, D1 Restore, Commerce Sandbox | `[ ] Đã nhận` |
| **Astro-Chrono & Method Engineer** | Team 1 | `________________ (@________)` | `T1-08`, `T1-12..T1-14`, JPL/HKO Oracles, 62 Methods, Universe MCP | `[ ] Đã nhận` |
| **Team 2 Lead (Product & Frontend)** | Team 2 | `________________ (@________)` | `T2-01..T2-02`, `T2-06..T2-13`, Pages Preview, `lc-v2.js`, PWA | `[ ] Đã nhận` |
| **QA & Accessibility Specialist** | Team 2 | `________________ (@________)` | `T2-03`, `T2-04`, `T2-08`, Firefox + iOS/Android thật, WCAG 2.2 AA | `[ ] Đã nhận` |
| **Editorial & Method Content Reviewer** | Team 2 | `________________ (@________)` | `T2-05`, `T2-09`, `T2-14`, Thẩm định A/B 14 mục, ngôn ngữ VI/EN | `[ ] Đã nhận` |
| **Independent Reviewer** | Review | `Codex / Independent QA` | Tái chạy test trên đúng commit SHA & đối chiếu bằng chứng trước mở cổng | `Sẵn sàng` |

---

## 2. Mẫu Nộp Bài Chuẩn Theo Từng Ticket / Đợt (Bắt Buộc Khi Mở PR Hoặc Nộp Kiểm Duyệt)

Sao chép khối dưới đây vào phần mô tả PR hoặc tệp `evidence/SUBMISSION_<TICKET_ID>_<YYYY-MM-DD>.md`:

```markdown
## Phiếu Nộp Bài Kiểm Duyệt — <Ticket ID, ví dụ: T1-03>

- **Đội / Người thực hiện:** Team 1 / @handle
- **Nhánh & Commit SHA chính xác:** `feat/...` @ `<40-char-SHA>`
- **Base Commit đã kiểm trước đó:** `94e750f7a21e82418c8b3828c8f6e46bed580fe3`
- **Gói kế hoạch / Cổng liên quan:** `BE-02`, `DEC15-06`, `G02`
- **Môi trường đã kiểm:** `[ ] LOCAL_STRICT_D1`  `[ ] CLOUDFLARE_STAGING`  `[ ] REAL_DEVICE`

### 1. Thay đổi cốt lõi & Hợp đồng
- Tệp đã sửa / thêm: `<danh sách file>`
- Migration mới (nếu có): `<không / 017_...sql>`
- Thay đổi hợp đồng API / DTO (đã thông báo đội đối ứng chưa?): `<Không / Đã gửi diff cho Team 2>`

### 2. Lệnh đã chạy & Kết quả thực tế (đính kèm log)
| Lệnh | Môi trường | Exit Code | Tóm tắt kết quả |
|---|---|---|---|
| `npm run ci:check` | Local / CI | `0` | `180/180` pass, `40/40` D1 tables, `25/25` L1 routes |
| `npm run e2e:browser` | Chrome + WebKit + Firefox | `0` | `0px` overflow, `0` console errors |
| `<lệnh staging cụ thể>` | Staging URL | `0` | `<kết quả thực tế + Deployment ID>` |

### 3. Ca biên & Đường lỗi đã thử
- `<Mô tả ít nhất 2 ca lỗi / từ chối quyền / xung đột đã kiểm thực tế>`

### 4. Phương án Rollback & Khôi phục
- Worker: `wrangler rollback --config workers/life-code-api/wrangler.toml --env staging`
- D1: `<bookmark Time Travel trước khi chạy migration>`
- Pages: `<Deployment ID trước đó>`

### 5. Phạm vi CHƯA thử (`NOT_CHECKED`) — Khai báo trung thực
- `<Ghi rõ mọi phần chưa kiểm; KHÔNG để trống nếu còn thiếu>`
```

---

## 3. Bảng Kiểm Đóng `DEC15-06` & Mở Cổng `HOLD` Cho Level 1 Closed Pilot

**Nguyên tắc:** Phát hành vẫn giữ **`HOLD`** cho tới khi **100%** các dòng bên dưới chuyển sang `VERIFIED` kèm bằng chứng gắn đúng Commit SHA & Deployment ID và có chữ ký cuối của Founder (`RG10`, `RG13`).

| Cổng | Hạng mục nghiệm thu bắt buộc | Chủ trì | Trạng thái hiện tại (`2026-12-19`) | Bằng chứng yêu cầu để chuyển `VERIFIED` |
|---|---|---|---|---|
| **G01 / RG0 / RG5** | Remote đồng bộ SHA + GitHub Actions CI xanh 100% | Team 1 (`T1-01`) | `BLOCKED_BILLING` (Actions khóa do billing 2026-12-19) | URL PR + CI Run ID xanh trên `94e750f`+ |
| **G02 / BE-02** | Real OIDC Token Exchange & JWKS xác thực thật trên Staging | Team 1 (`T1-03`) | `BLOCKED_OIDC_501` | Log đăng nhập OIDC thật + test sai chữ ký/replay `401` |
| **G03 / BE-03,04,06** | D1 Staging thật: CAS, Cron `*/5 * * * *`, Revoke giữa job, Idempotency `409` | Team 1 (`T1-04`) | `PARTIAL_VERIFIED` (D1 staging thật + restore drill PASS 2026-12-19) | Log `wrangler tail` + bảng đếm dòng D1 staging |
| **G04 / RG1** | Pháp nhân, Data Controller & Disclaimer chốt trên trang pháp lý | Founder + Team 2 (`Q14`, `Q1`) | `PENDING_FOUNDER` | Bản ký `FOUNDER_DECISION_FASTTRACK.md` |
| **G05 / G07 / BE-08** | Xóa sạch 40 bảng + Diễn tập Cloudflare D1 Time-Travel Restore thật | Team 1 (`T1-05`) | `VERIFIED_STAGING` (Time-Travel restore drill PASS trên D1 thật 2026-12-19) | Bookmark Time Travel + log 0 dòng dư + RTO đo được |
| **G06 / DEC15-01,02** | Bát Cực `0/5`, NUM23, 16 bộ môn chuẩn, cấm tự điền `12:00` | Team 1 (`T1-07`) | `LOCAL_VERIFIED` | Demo `D02`, `D07` chạy PASS trên Staging |
| **G08 / BE-07** | Thẩm định nội dung 14 mục A/B + `user_can_disagree` bởi biên tập viên | Team 2 (`T2-05`) | `LOCAL_VERIFIED_TECH` | Ký duyệt Editorial Reviewer + diff A/B |
| **G09 / AF-26** | Commerce Sandbox 6 API + Demo `D12` | Team 1 (`T1-09`) | `HOLD_UNTIL_SPRINT_2` | *(Được phép hoãn cho L1 Closed Pilot miễn phí; bắt buộc trước khi thu tiền)* |
| **G10 / RG4 / RG9** | Staging Worker + Pages Deployment ID, digest `dist/`, rollback drill | Team 1 + Team 2 (`T1-02`, `T2-01`) | `PARTIAL_VERIFIED` (Worker `f7418438`, Pages `e4a3e60b` 2026-12-19) | Cloudflare Deployment IDs + `artifact_sha256.txt` |
| **G11 / RG8** | Quét Semgrep / Gitleaks / Trivy + Live Probe đóng IDOR `/api/v1/profile` | Team 1 (`T1-06`) | `PARTIAL` (Gitleaks 0 leaks; Semgrep/Trivy + live probe còn lại) | Báo cáo 3 scanner + transcript HTTP staging (`401`/`422`/`403`) |
| **G12 / DEC15-05** | Firefox + iOS Safari + Android Chrome thật + WCAG 2.2 AA + 11 Demos `D01–D11` | Team 2 (`T2-03`, `T2-04`, `T2-08`) | `CHROME_WEBKIT_FIREFOX_LOCAL_PASS` (desktop engines `2026-12-19`, chưa có thiết bị thật) | Ma trận thiết bị thật + Axe/WCAG receipt + trace `D01–D11` |
| **RG10 / RG13** | Phê duyệt mở `HOLD` trên đúng SHA/Digest Staging & Production | Founder | **`HOLD`** | Chữ ký phê duyệt của Founder trên hồ sơ ứng viên cuối |
