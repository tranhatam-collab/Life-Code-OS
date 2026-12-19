# Sổ Tay Thực Thi & 14 Ticket Sẵn Chạy · Team 2 (Sản Phẩm, Giao Diện, Nội Dung & QA Đa Thiết Bị)

> **Phạm vi sở hữu của Team 2:** 25 tệp public trong allowlist Cloudflare Pages (`index.html`, `bao-cao-life-code.html`, `lc-home.css`, `lc-v2.js`, `armillary.jpg`, `bat-dau.html`, `dashboard.html`, `account.html`, `timeline-cuoc-doi.html`...), trải nghiệm song ngữ VI/EN, biên tập nội dung 14 mục & 9 tầng, WCAG 2.2 AA, QA đa trình duyệt/thiết bị thật và vận hành Pilot.
> **Mốc bắt đầu:** `feat/runtime-trust-core-l1@94e750f7a21e82418c8b3828c8f6e46bed580fe3` — đã port hoàn chỉnh `index.html`, `lc-home.css`, `armillary.jpg` (`SHA-256: a03c6b72...`), xây `lc-v2.js` + `bao-cao-life-code.html` nối API v2 thật và **vượt qua 100% E2E tự động trên Chrome & WebKit ở 4 cỡ màn hình (`320, 390, 768, 1440 px`)**.

---

## 1. Bản Đồ Mã Nguồn Frontend Hiện Có (25 Tệp Allowlist Cloudflare Pages)

```text
.worktree/runtime/
├── scripts/
│   ├── prepare-pages.sh             # Danh sách trắng EXACT 25 tệp đẩy lên dist/
│   ├── dev-local-fullstack.mjs      # Chạy `npm run dev:local` -> http://127.0.0.1:8788
│   └── verify-e2e-browser.mjs       # Chạy `npm run e2e:browser` -> kiểm Chrome + WebKit + Firefox
├── armillary.jpg                    # Ảnh vòng đồng đã duyệt (SHA-256 cố định, không nén lại)
├── lc-home.css                      # Hệ thiết kế xanh đen + vàng kim + responsive 4 viewport
├── lc-v2.js                         # Client API v2 thống nhất (Session -> Subject -> Consent -> CAS -> Run 202->poll -> Report -> Diff -> Synthesis -> Revoke/Delete)
├── index.html                       # ĐÃ PORT CHUẨN: 9 tầng, mẫu A/B, VI/EN, menu Escape, CTA thật
├── bao-cao-life-code.html           # ĐÃ NỐI API v2 THẬT: 14 chương, Provenance SHA-256, 6 thẻ đa bộ môn, Timeline 0-99, Diff, Agree/Disagree, Revoke/Delete
├── bat-dau.html                     # CẦN NÂNG CẤP SANG lc-v2.js (Ticket T2-02)
├── dashboard.html                   # CẦN NÂNG CẤP SANG lc-v2.js (Ticket T2-02)
├── account.html                     # CẦN NÂNG CẤP SANG lc-v2.js (Ticket T2-02)
├── timeline-cuoc-doi.html           # CẦN NÂNG CẤP SANG /api/v2/timeline/0-99 (Ticket T2-02, T2-10)
├── app.js / site.js / style.css     # Cấu hình domain/apiBase & giao diện trang phụ
├── _headers / robots.txt / sitemap.xml
└── 10 trang giới thiệu & pháp lý    # gioi-thieu, he-thong-life-code, 9-levels-life-code, life-code-index, du-an-life-code, cau-hoi-thuong-gap, lien-he, chinh-sach-bao-mat, dieu-khoan-su-dung, ban-quyen-so-huu-tri-tue
```

> **Quy tắc bất biến về nhận diện thương hiệu:** Giữ nguyên thương hiệu **Life Code OS / LC / IAI.one**, bảng màu nền xanh đen + điểm nhấn vàng kim (`--gold`), hình vòng đồng `armillary.jpg`, phông chữ hệ thống sạch và cấu trúc 3 bước *"chọn điều muốn làm -> xem dữ kiện được dùng -> hiểu kết quả và bước tiếp theo"*. Không che người dùng bằng khối JSON thô.

