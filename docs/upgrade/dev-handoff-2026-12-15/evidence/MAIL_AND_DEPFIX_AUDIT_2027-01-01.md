# Kiểm Định Cô Lập & Đối Chiếu Đa Nhánh (`2027-01-01`) — Nhánh Mail (`bd92047`) & 2 Nhánh Depfix (`05aa123`, `c877c15`)

> **Trạng thái phát hành:** **`HOLD/L0`** (không thay đổi) · **Ứng viên D9 giữ nguyên:** `feat/runtime-trust-core-l1@c3f91339fdaa0097ec14eb38d59a46f50bac614b` (PR #7).
> Không có thay đổi nào lên `main` (`99b402764437f81859fa0cd3a3af860125f7bd52`), không merge PR, không deploy production và giữ nguyên tuyệt đối thư mục cục bộ `~/Dev/lifecode-depfix-20261231` cùng 7 tệp WIP Sprint 2/3 trong `.worktree/runtime`.

---

## 1. Bản Đồ Nhánh & Pull Requests Hiện Hành (`2027-01-01`)

| Nhánh | Commit SHA | Base / Đích | PR trên GitHub | Trạng thái & Quy tắc |
|---|---|---|---|---|
| `main` | `99b402764437f81859fa0cd3a3af860125f7bd52` | Production | — | **`HOLD/L0`** — merge/push lên `main` có thể tự kích hoạt deploy Pages + Worker; 27 cảnh báo Dependabot vẫn đang mở trên nhánh mặc định cho tới khi Founder duyệt merge. |
| `feat/runtime-trust-core-l1` | `c3f91339fdaa0097ec14eb38d59a46f50bac614b` | `main` | [PR #7](https://github.com/tranhatam-collab/Life-Code-OS/pull/7) | **Ứng viên D9 đã khóa** (Migration tới `018`, 27 tệp allowlist Pages). `.worktree/runtime` hiện có 7 tệp WIP chưa commit (`019_commerce_ledger_and_webhooks.sql`, `trac-nghiem-ipip.html`, `jobs.mjs`, `method-registry.mjs`, `style.css`...) — tách riêng khỏi `c3f91339`. |
| `mail/lifecode-sale-email-20261230` | `bd9204795da23f0e2be049459722876b8e9dddcc` | `c3f91339` (+16 commits, 13 files) | **Không mở PR** | Đỉnh có tiền tố `[CF-Pages-Skip]`. **Chưa thuộc SHA D9 Founder chọn.** Giữ nguyên trên remote để đội DEV đối chiếu/cherry-pick có kiểm soát. |
| `deps/dependabot-wrangler-20261231` | `05aa123cdfd6d3031b05b3ebcec52c66f972b70e` | `main` (`99b4027`) | [Draft PR #8](https://github.com/tranhatam-collab/Life-Code-OS/pull/8) (`[HOLD / Draft]`) | Đã push lên remote (tiền tố `[CF-Pages-Skip]`). Nâng `wrangler` `^4.77.0 → ^4.176.0` + `overrides.ws: ^8.23.4`. **KHÔNG merge tự động** vì `main` tự deploy. |
| `deps/ws-override-c3f91339-20261231` | `c877c15864431673ffe1b6c6645c44386bfa3754` | `feat/runtime-trust-core-l1` (`c3f91339`) | [Draft PR #9](https://github.com/tranhatam-collab/Life-Code-OS/pull/9) (`[HOLD / Draft]`) | Đã push lên remote (tiền tố `[CF-Pages-Skip]`). Bổ sung `overrides.ws: ^8.23.4` lên D9 `c3f91339`. Chỉ merge khi Founder chốt cập nhật SHA D9. |

---

## 2. Kết Quả Kiểm Định Cô Lập Trên Bản Trích `git archive` (Node `v22.22.3`, Không Chạm Worktree)

| Ứng viên | Lệnh kiểm định | Kết quả thực tế | Gitleaks & Ghi chú |
|---|---|---|---|
| **`bd92047`** (`mail/lifecode-sale-email-20261230`) | `node --test workers/life-code-api/tests/sale-mail.test.mjs workers/life-code-api/tests/sale-mail-e2e.test.mjs` + `npm run test:all` + `tomllib` kiểm `wrangler.toml` | **24/24** test mail PASS; **239/239** `test:all` PASS (`0` fail, `0` skip, exit `0`); `27` tệp allowlist Pages; `wrangler.toml` TOML hợp lệ (`send_email: 1`, `compatibility_flags: ["enhanced_error_serialization"]`). | `0 leaks found` trên 16 commits (`c3f91339..bd92047`). |
| **`c877c15`** (`deps/ws-override-c3f91339-20261231`) | `npm ci --ignore-scripts` + `npm ls wrangler ws` + `npm audit --json` + `npm run test:all` | `wrangler@4.176.0 → miniflare@5.20261216.0 → ws@8.23.4`; **`npm audit`: 0 lỗ hổng (`total: 0`)**; **215/215** `test:all` PASS (`0` fail, `0` skip, exit `0`); `27` tệp allowlist Pages. | `0 leaks found` (`c3f91339..c877c15`). |
| **`05aa123`** (`deps/dependabot-wrangler-20261231`) | `npm ci --ignore-scripts` + `npm ls wrangler ws` + `npm audit --json` + `engine:test` + `report:test` + `build:pages` | `wrangler@4.176.0 → miniflare@5.20261216.0 → ws@8.23.4`; **`npm audit`: 0 lỗ hổng (`total: 0`)**; `engine:test`, `report:test`, `build:pages` đều PASS (exit `0`). | `0 leaks found` (`99b4027..05aa123`). |

---

## 3. Lưu Ý Kỹ Thuật Bắt Buộc Cho Đội DEV Khi Tích Hợp Nhánh Mail (`bd92047`) Sau Này

1. **Không xung đột Migration:** `c3f91339` kết thúc ở `018_signed_report_exports.sql`, nhánh WIP Sprint 2 đang ở `019_commerce_ledger_and_webhooks.sql`, còn nhánh mail chủ động đặt ở `025_sale_mail_outbox.sql`.
2. **Cờ toàn cục `compatibility_flags = ["enhanced_error_serialization"]` (`8afba31`):** Tác động lên toàn bộ Worker API (không chỉ `src/mail/*`). Trước khi chấp nhận nhánh mail vào ứng viên staging, Team 1 bắt buộc chạy full regression toàn bộ Worker API trên Cloudflare staging thật với cờ này.
3. **Fail-closed & các đầu nối còn chờ:**
   - Gửi mail tự tắt nếu thiếu `SALE_MAIL_ENABLED` hoặc thiếu bất kỳ trường nào trong seller block (`docs/mail/BAN_GIAO_EMAIL_MO_BAN_2026-12-30.md`).
   - Sự kiện `data_deletion_completed` **chưa** được nối vào luồng quét xóa dữ liệu (`scheduled()` deletion sweep).
   - Các ghi chú thanh toán PayPal vẫn là chuẩn bị có điều kiện, chưa kích hoạt.
4. **Cảnh báo GitHub Actions & Dependabot:** Trên GitHub hiện còn đúng **27 cảnh báo Dependabot** đang mở trên nhánh mặc định `main` (`esbuild`, `sharp`, `undici`, `ws`). Hai Draft PR #8 (`05aa123`) và #9 (`c877c15`) đã sẵn sàng về mặt kỹ thuật (`npm audit = 0`), chờ quyết định SHA & thời điểm merge của Founder (đồng thời lưu ý khóa billing GitHub Actions hiện vẫn tách biệt).

Xem biên nhận máy đọc tại [mail-and-depfix-audit-2027-01-01.json](mail-and-depfix-audit-2027-01-01.json).
