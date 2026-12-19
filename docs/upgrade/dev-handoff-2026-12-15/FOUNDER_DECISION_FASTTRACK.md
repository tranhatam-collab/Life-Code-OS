# Phiếu Chốt Nhanh Quyết Định Cho Founder (`FOUNDER_DECISION_FASTTRACK` · `Q1–Q53`)

> **Mục tiêu:** Toàn bộ kế hoạch có **53 quyết định (`Q1–Q53`)**. Để hai đội DEV không bị đứng chờ, tài liệu này tách rõ:
> - **Nhóm A (14 mục):** Đã khóa định hướng & triển khai cục bộ -> chỉ cần ký xác nhận 1 lượt.
> - **Nhóm B (8 mục — CHỌN NGAY TRONG 15 PHÚT):** Cần chốt để chạy **Sprint 0 & Sprint 1** (mở Staging và L1 Closed Pilot). Mỗi mục đã kèm **Đề xuất mặc định** để anh chỉ cần tích **Duyệt mặc định** hoặc ghi chỉnh sửa.
> - **Nhóm C (31 mục):** Thuộc **Sprint 2–3** (L2–L9, Academy, Family, Organization, Licensing) -> **KHÔNG chặn hai đội DEV bắt đầu ngay hôm nay.**

---

## Nhóm B — 8 Quyết Định Cần Founder Chốt Sớm Để Mở Staging & L1 Pilot (Sprint 0–1)

| Mã | Chủ đề | Đề xuất mặc định (khuyến nghị) | Tác động trực tiếp | Trạng thái chốt của Founder |
|---|---|---|---|---|
| **Q15** | Chọn nhà cung cấp **IdP (OIDC)**, **Thanh toán**, **AI**, **Email** | **IdP Staging/L1:** Cloudflare Access / Auth0 / Clerk (OIDC chuẩn JWKS) hoặc `id.iai.one` nếu sẵn sàng; **Thanh toán Sprint 2:** PayOS/VNPay (VN) + Stripe (Quốc tế); **AI:** giữ lớp giải thích không bịa số. | Chặn `T1-03` (Real OIDC) & `T1-09` (Commerce Sandbox) | `[ ] Duyệt mặc định` / Ghi rõ: `__________` |
| **Q14** | Pháp nhân vận hành, đơn vị thu tiền (Merchant of Record) & Data Controller | Ghi rõ tên pháp nhân / cá nhân đại diện trên `chinh-sach-bao-mat.html` và `dieu-khoan-su-dung.html` trước khi nhận người dùng Pilot thật. | Chặn `G04` (Legal & Privacy) & `RG1` | `[ ] Xác nhận tên pháp nhân:` `__________` |
| **Q1** | Định vị chính thức & Tuyên bố miễn trừ (Disclaimer) cuối cùng | Giữ định vị *"Hệ điều hành tự hiểu & thiết kế đời sống"* — minh bạch dữ kiện tự khai + phép tính tham chiếu; cấm dùng cho tuyển dụng, tín dụng, chẩn đoán y khoa/tâm lý lâm sàng. | Chặn `T2-05` (Editorial L1) & `G08` | `[ ] Duyệt mặc định` / Chỉnh: `__________` |
| **Q9** | Chính sách lưu trữ & thời hạn xóa dữ liệu người dùng (Retention / Purge SLA) | Xóa mềm (tombstone) tức thì khi người dùng rút quyền + xóa cứng toàn bộ 40 bảng D1 trong vòng `<= 24 giờ`; giữ tối thiểu audit log ẩn danh theo quy định pháp luật. | Chặn `T1-05` (`BE-08`) & `G05` | `[ ] Duyệt mặc định` / Chỉnh: `__________` |
| **Q13** | Phạm vi gói **Free Essentials / Closed Pilot** & hạn mức sử dụng | Mở **L1 Closed Pilot miễn phí** (giới hạn 100–300 người dùng mời, tối đa 5 lần chạy phân tích / ngày / chủ thể, chưa mở thu tiền). | Chặn phạm vi `Sprint 1 Pilot` & `G12` | `[ ] Duyệt mặc định` / Chỉnh: `__________` |
| **Q4** | Nguyên tắc tách biệt **Entitlement (quyền gói mua)** vs **Authorization (quyền chủ thể)** vs **Độ phủ dữ liệu** | Giữ tách bạch 3 lớp độc lập: có gói mua không tự động đọc dữ liệu người khác khi chưa có consent; thiếu giờ sinh không bị khóa báo cáo mà trả phần tính được + báo thiếu minh bạch. | Chặn `T1-09`, `T2-02` | `[ ] Duyệt mặc định` / Chỉnh: `__________` |
| **Q48** | Quy chuẩn độ dài & namespace cho `Idempotency-Key` | Giữ chuẩn `1..128` ký tự ASCII `[A-Za-z0-9._:-]`, không cắt xén, gắn phạm vi `actor + tenant + subject + resource + action + purpose` + kiểm tra canonical `request_digest` (`409` khi lệch payload). | Đã triển khai trong `v2-router.mjs` (`175f18c`) | `[ ] Duyệt mặc định` / Chỉnh: `__________` |
| **Q53** | Ngưỡng năng lực Pilot, SLO & ngân sách vận hành trước khi cam kết bên ngoài | Đo thực tế trên staging trước khi công bố SLA; mục tiêu nội bộ Pilot: `p95 API đọc < 500ms`, lỗi 5xx `< 0.5%`, không vượt gói Cloudflare Workers/D1 dự kiến. | Chặn `T1-15` & `G10` | `[ ] Duyệt mặc định` / Chỉnh: `__________` |

