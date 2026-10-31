# Life Code OS — Tổng Kế hoạch Hợp nhất Sau Audit & Đối chiếu Toàn hệ thống (`2026-10-30.r3`)

| Thuộc tính | Giá trị |
|---|---|
| **Phiên bản điều phối** | `2026-10-30.r3-reconciled` |
| **Chủ dự án / Người phê duyệt cuối** | Trần Hà Tâm |
| **Baseline Git đối chiếu** | `a0a3bd64cc20dc07c054d4979d44dafc684ee7e0` (`codex/complete-upgrade-plan-2026-10-20`), `main` tại `99b402764437f81859fa0cd3a3af860125f7bd52` |
| **Phạm vi hợp nhất** | Legacy Repo (`main`) + Audit `11/10` (`336ef35a`) + V1 (`149` tệp) + Local `20/10.r2` (`216` tệp) + V2 (`307` mục) + V3 (`520` mục) + Hợp nhất `29/10.r1` + Audit `a0a3bd64` + Sau Audit `29/10-r2` + Đối chiếu độc lập `30/10` |
| **Trạng thái phát hành** | **`HOLD`** đối với merge `main` / phát hành thương mại; **`CONDITIONAL_GO`** đối với thực thi P0 Containment & Lát cắt dọc Level 1 trên nhánh code tách biệt |

---

## 1. Thẩm quyền Điều phối & Nguyên tắc Bảo toàn Không Mất Nội dung

1. **Một điểm bắt đầu duy nhất cho đội thực thi (đóng `NEW-AUD-05`):** Đội phát triển nhận việc duy nhất từ hàng đợi **28 gói công việc `AF-01` → `AF-28`** đã nâng cấp tại [SPRINT_EXECUTION_QUEUE.json](execution/SPRINT_EXECUTION_QUEUE.json). Toàn bộ **316 bản ghi backlog** tại [BACKLOG_316_NORMALIZED.json](execution/BACKLOG_316_NORMALIZED.json) và **20 gói `INT-*`** đóng vai trò sổ kiểm tra bảo toàn phạm vi (continuity ledger), không cộng chồng ngày-công.
2. **Bảo toàn tuyệt đối lịch sử từng byte:** Toàn bộ tệp trong [sources/2026-10-11](../sources/2026-10-11/), [2026-10-20](../2026-10-20/), [sources/2026-10-29](../sources/2026-10-29/), [2026-10-29](../2026-10-29/), [sources/audit-a0a3bd64-2026-10-29](../sources/audit-a0a3bd64-2026-10-29/) và [2026-10-29-r2](../2026-10-29-r2/) được giữ nguyên không sửa đổi. Gói `Life_Code_OS_V2_Complete_Upgrade_2026-10-20.zip` (`SHA-256: 4e32664092dca700c995851adc33b0239aa9b486121cf34ffb515ff04ea4338f`) đã nằm nguyên vẹn trong kho nguồn; **cấm chạy lại `import_into_repo.py --apply` hoặc `git apply` bản patch V2** để tránh sinh thư mục trùng `docs/upgrades/2026-10-20-v2/` (`V2-AUD-02`).
3. **Tách bạch nhánh tài liệu và nhánh mã nguồn runtime (`LC-AUD-04`, `LC-AUD-10`):** Nhánh `codex/complete-upgrade-plan-2026-10-20` giữ nguyên byte của 29 tệp runtime trong `CANDIDATE_BASELINE_RECEIPT.json` để bảo toàn bằng chứng audit. Mọi chỉnh sửa code ứng dụng ở Chặng 1 & Chặng 2 phải thực hiện trên nhánh code tách riêng từ `main` sạch (ví dụ `fix/p0-trust-core-containment` rồi `feat/l1-vertical-slice`), không kéo theo `133,78 MiB` tệp nén kế hoạch vào nhánh tự động deploy.

---

## 2. Năm Định hướng Kiến trúc Đã Khóa cho Chặng 1 & Chặng 2 (`LOCK-01` → `LOCK-05`)

Trên cơ sở đối chiếu ngày `30/10/2026`, Founder đã duyệt định hướng kiến trúc để mở khóa Chặng 1 và Chặng 2 (chi tiết ánh xạ từng quyết định trong [DECISION_LEDGER_UNIFIED.json](execution/DECISION_LEDGER_UNIFIED.json); các hợp đồng nhà cung cấp/pháp lý/bản quyền ấn bản vẫn cần receipt nghiệm thu riêng trước khi mở bán):

