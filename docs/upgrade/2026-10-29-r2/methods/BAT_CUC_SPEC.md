# Bát Cực — từ bảng cặp đến gói phương pháp có thể kiểm tra

Giữ nguyên `BAT_CUC_64_PAIRS`, groups, variants và transition table trong archive. Chúng là nguồn reference của dự án, chưa được chứng nhận là toàn bộ hệ Bát Cực. Tách bốn tầng: ký tự/cặp → vị trí/chuỗi → quy tắc 0/5 và tổ hợp → nội dung giải thích. Tầng sau thiếu nguồn không được làm mất phần tính đúng ở tầng trước.

## Cặp và chuỗi

Alphabet cặp cơ sở là {1,2,3,4,6,7,8,9}; cần đúng 8×8=64 khóa unique. Mỗi khóa ánh xạ group theo table version, không tự hoán vị vì 12 và21 trông giống nhau. Chuỗi dài n tạo n−1 cặp liền kề, span=[i,i+2); n−2 chuyển tiếp ba chữ số. Mỗi cặp có index, raw pair, group hoặc null, reason, table digest; matrix counts không thay thế sequence và ending pairs.

`strict_adjacent` giữ 0/5; cặp chứa chúng trả unresolved, không xóa. `bridge_single_0_5_diagnostic` tạo bridge bổ sung cho một chữ 0/5 kẹp giữa hai chữ thuộc alphabet, với span gốc; không đổi sequence/cặp gốc, không đặt multiplier. 00/05/50/55 và run dài không tự collapse. Chính sách bridge đang diagnostic và chưa là phương pháp được phép phát hành.

Ví dụ cấu trúc chuỗi `12034`: pairs 12,20,03,34; 2/4 cặp tra được, 2 cặp chưa giải. Bridge diagnostic `203` tạo cặp 23 trong bảng phụ, **không biến coverage 2/4 thành 3/4**. Chuỗi `150034` phải giữ toàn bộ 5,0,0; không xóa để thành134. Hai chuỗi có counts/root giống nhau vẫn có ordering và ending khác; không gộp báo cáo.

## 0/5, thứ bậc và chế hóa

Mỗi claim về tăng/giảm, cấp bậc, vị trí, thuận/nghịch hoặc chế hóa cần rule_id, edition/trang, trường phái, preconditions, scope, counterexample và reviewer. Không tự tạo “hệ số năng lượng” từ số thứ tự bảng. Các ví dụ nguồn 876/678 đang có conflict flag: giữ hai interpretation có provenance hoặc chưa áp dụng; không chọn theo câu dễ bán hơn.

Transition 8×8 trong V3 là câu hỏi biên tập HNH. Dùng như nội dung mới cần review nguyên bản, không trình bày như 64 quy tắc cổ truyền. Tên nhóm truyền thống không cho phép suy bệnh, tai họa, thu nhập, mức độ hợp người hay giá SIM.

## Context và dữ liệu nhạy cảm

`generic_sequence` 2–32 digits; `phone_vn` chuẩn hóa theo policy quốc gia đã kiểm; `identifier_suffix4` nhận đúng bốn ký tự cuối và tuyệt đối không yêu cầu số căn cước đầy đủ. Không nhận PIN/OTP/mật khẩu dưới loại dữ liệu số chung. UI nhắc rõ trước nhập, log chỉ số lượng chữ số, không sequence. Thuộc tính phone formatting không chứng minh quyền sở hữu số.

## Bộ nghiệm thu

Exhaustive 64 pair keys: không trùng/thiếu/ngoài alphabet; 100 cặp chữ số 00–99 để kiểm 36 cặp không thuộc bảng trả unresolved; mọi single digit input reject; n−1 pairs, n−2 transitions; raw spans đúng với repeated runs; 0/5 đầu/cuối/nhiều chữ; leading zero; formatter country prefix; Unicode digits không hỗ trợ reject rõ; pair table changed làm digest/version đổi; malicious unknown props reject.

Report từng nhóm phải chỉ cặp nào, vị trí nào, bảng nào, phần nào chưa đủ nguồn. Có ít nhất bốn demo: cơ sở không0/5; mixed unresolved; bridge diagnostic; source conflict. So sánh hai số chỉ trình bày khác biệt cấu trúc theo nguồn; recommendation/giá/compatibility mặc định null. Đóng BCLC64 arithmetic không tự đóng BCLC-MODIFIERS/BCLC-COMBINATION.
