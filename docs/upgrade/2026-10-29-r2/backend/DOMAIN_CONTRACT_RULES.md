# Quy ước triển khai toàn bộ API và kết quả nghiên cứu bổ sung

Ngày 30/10/2026. Áp dụng cùng [13 API Level 1](API_AND_VERTICAL_SLICE.md) và [86 hợp đồng nghiệp vụ theo miền](API_DOMAIN_HANDOFF.md). Catalog vẫn đủ 99 operation. Bảng nghiệp vụ không thay JSON Schema; không bật sinh SDK cho các route chưa có schema và ví dụ request/response được kiểm.

## Phân lớp hợp đồng và người nhận

Mỗi operation phải có ba lớp: (1) cấu trúc dữ liệu truyền qua HTTP, (2) điều kiện nghiệp vụ và chuyển trạng thái, (3) bằng chứng kiểm qua adapter thực. Lớp đầu quy định kiểu, required, null, enum, độ dài, unknown fields và lỗi. Lớp hai kiểm quyền, nguồn, arithmetic, ownership, transaction và trạng thái. Lớp ba chạy ca đúng/sai, retry, race và phụ thuộc bị lỗi. JSON hợp lệ ở lớp đầu không chứng minh hai lớp sau.

AF-22 điều phối danh mục và xử lý trùng route; từng nhóm có chủ trì chuyên môn và gói AF liên quan trong matrix. Người thực hiện cụ thể vẫn chưa được phân công. API owner nhận từng operation để chuyển đề xuất thành schema, viết ví dụ đúng cùng các ví dụ sai cho điều kiện riêng, rồi review với Data/Security và consumer UI. Không tự chọn các field còn thiếu bằng kiểu JSON tùy ý.

Các con số giới hạn trong đề xuất, như 100 phần tử mỗi trang/batch, 20 method mỗi bundle hoặc 10 phương án so sánh, là giới hạn thiết kế ban đầu. Cần kiểm tài nguyên và trải nghiệm trước khi cam kết; không phải benchmark hoặc giới hạn provider đã được đo.

## Quyền, HTTP và trạng thái

Mặc định cần session hợp lệ và action/resource/field/purpose phù hợp. Public chỉ gồm DTO được chỉ rõ, như health tối thiểu và catalog đã công bố. Certificate và partner chỉ được public theo chính sách công bố tối thiểu. Cookie mutation cần CSRF/origin policy. Webhook thanh toán dùng xác thực provider riêng, không dùng cookie của khách hàng.

Không lấy tenant, owner, reviewer, approved flag hoặc giá tiền từ client làm thẩm quyền. ID từ path/body phải được resolve trong cùng phạm vi; quyền kiểm lại khi đọc cache, bắt đầu job, publish, export và tải file. Trạng thái đã mua không tự cấp quyền đọc dữ liệu của người khác.

GET không thay đổi nghiệp vụ, ngoại trừ callback xác thực phải tiêu thụ giao dịch một lần. POST/DELETE có khóa lặp lại theo actor + hành động chuẩn + resource. Hai alias của cùng hành động dùng chung namespace: `review`/`reviewReportV2`, `deleteSubject`/`newDeletionV2`. Trạng thái trả ra phải có mapping tường minh từ trạng thái lưu trữ; ví dụ DeletionJob nội bộ `verified` chỉ được công bố `completed` khi mọi receipt bắt buộc đã đủ. Không dùng một boolean success cho cả accepted, running và completed.

401 cho session thiếu/sai/hết hạn; 403 cho actor hợp lệ thiếu quyền; 404 che resource ngoài phạm vi; 409 cho xung đột trạng thái hoặc payload khác cùng key; 412 cho ETag cũ; 422 cho vi phạm dữ liệu/nghiệp vụ; 429 cho quota; 503 cho phụ thuộc tạm không sẵn sàng. Mỗi route phải chỉ rõ subset thực sự dùng. Không trả 2xx nếu thao tác chưa được lưu bền vững theo nghĩa của response.

## Đăng nhập web, mobile và desktop

