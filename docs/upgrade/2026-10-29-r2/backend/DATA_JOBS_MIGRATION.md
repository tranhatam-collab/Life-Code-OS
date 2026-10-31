# Dữ liệu, tác vụ và chuyển đổi

## Ranh giới triển khai

Ứng dụng hiện tại dùng Worker/D1; bản thiết kế có Trust Core/PostgreSQL/IdP/object storage. Chưa có quyết định chuyển toàn bộ sang nền tảng mới. Đề xuất hai bước: containment trên hệ hiện có trước; slice mới dựng repository interface và môi trường synthetic, sau đó so phương án D1 với PostgreSQL bằng transaction, tenant isolation, restore, chi phí và năng lực vận hành. Không viết migration PostgreSQL rồi coi đã tương thích D1.

## Mô hình và invariant

Giữ registry 41 entity cũ; chín bảng V2/V3 là mở rộng có mapping. Phần giao ngay:

| Entity | Khóa và invariant | Vòng đời |
|---|---|---|
| Account | IdP issuer+subject unique; không dùng email làm identity bất biến | active/suspended/deleted |
| Subject | tenant_id+subject_id; account owner riêng; type self/third_party | active/restricted/deleting/deleted |
| ProfileVersion | immutable version_id, parent_version_id, subject_id, input_digest | tạo mới, không UPDATE nội dung |
| BirthHypothesis | gắn đúng profile version, precision, calendar, nguồn, UTC candidates | unresolved/selected/rejected; chọn không xóa lịch sử |
| Grant | subject+grantee+purpose+field set+expiry+revision | active/revoked/expired |
| MethodRelease | method/version/config/source/table/code digests | draft/reviewed/released/frozen/withdrawn |
| AnalysisRun | subject+version+method versions+purpose+policy revision | queued/running/succeeded/partial/failed/cancelled |
| MethodResult/Claim | immutable result; claim_type, source_refs, dependency edges | readable theo quyền hiện tại |
| ReportSnapshot | exact content tree, template/model versions, review digest | draft/in_review/published/withdrawn |
| Action/Checkin | goal chủ thể đã chọn, due date, measurable outcome | proposed/accepted/paused/done |
| Artifact | private object key, content digest, expiry, report revision | queued/ready/expired/revoked |
| DeletionJob | scope receipt và child jobs; tombstone epoch | requested/blocked/running/verified |

Mọi foreign key nhạy cảm kèm tenant/subject hoặc kiểm composite ownership trước join. Không lọc sau khi query toàn tenant. Nếu chọn PostgreSQL RLS, role runtime không là owner hoặc BYPASSRLS; test quyền với đúng role thực. Unique/FK có thể vượt row security, nên thông báo lỗi không tiết lộ sự tồn tại tài nguyên tenant khác. [PostgreSQL row security](https://www.postgresql.org/docs/current/ddl-rowsecurity.html).

## Cập nhật và cạnh tranh

Request tạo version mang base_version_id và If-Match. `ProfileInput` của luồng L1 là snapshot đầy đủ theo schema: thiếu field required bị từ chối, không tự kế thừa. Riêng adapter intake/patch legacy phải phân biệt field không gửi = kế thừa; explicit null = yêu cầu xóa trường được phép; chuỗi rỗng không tự thành null. Adapter tạo snapshot hoàn chỉnh sau khi merge và validate, rồi mới gọi dịch vụ tạo version. Calendar/DOB thay đổi tạo version mới, kiểm exact-date hoặc interval; leap day và độ chính xác ngày/tháng/năm tách biệt. CAS parent, insert version và outbox phải cùng một transaction; hai yêu cầu cùng parent chỉ một được cập nhật head, yêu cầu còn lại nhận 412 hoặc 409 có hướng dẫn tải lại. Report cũ vẫn là snapshot nhưng quyền tải phải xét lại.

Với D1, phải chứng minh trường hợp CAS cập nhật không hàng làm toàn bộ mutation thất bại, không chỉ kiểm changes sau commit. Chi tiết nghiên cứu và ca nghiệm thu ở [quy ước hợp đồng miền](DOMAIN_CONTRACT_RULES.md).

## Idempotency, queue và partial result

Đề xuất khóa 16–128 ASCII ký tự, không cắt; scope tenant+actor+operation+resource+key; payload canonical digest không gồm timestamp/request-id do server phát sinh. Cùng khóa/cùng digest replay kết quả vẫn kiểm quyền hiện tại; cùng khóa/khác digest → 409. TTL đề xuất 24 giờ cho intake/analysis, riêng thanh toán theo provider và thời gian đối soát; quá TTL không hứa exactly-once nếu client tạo lại key. DB unique key và transaction bảo vệ tác dụng; queue ít nhất một lần, consumer dùng effect_key/idempotent transition, không chỉ cờ trong RAM.

Một bundle có result từng module: succeeded/not_applicable/failed/cancelled với reason; một module invalid input trả error của module, không mất các kết quả độc lập khác nếu policy cho partial. Auth failure hoặc revoked subject chặn toàn bundle. DAG lỗi dependency đánh `blocked_dependency`, không tạo result giả. Cancel chuyển trạng thái qua CAS; callback tới muộn không publish; revoke/freeze được kiểm cả khi enqueue, execute, cache read, render và download. Retry transient tối đa 3 lần với backoff+jitter là đề xuất, lỗi schema/quyền không retry tự động.

Cache key gồm tenant/subject/profile digest/hypothesis/method+table+config versions/purpose/locale; authorization revision không thay được việc recheck quyền. Không reuse private result của subject khác dù DOB giống nhau. Cache chứa nhận định cá nhân phải có deletion index.

## Migration và kiểm tra tổng số

1. Inventory read-only: số account/profile/session/results, orphan FK, duplicate IDs, null/invalid expiry, birth precision và nguồn field; không đọc secret ra report.
2. Chốt mapping nguồn→đích và quarantine reason cho từng loại hàng. Không tự gán account cho profile mồ côi từ tên/email gần giống.
3. Rehearsal trên synthetic/anonymized approved dataset; lấy count/hash theo partition; thử restart sau mỗi checkpoint, duplicate delivery, error queue và quota.
4. Expand schema, backfill theo batch checkpoint, compare source valid = migrated+quarantined+excluded(reason), không chỉ compare tổng số. Quarantine có owner và thời hạn xử lý.
5. Shadow read chọn mẫu theo risk; không dual-write vô thời hạn. Cutover cần journal/outbox, freeze window và reconciliation cuối. Contract tương thích phải qua integration test trước flag switch.
6. Restore rehearsal ở môi trường cách ly: phục hồi backup nhưng áp deletion/revocation tombstone ledger mới hơn trước khi mở đọc. Kết quả RPO/RTO đo được; mục tiêu pilot đề xuất RPO≤24h/RTO≤4h phải được owner chấp nhận.

## Xóa, quyền và nhật ký

Deletion graph đi qua profile versions, results, claims, report objects, embeddings, exports, queues, caches và processors. Audit metadata tối thiểu được giữ theo lịch đã duyệt, không giữ nguyên DOB/narrative trong log. Không dùng TTL cache làm cơ chế revoke duy nhất. Signed URL đã cấp có cửa sổ rủi ro; proposal TTL≤60 giây và proxy authorization cho nội dung cần revoke ngay. Chọn chính sách offline rõ ràng: v1 chỉ cache shell/public và draft synthetic, không hứa xóa tức thì bản đã tải về thiết bị ngoại tuyến.
