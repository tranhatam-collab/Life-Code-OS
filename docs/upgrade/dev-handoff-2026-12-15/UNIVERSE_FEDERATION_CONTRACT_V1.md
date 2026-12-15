# Hợp Đồng Liên Kết Life Code OS × Universe.iai.one (`v1.0.0`)

Tài liệu này mô tả chính xác **5 hợp đồng tích hợp** đã được triển khai cục bộ trên nhánh `feat/runtime-trust-core-l1` (commit `175f18c`..`a5fb15f`, verified bởi `tests/golden-oracle-synthesis.test.mjs`) nhằm biến **Life Code OS** thành **Personal Context & Temporal Intelligence Engine** cho toàn hệ sinh thái `Universe.iai.one`.

---

## 1. Federated Identity & D1 Schema (`Migration 016`)

Tệp nguồn: `workers/life-code-api/migrations/016_universe_federation_and_synthesis.sql` (đưa tổng số bảng D1 lên **40 bảng**, đã qua Migration Rehearsal empty & upgrade `40/40`).

| Bảng D1 mới | Mục đích | Ràng buộc bảo mật & xóa sạch |
|---|---|---|
| `iai_federated_identities` | Ánh xạ 1-1 giữa `iai_account_id` (từ `https://id.iai.one`) và `local_user_id` của Life Code OS. | Có cột `revoked_at`; thu hồi độc lập. |
| `life_events_calibration` | Lưu các mốc biến cố thực tế người dùng tự khai theo năm/tuổi để hiệu chuẩn chéo với Bản đồ Thời gian 0–99. | Thuộc phạm vi xóa triệt để của `purgeStore` (`BE-08`). |
| `psychometric_assessments` | Lưu kết quả trắc nghiệm thực nghiệm K17 (IPIP Big Five 50) kèm `completion_ratio` (không tự điền câu bỏ trống). | Thuộc phạm vi xóa triệt để của `purgeStore` (`BE-08`). |
| `universe_federation_events` | Hàng đợi outbox/inbox theo chuẩn **CloudEvents 1.0** để đồng bộ với Universe Event Bus (kể cả sự kiện xóa xuyên hệ sinh thái). | Thuộc phạm vi xóa triệt để của `purgeStore` (`BE-08`). |

CORS Allowlist tại `workers/life-code-api/src/gateway/http-headers.mjs` đã mở sẵn cho `https://universe.iai.one` và các subdomain hợp lệ `*.iai.one` (giữ `Vary: Origin`, từ chối wildcard `*`).

---

## 2. Life Graph Ontology (`HumanBlueprint` & `CycleVector`)

Tệp nguồn: `workers/life-code-api/src/federation/universe-bridge.mjs` · Schema namespace: `https://schemas.iai.one/lifecode/v1`.

### 2.1. `HumanBlueprint` (`GET /api/v2/universe/blueprint/{subjectId}`)
- Trả cấu trúc nút tri thức cá nhân chuẩn hóa gồm: `subject_id`, `iai_account_id`, `provenance_hash` (SHA-256 đệ quy), `data_coverage`, `coverage_status`, `astro_summary` (VSOP87 + Âm lịch VN `UTC+7`), `twelve_layers` (12 lớp tổng hợp đa bộ môn), `convergence` (tổng kết đồng quy/phân kỳ giữa các hệ) và `epistemic_policy`:
  ```json
  {
    "non_deterministic_fate": true,
    "user_can_disagree": true,
    "prohibited_uses": ["hiring_screening", "credit_scoring", "clinical_diagnosis"]
  }
  ```

### 2.2. `CycleVector` (`GET /api/v2/universe/cycle-vector/{subjectId}?year=YYYY`)
- Cung cấp véc-tơ chu kỳ thực tế của một năm cụ thể cho Universe Calendar, Health và Copilot:
  - `scores`: `{ opportunity, pressure, transformation }` tính từ chồng lớp thực tế (0% `Math.sin()`).
  - `active_cycles`: `{ num23_personal_year, bazi_luck_pillar, zi_wei_major_palace, jyotish_mahadasha }`.
  - `convergence_level` và danh sách `signals` có nguồn từng bộ môn.

