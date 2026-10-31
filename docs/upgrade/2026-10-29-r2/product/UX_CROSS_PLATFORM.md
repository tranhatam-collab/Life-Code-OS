# Trải nghiệm web, mobile và desktop

## Mặt bằng thiết kế

Giữ 69 screen contracts và 28 product contracts trong bản trước. Đợt đầu là responsive web/PWA dùng một API và một cây nội dung; native mobile/desktop wrapper là quyết định sau pilot, không giả có ba app đã chạy. Desktop web vẫn là trải nghiệm đầy đủ: phím tắt hợp lý, điều hướng bàn phím, đa cột và đọc dài; không chỉ phóng lớn mobile.

Journey L1 có 8 bước: chọn mục đích → xác thực → tạo/chọn subject → kiểm dữ kiện và uncertainty → chọn method eligible → theo dõi từng module → đọc và mở trace → hành động/sửa/so sánh phiên bản. Mỗi bước có route, owner, API và test liên kết trong gói DEV; không giấu thiếu dữ liệu sau paywall hoặc ép điền giờ sinh không biết.

| Khu vực | Mobile 360–430 CSS px | Desktop 1280–1440 | Trạng thái phải có |
|---|---|---|---|
| Intake | một nhóm field mỗi màn; summary sticky thấp | form và preview bên cạnh | invalid date, unknown time, conflict version, unauthorized |
| Analysis | module cards, retry chọn module | bảng DAG giản lược và detail panel | queued, partial, cancelled, release withdrawn |
| Reader | mục lục drawer, chữ đọc thoải mái, mở trace inline | mục lục cố định, nội dung và trace cạnh nhau | missing, stale, draft, revoked, no results |
| Compare | từng section thay đổi; nút trước/sau | hai bản song song; highlight semantic change | nguồn khác, rights mất một phía, equal root/different trace |
| Actions | tối đa3 cards, checkin một chạm có undo | lịch và bảng tiến độ | quá hạn, pause, goal đổi, offline chưa sync |
| Rights | sửa/xuất/xóa/chia sẻ dễ tìm | audit permission panel rõ | revoke, delete pending/blocked, export expired |

Không dùng màu như dấu hiệu duy nhất. Charts/matrices có bảng văn bản tương đương, label từng ô và nguồn. Biểu tượng chưa áp dụng có lời giải thích cụ thể: “Thiếu ngày sinh đầy đủ nên chưa tính chỉ số này”, không coi thiếu dữ liệu là khuyết điểm con người.

## Accessibility và localization

Mục tiêu WCAG2.2 AA; test keyboard-only, focus không bị sticky footer che, error summary nhảy tới field, screen reader labels/status live vừa đủ, zoom200%/reflow320CSS px, reduced-motion. Target24×24CSS px có ngoại lệ theo chuẩn; design nội bộ ưu tiên44px cho nút chạm chính. [W3C target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html). Không tuyên bố đạt WCAG chỉ từ một automated score.

VI là bản editorial ưu tiên; EN có glossary và semantic review. Dùng ISO lưu trữ, ngày hiển thị theo locale với calendar/timezone rõ; lỗi parser không dùng locale để đoán 02/03. Tên gốc Unicode luôn xem lại được; mapping Latin phải do user xác nhận. Các chữ tiền tệ không tự đổi USD↔VND.

## Offline và đồng bộ

PWA v1 cache application shell và tài nguyên công khai theo manifest. Private report mặc định network-only; nếu bổ sung offline cần opt-in, encrypted store, account switch purge, expiry, storage quota, revoke/delete limitations và UX cảnh báo cụ thể. Không thể bảo đảm thu hồi tức thì bản copy trên thiết bị đang offline. Khi sync draft phải kèm base_version_id, local_operation_id; server kiểm lại quyền và version, không last-write-wins cho birth fields. Hiển thị conflict cho user quyết; không âm thầm sửa.

## Tốc độ và demo

Ngân sách thử nghiệm đề xuất: payload API L1≤256KiB, body intake≤32KiB, first reader chunk≤100KiB; p95 read API≤300ms tại origin ở tải synthetic đã định nghĩa; pure calculation p95≤100ms/subject, report async có progress. Các số này là target để benchmark, chưa là cam kết. Load model bắt đầu 20 requests/s và 10 jobs song song trong staging giả lập, tăng theo dữ liệu thực; không benchmark production bằng session thật.

Demo phải có đầy đủ, thiếu DOB, Y chưa phân loại, calendar mơ hồ, 0/5 unresolved, invalid schema, mất quyền giữa job, một module fail, revision conflict, offline sync và export parity. Chạy Chrome/Safari/Firefox phiên bản được pin, iOS/Android thật hoặc device lab cho touch/keyboard; desktop Mac/Windows. Ghi viewport/OS/browser/commit và ảnh lỗi, không gộp screenshot đẹp thành E2E pass.
