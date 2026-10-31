# Trust Core và khắc phục các lỗi chặn phát hành

Áp dụng LC-AUD-01/02/03/04/05/12/13. Đây là thiết kế để implement trong commit riêng; mã tại a0a3bd64 vẫn chứa các lỗi được nêu. Không chạy các script QA hiện có với default production URL để xác nhận một bản vá local.

## 1. Phiên và chuyển đổi legacy

Chọn phương án đề xuất **credential có scheme mới, không fallback plaintext trong đường xác thực**. Token mới `lc2_<base64url random 32 bytes>`; server chỉ lưu digest SHA-256 và `scheme=lc2_sha256`, session_id, account_id, issued_at, expires_at, idle_expires_at, revoked_at, auth_epoch. SHA-256 phù hợp cho token ngẫu nhiên entropy cao; đây không phải lựa chọn băm mật khẩu. Token thô không xuất hiện trong logs, trace, báo lỗi, URL hoặc receipt.

Trình tự lookup: kiểm dạng và chiều dài → băm → SELECT chỉ scheme mới → kiểm account còn active, epoch khớp, revoked_at null, các mốc thời gian hợp lệ/hữu hạn và `now < expires_at`, `now < idle_expires_at` → kiểm grant/purpose đối tượng → mới cho phép tác dụng nghiệp vụ. Không cập nhật digest khi lookup. Clock là dependency inject được để test biên `now == expires_at`; sai format, null hoặc ngày không tồn tại đều từ chối.

Session tồn tại trước cutover không được đoán loại chỉ bằng regex 64 hex. Ngay cả đổi tên cột cũng không giải quyết được mơ hồ nguồn. Chuyển đổi theo receipt inventory của scheme đáng tin; nếu không có receipt phân loại thì **thu hồi và yêu cầu đăng nhập lại**. Re-auth dùng IdP hoặc credential đã xác minh; sở hữu user_id hoặc một token cũ không được dùng để nhận ownership mới. Trước cutover kiểm hỗ trợ người dùng bị logout, thông báo, session-count reconciliation và rollback; rollback được phép đóng đăng nhập, không được khôi phục fallback lỗi.

Session start chỉ tạo phiên sau xác thực; không ghi đè birth fields. Demo guest là một loại actor khác, không âm thầm nâng thành account. Với cookie web: HttpOnly/Secure, SameSite theo luồng IdP đã chọn, CSRF/origin check cho mutation; native sau này dùng cơ chế lưu bảo mật của nền tảng. Không chốt TTL từ cảm tính: đề xuất pilot idle 30 phút, absolute 12 giờ, re-auth khi export/share quyền cao; security owner phải quyết theo use case và đo hành vi, đây không phải chuẩn bắt buộc.

Nghiệm thu: raw mới đúng → nhận; stored digest, hash-of-hash, scheme cũ, token sai độ dài → 401; revoked/null/invalid/expired → 401; timeout DB → 503; mọi request bị từ chối không sửa session/profile. Kiểm song song revoke/rotate: dùng transaction hoặc epoch recheck ngay trước tác dụng nhạy cảm; không chấp nhận một check ở đầu job làm quyền vĩnh viễn.

OWASP yêu cầu timeout/expiry được thực thi phía server; thiết kế scheme và cutover trên là quyết định dự án. [OWASP Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).

## 2. Intake và legacy engine

Persistent intake kiểm authentication trước calculation và trước mọi DB write. Missing/invalid/revoked credential không fallback thành guest. Actor có account chưa đủ: cần Subject active, quyền ghi field, purpose được chọn, policy version và basis receipt. Tenant/account/grant epoch được server resolve; không lấy chúng làm thẩm quyền từ payload.

Guest chỉ tính ở thiết bị hoặc sandbox stateless được tách endpoint; không lưu name/DOB, không gửi private fields vào analytics, không cho query result người khác. Client score/confidence/weight không được làm đầu vào của LCI cá nhân. Legacy `/lci`, `/timeline`, `/life-code-data` phải deny hoặc trả typed `LEGACY_METHOD_DISABLED` theo compatibility plan; frontend có thông báo nâng cấp và không rơi về kết quả giả.

Giữ mã legacy để audit trong khu cách ly; không dùng cách đổi nhãn UI hoặc hạ ngưỡng mission. Coverage là required-field applicability của phương pháp đã chọn, kèm numerator/denominator/reasons; không là điểm tổng con người. Chỉ có một layer đủ input không tạo `full` cho toàn hồ sơ.

## 3. Public artifact

Build từ một thư mục public được kiểm soát hoặc manifest file cụ thể. Không rsync toàn repo rồi thêm denylist. Trong bước chuyển tiếp phải inventory HTML/CSS/JS/images/fonts và tài nguyên liên kết thực tế, chốt manifest rồi copy chính các file đó; reject symlink, traversal, dotfiles và file ngoài manifest. Các file thiếu làm build fail, không tự copy cả thư mục để vá.

Scan artifact sau build: `.env*`, api/, engine/, tools/, docs/, workers/, Git metadata, source fixtures và private profiles phải vắng mặt; manifest dự kiến bằng tập file thực. Chạy fixture marker trong thư mục giả độc lập; tạo file mới ngoài allowlist không được xuất bản. Đồng thời browser test link, font, SPA routing và deep link để chứng minh allowlist không phá site.

## 4. Workflow và release

Tách validation job không có deploy credential, build artifact, review receipt và deployment job. Job deployment kiểm full candidate SHA, event/ref được duyệt, environment, artifact digest, validation same SHA, expiry approval; deployment không rebuild từ working tree khác. Cả dispatch và push phải qua cùng điều kiện. Pages và Worker có receipt và rollback riêng, giữ mapping hợp đồng giữa hai thành phần. Không hard-code review ref thành branch main.

Protected environment là một lớp thực thi, phải đọc lại cấu hình và plan hỗ trợ; nếu repository private không có required-reviewer tính năng phù hợp thì giữ deployment credential ngoài luồng tự động cho tới khi có cơ chế được duyệt. Không coi một trường `approved: true` do payload tự khai là approval. [GitHub environments](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments).

Test: review-ref dispatch, tag giả tên main, SHA validation khác, digest đổi, thiếu approval, approval hết hạn đều không tới deploy; main đủ gate chỉ tới staging được duyệt. Smoke production về sau chỉ đọc public receipt, không ghi profile người thật. Rollback giữ DB compatible và method freeze; không đảo migration xóa dữ liệu hoặc phục hồi token bị thu hồi.
