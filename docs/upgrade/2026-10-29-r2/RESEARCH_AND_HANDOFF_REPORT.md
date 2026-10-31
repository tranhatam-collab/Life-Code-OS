# Báo cáo nghiên cứu và bổ sung kế hoạch — 30/10/2026

Bộ bổ sung đã được đưa vào đúng dự án Life-Code-OS, trên nền commit `a0a3bd64cc20dc07c054d4979d44dafc684ee7e0`. Audit mới được kiểm manifest và lưu cùng lời bàn giao nguyên bản. Nguồn V1/V2/V3, bản 20/10.r2 và bản hợp nhất 29/10.r1 được giữ nguyên; các tài liệu điều phối của repository đã thêm liên kết tới bản bổ sung.

## Những phần đã làm rõ hơn

**Audit và backend.** Đã đối chiếu 14 finding, giữ mức độ và giới hạn của bằng chứng. Mỗi finding có gói thực thi, thiết kế khắc phục và ca nghiệm thu. Trust Core quy định session chỉ lưu digest, xử lý legacy theo nguồn gốc, từ chối expiry sai, intake có quyền, phiên bản hồ sơ bất biến, cách ly LCI/timeline cũ, public allowlist và điều kiện phát hành. Đây là kế hoạch; mã runtime chưa được sửa trong đợt này.

**Toàn bộ API.** Luồng Level 1 có đề xuất OpenAPI cho 13 operation, 34 schema và 32 ví dụ kiểm schema, giữ nguyên chín schema canonical. Đủ 86 operation ngoài luồng này đã có [đặc tả nghiệp vụ riêng theo 13 miền](backend/API_DOMAIN_HANDOFF.md): đầu vào, đầu ra đề xuất, điều kiện nghiệp vụ, vai trò phụ trách và ca nghiệm thu riêng. Các operation này vẫn cần JSON Schema chi tiết, ví dụ và review trước khi sinh SDK. Toàn bộ 99 operation cùng nguồn gốc được bảo toàn; thêm 16 mapping action/resource V3.

**Danh tính, dữ liệu và giao dịch.** Nghiên cứu bổ sung làm rõ OAuth/PKCE, giao dịch D1, trường hợp CAS cập nhật không hàng nhưng không phát sinh lỗi, durable inbox thanh toán, duplicate và sự kiện tới sai thứ tự. Quyền được kiểm lại ở job/cache/export, không chỉ đầu vào. Các alias review và deletion dùng chung dịch vụ, policy và namespace idempotency. Tham khảo provider không đồng nghĩa đã chọn hoặc cấu hình provider.

**Công thức và nghiên cứu.** Có gói nghiên cứu cho 62 method, câu hỏi theo 20 họ và hợp đồng cho 23 thành phần số–tên. NUM23 làm rõ value/root/path, Y, chuyển tự đã xác nhận, null và biên tuổi. Tên biến thể giữ đúng `all_digits`/`reduced_components` của nguồn cũ; ngày sinh 1990-01-02 có thể giữ số ghép 22 ở biến thể đầu nhưng cho 4 ở biến thể sau. Bát Cực tách 64 cặp cơ sở, chuỗi, 0/5, tổ hợp và nội dung biên tập. Phần lịch/đo lường bổ sung DST gap/fold, tiết khí, time scale và scoring theo instrument. [Sổ nghiên cứu](research/RESEARCH_REGISTER.md) ghi 22 nguồn chính thức, mục đã đọc và giới hạn áp dụng.

**Báo cáo và giao diện.** Level 1 ánh xạ 14 mục V3 với đủ chín mục template cũ. Hai mẫu synthetic có phép tính và nội dung khác nhau: AN BINH cho tổng tên 30→3; LAN cho 9→9; cùng root ngày sinh 4 nhưng trace 22/31 khác nhau. Hành động gắn với mục tiêu tự khai. Giao diện có luồng mobile/desktop, lỗi, dữ liệu thiếu, thu hồi quyền, xung đột phiên bản, accessibility và offline; mục tiêu tốc độ vẫn cần đo thực tế.

