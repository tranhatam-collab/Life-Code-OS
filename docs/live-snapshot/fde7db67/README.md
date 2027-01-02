# Bản lưu trang đang chạy `lifecode.iai.one` (lấy ngày 02/01/2027)

## Nguồn
- Cloudflare Pages, project `life-code-os`, production deployment `fde7db67`.
- Deployment này ghi commit `4df9b6e`, commit đó không có trong repo.
- `main` lúc lấy: `99b4027`.

## Nội dung
- `site/`: 41 tệp tĩnh, giữ nguyên từng byte như deployment trả về.
- `MANIFEST.tsv`: kích thước, SHA-256, so với `main` và với ứng viên D9 `c3f91339`, và nội dung đó có ở nhánh nào của repo không.
- `response-headers.txt`: header đo trên `lifecode.iai.one`.

20 trong 41 tệp không có bản nội dung trùng ở bất kỳ nhánh nào đã fetch (dòng `NO` ở cột `in_any_branch`).
Trên tên miền chính, 40 tệp giống hệt bản ở đây. `robots.txt` khác vì Cloudflare chèn thêm khối "Managed content".

## Cách lấy
Chỉ gửi GET tới `fde7db67.life-code-os.pages.dev`. Đã thử 2.369 đường dẫn: mọi đường dẫn từng có trong lịch sử git
(trừ `node_modules`), các liên kết tìm thấy trong những tệp tải về, và vài tên thông dụng. Trang trả `index.html`
cho đường dẫn không tồn tại, nên phản hồi trùng `index.html` bị coi là không có tệp.

## Giới hạn
- Tệp không được liên kết ở đâu và có tên chưa từng xuất hiện trong repo thì cách này không tìm ra.
- `_headers` và `_redirects` không được phục vụ nên không tải được.
- Pages Functions (nếu có) không tải được. Mới thử GET bốn đường `/api/v1/*`, cả bốn trả `index.html`.
- Đây là tệp đã xuất bản. Không biết bản `4df9b6e` có bước build nào biến đổi mã trước khi tải lên hay không.
- Không gồm Worker `life-code-api`, dữ liệu D1/KV và cấu hình project.

## Lưu ý khi dùng
Thư mục nằm dưới `docs/` nên `scripts/prepare-pages.sh` trên `main` không đưa nó vào bản build.
Bản lưu này không đổi gì ở mã trang. Chép các tệp trong `site/` đè lên gốc repo là việc riêng, cần chủ dự án quyết.
