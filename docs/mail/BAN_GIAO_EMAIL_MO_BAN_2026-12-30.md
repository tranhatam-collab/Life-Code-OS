# Bàn giao email mở bán lifecode.iai.one — 30/12/2026

## Phán quyết

**HOLD.** Mã thư đã xong và chạy được trên máy. Chưa thư thật nào gửi được: tên miền chưa có bản ghi thư, chưa có khóa nhà cung cấp, chưa có tên bên bán, và phần đơn hàng chưa tồn tại.

## Nguồn

| Mục | Giá trị |
|---|---|
| Repo | `tranhatam-collab/Life-Code-OS` (công khai) |
| Nhánh | `mail/lifecode-sale-email-20261230`, cục bộ, **chưa đẩy** |
| Nền | `c3f91339` (PR 7) |
| Commit 1 | `ddb051f`: mô-đun thư, tự đứng được |
| Commit 2 | `629f4c4`: nối vào Worker, cron và trang Liên hệ |
| Commit sau | Bắt buộc đủ khối người bán: tên, địa chỉ, mã số thuế, hỗ trợ |
| Đang chạy | Trang tĩnh và Worker v1 bản cũ; không có đơn hàng, không gửi thư |

**Chặn triển khai:** đội Payment đo bằng `cf` (chỉ đọc) thấy bản Pages đang chạy được dựng từ cây chưa commit (`4df9b6ef`, dirty). Trang live có `i18n.js` không có trong nhánh nào. Triển khai từ repo lúc này sẽ làm mất phần đó.

## Thư đã có (tiếng Việt và tiếng Anh)

| Sự kiện | Ai gọi | Ghi chú |
|---|---|---|
| `order_received` | đơn hàng | Không có chỉ dẫn chuyển tiền nếu không kèm mã phê duyệt |
| `payment_confirmed` | thanh toán | Ghi rõ không phải hóa đơn GTGT |
| `payment_problem` | thanh toán | `underpaid`, `overpaid`, `unmatched`, `expired` |
| `report_ready` | giao hàng | Liên kết chỉ được trỏ về `https://lifecode.iai.one` |
| `refund_requested`, `refund_completed` | hoàn tiền | |
| `data_deletion_completed` | quyền riêng tư | **Chưa** nối vào job xóa dữ liệu |
| `contact_ack` | biểu mẫu liên hệ | Không chứa chữ người gửi |
| `owner_order_notice`, `owner_contact_message` | nội bộ | Chỉ gửi tới địa chỉ chủ đã cấu hình |

Thư đăng nhập và đăng ký **không** nằm ở đây: PR 7 dùng OIDC, nhà cung cấp đăng nhập (Q15, chưa chọn) sẽ gửi các thư đó.

## Hợp đồng cho đội Payment và giao hàng

```js
import { enqueueSaleMail, enqueueOwnerMail } from "./mail/outbox.mjs";

await enqueueSaleMail(env.LIFE_CODE_DB, {
  event: "payment_confirmed",
  orderId: order.id,              // khóa chống trùng: event/orderId/sequence
  to: account.verifiedEmail,
  locale: account.locale,         // "en..." là tiếng Anh, còn lại là tiếng Việt
  data: { orderCode, productName, amountMinor, currency: "VND", paidAt },
});
```

- Kết quả: `queued` hoặc `conflict` (cùng khóa, khác nội dung; bản đầu được giữ). Dữ liệu sai thì ném `MailInputError` ngay.
- Muốn cố ý gửi lần hai thì tăng `sequence`.
- Người gọi chịu trách nhiệm: chỉ gọi `payment_confirmed` sau khi thanh toán đã được xác minh; địa chỉ nhận lấy từ tài khoản đã xác minh; không đưa dữ liệu sinh hay hồ sơ vào `data`.
- Phần này dùng bảng riêng `sale_mail_outbox` (migration `025`), không dùng `analysis_jobs_outbox`. Số `025` có thể đổi khi rebase chung với migration đơn hàng.

## Cấu hình (chỉ tên biến)

`SALE_MAIL_ENABLED` (phải đúng `"1"`), `RESEND_API_KEY` (secret), `SALE_MAIL_FROM`, `SALE_MAIL_SELLER_NAME`, `SALE_MAIL_SELLER_ADDRESS`, `SALE_MAIL_SELLER_TAX_ID`, `SALE_MAIL_SUPPORT`, `SALE_MAIL_OWNER`, và `SALE_MAIL_ALLOWLIST` (dùng ở staging: địa chỉ ngoài danh sách không bao giờ được gửi). Thiếu một biến là không gửi, biểu mẫu tự ẩn, thư vẫn nằm trong hàng đợi.

## Hành vi gửi

- Cron 5 phút sẵn có gửi tối đa 10 thư mỗi lượt, thư đơn hàng trước thư liên hệ.
- Lỗi tạm thời: thử lại sau 1 phút, 5 phút, 30 phút, 2 giờ, 6 giờ, cùng một khóa chống trùng.
- Lỗi vĩnh viễn hoặc quá 23 giờ: chuyển `failed`, **giữ nội dung** để người xử lý. Chưa có cảnh báo tự động; xem bằng:
  `SELECT event, last_error, created_at FROM sale_mail_outbox WHERE status='failed';`
- Gửi xong thì xóa nội dung thư khỏi hàng đợi. Dòng `failed` còn chứa dữ liệu cá nhân, cần quy định thời hạn xóa.

## Biểu mẫu liên hệ

`POST /api/v1/contact`, mỗi giờ tối đa 5 lần một IP, 3 lần một địa chỉ nhận, 30 lần tổng; có ô bẫy bot. **Nên thêm Turnstile trước khi công khai**, vì người lạ có thể khiến hệ thống gửi thư xác nhận tới địa chỉ của người khác.

## Đã kiểm (dữ liệu giả, không gọi ra ngoài)

| Kiểm | Kết quả |
|---|---|
| Toàn bộ test Worker | 236/236 (mốc trước khi sửa 215/215) |
| Commit 1 đứng riêng | 231/231 |
| Cài 32 lỗi có chủ ý | 32/32 bị bắt |
| workerd + D1 cục bộ, nơi nhận giả | biểu mẫu → hàng đợi → cron → 2 thư, chạy cron lại không gửi thêm |
| Chromium ẩn | tiếng Việt khổ máy tính, tiếng Anh khổ điện thoại, ẩn khi chưa cấu hình |
| Semgrep, Gitleaks | không có phát hiện |

**Chưa kiểm:** HawkScan, Resend thật, DNS, staging, CI, hộp thư nhận thật, phản hồi thư bị trả lại.

## Việc cần chủ dự án quyết hoặc làm, theo thứ tự

1. Khối người bán trong thư (D1/Q14): tên, địa chỉ, mã số thuế.
2. Nhà cung cấp gửi thư và tên miền gửi. Mã đang viết cho Resend; cần thêm bản ghi DNS xác minh cho tên miền gửi.
3. Địa chỉ hỗ trợ và địa chỉ nhận thông báo; bật nhận thư cho địa chỉ hỗ trợ.
4. Đối chiếu nguồn đang chạy với repo trước mọi lần triển khai.
5. Staging: chạy migration `025`, đặt secret, đặt `SALE_MAIL_ALLOWLIST`, triển khai, gửi thử.

Chưa push, chưa triển khai, chưa đổi DNS hay secret, chưa gửi thư thật.