---

## 2. Danh Sách 14 Ticket Sẵn Chạy Cho Team 2 (`T2-01` .. `T2-14`)

### SPRINT 0 (Ngày 1–2 · Nhận Môi Trường & Đấu Nối Preview Staging)

#### `T2-01` · P0 · Kiểm Chạy `dev:local`, `e2e:browser` & Deploy Pages `preview` Nối Worker Staging
- **Đóng cổng:** `DEC15-05` (staging), `DEC15-06`.
- **Tệp liên quan:** `lc-v2.js` (`getApiBase()`), `app.js`, `.github/workflows/deploy-pages.yml`.
- **Thao tác:**
  1. Chạy `npm run dev:local` và tự kiểm tra trực quan `http://127.0.0.1:8788/` + `/bao-cao-life-code.html` trên máy dev.
  2. Bổ sung cơ chế nhận diện hostname `*.life-code-os.pages.dev` (Pages preview) trong `lc-v2.js` để tự trỏ về URL `life-code-api-staging` do Team 1 cấp ở `T1-02` (vẫn giữ `localhost/127.0.0.1` trỏ local và `lifecode.iai.one` trỏ production).
  3. Kích hoạt `deploy-pages.yml` (`target_branch: preview`) và kiểm tra luồng A/B chạy thật trên staging.
- **Tiêu chí nghiệm thu (DoD):** URL preview tải đầy đủ 25 tệp, `0` lỗi CORS/404, chạy thông suốt 20 lệnh API v2 lên Worker staging.

---

### SPRINT 1 (Tuần 1–2 · Khép Toàn Bộ Trải Nghiệm L1, Đa Thiết Bị, WCAG 2.2 & Nội Dung)

#### `T2-02` · P0 · Chuyển Đổi 4 Trang Cốt Lõi (`bat-dau`, `dashboard`, `account`, `timeline-cuoc-doi`) Sang `lc-v2.js`
- **Đóng cổng:** `AF-17`, `BE-09`, `DEC15-05`.
- **Tệp cần sửa:** `bat-dau.html`, `dashboard.html`, `account.html`, `timeline-cuoc-doi.html`, `lc-v2.js`.
- **Yêu cầu chi tiết:**
  - `bat-dau.html`: Thu thập dữ kiện tự khai + checkbox đồng thuận rõ ràng (`purpose: analysis`), gọi `LIFE_CODE_V2.runLevel1Flow(...)` rồi chuyển mượt sang `bao-cao-life-code.html` (không gọi `/api/v1/life-code-data` cũ).
  - `dashboard.html`: Đọc danh sách chủ thể (`GET /api/v2/subjects`), phiên bản hồ sơ, trạng thái độ phủ dữ liệu và báo cáo gần nhất từ API v2; hiển thị rõ nhãn khi dữ liệu thiếu giờ sinh hoặc ở trạng thái `partial`.
  - `account.html`: Hiển thị lịch sử đồng thuận (`GET /api/v2/subjects/{id}/consents`), quản lý phiên đăng nhập, nút **Đăng xuất tất cả thiết bị** (`POST /api/v2/auth/logout` với `revoke_all_sessions: true`) và nút **Rút quyền & Xóa toàn bộ dữ liệu** (`POST /api/v2/subjects/{id}/deletion-jobs` + theo dõi `GET /api/v2/deletion-jobs/{jobId}`).
  - `timeline-cuoc-doi.html`: Gọi `POST /api/v2/timeline/0-99` hiển thị cửa sổ đồng quy thực tế thay vì công thức legacy (vốn đã bị khóa `422 LEGACY_METHOD_DISABLED`).
- **Tiêu chí nghiệm thu (DoD):** Không còn lời gọi nào từ 4 trang trên vào các endpoint legacy bị vô hiệu hóa; `npm run build:pages` giữ đúng allowlist; thêm kịch bản kiểm 4 trang vào `scripts/verify-e2e-browser.mjs`.

