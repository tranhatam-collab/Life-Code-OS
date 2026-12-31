# Bàn giao email mở bán lifecode.iai.one — 30/12/2026, cập nhật 31/12/2026

## Phán quyết

**HOLD.** Mã thư đã xong và chạy được trên máy. Miền gửi đã bật Cloudflare Email Sending và một thư thử đã tới Gmail (31/12). Đoạn mã gửi thư đã gửi được qua Cloudflare thật khi chạy trên máy. Worker triển khai chưa gửi được thư nào: chưa có tên bên bán, chưa đặt cấu hình, chưa triển khai, và phần đơn hàng chưa tồn tại.

31/12: Founder chọn **Cloudflare Email Sending** làm nơi gửi và `lifecode.iai.one` làm miền gửi. Bộ gửi Resend đã được gỡ (thay thế phần liên quan trong bản 30/12). Địa chỉ gửi: `no-reply@lifecode.iai.one` (làn thư đề xuất, đổi được); thư trả lời đi về địa chỉ hỗ trợ.

## Nguồn

| Mục | Giá trị |
|---|---|
| Repo | `tranhatam-collab/Life-Code-OS` (công khai) |
| Nhánh | `mail/lifecode-sale-email-20261230`, đẩy lên GitHub 31/12, **chưa có PR** |
| Nền | `c3f91339` (PR 7) |
| `ddb051f` | mô-đun thư |
| `629f4c4` | nối vào Worker, cron và trang Liên hệ |
| `4108a90` | bàn giao bản đầu |
| `f159fe4` | bắt buộc đủ khối người bán: tên, địa chỉ, mã số thuế, hỗ trợ |
| `ec099f9` | đổi nơi gửi sang Cloudflare |
| `320c742` | khóa địa chỉ gửi `no-reply@lifecode.iai.one` |
| `e8b5aa1`, `5f59ae3` | địa chỉ hỗ trợ và thông báo nội bộ |
| `8afba31` | giữ mã lỗi gửi thư (cờ `enhanced_error_serialization`) |
| Đang chạy | Trang tĩnh và Worker v1 bản cũ; không có đơn hàng, không gửi thư |

**Chặn triển khai:** đội Payment đo bằng `cf` (chỉ đọc) thấy bản Pages đang chạy được dựng từ cây chưa commit (`4df9b6ef`, dirty). Trang live có `i18n.js` không có trong nhánh nào. Triển khai trang từ repo lúc này sẽ làm mất phần đó.

**Lưu ý khi gộp:** `.github/workflows/deploy-worker.yml` tự triển khai Worker lên production khi push `main` đụng `workers/life-code-api/**`, và không chạy migration. Khi chưa đặt cấu hình thư, mã không đọc ghi bảng mới. Phải chạy migration `025` trước khi có chỗ nào gọi `enqueueSaleMail`.

## Miền gửi đã bật — 31/12/2026

Chủ dự án duyệt. Chạy `wrangler email sending enable lifecode.iai.one` lúc 03:13:45Z; Cloudflare tạo miền gửi (selector `cf-bounce`).

Đọc từ máy chủ DNS chính thức trước và sau (03:13:30Z và 03:14:42Z), chỉ thêm:

| Tên | Loại | Nội dung |
|---|---|---|
| `cf-bounce.lifecode.iai.one` | MX (3 bản ghi) | `route1/2/3.mx.cloudflare.net` |
| `cf-bounce.lifecode.iai.one` | TXT | `v=spf1 include:_spf.mx.cloudflare.net ~all` |
| `cf-bounce._domainkey.lifecode.iai.one` | TXT | khóa DKIM |
| `_dmarc.lifecode.iai.one` | TXT | `v=DMARC1; p=reject;` |

Không đổi trong các bản ghi đã đo: bản ghi A của `lifecode.iai.one`, MX/SPF/DMARC của `iai.one`, bản ghi của `tranuniverse.iai.one`. Trang `lifecode.iai.one` và `iai.one` trả 200 với nội dung y như trước.

Đường lui: `wrangler email sending disable lifecode.iai.one` (chưa thử).

`lifecode.iai.one` vẫn **chưa nhận thư**: không có MX ở tên chính.

## Gửi thử — 31/12/2026

Chủ dự án duyệt gửi một thư. Nội dung là mẫu `contact_ack`, thêm nhãn "[Thư thử]", các dòng bên bán để trống. Gửi bằng `wrangler email sending send` lúc 03:41:22Z tới một hộp Gmail của chủ dự án.

| Kiểm ở người nhận | Kết quả |
|---|---|
| Vị trí | Hộp thư đến (mục Cập nhật), tới sau khoảng 8 giây |
| SPF | pass, `cf-bounce.lifecode.iai.one` |
| DKIM | pass, `lifecode.iai.one` và `cloudflare-email.net` |
| DMARC | pass, `p=REJECT` |
| TLS | 1.3 |

Thư này **không** chứng minh: gửi qua binding `SALE_EMAIL` của Worker (chưa triển khai), gửi tới địa chỉ bất kỳ (hộp nhận là địa chỉ đã xác minh trong tài khoản), hay giao tới nhà cung cấp thư khác.

## Thử binding thật từ máy — 31/12/2026

Chạy đúng `src/mail/cloudflare.mjs` trong một Worker tạm trên máy (`wrangler dev`, binding `remote = true`), không triển khai.

