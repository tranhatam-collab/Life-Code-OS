# Life Code OS Bộ kế hoạch nâng cấp

**Bàn giao DEV sẵn sàng nhận việc ngay (cập nhật 19/12/2026 · Runtime `94e750f` · Trạng thái phát hành `HOLD`).** Mở **[START_HERE_DEV_TEAMS.md](dev-handoff-2026-12-15/START_HERE_DEV_TEAMS.md)** trước · [Lộ trình 4 Sprint](dev-handoff-2026-12-15/SPRINT_EXECUTION_ROADMAP.md) · [Team 1 Runbook & 15 Tickets](dev-handoff-2026-12-15/TEAM_1_RUNBOOK_AND_TICKETS.md) · [Team 2 Runbook & 14 Tickets](dev-handoff-2026-12-15/TEAM_2_RUNBOOK_AND_TICKETS.md) · [Hợp đồng API & DTO](dev-handoff-2026-12-15/API_AND_DTO_CONTRACT_QUICKREF.md) · [Hợp đồng Universe.iai.one](dev-handoff-2026-12-15/UNIVERSE_FEDERATION_CONTRACT_V1.md) · [Phiếu chốt nhanh Founder Q1–Q53](dev-handoff-2026-12-15/FOUNDER_DECISION_FASTTRACK.md) · [Roster & Mẫu nộp bài](dev-handoff-2026-12-15/SUBMISSION_AND_ROSTER_TEMPLATE.md).
*(Hồ sơ kiểm duyệt nền 15/12 giữ nguyên: [README.md](dev-handoff-2026-12-15/README.md) · [Ma trận gốc](dev-handoff-2026-12-15/DELIVERY_MATRIX.json) · [Báo cáo 15/12](dev-handoff-2026-12-15/COMPLETION_AND_VERIFICATION_2026-12-15.md)).*

**Điều phối backend sau kiểm tra độc lập ngày 27/11/2026.** [Kết luận và giao việc](backend-dev-2026-11-27/INDEPENDENT_AUDIT_AND_ASSIGNMENT.md) · [Board theo dõi BE-01…BE-10 và 99 API](backend-dev-2026-11-27/INDEPENDENT_COMPLETION_BOARD.json). Trạng thái phát hành HOLD.

**Giao việc backend ngày 27/11/2026.** Mở [kế hoạch nhận việc và nghiệm thu](BACKEND_DEV_HANDOFF_2026-11-27.md), [ma trận 99 API](backend-dev-2026-11-27/API_ASSIGNMENT.json), [audit verdict](backend-dev-2026-11-27/AUDIT_VERDICT_2026-11-27.md) và [dev-loop](backend-dev-2026-11-27/DEV_LOOP_PLAN.md). Chặng đầu tập trung khép Level 1 trên nhánh runtime hiện có. Release vẫn HOLD.

**Điểm điều phối hợp nhất mới nhất `2026-10-30-r3`:** mở [tổng kế hoạch đối chiếu toàn hệ thống](2026-10-30-r3/MASTER_PLAN_RECONCILED.md), [hướng dẫn bắt đầu theo vai trò](2026-10-30-r3/README.md), [đặc tả P0 Containment](2026-10-30-r3/backend/P0_CONTAINMENT_IMPLEMENTATION_SPEC.md) và [hàng đợi Sprint 28 gói AF](2026-10-30-r3/execution/SPRINT_EXECUTION_QUEUE.json). Bản này khóa 5 định hướng kiến trúc Chặng 1–2 (`LOCK-01..05`), hoàn thiện 25 thao tác OpenAPI cho lát cắt Level 1, hợp nhất 53 quyết định (`Q1–Q53`) và chuẩn hóa 26 finding (`LC-AUD` + `V2-AUD` + `NEW-AUD`) mà không sửa đổi byte của bất kỳ bản cũ nào dưới đây.

**Điểm bắt đầu cập nhật 30/10/2026:** [tổng kế hoạch bổ sung sau audit](2026-10-29-r2/MASTER_PLAN.md), [nghiên cứu và bàn giao](2026-10-29-r2/RESEARCH_AND_HANDOFF_REPORT.md), [28 gói DEV](2026-10-29-r2/execution/DEV_HANDOFF.md). Áp dụng cùng bản hợp nhất bên dưới; toàn bộ nguồn/bản cũ được giữ. Các finding chưa có patch/test runtime vẫn OPEN.

**Bản điều phối hiện tại ngày 29/10/2026:** mở [tổng kế hoạch](2026-10-29/MASTER_PLAN.md), [START HERE](2026-10-29/START_HERE.md) và [báo cáo bàn giao](2026-10-29/INTEGRATION_AND_DEV_HANDOFF_REPORT.md). Nguồn V2/V3 và lời bàn giao được giữ nguyên tại [sources/2026-10-29](sources/2026-10-29/), có receipt và SHA từng tệp. Bộ local 20/10 phía dưới được giữ nguyên 216 tệp; các bổ sung UPG được đưa vào backlog mới, không bị thay bằng V3.

Cập nhật ngày 20/10/2026 theo yêu cầu nâng cấp toàn bộ tài liệu và chuẩn bị phát triển.

Mở [bộ hợp nhất hiện tại](2026-10-20/README.md) hoặc [cổng tra cứu ngoại tuyến](2026-10-20/INDEX.html). Đội DEV bắt đầu tại [hướng dẫn nhận việc](2026-10-20/00_Doc_truoc/DEV_START_HERE_2026-10-20.md).

Gói gốc 11/10 được giữ nguyên tại [sources/2026-10-11](sources/2026-10-11/). `SOURCE_RECEIPT.json` ghi SHA-256 từng tệp, checksum ZIP và đối chiếu ZIP với thư mục người dùng cung cấp. Không chỉnh tệp trong khu nguồn để làm nó thành tài liệu mới.

Kế hoạch audit trước vẫn nằm tại [docs/audit](../audit/). Các tài liệu sản phẩm, thuật toán và handover cũ trong Git vẫn được giữ. Thứ tự áp dụng và mâu thuẫn được ghi trong [Document Authority](2026-10-20/00_Doc_truoc/DOCUMENT_AUTHORITY.md).

Bộ tài liệu mới chuẩn bị công việc và demo tổng hợp. Phê duyệt sản phẩm, phương pháp, quyền nguồn, ngân sách, nhà cung cấp và phát hành là các quyết định riêng có receipt. Trạng thái release vẫn HOLD cho tới khi đóng đủ gate theo đúng môi trường và artifact.
