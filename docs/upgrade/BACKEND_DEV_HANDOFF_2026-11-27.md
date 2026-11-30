# Bàn giao hoàn thiện backend Life Code OS — 27/11/2026

Đội backend bắt đầu bằng việc kiểm chứng và hoàn thiện Level 1 trên Worker + D1. Tái sử dụng mã ở nhánh `feat/runtime-trust-core-l1`. Song song, chủ trì từng miền chuẩn hóa 74 API còn lại theo danh mục r3. 25 API Level 1 đã có schema thiết kế và cần đối chiếu với HTTP thực tế. Lịch bên dưới là lịch tương đối kể từ lúc đội nhận việc và có người phụ trách.

## Đường cơ sở để nhận việc

| Phạm vi | Commit | Bằng chứng ngày 27/11 |
|---|---|---|
| Kế hoạch | `3b2c8a935edaf3761fbd815ba0af95e8a5c38f9f` | Nhánh `codex/complete-upgrade-plan-2026-10-20` sạch trước khi ghi bàn giao. Xem [tổng kế hoạch r3](2026-10-30-r3/MASTER_PLAN_RECONCILED.md) |
| Runtime ứng viên | `031f7e0fdc84721dd828ebd390343bf2b6b8ab5d` | Worktree `.worktree/runtime` sạch, nhánh `feat/runtime-trust-core-l1` có bốn commit triển khai và một commit báo cáo trên `99b4027` |
| Kiểm thử cục bộ | Cùng commit runtime | Node v24.22.1, bốn suite, 20 test đạt, 0 lỗi, 0 skip. Chạy trên bản trích `git archive`, gọi Worker handler và dùng SQLite trong bộ nhớ. Kết quả ghi trong [receipt](backend-dev-2026-11-27/BASELINE_TEST.txt) |
| Tích hợp và phát hành | Chờ bằng chứng | Worker với binding D1, IdP, staging, CI, restore và deployment SHA chưa được kiểm trong đợt bàn giao |

Dùng ID của [audit ledger gốc](2026-10-30-r3/CROSS_GENERATION_AUDIT_LEDGER.json) và [hàng đợi AF](2026-10-30-r3/execution/SPRINT_EXECUTION_QUEUE.json) để tra yêu cầu. Bảng mapping trong báo cáo hoàn thành r3 gán lại ý nghĩa một số ID. Ví dụ audit R2 ghi LC-AUD-02 là intake ẩn danh, còn bảng hoàn thành dùng ID đó cho session digest. Duyệt trạng thái từng finding theo nội dung và bằng chứng tương ứng. Giữ báo cáo lịch sử để đối chiếu. HOLD phát hành tiếp tục áp dụng.

## Phiên giao việc đầu tiên

Trong buổi kickoff, Tech Lead chốt người phụ trách và reviewer từng gói, xác nhận runtime SHA hoặc ghi lại kết quả đối chiếu nếu chọn SHA mới. QA chạy lại baseline và mở bảng kết quả theo operation ID. Backend, Data và QA thống nhất fixture giả lập có hai account, hai subject, hồ sơ thiếu dữ kiện và hai request cùng phiên bản gốc. Product và người rà công thức chọn mẫu A/B và quy tắc phải kiểm cho Level 1.

Giao ngay BE-01, BE-02, BE-03, BE-04 và BE-05 để chuẩn bị những phần độc lập. BE-06 bắt đầu đặc tả đồng thời và tích hợp sau khi chốt mô hình dữ liệu. Các gói phụ thuộc chỉ được nghiệm thu khi điều kiện đầu vào đã đạt. Tech Lead giới hạn mỗi người một gói triển khai chính, ghép review liên nhóm và cập nhật ngày giao theo năng lực thực tế sau kickoff.

