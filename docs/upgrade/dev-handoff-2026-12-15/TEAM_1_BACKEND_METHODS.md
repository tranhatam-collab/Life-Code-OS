# Giao việc Team 1 · Nền tảng, backend và phương pháp

**Đợt đầu.** Trưởng nhóm nhận snapshot runtime trong biên nhận ngày 15/12, tạo nhánh công việc từ commit đã kiểm và nhập lại 12 file WIP có đối chiếu hash. Một người phụ trách P0 dữ liệu/quyền, một người phụ trách kernel/method nếu đội có đủ năng lực. Team 1 giữ quyền sửa runtime, API, migration, job, method, fixture tính toán và CI/build. Khi hợp đồng thay đổi, gửi diff schema, ví dụ đúng/sai và cách tương thích cho Team 2 trước khi thay consumer. [Kế hoạch điều phối](README.md) · [Ma trận giao việc](DELIVERY_MATRIX.json)

| Việc | Đầu ra cần nộp | Nghiệm thu |
|---|---|---|
| Bản nền Phase 1 | SHA, diff từ remote, manifest runtime, dependency lock, báo cáo sai lệch suite giữa hai snapshot | Chạy test:all trên ứng viên sạch. Xem từng ca được bỏ với lý do và ca nghiệp vụ giữ lại. Số test cũ nằm trong phạm vi snapshot cũ. |
| Trust Core, policy, dữ liệu, jobs | Phiên thật, scope tenant/subject, bản hồ sơ bất biến, key/payload digest, consent + lease, outbox và xóa | Hai chủ thể, quyền thu hồi giữa job, replay cùng/khác payload, tranh chấp profile head, retry sau lỗi, kế thừa dữ liệu cũ, artifact riêng và khôi phục có tombstone. Dùng binding D1/IdP của môi trường kiểm được phép. |
| Kernel Astro-Chrono | API nhận date/time/zone/precision/candidate/source, catalog cấu hình, version và sai số cho từng oracle | Gap/fold, lịch âm Việt Nam tháng nhuận, JDN, tiết khí ngay hai phía điểm cắt, longitude, TT/UT và frame. Test tách timestamp thiếu và moment xác định. Mỗi sai lệch lưu input, output, tolerance và nguồn. |
| Lõi phương pháp | Giải DEC15-01, hồ sơ NUM23 và BCLC, triển khai theo nhóm trong ma trận | NUM23 có đúng 23 cấu phần và dấu vết từng bước. Tên Unicode giữ dạng gốc và quy tắc ánh xạ. Bát Cực giữ 0/5 và vị trí, bridge diagnostic ngoài coverage, nguồn mâu thuẫn trả unresolved. PSYCHO17 và Tail80 khóa working numbers, biến thể và quy tắc dư 0. |
| Method mới | Adapter cho Bát Tự, Tử Vi, Human Design/Gene Keys, Maya/Dreamspell, Western Astrology/Jyotish, Dịch, Name Linguistics, Kỳ Môn/phong thủy và phản tư tượng trưng. Mở rộng tiếp 62 packet nguồn theo ledger | Mỗi method có nguồn/edition, quyền, variant, input contract, output contract, golden độc lập và trạng thái availability. Các ngành có quy ước khác nhau lưu nhánh riêng. Chứng minh một registry/display flow thay cho gọi hàm trực tiếp. |
| API và report pipeline | Rà 25 L1, phân công 74 mở rộng, schema, lỗi, authorization, provenance, report factory, export signed scope | Xác minh từng method/path/status/body/header và side effect. Giao fixture/versioned contract cho Team 2. Report A/B truy được dữ kiện, rule, release. Rehearsal/export và mã băm lồng phải có ca đúng/sai. |
| Thương mại và vận hành | Ledger, webhook adapter, price/currency, entitlement, sandbox receipts, build/release/rollback | Chạy ca amount/currency, nhận trùng, đến sai thứ tự, refund, đối soát, hủy quyền và retry. Merchant sandbox còn chờ cho sáu API. L1 core tiếp tục theo scope được chốt. |

Nộp theo từng gói với **commit, hash, hợp đồng, lệnh và kết quả trên môi trường cụ thể**. Ca P0 cần QA xem độc lập trước khi đề nghị đóng. Các mục về quyền nguồn, chuyên môn, pháp lý, tiền tệ, provider và tài khoản cần quyết định tương ứng trong ledger. Release dựa trên biên nhận đúng ứng viên.

## Mã việc nhận chính

- AF (21) · AF-01, AF-02, AF-03, AF-04, AF-05, AF-06, AF-07, AF-08, AF-09, AF-10, AF-11, AF-12, AF-13, AF-14, AF-15, AF-19, AF-20, AF-22, AF-23, AF-26, AF-28
- BE (8) · BE-01, BE-02, BE-03, BE-04, BE-05, BE-06, BE-08, BE-10
- Integration (11) · INT29-001, INT29-002, INT29-005, INT29-006, INT29-007, INT29-008, INT29-010, INT29-011, INT29-012, INT29-017, INT29-018
- Backlog gốc · 195 ID có tên, phụ thuộc và điều kiện nghiệm thu trong ma trận.
