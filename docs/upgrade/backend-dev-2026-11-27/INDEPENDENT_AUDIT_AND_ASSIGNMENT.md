# Kiểm tra độc lập và lệnh giao việc backend — 27/11/2026

**HOLD.** Ưu tiên P0 là chặn quyền vận hành khỏi session người dùng, ràng buộc bản hồ sơ và kết quả theo chủ thể, vô hiệu hóa xác thực giả lập ngoài test và chỉ công bố xóa hoàn tất khi đã xác minh từng kho. Giữ BE-01…BE-10 mở trên bảng giao việc hiện hành.

## Danh tính và bằng chứng

| Phạm vi | Nguồn |
|---|---|
| Repo | `tranhatam-collab/Life-Code-OS`, root thật `/Users/tranhatam/Documents/Devnewproject/Life-Code-OS` |
| Kế hoạch | `codex/complete-upgrade-plan-2026-10-20` tại `3b2c8a935edaf3761fbd815ba0af95e8a5c38f9f`, có thay đổi local |
| Runtime | `.worktree/runtime`, `feat/runtime-trust-core-l1`, HEAD `031f7e0fdc84721dd828ebd390343bf2b6b8ab5d`, cùng runtime patch chưa commit |
| Receipt chạy lại | [Log 30 test](independent-evidence/TEST_RUN.txt), [hash nguồn đã chạy](independent-evidence/RUNTIME_INPUTS.sha256), [rehearsal SQLite](independent-evidence/MIGRATION_SQLITE.json) |
| Bằng chứng chưa có | Worker/D1 provider thật, IdP sandbox, CI theo ứng viên, staging, backup restore qua provider, production deployment và sign-off |

Tái chạy bảy suite qua Node trong bản sao của commit và các file Worker đang thay đổi. Cả 30 test đạt, 0 lỗi, 0 skip. Hai đường chạy migration SQLite đều tạo 23 bảng. Rehearsal hiện kiểm migration và danh sách bảng. Vẫn cần chứng minh dữ liệu legacy có sẵn được bảo toàn, chạy lại an toàn và hồi phục khi lỗi giữa chừng.

## Đối chiếu báo cáo với mã và nội dung

| Gói | Kết luận độc lập | Bằng chứng còn thiếu |
|---|---|---|
| BE-01 | `VERIFIED_WORKTREE_ONLY`. Có harness và hai đường migration. `l1-route-diff.mjs` dò chuỗi trong mã, kể cả ID và đoạn đầu đường dẫn | HTTP thật cho từng operation, D1, migration có dữ liệu cũ, hậu kiểm dữ liệu và rehearsal rollback |
| BE-02 | `CONTRADICTED` nếu hiểu DONE_LOCAL là hoàn thành xác thực. `v2-router.mjs` có đường mock làm mặc định và callback chưa thực hiện xác minh IdP thật | Hành vi từ chối theo mặc định khi cấu hình thiếu/sai, transaction một lần, kiểm danh tính, phát hành và thu hồi session từ IdP thật |
| BE-03 | `VERIFIED_WORKTREE_ONLY` cho tenant do server chọn và ca grant check-in. `CONTRADICTED` cho cách ly đầy đủ. Một số thao tác run/profile và tuyến vận hành thiếu kiểm quyền theo tài nguyên. Review grant thấy các điều kiện wildcard và expiry/purpose còn rộng hơn thiết kế | Policy tập trung, ràng buộc account/tenant/subject/profile/hypothesis, quyền trên mọi đọc/ghi/job/artifact và kiểm lại sau revoke |
| BE-04 | `VERIFIED_WORKTREE_ONLY` cho ca cạnh tranh hiện có. `CONTRADICTED` cho ghi nguyên tử. Handler insert trước, cập nhật head sau, rồi dọn version thất bại. If-Match còn tùy trường hợp trong khi schema yêu cầu | Một giao dịch D1 và kiểm lỗi ở khoảng giữa các lần ghi, ETag và request schema thống nhất, không mất dữ liệu khi client retry |
| BE-05 | `VERIFIED_WORKTREE_ONLY` cho bốn fixture. `CONTRADICTED` nếu coi đủ oracle. Test NUM23 chỉ đọc một phần expected. Ca Bát Cực 0/5 kiểm cờ provenance thay cho từng cặp và coverage | Mẫu A/B tính tay với trace đầy đủ, Y chưa rõ, 11/22/33, số 0/5, Tail80, nguồn/trang, variant và người rà độc lập |
| BE-06 | `VERIFIED_WORKTREE_ONLY` cho enqueue và drain local. `CONTRADICTED` cho consumer vận hành hoàn chỉnh. Tìm thấy các lời gọi drain từ HTTP, chưa thấy Worker trigger hoặc queue consumer trong ứng viên. Worker lấy việc chưa có cơ chế claim độc quyền được kiểm. Quyền hiện tại và trạng thái sau hủy chưa được kiểm đủ trước ghi kết quả, claims và outbox | Công việc tự chạy qua binding, lease/retry, idempotency theo phạm vi và payload, hủy/thu hồi trong lúc chạy, ghi kết quả và hiệu ứng nhất quán |
| BE-07 | `VERIFIED_WORKTREE_ONLY` cho trả report và text diff. Test diff chỉ kiểm tiêu đề. Orchestrator có claim dùng confidence 1.0 và tiêu đề mang nghĩa dự báo. Schema thiết kế yêu cầu `createReport` trả 202, suite smoke trông đợi 201 | Nội dung được duyệt theo section ID và claim, chênh lệch A/B và revision đúng nghiệp vụ, kiểm đầu vào thiếu, bỏ diễn giải quá mức và thống nhất status/DTO với UI |
| BE-08 | `CONTRADICTED` cho xóa/restore thực. `advanceDeletionJob` đổi trạng thái kho và tự ghi biên nhận irreversible mà chưa thực hiện purge hoặc kiểm lại kho. Test chỉ xác nhận trạng thái và cờ do chính hàm đó ghi | Có thao tác đọc lại từ từng kho, receipt từ adapter tương ứng, xử lý lỗi từng kho, replay và restore từ bản sao sau khi áp tombstone |
| BE-09 | `VERIFIED_WORKTREE_ONLY` cho smoke SQLite. `CONTRADICTED` nếu coi là đối chiếu đủ 25 operation. Assertion hiện chỉ yêu cầu tối thiểu 20 lần đo. Local p95 đo trong process | Bộ kiểm khớp đúng 25 ID, status/headers/body/negative theo r3, latency theo workload, staging và evidence cùng SHA |
| BE-10 | `VERIFIED_CURRENT` đủ 74 file có ID, không thiếu so với danh mục. Cả 74 có ghi stub. Sáu mục commerce gắn WAITING_PROVIDER. OpenAPI mở rộng dùng response placeholder | Schema request/response đủ, policy, lỗi, adapter và test qua HTTP cho từng operation. Có thể làm schema, ledger giả lập và kiểm offline commerce trước khi có sandbox |