Đề xuất dùng authorization code với PKCE S256, ràng buộc giao dịch với client, issuer và return path được phép; callback tiêu thụ một lần. Refresh token của public client cần cơ chế chống replay phù hợp. Không dùng password grant hoặc implicit flow cho thiết kế mới. Đây là lựa chọn dựa trên các mục 2.1, 2.2 và 2.4 của [RFC 9700](https://www.rfc-editor.org/rfc/rfc9700.html), chưa phải cấu hình IdP đã triển khai.

OAuth access token không tự là danh tính người dùng. Adapter đăng nhập phải dùng OIDC hoặc giao thức danh tính tương ứng của IdP, qua thư viện được chọn và kiểm đầy đủ issuer/audience/signature/expiry/nonce theo cấu hình. Web dùng server session; mobile/desktop cần redirect registration và lưu trữ credential phù hợp nền tảng. Quyết định IdP, client registrations và thư viện vẫn thuộc AF-07; không hard-code issuer hoặc tạo app provider trong đợt này.

## D1, compare-and-swap và outbox

Tài liệu [Cloudflare D1Database](https://developers.cloudflare.com/d1/worker-api/d1-database/) mô tả batch là nhóm câu lệnh giao dịch; lỗi câu lệnh làm hủy hoặc rollback chuỗi. Vì vậy, không thiết kế một chuỗi run độc lập rồi gọi đó là transaction.

Một lỗi cần kiểm riêng: UPDATE có điều kiện head=expected cập nhật 0 hàng có thể là câu lệnh thành công. Suy luận thiết kế: chỉ đọc changes sau khi batch đã commit không đủ để hủy insert version/outbox trước đó. AF-08 phải xây guard hoặc constraint khiến CAS không khớp trở thành lỗi bên trong cùng giao dịch, hoặc chứng minh toàn bộ insert/head/outbox cùng được điều kiện hóa mà không để hàng mồ côi. Không có SQL migration thực thi nào được mặc nhiên phê duyệt từ đề xuất này.

Ca nghiệm thu bắt buộc: hai request cùng head; process mất kết nối sau commit nhưng trước response; outbox insert fail; retry cùng key; subject bị revoke hoặc delete đồng thời. Kiểm số version, head và effect events sau từng ca. Nếu D1 không đáp ứng invariants với chi phí/chất lượng vận hành đã chọn, ghi ADR chuyển nền tảng; không giả PostgreSQL và D1 có cùng ngữ nghĩa.

## Inbox thanh toán và giao dịch bù

Nghiên cứu [Stripe webhook](https://docs.stripe.com/webhooks) cho thấy adapter phải giữ raw body để kiểm chữ ký, xử lý duplicate và không dựa vào thứ tự giao sự kiện. Dùng Stripe ở đây làm nguồn tham khảo kỹ thuật, không phải quyết định chọn provider cho Life Code OS.

Thiết kế chung của dự án: xác thực adapter → lưu durable inbox theo provider/account/event ID → trả acknowledgement → reducer kiểm order/amount/currency → transaction ghi ledger/outbox → cấp hoặc thu hồi entitlement theo chính sách. Không trả thành công nếu inbox chưa commit; event không nhận diện nhưng có chữ ký hợp lệ được ghi và phân loại theo allowlist, không tự cấp quyền. Duplicate event ID chỉ là một lớp dedupe; transition của payment/refund/entitlement cũng phải idempotent theo business identity.

Không giảm trạng thái từ paid về pending khi sự kiện cũ tới muộn. Refund, dispute và reversal là các sự kiện riêng có bút toán bù, không sửa xóa lịch sử. Chưa chọn provider thì chưa chốt signature scheme, retry window, tài khoản merchant hoặc chính sách tiền tệ. Test provider simulator chỉ chứng minh logic nội bộ; nghiệm thu cuối cần sandbox receipts của provider được chọn và đối soát.

## Offline, tổng hợp tổ chức và di sản dữ liệu

Private offline vẫn tắt ở phiên bản đầu. Đề xuất batch tương lai chỉ mở loại thao tác được phép, có operation ID, base version và kết quả từng phần. Retry không ghi hai lần; xung đột không bị giấu bằng last-write-wins; đồng hồ client không quyết định quyền hoặc thứ tự sự kiện tuyệt đối.

Organization overview cần chính sách hạn chế nhóm nhỏ và chống suy ngược từ nhiều truy vấn. Chưa chọn ngưỡng hoặc cơ chế đủ bằng chứng thì endpoint giữ disabled; không tự gán ngưỡng tùy ý rồi gọi anonymous. Không dùng công thức biểu tượng để quyết định tuyển dụng, tín dụng hoặc xếp hạng năng lực cá nhân.

Legacy transfer chỉ tạo draft trong giai đoạn đầu. Việc lâu không đăng nhập không phải bằng chứng đủ để chuyển dữ liệu. Kích hoạt cần nguồn thẩm quyền, danh tính người nhận, phạm vi đồng ý và quyền nội dung được kiểm riêng; kế hoạch này không tự thực hiện chuyển giao.