| Gói | Người thực hiện / reviewer | Phụ thuộc | Đầu ra và cách nghiệm thu |
|---|---|---|---|
| BE-01 Baseline và kiểm thử | Tech Lead + QA / SRE | — | Chốt SHA. Tạo bộ chạy HTTP với Worker và D1 cô lập, migrate từ DB rỗng và từ schema trước nâng cấp. Nộp kết quả test, môi trường, SHA và danh sách chênh lệch giữa code và 25 operation r3. |
| BE-02 Session, tài khoản và IdP | Backend Identity / Security + QA | BE-01 | Hoàn thiện adapter login/callback/logout và chọn kiểu session cho web. Callback hiện trả JSON thành công mà chưa xác minh IdP. Nghiệm thu login hợp lệ, một giao dịch dùng một lần, từ chối callback không hợp lệ, hết hạn, logout và zero writes khi bị từ chối. Kiểm phương án chuyển phiên v1 và tương thích UI. |
| BE-03 Quyền chủ thể, consent và grant | Backend Policy / Security + QA | BE-01, BE-02 | Resolve tenant từ principal, quyền theo tài nguyên và mục đích. Handler tạo subject hiện nhận tenant từ body. Handler check-in cần resolve quyền từ action trước ghi. Nghiệm thu hai account với grant có giới hạn, grant hết hạn/thu hồi, kiểm lại ở job, report và artifact. |
| BE-04 Profile version và hợp đồng HTTP | Backend Data / API + QA | BE-01, BE-03 | Đồng nhất DTO, ngày/giờ/precision, null và trường bị thiếu, strong ETag/If-Match và Problem. Insert version và cập nhật head hiện là hai lần ghi riêng. Nghiệm thu hai request cùng head chỉ một lần thành công, không có version/outbox mồ côi và retry an toàn. |
| BE-05 Công thức, nguồn và fixture | Method Engineer / người rà nguồn + QA | BE-01 | Đối chiếu NUM23, BCLC và quy tắc Tail80 trong LOCK-03/04. So tay A/B, kiểm Y chưa rõ, 11/22/33, 0/5 và đúng variant. Ma trận ghi input, expected, đơn vị, nguồn/trang, variant và rule thiếu. Adapter ngoài Level 1 cần bằng chứng nguồn, quyền và oracle độc lập trước khi mở tính năng. |
| BE-06 Run, outbox và provenance | Backend Jobs / Data + SRE + QA | BE-03, BE-04, BE-05 | Đưa xử lý vào luồng có trạng thái nhận việc, consumer, retry/cancel và khóa lặp lại theo actor/resource/payload. Hiện request gọi orchestrator đồng bộ trước khi ghi outbox. Nghiệm thu giao trùng, mất kết nối sau commit, hủy đang chạy và thu hồi quyền trước xuất kết quả. Gắn claim với input/rule/release. |
| BE-07 Report, revision và kế hoạch hành động | Backend Report / Product + QA | BE-05, BE-06 | Snapshot 14 mục, claim có nguồn, khác biệt theo phiên bản, tối đa ba hành động và check-in theo quyền. Nghiệm thu hai mẫu khác nhau về tính toán và nội dung. Dữ liệu thiếu chỉ ảnh hưởng mục phụ thuộc. Web mobile/desktop nhận cùng DTO, đọc được trạng thái đang xử lý, dữ liệu thiếu và xung đột phiên bản. |
| BE-08 Quyền riêng tư, xóa và restore | Data + Backend / Privacy + SRE + QA | BE-03, BE-06, BE-07 | Handler hiện ghi `completed` ngay sau tombstone. Hoàn thiện coordinator, scope, trạng thái và receipt theo kho. Nghiệm thu chặn truy cập ngay khi tombstone, theo dõi các kho còn chờ và restore không đưa dữ liệu đã xóa trở lại. |
| BE-09 Đóng Level 1 | QA + SRE / Tech Lead | BE-02 đến BE-08 | Chạy smoke UI và kiểm HTTP thật cho 25 operation, migration rehearsal, rollback, đối chiếu schema và tải. Ghi p50/p95, mẫu số, workload, lỗi và ngân sách đã được chốt trước khi chạy staging. Nhận xét release riêng trên đúng candidate. |
| BE-10 API còn lại | Chủ trì từng miền / API + QA | BE-01 để chuẩn bị, BE-03/06/08 theo tài nguyên | Đủ 74 API trong bảng giao việc. Viết schema truyền tải, case hợp lệ/lỗi và triển khai theo nhóm bên dưới. Những điều kiện đặc thù về quyền nguồn, provider, thương mại và dữ liệu được giữ theo từng operation. |

