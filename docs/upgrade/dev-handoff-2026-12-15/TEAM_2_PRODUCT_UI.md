# Giao việc Team 2 · Sản phẩm, giao diện và nội dung

**Đợt đầu.** Trưởng nhóm nhận trang mẫu đã có trong repo, giữ thương hiệu Life Code OS, LC và IAI.one, nền xanh đen, vàng kim, hình vòng đồng và phông hệ thống. Bảo toàn cấu trúc chuyển động và rõ nghĩa nút bấm. Build trên nhánh riêng với dữ liệu synthetic và hợp đồng 25 API Level 1 của Team 1. [Kế hoạch điều phối](README.md) · [Mẫu HTML](../../local-preview/life-code-os/index.html) · [Ma trận giao việc](DELIVERY_MATRIX.json)

| Việc | Đầu ra cần nộp | Nghiệm thu |
|---|---|---|
| Web động có thương hiệu | Trang chủ thật nhận từ preview, CTA đi vào luồng được duyệt, menu, chọn 9 tầng, nút VI/EN, chuyển cảnh và phản hồi con trỏ | Điện thoại 320/390, tablet 768, desktop 1440. Chạm, bàn phím, focus, menu Escape, tương phản, phóng to, reflow và chế độ giảm chuyển động. Kiểm thêm iOS Safari, Android và desktop browser trong phạm vi hỗ trợ. |
| Luồng từ hồ sơ đến báo cáo | Intake, dữ liệu và mục đích, người tự nhập, tiến độ, partial/missing/version conflict, action plan và check-in | A/B thật trên D1 thử nghiệm, cùng profile revision có trạng thái rõ, lỗi cấp quyền/revoke và khả năng tiếp tục sau gián đoạn. Phần nào chưa có API dùng fixture được gắn nhãn trong môi trường duyệt. |
| Báo cáo và biên tập | Cây 14 mục L1, mẫu synthetic A/B, trang diff, export và kiểm ngôn ngữ | So trace A/B, mốc giờ mơ hồ, Bát Cực 0/5, claims dựa trên nguồn, tối đa 3 hành động xuất phát từ mục tiêu tự khai. Sửa dữ kiện chỉ đổi nội dung phụ thuộc. Nêu rõ phần chưa có dữ liệu và giới hạn phép tính. A/B có nội dung khác nhau ngoài phần tên và số. |
| Đồng bộ trải nghiệm | 69 màn hình và bề mặt responsive web/PWA/desktop trong danh mục, trạng thái offline hợp lệ, chính sách tải và xóa | Dữ liệu riêng được làm rỗng theo chính sách khi rút quyền. UI không gọi nhầm fixture thành dữ liệu cá nhân. Bản PDF/HTML dùng cùng cây nội dung và locale. Ưu tiên web/PWA theo LOCK-05. |
| Mở rộng sản phẩm | L2–L9, gói số/tên, chuyên gia, AI đồng hành, Practice/Family/Organization, Academy, publication/di sản và licensing khu vực | Chốt người dùng đủ điều kiện, chủ thể có quyền, nguồn và reviewer. Giữ capability chưa đủ bằng chứng ở unavailable. Mọi pricing và entitlement có biên nhận trên đúng phạm vi được duyệt. |
| Pilot và support | Bộ 12 demo, ma trận thiết bị, hướng dẫn thao tác, hỗ trợ và đo hiểu nội dung | Tái lập trên staging cùng SHA/contract được Team 1 bàn giao. Theo dõi lỗi tác vụ thật, thời gian phản hồi, phàn nàn nội dung và fallback theo trạng thái. Đo theo workload được chốt trước. |

Team 2 chuẩn bị rubric biên tập, UX, dữ liệu synthetic và điều kiện nghiệm thu cho từng sản phẩm. Team 1 thực hiện API, quyền, luồng xử lý, lưu trữ và xuất file. Hai đội cùng chốt DTO, mã lỗi và fixture trước khi chạy tích hợp. Nộp video/ảnh và log thao tác cùng commit, trạng thái thiết bị và các điểm chưa thử để Codex kiểm độc lập.

## Mã việc nhận chính

- AF (7) · AF-16, AF-17, AF-18, AF-21, AF-24, AF-25, AF-27
- BE (2) · BE-07, BE-09
- Integration (9) · INT29-003, INT29-004, INT29-009, INT29-013, INT29-014, INT29-015, INT29-016, INT29-019, INT29-020
- Backlog gốc · 121 ID có tên, phụ thuộc và điều kiện nghiệm thu trong ma trận.
