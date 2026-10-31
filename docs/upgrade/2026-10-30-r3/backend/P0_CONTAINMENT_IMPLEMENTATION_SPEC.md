# Đặc tả Kỹ thuật Thực thi Chặng 1 — P0 Containment & Cứng hóa Trust Core (`AF-02` → `AF-06`)

**Phạm vi áp dụng:** Tài liệu kỹ thuật bắt buộc cho nhánh code Chặng 1 (tạo mới từ `main` sạch `99b402764437f81859fa0cd3a3af860125f7bd52`, đặt tên đề xuất `fix/p0-trust-core-containment`).  
**Ràng buộc nhánh:** Tuyệt đối **không** tạo nhánh code từ `codex/complete-upgrade-plan-2026-10-20` khi chưa tách riêng kho nén kế hoạch `133,78 MiB`, nhằm ngăn việc đẩy tài liệu nội bộ lên nhánh sản xuất (`LC-AUD-04`, `LC-AUD-14`).

---

## 1. Xử lý Dứt điểm Lỗi Xác thực Phiên, CORS & Lộ Thông tin (`AF-02` — Đóng `LC-AUD-01`, `LC-AUD-12`, `NEW-AUD-01`)

### 1.1. Tệp mục tiêu: `workers/life-code-api/src/index.js` & Migration `008`

1. **Định dạng token có tiền tố phiên bản (`lc_s2_<64-hex>`):**
   - Khi cấp phiên mới sau xác thực hợp lệ, sinh 32 byte ngẫu nhiên từ `crypto.getRandomValues(new Uint8Array(32))`, mã hóa thành `lc_s2_<64-hex>`.
   - Chỉ lưu `SHA-256(rawToken)` dạng 64 ký tự hex vào cột `session_token` (hoặc cột mới `token_sha256` kèm chỉ mục duy nhất).
2. **Xóa bỏ hoàn toàn nhánh fallback plaintext trong `lookupSessionByBearer(db, token)`:**
   - Kiểm tra định dạng đầu vào trước khi truy vấn DB: nếu `token` không khớp mẫu `^lc_s2_[a-f0-9]{64}$` (bao gồm trường hợp kẻ tấn công gửi thẳng chuỗi SHA-256 64 hex không có tiền tố `lc_s2_`), lập tức trả `null` (**không truy vấn DB, không `UPDATE`**).
   - Truy vấn duy nhất theo `session_token = SHA256(token)`.
   - Kiểm tra nghiêm ngặt trước mọi thao tác ghi `last_seen_at`:
     - `if (session.revoked_at !== null) return null;`
     - `const expMs = typeof session.expires_at === 'string' ? Date.parse(session.expires_at) : NaN;`
     - `if (!Number.isFinite(expMs) || expMs <= Date.now()) return null;`
   - Nếu truy vấn D1 gặp lỗi kết nối/timeout, ném lỗi phân loại `DB_UNAVAILABLE` để trả `503` — không bắt lỗi rỗng rồi cho qua.
3. **Cutover phiên cũ (`008_revoke_unverified_legacy_sessions.sql`):**
   - Theo `LOCK-02` (`AD-01`), đánh dấu `revoked_at = CURRENT_TIMESTAMP` cho mọi dòng `user_sessions` cũ không có nguồn gốc xác thực tin cậy để đóng vĩnh viễn đường pass-the-hash.
4. **Xóa `token_tail` khỏi `sessionView(row, currentSessionId)` (`NEW-AUD-01`):**
   - Loại bỏ trường `token_tail` khỏi phản hồi của `GET /api/v1/me` và `GET /api/v1/sessions`. Giao diện quản lý phiên chỉ hiển thị `id`, `device_label`, `created_at`, `last_seen_at`, `expires_at`, `is_current`.