## Giao việc và điều kiện đóng

| Gói | Chủ trì / kiểm độc lập | Thứ tự và đầu ra |
|---|---|---|
| BE-01 | Tech Lead + QA / SRE | Bắt đầu ngay. Khóa commit và hash, gắn owner thật, dựng D1 cô lập. Nộp fixture legacy, before/after, log migration và route matrix |
| BE-02 | Backend Identity / Security + QA | P0. Cô lập mock. Hoàn thiện IdP adapter, trạng thái một lần và session. Nộp kết quả test quyền, expiry, revoke, cấu hình thiếu và sandbox |
| BE-03 | Backend Policy / Security + QA | P0. Cô lập thao tác vận hành. Áp policy cho subject, profile, run và grant. Nộp ma trận hai account, phạm vi mục đích, kết quả truy cập sau thu hồi và không có hiệu ứng ngoài phạm vi |
| BE-04 | Backend Data / QA | Sau khi BE-03 chốt model. Làm transaction profile/head, kiểm strong ETag và schema. Nộp dữ liệu trước/sau và ca tranh chấp, lỗi giữa chừng, retry |
| BE-05 | Method Engineer / reviewer chuyên môn + QA | Bắt đầu song song. Duyệt từng quy tắc, ma trận kỳ vọng độc lập và nguồn. Chặn diễn giải ngoài phạm vi nguồn. Nộp fixture chạy được có assertion cho mọi expected |
| BE-06 | Backend Jobs + SRE / QA + Security | Sau policy, dữ liệu, công thức. Gắn consumer và xử lý failure/race. Nộp job transition, bằng chứng duy nhất cho từng hiệu ứng và hàng đợi thực/giả lập được ghi rõ |
| BE-07 | Backend Report + Product / reviewer nội dung + QA | Sau BE-05/06. Review cả 14 mục, provenance và revision. Nộp hai report A/B, dữ liệu thiếu và phiên bản sửa. Chứng minh câu chữ thay đổi đúng phần phụ thuộc, không có dự đoán hoặc xác suất thiếu căn cứ |
| BE-08 | Data + Privacy + SRE / QA độc lập | P0. Sửa trạng thái hoàn tất và phạm vi điều phối trước. Hoàn thiện adapter xóa theo inventory cùng BE-06/07. Nộp kiểm đọc lại từng kho, replay, partial failure và restore |
| BE-09 | QA + SRE / Tech Lead | Chạy sau khi các phạm vi trên có ứng viên. Nộp 25 kết quả riêng, CI/staging/restore và benchmark gắn commit. PASS cục bộ luôn ghi rõ môi trường |
| BE-10 | Chủ trì 12 nhóm miền / API Lead + QA | Chuẩn hóa 74 API ngay theo từng hàng trong board. Lượt A→D giữ thứ tự thiết kế. Các blocker provider ghi theo thao tác và điều kiện tích hợp thực. Nộp schema, implementation và receipt độc lập theo ID |

Trong lần nhận việc đầu tiên, Tech Lead điền tên người làm và reviewer vào board, rồi chốt mốc theo năng lực thật. Điều phối tiếp từ P0 đến Level 1. Các miền ngoài Level 1 tiến hành schema song song và chỉ mở tích hợp theo các phụ thuộc đã khóa.

Mỗi lần giao hoặc đổi trạng thái, cập nhật một hàng với yêu cầu, commit/digest, môi trường, lệnh và kết quả, dữ liệu trước/sau khi có mutation, phần thiếu và reviewer. Người review chạy lại từ cùng ứng viên. Hạng mục còn dựa vào stub giữ OPEN. Hạng mục thiếu quyền provider giữ bước tích hợp ở WAITING với owner và điều kiện gỡ. Trạng thái hoàn thành của báo cáo cũ vẫn tra được trong hồ sơ lịch sử. [Bảng điều phối hiện hành](INDEPENDENT_COMPLETION_BOARD.json)
