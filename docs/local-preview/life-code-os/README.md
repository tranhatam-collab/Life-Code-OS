# Life Code OS · Bản duyệt giao diện local

Mở `index.html` trực tiếp trong trình duyệt. Nếu muốn xem qua HTTP, chạy lệnh dưới đây từ thư mục này rồi mở `http://127.0.0.1:8871/`.

```sh
python3 -m http.server 8871 --bind 127.0.0.1
```

Bản mẫu gồm trang giới thiệu, luồng từ dữ kiện đến hành động, bộ chọn chín tầng và hai hồ sơ báo cáo Level 1 giả lập. Dùng nút EN/VI để đổi ngôn ngữ. Trên màn hình cảm ứng, cuộn và chọn bằng chạm. Khi hệ điều hành bật giảm chuyển động, phần hiệu ứng và cuộn mượt được tắt.

## Nhận diện và nguồn tham chiếu

- Tên Life Code OS, dấu LC, IAI.one, nền xanh đen và vàng kim lấy từ trang chủ và CSS của dự án.
- Kho mẫu bản 27/11 được dùng để tham chiếu nhịp chuyển cảnh interlude và các quy tắc phông hệ thống, giảm chuyển động, Việt–Anh. Bảng ghép 20 mẫu không liệt kê Life Code OS. Chuyển động tại đây được triển khai bằng HTML, CSS và JavaScript của dự án.
- Hình vòng đồng là hình minh họa tạo mới cho bản duyệt. Phông lấy từ thiết bị. Bản mẫu sử dụng tài nguyên local và hồ sơ giả lập A/B theo tài liệu Level 1.

## Kiểm tra local

Chrome chạy ở 320×700, 390×844, 768×1024 và 1440×960. Firefox và WebKit chạy ở 390×844. Đã kiểm hình tải được, không tràn ngang ở cả hai ngôn ngữ, menu và Escape, chọn tầng, đổi hồ sơ A/B, đổi ngôn ngữ giữ lựa chọn và tắt hoạt ảnh theo hệ điều hành. Các lần kiểm không có lỗi JavaScript hoặc yêu cầu tài nguyên ngoài localhost. Ảnh desktop, tablet và mobile nằm trong `screenshots/`. Thiết bị vật lý và Safari trên thiết bị thật chưa được kiểm.

Mẫu nằm dưới `docs/`, thư mục nằm ngoài đầu ra của script build Pages hiện tại. Mẫu không kết nối API hay nạp dữ liệu cá nhân.
