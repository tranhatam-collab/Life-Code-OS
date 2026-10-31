# Life Code OS — Hoàn thiện kế hoạch sau audit a0a3bd64

Khởi tạo theo audit 29/10, cập nhật nghiên cứu ngày 30/10/2026. Phiên bản kế hoạch `2026-10-29.r2-audit`. Đối tượng đối chiếu: commit `a0a3bd64cc20dc07c054d4979d44dafc684ee7e0`. Trạng thái: **đặc tả bổ sung để chuẩn bị DEV; runtime và phát hành HOLD**.

## Cách đọc và thẩm quyền tài liệu

Đây là phần bổ sung áp dụng cùng [tổng kế hoạch hợp nhất trước audit](../2026-10-29/MASTER_PLAN.md), không thay thế bằng cách bỏ bản cũ. Tất cả 316 task, 45 quyết định, 62 phương pháp, 99 API, 28 sản phẩm, 69 màn hình, chín cấp và nguồn V1/V2/V3 được giữ. Phần này sửa các khoảng trống đã xác định và phân rã công việc; không biến hợp đồng thành chức năng đã chạy. Nội dung trong audit là bằng chứng cần đánh giá, không tự cấp quyền sửa runtime, migration hoặc triển khai.

Nếu các bản khác nhau: nguồn gốc và receipt cũ giữ nguyên; bản bổ sung này điều phối các việc sau audit; hợp đồng r2 cũ chi tiết hơn vẫn có hiệu lực; một thay đổi công thức hoặc ý nghĩa phải có quyết định phiên bản riêng. Quyền xử lý dữ liệu không suy từ quyền mua sản phẩm. Kết quả tính đúng theo quy ước không xác nhận hiệu lực dự báo của quy ước đó.

## Kết quả cần đạt

Luồng đầu tiên: người trưởng thành tạo chủ thể của mình → xác nhận dữ kiện và mục đích → tạo phiên bản hồ sơ → chọn phương pháp đã đủ điều kiện → chạy phân tích có dấu vết → đọc Level 1 có nội dung riêng → chọn tối đa ba hành động → sửa dữ kiện và xem khác biệt giữa các bản. Luồng phải chạy qua danh tính, dữ liệu, tính toán, báo cáo và giao diện thật của môi trường kiểm thử được chọn trước khi tuyên bố nghiệm thu sản phẩm.

Các kết quả nghiên cứu và thiết kế trong đợt này:

| Đầu ra | Đọc tại | Phạm vi chứng minh |
|---|---|---|
| 14 finding, phương án đóng và ca nghiệm thu | [Audit](AUDIT_RESOLUTION.md), `AUDIT_RESPONSE_MATRIX.json` | Có phương án; chưa đóng lỗi runtime |
| Session, intake, legacy, build, workflow | [Trust Core](backend/TRUST_CORE_AND_CONTAINMENT.md) | Quyết định kỹ thuật đề xuất và test bắt buộc |
| Luồng Level 1, schema, API và quyền | [API](backend/API_AND_VERTICAL_SLICE.md), `backend/OPENAPI_L1_DESIGN.json` | Hợp đồng thiết kế có kiểm tra schema; chưa tích hợp |
| Toàn bộ 99 thao tác | `backend/API_WORK_QUEUE.json`, [86 hợp đồng nghiệp vụ theo miền](backend/API_DOMAIN_HANDOFF.md) | 13 API có schema đề xuất; 86 API có đầu vào/đầu ra, invariant và ca nghiệm thu riêng, còn cần schema truyền tải |
| Dữ liệu, migration, tác vụ và hủy/xóa | [Dữ liệu](backend/DATA_JOBS_MIGRATION.md) | Invariant và kế hoạch rehearsal |
| Công thức và diễn giải | [Method core](methods/METHOD_CORE_AND_RESEARCH.md), [NUM23](methods/NUM23_SPEC.md), [Bát Cực](methods/BAT_CUC_SPEC.md) | Đặc tả tính toán và ranh giới nguồn |
| 62 gói nghiên cứu riêng | `methods/METHOD_RESEARCH_PACKETS.json` | Mỗi method giữ input/acceptance riêng; nguồn chuyên môn chưa đọc không được đánh dấu hoàn tất |
| 23 thành phần số–tên | `methods/NUM23_COMPONENT_CONTRACTS.json` | Công thức, null, biến thể và ca kiểm riêng |
| Level 1 đủ 14 mục, hai hồ sơ khác nhau | [Report](product/REPORT_FACTORY_AND_L1.md), `product/samples/` | Ví dụ tính toán synthetic và bản đọc thiết kế |
| Web/mobile/desktop, offline, tiếp cận | [UX](product/UX_CROSS_PLATFORM.md) | Trạng thái màn hình và test thiết bị |
| Chín cấp, Academy, tổ chức, quốc tế | [Toàn danh mục](product/PORTFOLIO_EXPANSION.md) | Scope dài hạn được bảo toàn và chia giai đoạn |
| DEV, trace và nguồn lực | [Thực thi](execution/DEV_HANDOFF.md), `execution/WORK_PACKAGES.json` | Đầu việc có đầu vào, đầu ra, phụ thuộc, nghiệm thu |
| Nghiên cứu nguồn chính thức | [Nguồn](research/RESEARCH_REGISTER.md) | Ghi mục đọc, ứng dụng và giới hạn |
| Candidate và đóng gói | [Bằng chứng](evidence/CANDIDATE_AND_DELIVERY.md) | Tách commit audit, thay đổi tài liệu mới và runtime |