#### `T2-03` · P0 · Kiểm Thử Trình Duyệt Firefox & Ma Trận Thiết Bị Vật Lý (iOS / Android / Desktop)
- **Đóng cổng:** Nợ còn lại của `DEC15-05`, `D09`.
- **Ma trận bắt buộc xác minh & chụp ảnh minh chứng:**
  - **Playwright tự động:** Cài binary khớp bản (`npx playwright install firefox webkit chromium`) và chạy `npm run e2e:browser` sao cho **cả 3 nhân `chrome`, `webkit`, `firefox` đều báo `PASS`** (`0px` tràn ngang tại `320, 390, 768, 1440 px`).
  - **Thiết bị thật:** (1) iPhone chạy iOS Safari (kiểm riêng header RFC 9218 `Priority` + chọn ngày/giờ trên input native + bàn phím ảo), (2) Android chạy Chrome, (3) macOS/Windows Desktop (Chrome, Safari, Firefox).
- **Tiêu chí nghiệm thu (DoD):** Biên nhận thiết bị thật + ảnh chụp màn hình + kết quả `e2e:browser` đạt `3/3` nhân trình duyệt.

#### `T2-04` · P0 · Kiểm Toán & Khắc Phục Tiếp Cận WCAG 2.2 AA
- **Đóng cổng:** `DEC15-05`, `AF-17`.
- **Danh mục kiểm bắt buộc trên `index.html`, `bat-dau.html`, `bao-cao-life-code.html`, `dashboard.html`, `account.html`:**
  1. Điều hướng 100% bằng bàn phím (`Tab`, `Shift+Tab`, `Enter`, `Space`, `Escape` đóng menu/modal), vòng tiêu điểm (`:focus-visible`) luôn rõ ràng.
  2. Tỷ lệ tương phản chữ/nền `>= 4.5:1` (chữ thường) và `>= 3:1` (chữ lớn/nút bấm), kể cả chữ `--muted` trên nền xanh đen.
  3. Phóng to trình duyệt **200%** (`zoom/reflow`) ở chiều rộng `320px` không mất chữ, không tràn ngang.
  4. Tôn trọng `@media (prefers-reduced-motion: reduce)` — tắt chuyển động quay/parallax khi người dùng bật giảm chuyển động.
  5. Vùng trạng thái bất đồng bộ (`202 -> poll -> completed` và thông báo lỗi `401/403/409/429`) có `role="status"` / `role="alert"` và `aria-live="polite"`.
- **Tiêu chí nghiệm thu (DoD):** Bảng kiểm WCAG 2.2 AA không còn lỗi mức A/AA; chạy Axe/Lighthouse Accessibility `>= 95`.

#### `T2-05` · P0 · Biên Tập & Thẩm Định Nội Dung 14 Mục Level 1 (Mẫu A/B & Tiêu Chuẩn Epistemic)
- **Đóng cổng:** `BE-07`, `DEC15-04`, `AF-16`, `G08`, `D01`.
- **Tệp phối hợp với Team 1:** `workers/life-code-api/src/orchestrator/level1-orchestrator.mjs` và hiển thị tại `bao-cao-life-code.html`.
- **Rubric kiểm duyệt nội dung bắt buộc:**
  1. So sánh trực tiếp báo cáo **Hồ sơ A (AN BINH)** vs **Hồ sơ B (LAN)**: nội dung nhận định, dấu vết phép tính và kế hoạch hành động phải khác nhau thực chất theo dữ kiện, không phải chỉ thay tên và con số vào cùng một đoạn mẫu.
  2. Tách biệt rạch ròi 3 lớp trong ngôn từ hiển thị: **(i) Dữ kiện tự khai**, **(ii) Kết quả tính toán có công thức/nguồn**, **(iii) Gợi ý suy ngẫm & hành động tự chọn**.
  3. **Không có bất kỳ câu chữ khẳng định số phận tất định**, dự đoán bệnh lý/y khoa, sàng lọc tuyển dụng hay chấm điểm tín dụng; hiển thị rõ phần thiếu giờ sinh/thiếu quy tắc `0/5` là *"chưa đủ dữ kiện / chưa xử lý"*.
  4. Kế hoạch 30 ngày có **tối đa 3 hành động**, bắt nguồn trực tiếp từ mục tiêu người dùng tự khai, kèm nút **Đúng với tôi / Chưa đúng** (`user_can_disagree: true`).