| Ca | Kết quả |
|---|---|
| Gửi từ `no-reply@lifecode.iai.one` tới `lifecode@iai.one` | `ok`, có `messageId` (Cloudflare nhận, chưa phải bằng chứng đã tới hộp) |
| Người gửi không được phép, `compatibility_date` `2024-11-12` | lỗi **không có** `code`, bị ghi `unknown` |
| Như trên, thêm cờ `enhanced_error_serialization` | `E_SENDER_NOT_VERIFIED` |
| Tên miền người gửi không thuộc tài khoản, có cờ | `E_SENDER_DOMAIN_NOT_AVAILABLE` |

**Đã sửa** (`8afba31`): thêm `compatibility_flags = ["enhanced_error_serialization"]` vào `wrangler.toml` (staging kế thừa). Nếu không có cờ, lỗi vĩnh viễn (địa chỉ bị chặn, giao thất bại...) cũng bị thử lại đến hết hạn và `last_error` không cho biết lý do. Cờ này áp cho cả Worker API, không chỉ phần thư; mới chạy test và dry-run, chưa chạy cả Worker với cờ trên nền tảng thật.

**Repo đang nối Cloudflare Pages** (project `life-code-os`, tên miền `lifecode.iai.one`): push một nhánh sẽ tự dựng bản xem trước, trừ khi commit đầu nhánh có tiền tố `[CF-Pages-Skip]`. Gộp vào `main` có thể tự triển khai cả trang lẫn Worker; đối chiếu nguồn đang chạy trước.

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

- Ràng buộc `[[send_email]] name = "SALE_EMAIL"` đã có trong `wrangler.toml` cho cả production và staging, chỉ được gửi từ `no-reply@lifecode.iai.one`. `SALE_MAIL_FROM` đã đặt đúng địa chỉ đó trong `[vars]`. `SALE_MAIL_SUPPORT` = `lifecode@iai.one` (chủ dự án chọn 31/12), là nơi nhận thư trả lời của khách. `SALE_MAIL_OWNER` cũng là `lifecode@iai.one` (đơn mới, liên hệ). Không cần khóa API.
- Biến còn phải đặt: `SALE_MAIL_ENABLED` (phải đúng `"1"`), `SALE_MAIL_SELLER_NAME`, `SALE_MAIL_SELLER_ADDRESS`, `SALE_MAIL_SELLER_TAX_ID`, và `SALE_MAIL_ALLOWLIST` (dùng ở staging: địa chỉ ngoài danh sách không bao giờ được gửi).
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

## Đã kiểm (dữ liệu giả, không gọi ra ngoài)

Test, `test:all` và dry-run chạy lại tại `8afba31`; các dòng khác đo ở commit trước.

| Kiểm | Kết quả |
|---|---|
| Test Worker (`tests/*.test.mjs`) | 239/239 |
| `npm run test:all` trên bản xuất sạch | exit 0 |
| Cài 41 lỗi có chủ ý vào mã thư (tại `ec099f9`) | 41/41 bị bắt |
| Thiếu, rỗng, toàn khoảng trắng hoặc xuống dòng ở từng trường người bán (tại `f159fe4`) | 16/16 trường hợp không gửi gì, thư vẫn chờ, biểu mẫu ẩn |
| `wrangler deploy --dry-run`, hai môi trường | `SALE_EMAIL` chỉ gửi từ `no-reply@lifecode.iai.one` |
| workerd + D1 cục bộ, binding gửi thư giả lập | biểu mẫu → hàng đợi → cron → 2 thư, chạy cron lại không gửi thêm, không có kết nối ra ngoài |
| Chromium ẩn (30/12, giao diện không đổi từ đó) | tiếng Việt khổ máy tính, tiếng Anh khổ điện thoại, ẩn khi chưa cấu hình |
| Semgrep, Gitleaks | không có phát hiện |

**Chưa kiểm:** Worker đã triển khai (mới thử trên máy), gửi tới địa chỉ chưa xác minh, hạn mức và gói tài khoản, Outlook/Yahoo, mã lỗi của các ca người nhận (bị chặn, giao thất bại; chưa gây ra), staging, thư bị trả lại, HawkScan.

## Việc cần chủ dự án quyết hoặc làm, theo thứ tự

1. Khối người bán trong thư (D1/Q14): tên, địa chỉ, mã số thuế.
2. Trước khi mở bán: rà lại các token Email Sending cấp tài khoản. Giới hạn địa chỉ gửi của binding không áp cho token.
3. Đã xong: `lifecode@iai.one` (hỗ trợ và thông báo nội bộ) nhận được thư. Thư thử gửi 31/12 04:05Z; chủ dự án báo đã tới hộp đích (làn thư không tự đọc hộp đó).
4. Đối chiếu nguồn đang chạy với repo trước mọi lần triển khai.
5. Staging: chạy migration `025`, đặt biến, đặt `SALE_MAIL_ALLOWLIST`, triển khai, gửi thử, đọc `last_error`.

Nhánh đã đẩy, không mở PR. Chưa triển khai, chưa đổi secret. Thư thật đã gửi: ba thư thử ở trên (hai bằng dòng lệnh, một từ mã gửi thư chạy trên máy). Thay đổi DNS duy nhất là phần bật gửi ở trên.
