# Kế hoạch DEV sau audit

28 gói AF phân rã công việc khắc phục và bổ sung trên nền 316 task. Chúng không phải 28 tính năng mới để cộng vào ước tính cũ. Mỗi gói trong `WORK_PACKAGES.json` có vai trò phụ trách, đầu ra, phụ thuộc, tiêu chí nghiệm thu và bằng chứng cần nộp. Chưa có tên người nhận việc hoặc ngày cam kết.

Toàn bộ 316 task và trace gốc được giữ chính xác trong `ALL_316_CONTINUITY.json`. Trong đó, 167 task chưa có liên kết trực tiếp với yêu cầu chính thức vẫn cần rà soát ý nghĩa trước khi giao việc. Không thêm liên kết hình thức để báo đủ 100%.

## Phân công và đường găng

- Containment: AF-01 → AF-02 → AF-03; AF-04 và AF-05 có thể chuẩn bị độc lập sau AF-01. AF-06 đợi các nhánh khắc phục này.
- Trust và dữ liệu: AF-07 → AF-08 → AF-13.
- Method: AF-09 và AF-10 → AF-11. Bát Cực theo AF-12, có cổng nguồn riêng.
- Tác vụ: AF-13 → AF-14. Provenance theo AF-10 và AF-13 → AF-15.
- Report: AF-11, AF-14, AF-15 → AF-16. Sau đó hoàn thành UI, revision, exports, deletion trước AF-21.

Đây là quan hệ công việc để lập lịch, không phải xác nhận các nhóm đã được giao hoặc các gói đã chạy song song.

AF-22 điều phối [86 đặc tả nghiệp vụ ngoài luồng L1](../backend/API_DOMAIN_HANDOFF.md), chia theo 13 miền và gắn các gói AF chuyên môn. Mỗi operation có đầu vào, đầu ra, điều kiện và ca nghiệm thu riêng. Người nhận phải hoàn thiện schema truyền tải, ví dụ và kiểm qua adapter; matrix hiện tại không phải SDK đã sẵn sàng dùng.

Đội pilot đề xuất cần các năng lực: Tech Lead/Backend, Method Engineer, Frontend/UX, QA/Security, người rà soát tri thức và SRE. Một người có thể đảm nhiệm nhiều vai trò nếu vẫn giữ được review độc lập ở các quyết định rủi ro. Thiếu người rà soát nguồn thì có thể chuẩn bị code synthetic, nhưng chưa đóng được method release.

## Ước tính và nhịp bàn giao

Khoảng ngày-công trong từng AF là ước tính sơ bộ, chưa được đội thực thi xác nhận. Không cộng với 316 task cũ; không coi mọi gói hoàn toàn độc lập. Trước khi lập lịch: loại trùng phạm vi, ghi các thành phần tái sử dụng, xác định năng lực thực tế của từng vai trò, tính đường găng và dự phòng sửa lại. Thời gian lấy sách, license và chuyên gia tách khỏi công lập trình.

Nhịp review đề xuất là hai tuần hoặc theo một mốc có đầu ra kiểm được. Chưa cam kết ngày mở sản phẩm vì chưa có capacity và người nhận việc. Khi chốt nguồn lực, dùng dữ liệu thực để tính lịch và ngân sách; không tự quy đổi tiền tệ.

Một gói bàn giao gồm: SHA và danh sách file được sửa; nguồn đầu vào có hash; trạng thái và tình huống lỗi; code và fixture; lệnh test an toàn; artifact có digest; nhận xét reviewer; quyết định hoàn thành đúng phạm vi. Receipt portable của từng bản chỉ chứng minh gói kế hoạch trong phạm vi công cụ; đọc receipt đúng phiên bản, không mang số check cũ sang bản mới. Nếu commit chứa cả runtime và tài liệu, runtime vẫn phải được review riêng.

## Các bộ demo phải nghiệm thu

| Bộ | Dữ liệu | Điều cần nhìn thấy | Gói |
|---|---|---|---|
| D01 | Hai hồ sơ A/B | Khác trace, tên và nội dung; không chỉ khác trang bìa | AF-11/16 |
| D02 | Thiếu DOB, tên riêng hoặc chính sách Y | Null đúng thành phần phụ thuộc; phần còn lại vẫn giải thích được | AF-11 |
| D03 | constructor, array, 99:99, trường ngoài schema | Từ chối trước dispatch hoặc ghi dữ liệu | AF-09/13 |
| D04 | Digest làm bearer, revoked, expiry sai | 401 và không thay đổi trạng thái | AF-02 |
| D05 | Khác chủ thể hoặc grant bị thu hồi giữa job | Không đọc, ghi hoặc xuất bản sau khi mất quyền | AF-07/14 |
| D06 | Một module lỗi, cancel, queue gửi trùng | Partial status rõ; tác dụng không bị nhân đôi | AF-14 |
| D07 | BCLC 12034, 150034, nguồn mâu thuẫn | Giữ raw span; unresolved có lý do | AF-12 |
| D08 | Sửa DOB đồng thời từ hai client | Tạo version mới; báo xung đột; report cũ giữ snapshot | AF-18 |
| D09 | Mobile, desktop, bàn phím, offline | Cùng ý nghĩa nội dung; xử lý xung đột sync rõ | AF-17/20 |
| D10 | Export, revoke, link hết hạn | Cùng content tree; quyền tải được kiểm lại | AF-19 |
| D11 | Marker ngoài allowlist, dispatch sai ref | Marker không vào artifact; deploy bị chặn | AF-05/06 |
| D12 | Webhook trùng, sai thứ tự, refund | Ledger và entitlement đối soát được | AF-26 |

Đây là kế hoạch nghiệm thu. Hai mẫu A/B trong gói đã có nội dung arithmetic/editorial; chưa có 12 bộ demo E2E đã chạy.

## Đóng gói để giao người thực hiện

Trước mỗi AF, người nhận điền candidate, file allowlist, môi trường, lệnh test, owner/reviewer và các quyết định còn chờ. Reviewer kiểm source requirement → hợp đồng → ca test, không chỉ nhìn tên task. Một phát hiện mới liên quan quyền hoặc công thức phải cập nhật cả contract, fixture và tác động report; không sửa riêng UI để che sai lệch.

Thứ tự bằng chứng: design có thể review → code/test cùng candidate → integration qua DB/queue/IdP/render → diễn tập restore/delete/rollback/cost/support → phê duyệt phạm vi và môi trường. Các gate G01–G12, Q1–Q45 của bản trước vẫn được giữ. Tên AF không cấp quyền vượt gate.