| Mã khóa | Liên kết Quyết định | Nội dung định hướng đã khóa | Gói mở khóa |
|---|---|---|---|
| **LOCK-01** | `Q5`, `Q29`, `Q47` (`AD-02`) | **Giữ Cloudflare Worker + D1 đã cứng hóa (Trust Core)** cho P0 Containment và lát cắt dọc Level 1 đầu tiên; chưa bắt buộc chuyển sang PostgreSQL trước khi hoàn tất kiểm chứng Pilot và nhu cầu đa-tenant thực tế. | `AF-03`, `AF-08`, `AF-13` |
| **LOCK-02** | `Q6`, `Q46` (`AD-01`) + `NEW-AUD-01` | **Session SHA-256 digest-only tuyệt đối:** xóa bỏ hoàn toàn nhánh fallback đọc plaintext trong `lookupSessionByBearer`; thu hồi phiên legacy thiếu nguồn gốc xác thực; xóa `token_tail` khỏi `sessionView`; mọi request có header `Authorization` không hợp lệ phải trả `401` ngay trên mọi route (kể cả `session/start`); chặn ghi DB ẩn danh; bỏ `Access-Control-Allow-Origin: *` và bắt buộc `Vary: Origin`. | `AF-02`, `AF-03` |
| **LOCK-03** | `Q22`, `Q24`, `Q27`, `Q50` (`AD-05`) | **Chính sách Số–Tên (`NUM23`) & Mã đuôi 80 tường minh:** không áp mặc định ngầm cho chữ `Y` (`y_policy = unknown` trả `null` kèm lý do `Y_POLICY_UNRESOLVED`); thiếu giờ sinh hoặc có nhiều giả thuyết ngày sinh phải giữ nguyên trạng thái/nhánh, không tự điền; số dư `0` của Mã đuôi 80 ánh xạ về `80` kèm phiên bản bảng rõ ràng. | `AF-10`, `AF-11`, `AF-16` |
| **LOCK-04** | `Q51` (`AD-06`) + `V2-AUD-04` | **Chính sách Bát Cực Linh Số (`BCLC`) nghiêm ngặt:** chỉ phát hành 64 cặp cơ sở có nguồn; các cặp chứa `0` hoặc `5` giữ `unresolved` (hoặc cầu đơn diagnostic trên bảng phụ, tuyệt đối không cộng vào tỷ lệ độ phủ và không dùng hàm `digits.replace(/5/g, '')` của V2 demo). | `AF-12` |
| **LOCK-05** | `Q28`, `Q30`, `Q49` (`AD-04`), `Q52` (`AD-07`) + `NEW-AUD-04` | **Responsive Web / PWA trước, dừng phình kho Git:** tập trung một cây nội dung đáp ứng `360/390/768/1440 px` trước khi làm ứng dụng native iOS/Android; chặn symlink `node_modules` trong `.gitignore`; dừng đưa thêm tệp `.zip` dung lượng lớn vào lịch sử Git (chỉ lưu `MANIFEST.json` + SHA-256). | `AF-01`, `AF-05`, `AF-17`, `AF-28` |

---

## 3. Các Khoảng trống Đã Được Đóng Trực tiếp trong Bản `2026-10-30.r3`

So với bản `2026-10-29-r2`, bộ `2026-10-30-r3` bổ sung và khóa chặt 5 hạng mục kỹ thuật còn thiếu:

1. **Hoàn thiện OpenAPI 3.1 cho Lát cắt Dọc Level 1 khép kín (`NEW-AUD-02`):** Mở rộng từ `13` thao tác rời rạc lên **25 thao tác typed đầy đủ** tại [OPENAPI_L1_COMPLETE_SLICE.json](backend/OPENAPI_L1_COMPLETE_SLICE.json), bổ sung đúng 12 thao tác tiền đề và vòng đời từ danh mục 99 API gốc (`health`, `login`, `authCallback`, `logout`, `methods`, `subjects`, `consents`, `consentDecision`, `revokeGrant`, `cancelAnalysis`, `deleteSubject`, `deletionStatus`) cùng **50 ca kiểm thử JSON Schema 2020-12** tại [CONTRACT_EXAMPLES_R3.json](backend/CONTRACT_EXAMPLES_R3.json). 74 thao tác ngoài lát cắt L1 giữ nguyên hợp đồng miền tại [API_WORK_QUEUE_R3.json](backend/API_WORK_QUEUE_R3.json).
2. **Hợp nhất Sổ Quyết định 53 mục (`NEW-AUD-03`):** Chuẩn hóa `Q1–Q45` và `AD-01..AD-08` (gắn mã tương đương `Q46–Q53`) về **một cấu trúc JSON duy nhất** tại [DECISION_LEDGER_UNIFIED.json](execution/DECISION_LEDGER_UNIFIED.json).
3. **Chuẩn hóa Kiểu dữ liệu Phụ thuộc trên toàn bộ 316 Task & 28 Gói `AF` (`NEW-AUD-03`, `NEW-AUD-05`):** Chuyển toàn bộ 316 bản ghi sang `dependencies: string[]` không chu trình, không cạnh đứt tại [BACKLOG_316_NORMALIZED.json](execution/BACKLOG_316_NORMALIZED.json) và phân luồng 28 gói `AF` thành **5 làn sóng thực thi (`Wave 0` → `Wave 4`)** tại [SPRINT_EXECUTION_QUEUE.json](execution/SPRINT_EXECUTION_QUEUE.json).
4. **Sổ Đối chiếu Thống nhất 26 Finding (`LC-AUD` + `V2-AUD` + `NEW-AUD`):** Lập ma trận kiểm soát đầy đủ 26 phát hiện tại [CROSS_GENERATION_AUDIT_LEDGER.json](CROSS_GENERATION_AUDIT_LEDGER.json) để QA dùng làm checklist chặn merge.
5. **Đặc tả Thực thi P0 Cấp độ Tệp/Hàm:** Ban hành [P0_CONTAINMENT_IMPLEMENTATION_SPEC.md](backend/P0_CONTAINMENT_IMPLEMENTATION_SPEC.md) làm tài liệu kỹ thuật trực tiếp cho nhánh code Chặng 1.