**Thực thi toàn danh mục.** Giữ chính xác 316 task và 28 sản phẩm/69 màn hình/chín cấp. Bổ sung 28 gói AF có phụ thuộc, đầu ra, tiêu chí nghiệm thu, vai trò và ước tính sơ bộ; không cộng chồng với task cũ. Academy, Practice, Family, Organization, publishing, API và licensing quốc tế được giữ với đầu ra và điều kiện riêng. Có 12 bộ demo nghiệm thu được mô tả; chưa gọi chúng là demo E2E đã chạy.

## Đã kiểm gì

[Receipt kiểm tra](evidence/VERIFICATION.json) ghi việc kiểm byte nguồn, candidate baseline, schema, tham chiếu, phụ thuộc, tính liên tục của danh mục, liên kết tài liệu và đối chiếu hai mẫu với kết quả tính tay. Có 32 ví dụ schema: 19 ca hợp lệ và 13 ca phải bị từ chối, gồm result chứa đủ 23 thành phần theo cấu trúc đề xuất. Kiểm thêm matrix nghiệp vụ phủ đúng 86 ID ngoài luồng L1, không trùng ID, không đổi đường dẫn và có gói thực thi hợp lệ.

Số check không phải điểm chất lượng ứng dụng. Việc byte runtime không đổi không phải một lần kiểm thử bảo mật. Evidence audit nhập vào vẫn là kết quả do người audit chạy. Chưa chạy Worker+D1 E2E, staging, thanh toán, restore hoặc đọc lại deployment SHA trong đợt này.

## Những việc chưa thể kết luận hoàn tất

1. Cả 14 finding vẫn OPEN ở runtime; cần patch và kiểm đúng candidate.
2. 13 API đã có schema đề xuất nhưng chưa có implementation hoặc review nghiệp vụ độc lập. 86 API có đặc tả nghiệp vụ, còn cần schema truyền tải và bộ ví dụ đầy đủ.
3. 167 task vẫn thiếu liên kết trực tiếp với yêu cầu chính thức; giữ dấu vết nguồn không thay cho review nội dung.
4. Nguồn edition/trang, quyền sử dụng và expert review của nhiều method chưa đủ. Đặc biệt 0/5/chế hóa Bát Cực và toàn bộ biến thể NUM23 không được tự xác nhận từ code demo.
5. Người thực hiện, năng lực đội, lịch cam kết, giá, ngân sách, provider, pháp lý và phê duyệt phát hành chưa có đủ bằng chứng để chốt.

Các giới hạn này đều còn trong tổng kế hoạch. Đợt này hoàn thành phần bổ sung nghiên cứu/thiết kế có thể review; chưa có cơ sở gọi toàn bộ 62 môn hoặc sản phẩm All-in-One đã hoàn thiện.

## Điểm bắt đầu thực thi

Tech Lead nhận AF-01 để khóa candidate và bằng chứng. Security/Backend xử lý AF-02/03/04; Frontend và DevOps chuẩn bị AF-05/06. Sau đó Trust/Data/API/Method mở luồng L1 theo phụ thuộc và kiểm xuyên suốt bằng dữ liệu synthetic. AF-22 phân công từng API ngoài L1 theo matrix miền, không dùng một công việc chung để bỏ qua hợp đồng riêng. Thông tin cần người phụ trách chốt nằm ở `execution/DECISION_ADDENDUM.json`; đề xuất không tự trở thành phê duyệt.

Bản bàn giao là delta có manifest và tham chiếu base commit, giữ lịch sử mà không nhân lại ZIP 82 MB. Dùng cùng bản nền để audit toàn bộ lịch sử. README của repository và `docs/upgrade/README.md` dẫn vào tổng kế hoạch này. Các DOCX/PDF/XLSX cũ vẫn là bản trước audit; không được giới thiệu chúng là export của nội dung r2 mới.