## Nhịp triển khai

| Mốc | Trọng tâm | Điều kiện kết thúc |
|---|---|---|
| Hai ngày làm việc đầu | BE-01 và phân công. Bắt đầu review BE-02 đến BE-05. Điền các chênh lệch HTTP đã thấy | Một SHA chung. Fixture, lệnh chạy và người chịu trách nhiệm có thể kiểm. Ước tính lại việc còn lại dựa trên năng lực đã xác nhận |
| Sprint 1 đề xuất | Session, policy và dữ liệu. Chốt contract với frontend. Rà công thức độc lập | Luồng tạo hồ sơ qua Worker/D1 cô lập có kiểm quyền và tranh chấp phiên bản. Scope IdP đã được quyết định hoặc tính năng login giữ trạng thái chờ |
| Sprint 2 đề xuất | Jobs, report, action và xóa. Bắt đầu thiết kế các API kế tiếp | Demo từ hồ sơ đến report, sửa hồ sơ để so sánh hai phiên bản, revoke, cancel và kiểm restore. Bằng chứng gắn SHA |
| Sprint 3 đề xuất | QA Level 1 và các nhóm API mở rộng đầu tiên | 25 operation được đối chiếu với hợp đồng. Đo tải trên môi trường đã thống nhất và chốt danh sách lỗi còn lại. 74 API có lịch theo miền sau khi owner xác nhận |

BE-10 triển khai theo bốn lượt. Lượt A làm catalog, hồ sơ, quan sát và grant sau khi BE-03/04 chốt. Lượt B làm phân tích, provenance, report/artifact và privacy/offline sau BE-06/07/08. Lượt C làm quản trị phương pháp và tính toán mở rộng sau BE-05/06. Lượt D làm thương mại, hỗ trợ, tự động hóa, Academy, Practice, tổ chức và lãnh thổ theo từng phụ thuộc trong ma trận. Commerce cần provider sandbox và chính sách tiền tệ trước nghiệm thu. Phần có phương pháp thiếu nguồn giữ trạng thái chờ theo từng phương pháp.

## Bàn giao giữa DEV và QA

Mỗi operation trong [ma trận giao việc](backend-dev-2026-11-27/API_ASSIGNMENT.json) có ID, phương thức, đường dẫn, gói chính và tham chiếu hợp đồng. Người nhận cập nhật commit, actual route, migration/binding, trạng thái và link bằng chứng vào ticket của operation. Reviewer kiểm request/response, lỗi, quyền và dữ liệu sau mutation. Mỗi nhóm API list kiểm cursor theo phạm vi. API sửa hoặc chạy nền cần ca retry và tranh chấp tương ứng. Nhánh có thay đổi auth/data dùng fixture tách chủ thể. Reviewer kiểm bằng lệnh trên cùng SHA và ghi môi trường.

Demo bắt buộc gồm hai báo cáo A/B, input thiếu hoặc mơ hồ, grant bị rút giữa job, ghi trùng và xung đột head, phiên bản cũ/mới, xóa và restore. Khi chuẩn bị thương mại, bổ sung tiền tệ/số tiền sai, sự kiện trùng hoặc tới muộn và hoàn tiền. Kế thừa [12 bộ demo R2](2026-10-29-r2/execution/DEV_HANDOFF.md) và bổ sung bằng chứng trên đúng ứng viên.

Nghiệm thu backend hoàn chỉnh theo phạm vi từng đợt gồm adapter chạy trong môi trường đã chọn, đối chiếu hợp đồng, logic có oracle và quyền nguồn, tích hợp với consumer, diễn tập vận hành và hồ sơ lỗi còn mở. Phát hành production đánh giá theo môi trường, deployment SHA, rollout/rollback và phê duyệt tương ứng.
