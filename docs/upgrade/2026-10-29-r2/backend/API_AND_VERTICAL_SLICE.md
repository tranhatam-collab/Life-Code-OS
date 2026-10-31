# API cụ thể và luồng Level 1

## Phạm vi hợp đồng

`OPENAPI_L1_DESIGN.json` là đề xuất OpenAPI 3.1 cho 13 operation của luồng đầu, với request/response có kiểu, lỗi Problem, path parameters, security, pagination, idempotency và conditional write. Chín schema canonical được giữ nguyên; schema mới thu hẹp calculation và report theo luồng, không sửa archive. JSON hợp lệ chưa đủ để coi hợp đồng sẵn sàng sinh mã hoặc chạy production.

`API_WORK_QUEUE.json` giữ đủ 99 operation cùng nguồn nguyên bản. [86 API ngoài L1](API_DOMAIN_HANDOFF.md) đã có đặc tả nghiệp vụ riêng theo 13 miền, còn cần schema truyền tải và review. Không được tự trừ 13 khỏi 81 blocker lịch sử: mức cải thiện phải đối chiếu từng operation và từng lớp hợp đồng.

`V3_PERMISSION_PROPOSALS.json` bổ sung action/resource cho 16 operation V3; đây là thiết kế, chưa được thực thi trong runtime. Truy cập bảng method vẫn có điều kiện về quyền nguồn và release. Riêng catalog life-domain public không chứa dữ kiện chủ thể. Caller không được dùng tenant, owner hoặc approved flag tự khai để vượt quyền.

## Điều kiện từng operation

| Operation | Kết quả | Điều kiện nghiệp vụ ngoài schema |
|---|---|---|
| createSubject | 201 Subject | Chủ thể self thuộc account đã xác thực; purpose hợp lệ; retry cùng key trả cùng ID |
| newProfileVersion | 201 ProfileVersion | Base thuộc subject; If-Match đúng head; insert version, CAS và outbox cùng giao dịch |
| profileVersion | 200 ProfileVersion | Subject và version khớp; đủ quyền để trả các field trong schema; thiếu quyền dùng DTO khác hoặc từ chối |
| newHypothesis | 201 Hypothesis | Profile cùng subject; ngày/giờ hợp lệ; không chọn giả thuyết vì nội dung report hấp dẫn hơn |
| listHypotheses | 200 HypothesisPage | Cursor gắn tenant/subject/query; thứ tự created_at+ID ổn định; limit 1–100 |
| analyze | 202 AnalysisRun | Release được phép dùng cho phạm vi này; profile/hypothesis cùng subject; mapping tên được xác nhận |
| analysisStatus | 200 AnalysisRun | Actor có quyền subject/run; failure code đã loại dữ liệu nhạy cảm |
| analysisResults | 200 ResultPage | Result cùng run/profile; kiểm envelope và calculation đủ 23 thành phần; cache kiểm lại quyền |
| createReport | 202 ReportAccepted | Run có kết quả đủ điều kiện; cùng subject/version; đủ entitlement và purpose; ID chưa đồng nghĩa published |
| report | 200 L1ReportSnapshot | Đúng 14 section ID, mỗi ID một lần; claim tồn tại và được phép; quyền draft khác published |
| createPlan | 201 Plan | Report cùng subject; mục tiêu tự chọn; 1–3 hành động; không tự thực hiện hành động từ văn bản report |
| checkin | 201 Checkin | Action thuộc plan/subject được phép; ngày theo policy; self-report không thành bằng chứng độc lập |
| reportDiff | 200 ReportDiff | Có quyền cả hai report; cùng subject/scope; phân biệt thay đổi method/input/claim/locale |

Login/IdP, grant management và publication workflow vẫn là điều kiện tiên quyết thuộc catalog 99 API. Môi trường synthetic có principal/grant/release mẫu; không đưa seed vào production. Publish, export và commerce phải có hợp đồng riêng trước khi bật sản phẩm tương ứng.

## Request, lỗi và trạng thái

