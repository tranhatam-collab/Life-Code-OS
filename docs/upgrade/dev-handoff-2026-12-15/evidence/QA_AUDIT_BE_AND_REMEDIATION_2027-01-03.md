# Biên Nhận QA Audit Backend, Khắc Phục 10/10 Lỗ Hổng & Gói Chuẩn Bị Release (`2027-01-03`)

> **Trạng thái phát hành: `HOLD / L0` (Giữ nguyên bảo vệ `main` & Production).**
> Toàn bộ lỗi kỹ thuật Backend phát hiện trong đợt QA Audit độc lập (`QA-BE-01`..`QA-BE-04`, `QA-BE-06`..`QA-BE-10`) đã được vá triệt để, có kiểm thử hồi quy tự động, vượt qua E2E 3 trình duyệt (`Chrome`, `WebKit`, `Firefox`) và đạt sạch `0` cảnh báo trên cả `Trivy`, `Semgrep`, `Gitleaks`. Hai hạng mục vận hành/triển khai còn lại thuộc cổng Founder (`QA-BE-05` triển khai bản đã vá lên Staging/Production và đặt secret riêng `REPORT_EXPORT_SIGNING_SECRET` trong `QA-BE-10`) được khóa trong checklist Go-Live bên dưới.

---

## 1. Bản Đồ Nhánh, Commit SHA & Pull Request Đã Xác Minh

