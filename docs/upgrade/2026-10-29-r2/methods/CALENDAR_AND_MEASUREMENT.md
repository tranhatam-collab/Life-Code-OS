# Nghiên cứu bổ sung: lịch, múi giờ và đo lường

## Lịch và múi giờ — CAL-CIVIL, CAL-TERMS, CAL-LUNAR

Đầu vào phải giữ calendar gốc, chuỗi ngày gốc, mức chính xác, địa điểm và zone ID. Ngày không biết đủ không được lấp bằng 01/01. Time range có thể qua nửa đêm: cần date interval hoặc quy ước riêng, không so chuỗi HH:mm rồi loại nhầm. Khoảng thời gian không đủ để chọn một UTC duy nhất phải giữ nhiều ứng viên; các giả thuyết dẫn đến method outputs riêng.

Các golden cần tạo và kiểm độc lập bằng tzdb đã pin:

| Case | Kết quả thiết kế cần đạt |
|---|---|
| America/New_York, 2024-03-10 02:30 | Gap: không có UTC hợp lệ theo zone transition; không đẩy lên03:30 âm thầm |
| America/New_York, 2024-11-03 01:30 | Fold: hai ứng viên05:30Z và06:30Z; user/source chọn fold hoặc giữ unresolved |
| Asia/Ho_Chi_Minh, ngày lịch sử trước1970 | Không giả offset hiện tại luôn đúng; đối chiếu nguồn lịch sử nếu method cần |
| 2000-02-29 / 1900-02-29 Gregorian | Ngày đầu hợp lệ, ngày sau không hợp lệ |
| Sinh29/02, anniversary năm không nhuận | feb28 vàmar01 là hai policy; trace phải ghi policy |
| Birth interval băng qua tiết khí | Trả hai kết quả trụ theo hypothesis, không lấy thời gian trung bình |

Các mốc DST trong bảng là oracle kỳ vọng để test, chưa là receipt chạy thư viện trong đợt này. Khi chọn ICU/tzdb khác phải ghi version, chạy fixture và giải thích sai lệch. IANA mô tả phạm vi lịch sử và hạn chế trước1970. [IANA theory](https://www.iana.org/time-zones/theory).

Tiết khí: tìm thời điểm kinh độ hoàng đạo biểu kiến của Mặt Trời cắt các mốc15°, không lấy ngày cố định hằng năm. HKO mô tả24phần, ví dụ xuân phân0° và lập xuân315°. Chọn apparent/geometric, frame và time scale trước khi so oracle. [HKO24solar terms](https://www.hko.gov.hk/en/gts/time/24solarterms.htm). HKO là nguồn đối chiếu lịch công bố; quy tắc Bát Tự dùng tiết khí nào để đổi trụ vẫn cần nguồn trường phái riêng.

Phương pháp số đề xuất: bracket thời điểm trước/sau mốc, unwrap góc quanh360°→0°, dùng bisection tới tolerance đã chọn; lưu bracket, tolerance, engine/version và time scale. Oracle thiên văn từ JPL cần matching observer/frame/time scale. Không so UT timestamp với TT/TDB như cùng hệ; [JPL manual](https://ssd.jpl.nasa.gov/horizons/manual.html) mô tả các hệ này.

USNO có thuật toán Mặt Trời xấp xỉ với phạm vi và độ chính xác công bố. Có thể dùng làm kiểm tra sanity, không tự nâng thành oracle đủ chính xác tại biên đổi trụ. Tolerance góc phải chuyển thành khoảng bất định thời gian quanh mốc, rồi truyền sang kết quả phương pháp. [USNO solar coordinates](https://aa.usno.navy.mil/faq/sun_approx).

Âm–dương lịch cần tách trường `leap_month`, lịch tham chiếu, múi giờ, phạm vi năm, và chính sách khi nguồn bất đồng. Một bảng HK không tự chứng nhận chuyển đổi mọi ngày lịch Việt. Lấy một bộ ca ở đầu tháng/tháng nhuận/Tết và các ngày sát new moon trước khi dùng rộng. Không tải hàng loạt bảng rồi ghi “đã nghiên cứu” nếu chưa kiểm quy tắc hoặc quyền tái phân phối.

## Đo lường — IPIP, VALUES-INTEREST, PSYCHOMETRIC

Mỗi instrument là một release riêng: item set/order, response scale, positive/negative keys, cách xử lý thiếu, ngôn ngữ, target population, quyền và bằng chứng validation. Không áp một công thức cho mọi bảng hỏi dù cùng nhãn Big Five. IPIP nêu item và scale thuộc public domain; điều đó không xác nhận độ tin cậy của một bản dịch mới. [IPIP permission](https://ipip.ori.org/newPermission.htm).

Với thang1–5 theo hướng dẫn IPIP: item thuận giữ1..5, item nghịch đảo thành6−x; cộng theo key của đúng scale. Mẫu kỹ thuật hai item: trả lời2 ở item thuận và4 ở item nghịch cho2+2=4. Đây chỉ là ví dụ scoring, không là bài đánh giá tính cách hoàn chỉnh. [IPIP scoring](https://ipip.ori.org/newScoringInstructions.htm).

Không tự thay missing bằng3 hoặc prorate nếu instrument chưa định nghĩa. Percentile chỉ có khi đúng norm sample/version/population; không lấy vị trí min–max rồi gọi là percentile. Dùng từ “điểm tự báo cáo tại thời điểm này”, ghi context và interval của measurement nếu có. Không biến score thành hiring, credit hoặc clinical diagnosis.

Protocol bản dịch: xác định rights → hai bản dịch/đối chiếu thuật ngữ → cognitive interview → pilot response quality → phân tích cấu trúc/reliability phù hợp → invariance theo nhóm cần so → review và chốt release. Cỡ mẫu phải do người phụ trách đo lường tính theo thiết kế và mục tiêu, không tự đưa con số cố định thành bằng chứng đủ. Chưa có dữ liệu thì giữ validation pending.

Kiểm thử: response ngoài1..5 reject; reverse đúng một lần; order không đổi identity item; missing xử lý theo policy; scale mismatch reject; scoring deterministic; không log raw answer vào analytics; revoke/delete có thể lan tới score/report/embedding. Những yêu cầu này đưa vào packet K17, không tự tuyên bố đã được kiểm lâm sàng.
