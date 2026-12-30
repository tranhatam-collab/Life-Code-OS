# Bàn giao email mở bán lifecode.iai.one — 30/12/2026, cập nhật 31/12/2026

## Phán quyết

**HOLD.** Mã thư đã xong và chạy được trên máy. Chưa thư thật nào gửi được: tên miền gửi chưa bật Cloudflare Email Sending, chưa có tên bên bán, chưa đặt cấu hình, và phần đơn hàng chưa tồn tại.

31/12: Founder chọn **Cloudflare Email Sending** làm nơi gửi. Bộ gửi Resend đã được gỡ (thay thế phần liên quan trong bản 30/12).

## Nguồn

| Mục | Giá trị |
|---|---|
| Repo | `tranhatam-collab/Life-Code-OS` (công khai) |
| Nhánh | `mail/lifecode-sale-email-20261230`, cục bộ, **chưa đẩy** |
| Nền | `c3f91339` (PR 7) |
| `ddb051f` | mô-đun thư |
| `629f4c4` | nối vào Worker, cron và trang Liên hệ |
| `4108a90` | bàn giao bản đầu |
| `f159fe4` | bắt buộc đủ khối người bán: tên, địa chỉ, mã số thuế, hỗ trợ |
| `ec099f9` | đổi nơi gửi sang Cloudflare |
| Đang chạy | Trang tĩnh và Worker v1 bản cũ; không có đơn hàng, không gửi thư |

**Chặn triển khai:** đội Payment đo bằng `cf` (chỉ đọc) thấy bản Pages đang chạy được dựng từ cây chưa commit (`4df9b6ef`, dirty). Trang live có `i18n.js` không có trong nhánh nào. Triển khai trang từ repo lúc này sẽ làm mất phần đó.

**Lưu ý khi gộp:** `.github/workflows/deploy-worker.yml` tự triển khai Worker lên production khi push `main` đụng `workers/life-code-api/**`, và không chạy migration. Khi chưa đặt cấu hình thư, mã không đọc ghi bảng mới. Phải chạy migration `025` trước khi có chỗ nào gọi `enqueueSaleMail`.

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

## Hợp đồng cho đội Payment và giao hàng (không đổi)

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
- Bảng riêng `sale_mail_outbox` (migration `025`), không dùng `analysis_jobs_outbox`. Số `025` có thể đổi khi rebase chung với migration đơn hàng.

## Cấu hình (chỉ tên)

- Ràng buộc `[[send_email]] name = "SALE_EMAIL"` đã có trong `wrangler.toml` cho cả production và staging. Không cần khóa API.
- Biến: `SALE_MAIL_ENABLED` (phải đúng `"1"`), `SALE_MAIL_FROM`, `SALE_MAIL_SELLER_NAME`, `SALE_MAIL_SELLER_ADDRESS`, `SALE_MAIL_SELLER_TAX_ID`, `SALE_MAIL_SUPPORT`, `SALE_MAIL_OWNER`, và `SALE_MAIL_ALLOWLIST` (dùng ở staging: địa chỉ ngoài danh sách không bao giờ được gửi).
- Thiếu một biến bắt buộc hoặc thiếu ràng buộc là không gửi, biểu mẫu tự ẩn, thư vẫn nằm trong hàng đợi.

## Hành vi gửi

- Cron 5 phút sẵn có gửi tối đa 10 thư mỗi lượt, thư đơn hàng trước thư liên hệ.
- Lỗi chờ được hoặc người vận hành sửa được (quá hạn mức, dịch vụ lỗi, miền hay gói tài khoản chưa sẵn sàng): thử lại sau 1 phút, 5 phút, 30 phút, 2 giờ, 6 giờ, 12 giờ, 12 giờ.
- Lỗi của riêng thư hoặc người nhận (địa chỉ sai, bị chặn, giao thất bại, tiêu đề sai), hết số lần thử, hoặc quá 36 giờ: chuyển `failed`, **giữ nội dung** để người xử lý. Chưa có cảnh báo tự động; xem bằng:
  `SELECT event, last_error, created_at FROM sale_mail_outbox WHERE status='failed';`