- **Tiêu chí nghiệm thu (DoD):** Bản ký duyệt của Editorial Reviewer kèm bản so sánh diff A/B.

#### `T2-06` · P1 · Giao Diện Phục Hồi Xung Đột Phiên Bản (`409 / 412 / 428`) & So Sánh Semantic Diff Trực Quan
- **Đóng cổng:** `AF-18`, `D08`.
- **Tệp cần sửa:** `bao-cao-life-code.html`, `lc-v2.js`.
- **Yêu cầu:** Khi hai tab cùng sửa hồ sơ và nhận `409 Conflict` hoặc `412 Precondition Failed` từ API v2 CAS: hiển thị hộp thoại giải thích rõ phiên bản đã thay đổi ở phiên khác, cung cấp nút *"Tải phiên bản mới nhất & lưu lại"* thay vì báo lỗi thô; nâng cấp bảng `#diffPanel` tô màu dòng thêm (`+` xanh) / dòng bỏ (`-` đỏ) dễ đọc thay vì `<pre>` thô.
- **Tiêu chí nghiệm thu (DoD):** Demo `D08` chạy 2 tab đồng thời trên staging xử lý xung đột mượt mà, báo cáo cũ vẫn giữ nguyên snapshot.

#### `T2-07` · P1 · Nối Checklist 30 Ngày Vào API Check-In Thực Tế Trên D1
- **Đóng cổng:** `AF-13` (consumer `createPlan` & `checkin`), `AF-16`.
- **Tệp cần sửa:** `lc-v2.js`, `bao-cao-life-code.html`.
- **Yêu cầu:** Khi người dùng nhận ≤ 3 hành động trong báo cáo L1, gọi `POST /api/v2/subjects/{id}/plans` để lưu kế hoạch hành động; mỗi lần tích hoàn thành hành động gọi `POST /api/v2/actions/{actionId}/check-ins` lưu bền vững trên D1 (thay cho checkbox chỉ tồn tại trong DOM hiện tại).
- **Tiêu chí nghiệm thu (DoD):** Tải lại trang vẫn giữ nguyên tiến độ check-in; lỗi `403` khi mất quyền hiển thị rõ ràng.

#### `T2-08` · P1 · Chạy & Ghi Biên Nhận 4 Demo Frontend (`D01, D08, D09, D10`) Trên Staging
- **Đóng cổng:** `AF-21`, `D01`, `D08`, `D09`, `D10`.
- **Thao tác:** Thực thi 4 kịch bản demo trên URL Cloudflare Pages `preview` nối với `life-code-api-staging`, quay video/ảnh + xuất Playwright trace và kiểm tra tải về/in báo cáo cùng cây nội dung 14 mục.

#### `T2-09` · P1 · Hoàn Thiện Song Ngữ VI/EN Đồng Bộ Toàn Bộ Luồng Level 1
- **Tệp cần sửa:** `index.html`, `bat-dau.html`, `bao-cao-life-code.html`, `dashboard.html`, `account.html`, `lc-v2.js`.
- **Yêu cầu:** Chuyển đổi VI/EN đồng bộ qua `localStorage.getItem("lc_locale")`, dịch đầy đủ nhãn form, nút bấm, thông báo tiến độ, cảnh báo lỗi HTTP (`401/403/409/429`) và nhãn giới hạn phương pháp.

---

### SPRINT 2 (Tuần 3–6 · Biểu Đồ Timeline 0–99, PWA An Toàn & Gói Sản Phẩm L2–L5)

