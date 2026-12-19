# Hợp Đồng API & DTO Nhanh Giữa Team 1 ↔ Team 2 (`API_AND_DTO_CONTRACT_QUICKREF`)

> Tài liệu tham chiếu chuẩn để **Team 2** tích hợp Frontend mà không phải đọc toàn bộ mã nguồn Worker, và **Team 1** kiểm soát tương thích ngược khi nâng cấp backend. Mọi thay đổi phá vỡ schema phải gửi diff trước cho đội đối ứng.

---

## 1. Quy Ước HTTP, Headers & Bảo Mật Bắt Buộc

| Thành phần | Quy ước hiện hành trên `feat/runtime-trust-core-l1@94e750f` |
|---|---|
| **Base URLs** | Local: `http://127.0.0.1:8788` · Staging: `https://life-code-api-staging.<subdomain>.workers.dev` · Production (`HOLD`): `https://life-code-api.tranhatam.workers.dev` |
| **Authentication** | `Authorization: Bearer lc_s2_<64-hex>` (máy chủ chỉ lưu SHA-256 digest trong D1; gửi digest làm bearer sẽ bị trả `401`). |
| **Content-Type** | Mọi request ghi (`POST`/`PUT`/`PATCH`) bắt buộc `Content-Type: application/json`, thân JSON không vượt giới hạn kích thước. |
| **Strict Keys** | Backend áp dụng `rejectUnknownKeys(...)` trên toàn bộ endpoint `/api/v2/*` — gửi thừa trường ngoài hợp đồng sẽ nhận **`400 Bad Request`** (ví dụ: `POST /api/v2/reports` chỉ nhận `analysis_run_id` và `subject_id`, không gửi `level`). |
| **Idempotency** | `POST /api/v2/analysis-runs` nhận header `Idempotency-Key` (`1..128` ký tự `[A-Za-z0-9._:-]`). Trùng key + giống payload -> replay `202`; trùng key + **khác payload** -> **`409 Conflict`**. |
| **Optimistic Locking (CAS)** | `POST /api/v2/subjects/{id}/profile-versions` trả header `ETag: "sub-<subjectId>-<versionId>"`. Khi tạo phiên bản thứ 2 trở đi, bắt buộc gửi `If-Match: <ETag>` và/hoặc `base_version_id`; thiếu -> `428`, sai ETag -> `412`, xung đột đồng thời -> `409`. |
| **RFC 9218 `Priority`** | Chấp nhận header chuẩn `Priority` của Safari/WebKit/Firefox/HTTP3 (đã vá ở `a5fb15f`). Vẫn chặn `HTTP2-Settings` (`400`) và toàn bộ header giả mạo (`X-CSRF-Token`, `X-Forwarded-Host`, `Host` spoof...). |
| **Response Security Headers** | Mọi phản hồi từ `http-headers.mjs` mang sẵn `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, `Vary: Origin`. **Không còn bất kỳ header giả `x-*-gate` nào.** |

### Bảng Mã Lỗi Chuẩn (RFC 7807 `application/problem+json`)

| HTTP Status | Ý nghĩa | Cách UI (`Team 2`) phải xử lý |
|---|---|---|
| `400` | Trường thiếu, sai định dạng ngày `YYYY-MM-DD`, sai giờ `HH:MM`, hoặc có trường lạ ngoài schema | Hiển thị đúng `detail` ngay cạnh trường lỗi, không xóa dữ liệu người dùng đã nhập. |
| `401` | Chưa đăng nhập, token hết hạn hoặc bị thu hồi | Dọn `lc_session_token` cục bộ, mời người dùng đăng nhập lại. |
| `403` | Thiếu đồng thuận (`purpose: analysis`), đã rút quyền, hoặc truy cập chủ thể người khác | Hiển thị trạng thái yêu cầu cấp lại đồng thuận; ẩn toàn bộ dữ liệu riêng tư. |
| `404` | Chủ thể/báo cáo không tồn tại hoặc đã bị đánh dấu xóa (`deleted`) | Xóa ID cũ trong `localStorage`, điều hướng về trạng thái khởi tạo mới. |
| `409` / `412` / `428` | Xung đột phiên bản hồ sơ CAS, sai `If-Match`, hoặc trùng `Idempotency-Key` khác payload | Mở luồng tải phiên bản mới nhất (`GET /subjects/{id}`) rồi lưu lại (`T2-06`). |
| `422` | Gọi công thức cũ bị cô lập (`LEGACY_METHOD_DISABLED`) | Không dùng endpoint legacy; chuyển sang `/api/v2/analysis-runs` hoặc `/api/v2/timeline/0-99`. |
| `429` | Vượt ngưỡng Rate Limit (kèm `Retry-After`) | Tạm khóa nút bấm đúng số giây `Retry-After` và thông báo lịch sự. |
| `501` / `503` | Adapter OIDC chưa đấu nối (`T1-03`) hoặc dịch vụ thương mại đang `WAITING_PROVIDER` (`T1-09`) | Hiển thị thông báo trung thực tính năng đang mở dần theo giai đoạn, không báo thành công giả. |

---

## 2. Hợp Đồng Luồng Chính 25 API Level 1 (`/api/v2/*`)

Luồng chuẩn mà `lc-v2.js` và `bao-cao-life-code.html` đang chạy end-to-end:

| Bước | Method & Path | Payload / Headers cốt lõi | Response cốt lõi |
|---|---|---|---|
| **0. Khởi phiên** | `POST /api/v1/session/start` *(tạm tới khi `T1-03` mở OIDC `/api/v2/auth/login` + `/callback`)* | `{ "name": "AN BINH" }` | `200 { user_id, session_id, session_token: "lc_s2_..." }` |
| **1. Tạo chủ thể** | `POST /api/v2/subjects` | `{}` | `201 { id, tenant_id, owner_user_id, head_version_id: null }` |
| **2. Ghi đồng thuận** | `POST /api/v2/subjects/{id}/consents` | `{ "purpose": "analysis", "granted": true, "evidence_ref": "web-l1-intake-2026-12-19" }` | `201 { id, purpose, granted: true, granted_at }` |
| **3. Lưu phiên bản hồ sơ** | `POST /api/v2/subjects/{id}/profile-versions` | Headers: `If-Match` (từ v2+) · Body: `{ full_name, birth_date, birth_time?, timezone, gender, base_version_id?, metadata?: { phone, goals } }` | `201 { id, version_num, full_name, birth_date, birth_time }` + Header `ETag` |
| **4. Xếp hàng tính toán** | `POST /api/v2/analysis-runs` | Header: `Idempotency-Key` · Body: `{ subject_id, profile_version_id, options?: { y_policy, life_path_variant, goal_1 } }` | `202 { id, status: "queued" }` *(hoặc `201 completed` trong test harness có `TEST_DRAIN=1`)* |
| **5. Theo dõi tiến độ** | `GET /api/v2/analysis-runs/{runId}` | Bearer token | `200 { id, status: "queued" \| "running" \| "completed" \| "failed" \| "cancelled" }` |
| **6. Lấy kết quả & dấu vết** | `GET /api/v2/analysis-runs/{runId}/results` | Bearer token | `200 { run_id, results: { provenance_hash, methods, claim_graph, report_markdown } }` |
| **7. Biên dịch báo cáo 14 mục** | `POST /api/v2/reports` | `{ "analysis_run_id": "<runId>" }` *(chỉ 2 key hợp lệ: `analysis_run_id`, `subject_id`)* | `201 { id, subject_id, analysis_run_id, level: 1, status: "draft" }` |
| **8. Đọc báo cáo** | `GET /api/v2/reports/{reportId}` *(hỗ trợ `?format=json\|markdown\|html`)* | Bearer token | `200 { id, content_markdown, provenance: { provenance_hash, claims_count, actions_max: 3 } }` |
| **9. So sánh phiên bản** | `GET /api/v2/reports/{reportId}/diff/{previousId}` | Bearer token (phải có quyền đọc cả 2 báo cáo) | `200 { diff: "--- Previous Version\n+++ Current Version\n..." }` |
| **10. Kế hoạch & Check-in** | `POST /api/v2/subjects/{id}/plans` & `POST /api/v2/actions/{actionId}/check-ins` | Plan: `{ title, actions }` · Check-in: `{ status: "completed", notes }` | `201 { id, ... }` |
| **11. Rút quyền & Xóa sạch** | `POST /api/v2/subjects/{id}/consents` (`granted: false`) + `POST /api/v2/subjects/{id}/deletion-jobs` (`{}`) | Check tiến độ bằng `GET /api/v2/deletion-jobs/{jobId}` | `202 { id, status: "pending", stores: [...] }` |

*(Các thao tác còn lại trong 25 L1: `GET /api/v2/health`, `GET /api/v2/methods`, `GET /api/v2/auth/login`, `GET /api/v2/auth/callback`, `POST /api/v2/auth/logout`, `GET /api/v2/subjects`, `GET /api/v2/subjects/{id}/profile-versions/{versionId}`, `POST/GET /api/v2/subjects/{id}/hypotheses`, `GET /api/v2/subjects/{id}/consents`, `DELETE /api/v2/grants/{grantId}`, `POST /api/v2/analysis-runs/{runId}/cancel` — tất cả `25/25` khớp `OPENAPI_L1_COMPLETE_SLICE.json`.)*

---

## 3. Hợp Đồng Dữ Liệu Đã Khóa Của Các Bộ Môn Trọng Điểm

### 3.1. Bát Cực Linh Số (`BAT_CUC` — Đã chốt `DEC15-01`)
```json
{
  "method_id": "BAT_CUC",
  "raw_digits": "12034",
  "adjacent_pairs_count": 4,
  "strict_coverage": 0.5,
  "pairs": [
    { "pair": "12", "status": "resolved", "star": "Tuyệt Mệnh", "polarity": "hung" },
    { "pair": "20", "status": "unresolved_0_5", "modifier": "latent", "modifier_detail": "latent_0" },
    { "pair": "03", "status": "unresolved_0_5", "modifier": "latent", "modifier_detail": "latent_0" },
    { "pair": "34", "status": "resolved", "star": "Diên Niên", "polarity": "cat" }
  ],
  "diagnostic_bridges": [{ "span": "203", "effective_pair": "23", "excluded_from_strict_coverage": true }]
}
```
- **Bất biến:** Wire enum `modifier` luôn là `"latent" | "amplified" | "amplified_latent"` (tương thích ngược consumer); chi tiết thêm nằm ở `modifier_detail` (`"latent_0" | "amplified_5" | "contains_0_and_5"`); `diagnostic_bridges` **không bao giờ** được cộng vào `strict_coverage`.

### 3.2. Thần Số Học 23 Chỉ Số (`NUM23` — Đã chốt `LOCK-03`)
- Trả đồng thời 2 biến thể `all_digits` và `reduced_components` kèm `path` rút gọn đầy đủ từng bước.
- Khi `y_policy === "unknown"` và tên chứa chữ `Y`: chỉ số phụ thuộc nguyên âm/phụ âm trả `null` kèm mã `Y_POLICY_UNRESOLVED`, các chỉ số ngày sinh vẫn tính đầy đủ.
- Tên tiếng Việt có dấu luôn giữ bản gốc Unicode NFC (`raw_name_nfc`) bên cạnh chuỗi chuẩn hóa ánh xạ.

### 3.3. Quy Tắc Thiếu Giờ Sinh & Múi Giờ DST (`DEC15-02`)
- **Tuyệt đối không tự điền `"12:00"`**:
  - `BAZI`: Khi thiếu `birth_time` -> vẫn tính 3 trụ Năm/Tháng/Ngày + Đại Vận (nếu có giới tính), `four_pillars.hour = null` kèm `precision: "date_only"`.
  - `ZI_WEI`: Khi thiếu `birth_time` -> trả `status: "birth_time_required"`, không bịa 12 cung.
  - `HUMAN_DESIGN`: Khi gặp `dst_gap` (giờ không tồn tại) trả lỗi rõ; khi gặp `dst_fold` (ví dụ `America/New_York 2024-11-03 01:30`) giữ **cả 2 ứng viên UTC** (`05:30Z` & `06:30Z`) thay vì tự chọn.

---

## 4. Hợp Đồng 7 API Tổng Hợp Đa Bộ Môn & `Universe.iai.one`

| Endpoint | Đầu vào chính | Đầu ra cốt lõi |
|---|---|---|
| `POST /api/v2/synthesis/full` | `{ full_name, birth_date, birth_time?, timezone, gender, digits?, y_policy?, life_path_variant?, ipip_responses?, resonance_scores?, past_events? }` | `data_coverage`, `astro_chrono_context`, `methods` (16 bộ môn đủ điều kiện), `layers` (12 lớp), `convergence_summary`, `timeline_0_99`, `provenance_hash`. |
| `POST /api/v2/timeline/0-99` | `{ full_name?, birth_date, birth_time?, timezone?, gender?, past_events? }` | 100 năm (`age 0..99`) với `opportunity_score`, `pressure_score`, `transformation_score`, `peak_windows`, `transformation_windows`, `calibration_matches`. |
| `POST /api/v2/synastry/compare` | `{ subject_a: {...}, subject_b: {...} }` | Đối chiếu tương tác 4 hệ (Bát Tự, Chiêm Tinh, Human Design, NUM23). *(UI phải đảm bảo đồng thuận kép).* |
| `GET /api/v2/universe/blueprint/{subjectId}` | Bearer token + active consent | Chuẩn `https://schemas.iai.one/lifecode/v1/HumanBlueprint.json` kèm `epistemic_policy`. |
| `GET /api/v2/universe/cycle-vector/{subjectId}?year=YYYY` | Bearer token + active consent | Chuẩn `CycleVector.json` cho Universe Calendar / Health / Copilot. |
| `GET /api/v2/mcp/tools` | Bearer token | Danh mục 5 công cụ MCP kèm JSON Schema & cờ `requires_subject_consent`. |
| `POST /api/v2/mcp/call` | `{ "tool": "lifecode.get_blueprint", "arguments": {...} }` | Thực thi tất định, kiểm tra consent trước khi chạy với 3 tool đọc dữ liệu chủ thể. |

---

## 5. Nhóm 6 API Thương Mại Đang Chờ Nhà Cung Cấp (`WAITING_PROVIDER` — Sprint 2 `T1-09`)

`POST /api/v2/orders` · `GET /api/v2/orders/{orderId}` · `POST /api/v2/orders/{orderId}/checkout` · `POST /api/v2/orders/{orderId}/refund-requests` · `POST /api/v2/webhooks/payments/{providerId}` · `GET /api/v2/entitlements`.

> Hiện tại cả 6 route này fail-closed với `provider_status: "WAITING_PROVIDER"` cho tới khi Founder chốt `Q15` và Team 1 hoàn tất `T1-09` + Demo `D12`. Team 2 **không** dựng nút thanh toán thật khi 6 route này còn `WAITING_PROVIDER`.