---

## 3. Consent-Gated MCP Tool Server Cho Universe AI Copilot

Tệp nguồn: `workers/life-code-api/src/federation/universe-bridge.mjs` & `workers/life-code-api/src/v2-extended.mjs`.

AI Copilot trên `Universe.iai.one` **không tự tính nhẩm** công thức tử vi/bát tự/thần số/chiêm tinh mà gọi qua MCP Tool Server tất định:

- **`GET /api/v2/mcp/tools`**: Trả danh mục 5 công cụ chuẩn JSON Schema.
- **`POST /api/v2/mcp/call`**: Thực thi công cụ; bắt buộc kiểm tra chủ sở hữu và đồng thuận đang hiệu lực (`purpose: analysis`) đối với mọi công cụ có `requires_subject_consent: true`.

| Tên MCP Tool | Yêu cầu Consent chủ thể | Chức năng tất định |
|---|---|---|
| `lifecode.list_methods` | Không | Liệt kê 16 bộ môn chuẩn, phiên bản, trạng thái và chính sách thiếu giờ sinh. |
| `lifecode.compute_method` | Không | Chạy trực tiếp 1 bộ môn xác định theo `method_id` trên dữ kiện đầu vào. |
| `lifecode.get_blueprint` | **Có** | Tổng hợp và trả nút `HumanBlueprint` 12 lớp. |
| `lifecode.get_cycle_vector` | **Có** | Trả `CycleVector` đa hệ cho một năm cụ thể (`target_year`). |
| `lifecode.compare_subjects` | **Có** | Chạy đối chiếu tương tác đa hệ (Bát Tự + Chiêm tinh + Human Design + NUM23) giữa hai chủ thể có đồng thuận. |

---

## 4. CloudEvents 1.0 Bus

Hàm `buildCloudEvent({ type, subjectId, data })` tạo chuẩn phong bì:
- `specversion: "1.0"`, `source: "https://api.lifecode.iai.one"`, `datacontenttype: "application/json"`.
- Các loại sự kiện mục tiêu: `one.iai.lifecode.analysis.completed`, `one.iai.lifecode.consent.revoked`, `one.iai.lifecode.privacy.purged`.

---

## 5. Các API Tổng Hợp Đa Hệ Đã Mở Trên `/api/v2`

| Endpoint | Chức năng |
|---|---|
| `POST /api/v2/synthesis/full` | Chạy đồng thời các bộ môn đủ điều kiện theo dữ liệu hiện có, dựng 12 lớp Life Code, bảng đồng quy/phân kỳ và Bản đồ Thời gian 0–99. |
| `POST /api/v2/timeline/0-99` | Tính riêng Bản đồ Thời gian 0–99 đa hệ thực (Bát Tự Đại Vận + Tử Vi Đại Hạn + NUM23 Pinnacles/Personal Year + Saturn/Uranus/Jupiter Transits + Jyotish Vimshottari Dasha) kèm đối chiếu biến cố thực tế (`past_events`). |
| `POST /api/v2/synastry/compare` | Đối chiếu tương tác 2 chủ thể đa hệ (Bát Tự Hợp/Xung + Chiêm tinh góc chiếu + Human Design kênh điện từ + NUM23). |
| `GET /api/v2/universe/blueprint/{subjectId}` | Xuất nút `HumanBlueprint` cho Universe Knowledge Graph (kiểm soát quyền & consent). |
| `GET /api/v2/universe/cycle-vector/{subjectId}` | Xuất `CycleVector` theo năm mục tiêu (kiểm soát quyền & consent). |

> **Giới hạn hiện tại (`HOLD`):** Toàn bộ 5 hợp đồng trên đã được kiểm chứng qua HTTP trong bộ kiểm thử `golden-oracle-synthesis.test.mjs` trên Strict D1 cục bộ. Việc đấu nối thực tế với OIDC Issuer `https://id.iai.one`, Cloudflare Queues thật cho Universe Event Bus và `commerce.iai.one` Entitlement Adapter vẫn giữ trạng thái `NOT_CHECKED` cho tới khi triển khai staging (`DEC15-06`).