| Vai trò | Nhánh / Worktree | Commit SHA | Pull Request | Trạng thái |
|---|---|---|---|---|
| **Production (`main`)** | `origin/main` | `99b402764437f81859fa0cd3a3af860125f7bd52` | — | **Đóng băng (`HOLD/L0`)** — chưa merge/deploy |
| **Ứng viên D9 RC (gốc)** | `.worktree/runtime` (`feat/runtime-trust-core-l1`) | `c3f91339fdaa0097ec14eb38d59a46f50bac614b` | [PR #7](https://github.com/tranhatam-collab/Life-Code-OS/pull/7) | Giữ nguyên sạch 100% |
| **Bản vá Release-Prep (D9 + QA-BE)** | `.worktree/release-prep` (`fix/qa-be-release-prep-20270103`) | `60d02b0ef771b9c0ac8ec32c0e4eea579f96c0b3` | [Draft PR #10](https://github.com/tranhatam-collab/Life-Code-OS/pull/10) (`→ feat/runtime-trust-core-l1`) | **PASS 100% · Trivy/Semgrep/Gitleaks = 0** |
| **Sprint 2–3 Portfolio (cô lập cục bộ)** | `.worktree/sprint2` (`feat/sprint2-3-portfolio`) | `28229cb2590ff1abb48f38dbb3db479cf498db6a` | Local-only (chưa mở PR) | **PASS 100% · gồm cả `QA-BE-06` D1 concurrency** |
| **Depfix Dependabot (tham chiếu)** | `deps/dependabot-wrangler-20261231` / `deps/ws-override-c3f91339-20261231` | `05aa123` / `c877c15` | [Draft PR #8](https://github.com/tranhatam-collab/Life-Code-OS/pull/8) · [Draft PR #9](https://github.com/tranhatam-collab/Life-Code-OS/pull/9) | Giữ nguyên `~/Dev/lifecode-depfix-20261231` |

---

## 2. Bảng Đối Chiếu Khắc Phục 10/10 Phát Hiện QA Audit Backend (`QA-BE-01`..`QA-BE-10`)

| Mã | Mức độ | Phát hiện QA gốc | Khắc phục đã triển khai | Phạm vi đóng |
|---|---|---|---|---|
| **QA-BE-01** | **HIGH** | `restoreFromBackupSnapshot` bỏ qua kiểm tra `deletion_purge_receipts` khi thiếu `job_id`, cho phép đổi `head_version_id` tùy ý trên subject đang hoạt động. | Kiểm tra vô điều kiện `deletion_purge_receipts` trên toàn bộ `deletion_jobs` của `subjectId`, kiểm tra job đã `completed`, bắt buộc `subjects.status === 'deleted'`, xác thực `head_version_id` tồn tại trong `profile_versions`, hủy nguyên tử job đang chờ trong `db.batch()`. | `60d02b0` (PR #10) & `28229cb` (Sprint 2–3) |
| **QA-BE-02** | **HIGH** | Thu hồi `purpose: "analysis"` tại `POST /subjects/{id}/consents` không thu hồi các bí danh khác trong `ANALYSIS_CONSENT_PURPOSES` (`l1`, `life_code_level_1_full`...). | Khi `granted: false` thuộc `ANALYSIS_CONSENT_PURPOSES`, nguyên tử đặt `revoked_at` cho **toàn bộ** nhóm bí danh `ANALYSIS_CONSENT_PURPOSES` của subject. | `60d02b0` (PR #10) & `28229cb` (Sprint 2–3) |
| **QA-BE-03** | **HIGH** | `POST /api/v2/mcp/call` bỏ qua kiểm tra quyền & consent nếu thiếu `args.subject_id` và luôn bỏ qua trên `lifecode.compare_subjects`. | Fail-closed trên mọi công cụ MCP yêu cầu consent: bắt buộc `subject_id` hợp lệ (`get_blueprint`/`get_cycle_vector`), bắt buộc cả `subject_a.subject_id` và `subject_b.subject_id` có quyền + consent còn hiệu lực cho `lifecode.compare_subjects`, truyền `iaiAccountId` của chủ subject. | `60d02b0` (PR #10) & `28229cb` (Sprint 2–3) |
| **QA-BE-04** | **HIGH** | Regex `code` OIDC chặn mã thực của Google (`4/0A...` chứa `/`) và Entra ID/Auth0 (`>256` ký tự); thiếu `aud` mảng + `azp`, `nbf`, timeout fetch và giới hạn cache JWKS. | Mở regex an toàn `[a-zA-Z0-9._:~+/=%-]{8,2048}`; hỗ trợ `aud` mảng + `azp` theo RFC 7519 và kiểm tra `nbf`; gắn `AbortSignal.timeout(8000)` cho JWKS & token exchange; giới hạn `oidcJwksCache` tối đa 32 issuer. | `60d02b0` (PR #10) & `28229cb` (Sprint 2–3) |
| **QA-BE-05** | **HIGH** | Live Production (`life-code-api.tranhatam.workers.dev`) vẫn chạy bản `main` cũ (`/api/v1/profile/*` & `/api/v2/health` trả `404`), trong khi Staging (`life-code-api-staging.tranhatam.workers.dev`) đã khóa cứng (`401`/`422`/`200`). | Khóa thành cổng triển khai bắt buộc trong Checklist Go-Live (mục 4 bên dưới): triển khai bản đã vá `60d02b0` lên Staging, kiểm định lại, và chỉ promote Production sau phê duyệt SHA của Founder (`RG10/RG13`). | **Cổng Deploy Founder (`HOLD/L0`)** |
| **QA-BE-06** | **MEDIUM** | Commerce Sandbox (`sandbox-commerce.mjs`) trên Sprint 2–3 cần bảo vệ race đồng thời D1 (`UNIQUE` webhook trùng, 2 webhook khác `event_id` cùng đua capture/refund) và chặn subject đã xóa trên checkout/refund. | Bắt `SQLITE_CONSTRAINT_UNIQUE` để trả `200 idempotent_replay: true`; dùng chủ quyền duy nhất `commerce_entitlements` (`grant_provider_event_id`/`revoke_provider_event_id`) + `WHERE EXISTS` trong `db.batch()` cho mọi ghi sổ cái; yêu cầu `AND status IN ('captured', 'refund_requested')` khi hoàn tiền; chặn `409` khi subject ở trạng thái `deleted` trên checkout/refund-requests; thêm bộ test `Promise.all` đua đồng thời. | `28229cb` (Sprint 2–3) |
| **QA-BE-07** | **MEDIUM** | 6 endpoint nặng VSOP87 (`/synthesis/full`, `/timeline/0-99`, `/synastry/compare`, `/universe/blueprint/:id`, `/universe/cycle-vector/:id`, `/mcp/call`) thiếu rate limit và `rejectUnknownKeys`. | Gắn giới hạn `20 req / 60s` theo user và `rejectUnknownKeys` nghiêm ngặt cho cả 6 endpoint (vẫn giữ tương thích camelCase/snake_case cho client). | `60d02b0` (PR #10) & `28229cb` (Sprint 2–3) |
| **QA-BE-08** | **MEDIUM** | `GET /api/v2/universe/blueprint/:id` tra `iai_federated_identities` theo `callerUserId` thay vì chủ sở hữu hồ sơ (`acc.subject.owner_user_id`). | Đổi sang tra cứu theo `acc.subject.owner_user_id` cho cả REST blueprint và MCP blueprint dispatch. | `60d02b0` (PR #10) & `28229cb` (Sprint 2–3) |
| **QA-BE-09** | **MEDIUM** | `verifySubjectInventoryEmpty` thiếu 6 bảng con (`subject_questionnaire_responses`, `report_exports`, `report_reviews`, `analysis_jobs_outbox`, `claim_graph_entries`, `analysis_job_locks`); `advanceDeletionJob` thiếu claim nguyên tử giữa các lượt cron chồng nhau. | Bổ sung đủ 6 bảng con vào `verifySubjectInventoryEmpty` & tổng tồn dư `d1_primary`/`outbox`; thêm claim nguyên tử `UPDATE deletion_job_stores SET status = 'running'` (tự khôi phục khóa treo sau 5 phút) + `INSERT ... WHERE NOT EXISTS` cho `deletion_purge_receipts`. | `60d02b0` (PR #10) & `28229cb` (Sprint 2–3) |
| **QA-BE-10** | **LOW** | D9 còn 4 dev CVE `ws@8.23.1`; 3 chuỗi test giả tạo cảnh báo Gitleaks; `export-tokens.mjs` fallback sang `OPS_TOKEN` nếu chưa đặt `REPORT_EXPORT_SIGNING_SECRET`. | Đưa `ws@^8.23.4` vào `60d02b0` (`0` CVE Trivy); tạo `.gitleaks.toml` phạm vi hẹp đúng 3 chuỗi fixture trong 2 file test (`0` leaks); tách secret `REPORT_EXPORT_SIGNING_SECRET` thành bước bắt buộc trước Staging/Prod deploy. | Code đóng tại `60d02b0` & `28229cb`; secret riêng trong Checklist Deploy |

---

## 3. Ma Trận Kiểm Chứng Thực Tế (`2027-01-03`)

| Hạng mục kiểm định | `.worktree/release-prep` (`60d02b0`, PR #10) | `.worktree/sprint2` (`28229cb`, Sprint 2–3) |
|---|---|---|
| `npm run test:all` (Node v22.22.3 + Strict D1) | **221/221 PASS** (`0` fail, `0` skip) | **233/233 PASS** (`0` fail, `0` skip) |
| Engine + Report + `build:pages` allowlist | PASS · **27 tệp** allowlist | PASS · **28 tệp** allowlist (kèm `trac-nghiem-ipip.html`) |
| Migration Rehearsal & L1 Route Diff | **40/40 bảng D1** · **25/25 L1 routes** | **46/46 bảng D1** · **25/25 L1 routes** |
| `npm run e2e:browser` (Chrome + WebKit + Firefox) | **3/3 trình duyệt PASS** · `55` API v2 calls · `0` lỗi · `0px` tràn ngang | **3/3 trình duyệt PASS** · `59` API v2 calls · `0` lỗi · `0px` tràn ngang · `ipipPartialHonestOk: true` |
| **Trivy** (`--scanners vuln,secret,misconfig --include-dev-deps`) | **0 vuln · 0 secret · 0 misconfig** (cả 2 lockfile) | **0 vuln · 0 secret · 0 misconfig** (cả 2 lockfile) |
| **Semgrep** (`p/javascript`, `p/security-audit`) | **0 findings** | **0 findings** |
| **Gitleaks** (`--no-git --config .gitleaks.toml`) | **0 leaks** (`3.45 MB` quét) | **0 leaks** (`3.66 MB` quét) |

---

## 4. Checklist Mở Khóa Release (`HOLD/L0` → `GO`) Dành Cho Founder

Không có lệnh tự động merge vào `main` hay deploy production nào được phép chạy trước khi Founder xác nhận đủ 6 bước theo thứ tự:

1. **Duyệt & gộp bản vá QA vào nhánh RC (`feat/runtime-trust-core-l1`):**
   - Xem xét và gộp [Draft PR #10](https://github.com/tranhatam-collab/Life-Code-OS/pull/10) (`fix/qa-be-release-prep-20270103` @ `60d02b0`) vào `feat/runtime-trust-core-l1`.
   - *(Lưu ý: PR #10 đã bao gồm bản vá `ws@^8.23.4`, nên sẽ thay thế Draft PR #9 sau khi gộp; Draft PR #8 xử lý Dependabot cho `main` nếu cần đóng sớm trước khi promote `PR #7`.)*
2. **Đóng 3 quyết định nền (`G01`, `Q14`, `Q15`):**
   - **`G01`:** Giải tỏa hạn mức GitHub Actions để CI chạy xanh trực tiếp trên PR.
   - **`Q15`:** Chọn nhà cung cấp OIDC thật (Google / Auth0 / Entra ID) và nạp `OIDC_ISSUER`, `OIDC_AUTH_URL`, `OIDC_TOKEN_URL`, `OIDC_JWKS_URL`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `IDP_MODE=oidc`.
   - **`Q14`:** Xác nhận pháp nhân & điều khoản/quyền riêng tư công bố trước khi mở công khai.
3. **Đặt secret riêng cho Export Token (`QA-BE-10`):**
   - Chạy `wrangler secret put REPORT_EXPORT_SIGNING_SECRET --env staging` (và sau đó cho production) bằng khóa ngẫu nhiên tối thiểu 32 byte, tách biệt hoàn toàn với `OPS_TOKEN`.
4. **Triển khai & xác minh Staging (`DEC15-06` + `QA-BE-05`):**
   - Deploy nhánh đã gộp lên `life-code-api-staging.tranhatam.workers.dev` (áp dụng migration `001`–`018` trên D1 staging).
   - Chạy xác minh real OIDC login (`code` thật), signed export token, restore-from-backup refusal sau purge, và MCP fail-closed.
5. **Diễn tập khôi phục nhà cung cấp & kiểm thử thiết bị thật (`T1-05` / `T2-03`):**
   - Xác nhận Cloudflare D1 Time Travel restore rehearsal và kiểm thử hiển thị trên iOS Safari / Android Chrome vật lý.
6. **Phê duyệt chính thức bằng SHA (`RG10` / `RG13`):**
   - Founder nêu đích danh commit SHA sau khi gộp PR #10 → chuyển PR #7 sang Ready & merge vào `main` (kích hoạt deploy Production cho `life-code-api.tranhatam.workers.dev` và `lifecode.iai.one`), sau đó xác nhận `GET /api/v2/health` trả `200` và `/api/v1/profile/*` trả `401` trên Production để đóng hoàn toàn `QA-BE-05`.