---

## 4. Trình tự 5 Làn sóng Thực thi (`Wave 0` → `Wave 4`)

| Làn sóng | Các gói `AF` | Mục tiêu & Điều kiện Hoàn thành (Exit Evidence) |
|---|---|---|
| **Wave 0 — Khóa Nền & Vệ sinh** | `AF-01`, `AF-10`, `AF-28` | Khóa candidate baseline, vệ sinh `.gitignore` / manifest không sinh ZIP lồng nhau, song song rà soát nguồn/ấn bản cho `NUM23`. |
| **Wave 1 — P0 Containment & Khóa Build/Deploy** | `AF-02`, `AF-03`, `AF-04`, `AF-05`, `AF-06` | Trên nhánh code tách biệt từ `main`: đóng dứt điểm `LC-AUD-01..05`, `LC-AUD-12..13` và `NEW-AUD-01`; chuyển `prepare-pages.sh` sang allowlist tường minh; khóa workflow GitHub Actions. |
| **Wave 2 — Trust Core, Dữ liệu & Method Core Sạch** | `AF-07`, `AF-08`, `AF-09`, `AF-11`, `AF-12`, `AF-13`, `AF-14`, `AF-15` | Triển khai xác thực thật (PKCE/OTP), lưu trữ phiên bản hồ sơ bất biến + consent receipt trên D1, xây mới adapter `NUM23` & `BCLC` không kế thừa lỗi demo V2/V3, dựng 25 API lát cắt L1 có kiểm tra quyền theo chủ thể/epoch. |
| **Wave 3 — Báo cáo Level 1 (14 mục), Giao diện & Nghiệm thu E2E** | `AF-16`, `AF-17`, `AF-18`, `AF-19`, `AF-20`, `AF-21` | Dựng compiler nội dung Level 1 đủ 14 mục phân hóa theo hồ sơ, kế hoạch 30 ngày tối đa 3 hành động, so sánh diff khi sửa dữ kiện, xuất bản an toàn, xóa dữ liệu xuyên suốt và vượt qua trọn bộ **12 kịch bản E2E `D01–D12`**. |
| **Wave 4 — Mở rộng Toàn Danh mục có Cổng Riêng** | `AF-22`, `AF-23`, `AF-24`, `AF-25`, `AF-26`, `AF-27` | Đóng wire schema cho 74 API còn lại, mở rộng nghiên cứu 62 phương pháp & Level 2–9, không gian Chuyên gia/Gia đình/Tổ chức, Học viện 9 buổi, Cấp phép quốc tế, Thanh toán đối soát và vận hành Pilot có đồng ý. |

---

## 5. Kỷ luật Nghiệm thu Bất biến

- **Không có thay đổi runtime nào được phép suy diễn từ sự tồn tại của bộ kế hoạch này.** Toàn bộ 14 finding `LC-AUD-01..14` và `NEW-AUD-01` trên commit `a0a3bd64` vẫn mang trạng thái `OPEN_ON_CANDIDATE_A0A3BD64` cho tới khi nhánh code Chặng 1 nộp commit SHA + kết quả kiểm thử âm tính/dương tính thực tế.
- **Không quy đổi số lượng tệp, số dòng JSON hay số ca test cục bộ thành phần trăm hoàn thành sản phẩm.** Cổng phát hành `G01–G12` (`RG0–RG13`) giữ trạng thái **`HOLD`** cho tới khi đủ bằng chứng trên đúng release candidate.