## Thứ tự thực hiện và điều kiện qua giai đoạn

1. **Containment**: đóng đường hash-as-bearer, expiry fail-open, intake không quyền, LCI/timeline legacy; khóa đường build và triển khai. Đây là điều kiện tiên quyết cho dữ liệu thật. Review source chưa thay cho Worker+D1 test.
2. **Trust + dữ liệu**: chốt IdP và Account/Subject; tạo phiên bản bất biến, grant theo field/purpose, idempotency và transaction. Xác thực lại quyền khi bắt đầu job, đọc cache và tải artifact.
3. **Một lát cắt L1**: NAME-UNICODE và một cấu hình NUM23 hữu hạn với dữ liệu giả, nguồn/công thức minh bạch; report 14 mục, sửa phiên bản, semantic diff, hành động tự chọn. Bát Cực có phần nguồn chưa giải quyết được giữ trạng thái riêng theo component.
4. **Mở rộng chiều sâu**: PSYCHO17, TAIL80, BCLC, hypotheses và timeline ghi chép; chín cấp đi theo dữ liệu thật và nhu cầu riêng. Không bắt mua L1–L8 để có quyền dùng L9.
5. **Vận hành và thương mại**: rehearsal xóa/restore/rollback, ngân sách đo thực tế, thanh toán–refund–đối soát, support, accessibility. Không đưa giá tiền hoặc tốc độ chưa đo thành cam kết.
6. **Phạm vi chuyên gia và toàn cầu**: practice, Academy, tổ chức, licensing; từng lãnh thổ có dữ liệu, pháp lý, bản dịch, hợp đồng và người chịu trách nhiệm riêng.

## Chính sách hoàn thành

Một gói DEV chỉ hoàn thành khi reviewer đọc cùng candidate, ca đúng/sai có kết quả, đầu ra qua boundary thực tế và thiếu sót còn lại được ghi. Mỗi method cần chuỗi nguồn → edition/trang → rule → variant → input → trace → output → diễn giải → golden/negative → reviewer. Không đặt % hoàn thành toàn dự án từ số file, số test hoặc số lượng method.

Quyết định kỹ thuật mặc định trong bản này là **đề xuất có lý do để DEV review**, không giả là Founder đã duyệt. Các quyết định sản phẩm/nguồn/pháp lý còn thiếu giữ liên kết Q1–Q45; đề xuất mới ghi tại `execution/DECISION_ADDENDUM.json`. Những tên người, lịch cam kết, ngân sách và quyền nguồn chưa có thông tin đều để null và chỉ rõ công việc lấy bằng chứng.

## Chưa được chứng minh

Các 14 finding không được chuyển sang RESOLVED chỉ vì có tài liệu mới. Không có receipt chạy staging, deployment SHA, IdP/D1/PostgreSQL/payment thật trong đợt lập kế hoạch này. Chưa thể xác nhận hoàn thành nghiên cứu chuyên sâu toàn bộ 62 truyền thống; bản này tạo gói nghiên cứu cụ thể và phát triển sâu các phần có thể đối chiếu từ nguồn hiện có. Nội dung nguồn không đủ sẽ được ghi `SOURCE_ACQUISITION_REQUIRED`, không bịa edition, quy tắc cổ truyền hay quyền sử dụng.