---

## Nhóm A — 14 Quyết Định Đã Khóa Định Hướng & Thực Thi Cục Bộ (Ký Xác Nhận 1 Lượt)

Các quyết định sau đã mang trạng thái `DIRECTION_LOCKED_FOR_STAGE_1_2_PLANNING` trong `DELIVERY_MATRIX.json` và đã được mã hóa trực tiếp vào nhánh runtime `94e750f`:

- **Epistemic & Công thức:** `Q5` (dừng điểm giả, cho phép `null`), `Q6` (chỉ số là tham chiếu, không đo số phận), `Q22` (16 họ công thức V2 là bộ tham chiếu có kiểm chứng), `Q24` (chuẩn hóa timezone/DST gap & fold/ngày nhuận/giả thuyết), `Q50` (`NUM23` khai báo rõ `y_policy` & `life_path_variant` từng lượt chạy), `Q51` (`BAT_CUC` giữ `0/5` diagnostic tách ngoài `strict_coverage`).
- **Kiến trúc & Bảo mật:** `Q29` (review hợp đồng, migration & RLS/D1 staging thật trước GO), `Q30` (nhập add-only trên nhánh review, không ghi đè `main`), `Q46` (session SHA-256 digest-only, bắt buộc re-auth phiên legacy), `Q47` (giữ Worker + Cloudflare D1 làm lõi containment trước khi cân nhắc PostgreSQL sau này), `Q52` (bàn giao delta + manifest SHA-256).
- **Trải nghiệm & Sản phẩm:** `Q27` (hiển thị trạng thái thiếu dữ liệu minh bạch cho 9 cấp), `Q28` & `Q49` (ưu tiên Web Responsive + PWA + offline an toàn trước khi cân nhắc app Native sau khi đo Pilot).

- **Xác nhận hàng loạt Nhóm A:** `[ ] ĐỒNG Ý XÁC NHẬN CẢ 14 MỤC NHÓM A` · Ngày ký: `____/____/2026` · Chữ ký Founder: `________________`

---

## Nhóm C — 31 Quyết Định Cho Sprint 2–3 (KHÔNG Chặn Sprint 0–1)

Các mục sau sẽ được PM và 2 Team Lead trình từng đợt khi bước sang Sprint 2 và Sprint 3:

| Đợt trình duyệt | Danh sách mã quyết định | Chủ đề chính |
|---|---|---|
| **Trước Sprint 2 (Tuần 3)** | `Q3`, `Q7`, `Q10`, `Q11`, `Q12`, `Q21`, `Q23`, `Q25`, `Q31`, `Q32`, `Q33`, `Q34`, `Q35`, `Q36`, `Q38`, `Q45` | Quy chuẩn Method Council/bản quyền nguồn cho 62 bộ môn (NUM23, BCLC, Đuôi 80, Psychomatrix 17 ô, Pinnacle/Challenge), quyền cách ly `experimental_legacy` và thứ tự hiệu lực tài liệu V2/V3. |
| **Trước Sprint 3 (Tuần 7)** | `Q2`, `Q8`, `Q16`, `Q17`, `Q18`, `Q19`, `Q20`, `Q26`, `Q37`, `Q39`, `Q40`, `Q41`, `Q42`, `Q43`, `Q44` | Mở dòng 28 sản phẩm (L2–L9, 144 câu hỏi đồng nhịp, 18 lĩnh vực), AI Autonomy `A0–A3` & kill-switch, Academy 9 buổi & chứng chỉ, ranh giới riêng tư Family/Organization, Country Pack & cấp phép lãnh thổ, ngân sách/nhân sự mở rộng. |