- **Có thể gửi trùng:** binding của Cloudflare không có khóa chống trùng. Nếu Worker chết, hoặc D1 lỗi cả ba lần, đúng sau khi Cloudflare đã nhận thư, lượt sau gửi lại cùng thư đó.
- `sent` nghĩa là Cloudflare đã nhận thư, chưa phải đã tới hộp thư.
- Gửi xong thì xóa nội dung thư khỏi hàng đợi. Dòng `failed` còn chứa dữ liệu cá nhân, cần quy định thời hạn xóa.

## Biểu mẫu liên hệ

`POST /api/v1/contact`, mỗi giờ tối đa 5 lần một IP, 3 lần một địa chỉ nhận, 30 lần tổng; có ô bẫy bot. **Nên thêm Turnstile trước khi công khai**, vì người lạ có thể khiến hệ thống gửi thư xác nhận tới địa chỉ của người khác.

## Đã kiểm (dữ liệu giả, không gọi ra ngoài), tại `ec099f9`

| Kiểm | Kết quả |
|---|---|
| Test Worker (`tests/*.test.mjs`) | 237/237 |
| `npm run test:all` trên bản xuất sạch | exit 0 |
| Cài 41 lỗi có chủ ý vào mã thư | 41/41 bị bắt |
| Thiếu, rỗng, toàn khoảng trắng hoặc xuống dòng ở từng trường người bán (tại `f159fe4`) | 16/16 trường hợp không gửi gì, thư vẫn chờ, biểu mẫu ẩn |
| `wrangler deploy --dry-run`, hai môi trường | có `SALE_EMAIL` |
| workerd + D1 cục bộ, binding gửi thư giả lập | biểu mẫu → hàng đợi → cron → 2 thư, chạy cron lại không gửi thêm, không có kết nối ra ngoài |
| Chromium ẩn (30/12, giao diện không đổi từ đó) | tiếng Việt khổ máy tính, tiếng Anh khổ điện thoại, ẩn khi chưa cấu hình |
| Semgrep, Gitleaks | không có phát hiện |

**Chưa kiểm:** Cloudflare thật (gửi, hạn mức, gói tài khoản), mã lỗi do binding thật trả về (bộ giả lập không trả mã; ở `compatibility_date` `2024-11-12` chưa rõ mã có tới được Worker, nếu không thì mọi lỗi được thử lại có giới hạn), DNS, staging, hộp thư nhận thật, thư bị trả lại, HawkScan.

## Việc cần chủ dự án quyết hoặc làm, theo thứ tự

1. Khối người bán trong thư (D1/Q14): tên, địa chỉ, mã số thuế.
2. Chọn địa chỉ gửi, rồi bật Cloudflare Email Sending cho miền đó (thêm bản ghi DNS `cf-bounce`). Trước khi bật:
   - Kiểm tài khoản chứa Worker đang ở gói Workers Paid; gói Free chỉ gửi được tới địa chỉ đã xác minh.
   - Kiểm ai đang giữ token quyền Email Sending cấp tài khoản: token đó gửi được cho mọi miền đã bật trong tài khoản, kể cả miền bật sau.
   - Sau khi chọn địa chỉ, giới hạn binding bằng `allowed_sender_addresses`.
3. Địa chỉ hỗ trợ và địa chỉ nhận thông báo; bật nhận thư cho địa chỉ hỗ trợ.
4. Đối chiếu nguồn đang chạy với repo trước mọi lần triển khai.
5. Staging: chạy migration `025`, đặt biến, đặt `SALE_MAIL_ALLOWLIST`, triển khai, gửi thử, đọc `last_error` để xác nhận mã lỗi.

Chưa push, chưa triển khai, chưa đổi DNS hay secret, chưa gửi thư thật.