5. **Khóa chặt `corsHeaders(request)` (`NEW-AUD-01`):**
   - Không bao giờ trả `Access-Control-Allow-Origin: *` trên các endpoint có thể mang thông tin cá nhân hoặc trạng thái phiên.
   - Luôn luôn trả `Vary: Origin`. Nếu `Origin` khớp danh sách cho phép (`ALLOWED_ORIGIN_PATTERNS`), trả `Access-Control-Allow-Origin: <origin>`; nếu có `Origin` không thuộc danh sách cho phép trên request thay đổi trạng thái (`POST`/`PUT`/`PATCH`/`DELETE`), từ chối với `403 ORIGIN_DENIED`.

---

## 2. Chặn Ghi PII Ẩn danh & Bảo toàn Dữ kiện Hồ sơ (`AF-03` — Đóng `LC-AUD-02`, `LC-AUD-13`, `NEW-AUD-01`)

1. **Cấm âm thầm rơi về tạo tài khoản mới khi gửi `Authorization` lỗi (`NEW-AUD-01`):**
   - Viết hàm middleware chung `authenticateRequest(request, db)`: nếu header `Authorization` xuất hiện (dù rỗng, sai scheme, hết hạn hay đã thu hồi) mà không giải mã được phiên hợp lệ, **bắt buộc trả `401 Unauthorized` ngay lập tức trên TẤT CẢ các route**, không bao giờ rơi xuống nhánh khách/tạo `userId` mới.
2. **Đóng đường ghi DB không xác thực trên `/api/v1/session/start` và `/api/v1/life-code-data` (`LC-AUD-02`):**
   - Tắt việc tự ý tạo dòng `user_profiles` lâu dài chỉ từ `{ name }`. Luồng tạo phiên lâu dài phải đi qua xác thực danh tính (`GET /auth/login` → `GET /auth/callback`) và có bản ghi đồng ý mục đích (`POST /subjects/{subjectId}/consents`) trước khi lưu dữ kiện sinh.
   - Chế độ thử nghiệm không đăng nhập (nếu bật cho trang giới thiệu) phải chạy hoàn toàn không trạng thái (stateless, `0` lệnh `INSERT`/`UPDATE` vào `user_profiles` hay `life_code_results`) và chỉ nhận dữ liệu mẫu được gắn cờ `synthetic: true`.
3. **Tách tạo phiên khỏi cập nhật hồ sơ & phân biệt `undefined` với `null` (`LC-AUD-13`):**
   - Xóa câu lệnh `INSERT OR REPLACE INTO user_profiles` bên trong `/api/v1/session/start` và `/api/v1/life-code-data`.
   - Mọi chỉnh sửa dữ kiện cá nhân đi qua phiên bản hồ sơ bất biến (`POST /subjects/{subjectId}/profile-versions` với `If-Match` / `base_version_id`); trên route tương thích tạm thời `/api/v1/profile/update`, trường không gửi (`undefined`) phải giữ nguyên giá trị hiện có, khác biệt rõ với trường gửi `null` có chủ đích xóa.

---

## 3. Cách ly Engine Legacy `LCI` / `Timeline` (`AF-04` — Đóng `LC-AUD-03`)

1. Mặc định vô hiệu hóa các endpoint tính toán legacy `/api/v1/lci`, `/api/v1/timeline` và nhánh chấm điểm `layers` do client tự truyền trên `/api/v1/life-code-data`, trả mã lỗi chuẩn `410 Gone` hoặc `422 LEGACY_METHOD_DISABLED` theo cấu hình môi trường (`ENABLE_EXPERIMENTAL_LEGACY !== "true"` — trên production bắt buộc `false`).
2. Không sử dụng `engine/core/timeline.js` (`Math.sin`) hay `engine/core/lci.js` trong bất kỳ báo cáo Level 1–9 mới nào.

---

## 4. Chuyển `prepare-pages.sh` sang Allowlist Tường minh (`AF-05` — Đóng `LC-AUD-05`)

Thay toàn bộ lệnh `rsync --exclude` trong `scripts/prepare-pages.sh` bằng danh sách tệp công khai được kiểm duyệt (allowlist manifest):