#### `T2-10` · P1 · Trực Quan Hóa Bản Đồ Thời Gian 0–99 Đa Hệ & Form Hiệu Chuẩn Biến Cố Thực
- **Tệp liên quan:** `timeline-cuoc-doi.html`, `bao-cao-life-code.html`.
- **Yêu cầu:** Dựng biểu đồ tương tác 0–99 tuổi hiển thị rõ 3 đường `opportunity / pressure / transformation` từ `/api/v2/timeline/0-99` (bấm vào từng năm xem chi tiết Đại Vận Bát Tự + Đại Hạn Tử Vi + Năm Cá Nhân NUM23 + Transit Chiêm Tinh + Dasha Jyotish) và biểu mẫu nhập các mốc biến cố quá khứ (`past_events`) để người dùng tự kiểm chứng độ khớp.

#### `T2-11` · P1 · PWA Manifest, Bộ Đệm Offline Tự Hủy Khi Rút Quyền & Bản In/PDF Chuẩn (`LOCK-05`)
- **Đóng cổng:** `Q28`, `Q49`, `D09`, `D10`.
- **Yêu cầu:** Thêm `manifest.webmanifest` + Service Worker nhẹ (cập nhật allowlist `prepare-pages.sh` và test `P0-T07`); **tuyệt đối chỉ cache shell UI tĩnh + báo cáo đã đồng thuận**, và khi gọi `revokeConsentAndClear()` phải xóa sạch Cache Storage + IndexedDB + localStorage để không tồn dư dữ liệu cá nhân. Tối ưu `@media print` xuất PDF 14 chương sạch, có ngày lập, phiên bản và mã SHA-256.

#### `T2-12` · P2 · Xây Dựng Giao Diện & Luồng Sản Phẩm L2–L5 + Bộ Số/Tên + Trắc Nghiệm K17 IPIP
- **Phạm vi sản phẩm:** `LC-L2`, `LC-L3`, `LC-L4`, `LC-L5`, `LC-FREE`, `LC-NUMBERS`, `LC-NUM-ATLAS`.
- **Yêu cầu:** Kết nối các adapter đã chạy trong `method-registry.mjs` (`PSYCHO17`, `TAIL80`, `NAME_LINGUISTICS`, `BAZI`, `ZI_WEI`, `ASTROLOGY`, `HUMAN_DESIGN`, `PSYCHOMETRICS_IPIP`), hiển thị tiến độ trả lời K17 IPIP 50 câu (báo rõ `completion_ratio`, không tự chọn đáp án thay người dùng) và màn hình trạng thái thiếu dữ liệu (`Q27`).

---

### SPRINT 3 (Tuần 7–12 · L6–L9, Synastry, AI Companion, 69 Màn Hình & Vận Hành Pilot)

#### `T2-13` · P2 · Mở Rộng L6–L9, Synastry Đồng Thuận Kép, AI Companion `A0–A3` & Không Gian Practice/Family/Org/Academy
- **Phạm vi:** `AF-24`, `AF-25`, hoàn thiện danh mục **28 sản phẩm / 69 màn hình** theo đúng cổng phát hành từng sản phẩm (sản phẩm chưa đủ gate giữ nhãn `unavailable` / `coming soon` trung thực).
- **Ràng buộc an toàn:** Màn hình Synastry (`/api/v2/synastry/compare`) bắt buộc có bước xác nhận đồng thuận của cả 2 chủ thể; AI Companion hiển thị rõ cấp độ tự chủ `A0–A3` và nút dừng tức thì (`kill-switch`).

#### `T2-14` · P2 · Bộ Vận Hành Pilot, Sổ Tay Hỗ Trợ & Đo Độ Hiểu Nội Dung (`AF-27`, `G12`)
- **Đầu ra:** Hướng dẫn sử dụng ngắn cho người dùng Pilot (VI/EN), biểu mẫu thu thập phàn nàn nội dung & báo sai dữ kiện, kịch bản hỗ trợ sự cố xóa/rút quyền, và báo cáo đo tỷ lệ hiểu đúng nội dung trên nhóm người dùng Pilot đầu tiên.