Server base chứa `/api/v2`; path không lặp prefix. Dùng JSON UTF-8, giới hạn intake đề xuất 32 KiB và array theo schema; từ chối body quá lớn trước parse. Ngày/giờ có validator thực, không chỉ khai báo format. Response lỗi `application/problem+json` có type/title/status/code/request_id/detail đã làm sạch; không trả token, DOB hoặc SQL. Cấu trúc tham khảo [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457.html).

401: session sai/hết hạn; 403: actor thiếu quyền; 404: resource không được phép nhìn thấy; 409: cùng key khác payload hoặc xung đột trạng thái; 412: If-Match sai; 422: dữ liệu/nghiệp vụ không hợp lệ; 429: quota; 503: phụ thuộc tạm không sẵn sàng. Kiểm quyền trước khi trả dữ liệu. 202 chỉ có nghĩa đã nhận job; danh sách result rỗng không được thay bằng kết quả mẫu.

If-Match dùng strong ETag của current subject head. Phiên bản đầu dùng ETag của head rỗng được trả khi tạo Subject. Kiểm lại trong transaction để tránh thay đổi giữa lúc kiểm và ghi. [RFC 9110](https://www.rfc-editor.org/rfc/rfc9110.html) quy định HTTP conditional semantics; ownership và CAS trong DB cần cơ chế riêng.

`ProfileInput` là snapshot đầy đủ theo schema. Adapter patch/legacy phải merge rõ omitted/null trước khi tạo snapshot; không đưa quy ước kế thừa ngầm vào request L1 thiếu field required. Đọc thêm [dữ liệu và giao dịch](DATA_JOBS_MIGRATION.md).

Idempotency key của luồng này dài 16–128 ký tự ASCII; JobEnvelope cũ giữ max 200. Server tạo namespace nội bộ mà không cắt key. Retry cùng payload sau revoke vẫn phải từ chối. Cookie mutation yêu cầu CSRF token cùng origin policy; OAuth callback có giao dịch state/PKCE riêng. Một header đơn lẻ không chứng minh chống CSRF.

## NUM23 adapter và đối chiếu kết quả

`NumerologyCalculation` đóng 23 thành phần và có missing_reasons định kiểu. Adapter mới chuyển birthday sang cấu trúc day/reduction, compound paths sang danh sách component/path; period spans để null vì chưa chốt nguồn cho biên chu kỳ. Đây là biến đổi thiết kế; demo V3 không trả trực tiếp cấu trúc mới. Cần kiểm cả input và result sau chuyển đổi, không bỏ field lạ để che dữ liệu chèn thêm.

Biến thể dùng đúng literal `all_digits` và `reduced_components` của V2/V3. Result ghi cả F002 (tên gốc) và F011 (ngày sinh gốc) nếu đã dùng hai nguồn. Config digest còn ràng buộc mapping, policy và tên đã xác nhận; field IDs không thay digest.

Null phải có lý do khớp thành phần. Y chưa phân loại chỉ làm thiếu thành phần phụ thuộc. Quan hệ value/root/path cần kiểm arithmetic; đủ 14 section nhưng trùng ID vẫn có thể qua schema, nên phải kiểm uniqueness riêng. Chín schema nền không được nới để ví dụ dễ pass.

## Nghiệm thu và bàn giao

Mỗi route cần ca đúng, field lạ, array thay object, ngày sai, sai owner, retry cùng/khác payload, stale version, revoke, hết session, output contract và lỗi không rò dữ liệu. Read route thêm cursor scope; job route thêm duplicate/cancel/race; cookie mutation thêm CSRF/body limit. Chạy qua HTTP adapter và test database thực của môi trường đã chọn. Kiểm schema trong gói kế hoạch không đóng các ca ứng dụng này.

[Matrix 86 API](API_DOMAIN_HANDOFF.md) phân công phần còn lại theo miền; [quy ước nền](DOMAIN_CONTRACT_RULES.md) làm rõ OAuth, D1 CAS, inbox thanh toán, alias, offline và quyền dữ liệu. AF-22 theo dõi việc chuyển từng đặc tả nghiệp vụ thành schema và bằng chứng, không tự cho phép sinh SDK hàng loạt.
