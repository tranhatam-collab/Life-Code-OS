# NUM23 — hợp đồng số–tên để triển khai và review

Đây là đặc tả quy ước dựa trên catalog và code V3 được bảo toàn, không xác nhận tất cả quy tắc là truyền thống thống nhất. `NUM23_COMPONENT_CONTRACTS.json` giữ đúng 23 ID/formula gốc, thêm test/unknown policy từng thành phần. Không đổi nghĩa của nhãn “confidence” thành xác suất tâm lý.

## Quy ước chính xác

`digit_sum(n)` tính trên chuỗi chữ số nguyên không âm; `root(0)=0`; `root(n)=1+(n−1) mod 9` khi n>0. `reduce(n, policy)` lưu path từ n, lặp digit_sum cho tới một chữ số; với policy giữ 11/22/33 dừng ở những giá trị đó nhưng vẫn trả root số đơn riêng. Không parse số điện thoại bằng number: phải giữ leading zero.

Tên lưu nguyên bản, bản NFC và bản chuyển tự xác nhận riêng. NFC làm các cách mã hóa tương đương nhất quán, không tự biến chữ Việt thành Latin không dấu và không xác nhận ngữ nghĩa. [Unicode UAX15](https://www.unicode.org/reports/tr15/). Đề xuất bảng Latin A=1,…,I=9,J=1,…,Z=8 được gắn version; khoảng trắng chỉ phân token. Đ/đ, dấu, dấu nối, apostrophe và non-Latin cần mapping policy minh bạch, không strip vô điều kiện. Người dùng xác nhận tên thường dùng/tên riêng; không tự lấy từ đầu/cuối làm given_name.

Y chưa xác định vẫn tính tổng chữ; vowel/consonant sums, heart/personality và bridge tương ứng null với `Y_POLICY_UNRESOLVED`. Vowel+consonant=total chỉ là invariant khi mọi chữ đã phân loại. Cùng root nhưng compound path khác phải hiển thị khác, không deduplicate chỉ theo root.

## Ngày sinh, chu kỳ và biên tuổi

Chỉ ngày Gregorian đầy đủ, hợp lệ dùng cho các thành phần cần ngày sinh trong luồng đầu; input chỉ có tháng/năm vẫn được giữ trong hồ sơ, nhưng thành phần cần ngày đầy đủ trả `not_applicable`. Hai biến thể life path `all_digits` và `reduced_components` chạy riêng; tên biến thể giữ đúng catalog và demo V2/V3. Với `all_digits`, đầu vào phép giảm là tổng mọi chữ số của ngày sinh. Với `reduced_components`, giảm ngày, tháng và tổng chữ số năm theo cùng policy, rồi cộng ba giá trị để giảm lần cuối. Các 11/22/33 ở trung gian không được bỏ rồi gọi là cùng dấu vết tính toán.

Theo cấu hình V3: M=root(month), D=root(day), Y=root(digit_sum(year)); P1=R(M+D), P2=R(D+Y), P3=R(P1.value+P2.value), P4=R(M+Y). C1=|M−D|, C2=|D−Y|, C3=|C1−C2|, C4=|M−Y|. Zero challenge là giá trị hợp lệ, không missing và không “không thử thách”.

Boundary proposal giữ rõ `last_integer_age_inclusive`: B=36−root(LP); bands tuổi [0,B+1), [B+1,B+10), [B+10,B+19), [B+19,∞). Nếu nguồn dùng biên khác thì variant khác; không đổi ngầm. Test ngay trước/đúng/sau sinh nhật ở mỗi biên; leap-day policy feb28 hoặc mar01 phải được chọn. Period spans không tự mượn pinnacle spans. Phần chưa có rule/span được giữ null, không tiên đoán tuổi thọ.

## Hai ví dụ tính tay làm oracle thiết kế

Policy fixture: ASCII tên đã xác nhận, all_digits, single_digit, không diễn giải tâm lý.

| Phép tính | Hồ sơ A: AN BINH, 1990-01-02 | Hồ sơ B: LAN, 1992-04-15 |
|---|---|---|
| Tổng tên | 1+5+2+9+5+8=30 → 3 | 3+1+5=9 → 9 |
| Tổng nguyên âm | A+I=1+9=10 → 1 | A=1 → 1 |
| Tổng phụ âm | 20 → 2 | 8 → 8 |
| Tổng chữ số DOB | 22 → 4 | 31 → 4 |
| Ngày sinh | 2 → 2 | 15 → 6 |
| M,D,Y | 1,2,1 | 4,6,3 |
| Challenges | 1,1,0,0 | 2,3,1,1 |
| Pinnacles | 3,3,6,2 | 1,9,1,7 |

Cả hai có root DOB=4 nhưng đường tính và tên khác. Nếu đổi policy giữ master trong biến thể `all_digits`, A giữ value=22/root=4; B vẫn 4. Riêng A với `reduced_components` có 2+1+1=4, nên không giữ value=22. Đây là ca phát hiện engine làm mất số ghép, gộp nhầm biến thể hoặc report dùng đoạn cố định. Không suy hai người cùng tính cách hoặc cùng tương lai.

## Các nhãn có thể gây hiểu sai

“Karmic debt/lessons” chỉ lưu nhãn lịch sử nếu có nguồn, không gán lỗi đạo đức hay nợ kiếp trước. “Subconscious confidence” trong code là count distinct values 1..9, phải hiển thị “số giá trị chữ khác nhau”, không tự tin tâm lý. Hidden passion giữ tất cả đồng hạng. Rational thought thiếu given_name phải null; kết quả không đo trí tuệ. Maturity và bridges là phép biến đổi trong hệ đã chọn, không dự báo sự trưởng thành.

Nguồn chuyên môn cần mua/tiếp cận hợp pháp, chốt edition/trang, đối chiếu từng component; code gốc là bằng chứng về implementation, không là bằng chứng độc lập cho nguồn truyền thống. Golden fixture thiết kế phải được reviewer tính riêng; runtime triển khai mới không import dispatcher source V3.