- **Được phép sao chép vào `dist/`:** `_headers`, `robots.txt`, `sitemap.xml`, `style.css`, `site.js`, `app.js`, và các trang HTML công khai đã duyệt nội dung (`index.html`, `gioi-thieu.html`, `he-thong-life-code.html`, `9-levels-life-code.html`, `life-code-index.html`, `timeline-cuoc-doi.html`, `bao-cao-life-code.html`, `du-an-life-code.html`, `bat-dau.html`, `dashboard.html`, `account.html`, `cau-hoi-thuong-gap.html`, `lien-he.html`, `chinh-sach-bao-mat.html`, `dieu-khoan-su-dung.html`, `ban-quyen-so-huu-tri-tue.html`).
- **Bị loại trừ tuyệt đối khỏi `dist/`:** `engine-lab.html`, `monitor.html`, `api/`, `engine/`, `tools/`, `docs/`, `workers/`, `scripts/`, `site-templates/`, `.env*`, `.*`, mọi symlink và mọi tệp `.zip`/`.sql`/`.json` nội bộ.
- **Bước kiểm tra bắt buộc sau khi dựng `dist/`:** Script tự động đối chiếu tập tệp trong `dist/` khớp 1–1 với mảng allowlist; phát hiện bất kỳ tệp lạ, dotfile hoặc symlink nào thì trả mã thoát `1` làm dừng CI ngay lập tức.

---

## 5. Khóa Cổng Triển khai GitHub Actions (`AF-06` — Đóng `LC-AUD-04`)

1. Tách thành 2 job riêng trong `.github/workflows/deploy-pages.yml` và `deploy-worker.yml`:
   - **Job 1 (`validate-and-build`, không có `CF_API_TOKEN`):** chạy kiểm tra allowlist `dist/`, kiểm thử bảo mật âm tính (`D03`, `D04`), kiểm tra không rò rỉ secret/tài liệu nội bộ, xuất `artifact_sha256`.
   - **Job 2 (`deploy`, gắn GitHub Environment có phê duyệt):** chỉ chạy khi `github.ref == 'refs/heads/main'`, kiểm tra `needs.validate-and-build.result == 'success'`, xóa cờ `--commit-dirty=true`, và ghi nhận deployment receipt khớp đúng `github.sha`.

---

## 6. Bộ Kiểm thử Nghiệm thu Bắt buộc Trước Khi Đóng Chặng 1

| Mã test | Kịch bản kiểm thử | Kết quả bắt buộc |
|---|---|---|
| **P0-T01** | Gửi raw token `lc_s2_...` hợp lệ tới `GET /api/v1/me` | `200 OK`, phản hồi **không** có trường `token_tail` |
| **P0-T02** | Gửi trực tiếp chuỗi SHA-256 digest 64 hex đang lưu trong D1 làm `Bearer` | `401 Unauthorized`, dòng `user_sessions` trong D1 **không bị sửa đổi** |
| **P0-T03** | Phiên có `expires_at = null`, `""`, `"invalid"` hoặc đã quá hạn / `revoked_at != null` | `401 Unauthorized`, không cập nhật `last_seen_at` |
| **P0-T04** | Gửi `POST /api/v1/session/start` kèm `Authorization: Bearer <expired_or_invalid>` (không gửi `user_id`) | `401 Unauthorized`, `0` dòng mới trong `user_profiles` và `user_sessions` |
| **P0-T05** | Gửi `POST /api/v1/life-code-data` không có phiên nhưng có `{ name: "Test" }` | `401` hoặc `410/422 LEGACY_METHOD_DISABLED`, `0` dòng ghi vào D1 |
| **P0-T06** | Gọi `GET /api/v1/me` không có header `Origin` và có `Origin: https://evil.example` | Không bao giờ có `Access-Control-Allow-Origin: *`; luôn có `Vary: Origin` |
| **P0-T07** | Tạo tệp giả `.env.production`, `tools/leak.txt`, `engine-lab.html` rồi chạy `npm run build:pages` | `dist/` tuyệt đối không chứa `.env*`, `tools/`, `api/`, `engine/`, `engine-lab.html`, `monitor.html` |
