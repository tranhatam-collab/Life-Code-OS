# Lõi phương pháp và chương trình nghiên cứu 62 adapter

Cập nhật 30/10/2026. Giữ đủ 62 method của bản hợp nhất; `METHOD_RESEARCH_PACKETS.json` chứa input, yêu cầu nghiệm thu gốc, câu hỏi nghiên cứu và deliverable từng method. Số 11 reference flags không được dùng thay cho 11 method đã phát hành.

## Lõi thực thi mới

Pipeline: resolve subject/purpose/grant → khóa profile/hypothesis → resolve released method+configuration → validate input đóng → pure compute → validate method-specific calculation và canonical MethodResult → kiểm quyền/withdrawal lần cuối → lưu result và provenance. Registry dùng Map hoặc Object.hasOwn; `constructor`, `toString`, `__proto__`, chuỗi khác case và tên chưa đăng ký đều reject. Không dispatch qua eval/dynamic import từ request.

Mỗi adapter xuất `validateInput`, `compute`, `validateResult`, `explainTrace`, `requiredFields`, `supportedVariants`. Input không nhận array thay object, NaN/Infinity, unknown fields, quyền/score do client tự gán. Bật date/time format assertion hoặc parser lịch nghiêm ngặt; chỉ khai báo format không đủ. [JSON Schema formats](https://json-schema.org/understanding-json-schema/reference/type). Kết hợp schema đúng dialect; không thêm allOf vào object closed rồi tưởng trường mở rộng tự được nhận. [JSON Schema object](https://json-schema.org/understanding-json-schema/reference/object).

Calculation JSON là union theo method_id+version; result dùng schema MethodResult cũ và kiểm riêng calculation. `confidence` cho biểu tượng mặc định null; coverage là input coverage, không predictive confidence. Không chấp nhận output unknown props, arbitrary score hoặc model_probability thiếu model release và evaluation receipt. Snapshot input/schema/table/config/code phải có digest riêng.

## Bốn loại đúng cần chứng minh riêng

1. Đúng dữ kiện: nhập gì, nguồn nào, precision và quyền ra sao.
2. Đúng phép tính: cùng input/config cho cùng output; ví dụ tính tay và implementation độc lập khớp.
3. Đúng trường phái: edition/trang, thuật ngữ và biến thể được người có chuyên môn xác nhận.
4. Đúng giá trị sử dụng: người dùng hiểu, sửa được, dùng hành động có ích; nếu tuyên bố dự báo phải có target/horizon/population và đánh giá ngoại mẫu riêng.

Không lấy sự hài lòng của người đọc làm bằng chứng cho mục 2–3–4 đồng thời. Không xem nghiên cứu thiên văn chứng minh diễn giải chiêm tinh. Các mẫu trong gói này là arithmetic/editorial fixtures, chưa là đánh giá hiệu lực phương pháp.

## Nghiên cứu theo 20 họ

| Họ | Quyết định cần khóa trước công thức | Oracle / phản ví dụ và quyền nguồn |
|---|---|---|
| K01 Lịch | lịch gốc, UTC candidates, gap/fold, tzdb, TT/UT/TDB, tọa độ | IANA, JPL, HKO dùng theo phạm vi; biên ngày/tiết khí; không đồng nhất lịch HK với mọi lịch Việt |
| K02 Bát tự | đổi năm tại Lập Xuân hay mốc khác; đầu ngày; giờ mặt trời; khởi vận | edition/trang từng trường phái; hai phía mốc tiết khí và người sinh vùng DST |
| K03 Tử vi | tháng nhuận, an cung/sao, tuổi và tứ hóa theo trường phái | golden chart tính tay độc lập; không trộn bảng sao từ nguồn khác |
| K04 Dịch | thứ tự hào, bit convention, động hào, gieo quẻ và text edition | exhaustive 64 quẻ/6 hào; cấp phép bản dịch; câu hỏi không tạo xác suất biến cố |
| K05 Tam thức | âm/dương độn, cục, lịch, bố trí; biến thể Kỳ Môn/Lục Nhâm/Thái Ất tách | case có lịch/mốc rõ; expert từng hệ, không tái dùng công thức Bát tự |
| K06 Không gian | đo hướng, true/magnetic north, hệ tọa độ, thời điểm công trình | dữ liệu đo, sai số, nguồn building; phản ví dụ cùng sơ đồ khác bối cảnh |
| K07 Ấn Độ | ayanamsa, house, dasha year basis, lịch, bản Nadi cụ thể | ephemeris chỉ kiểm tọa độ; văn bản và quyền tiếp cận tách khỏi suy luận cá nhân |
| K08 Chiêm tinh | zodiac/frame, ephemeris, house system, observer | cùng cấu hình so oracle, high-latitude undefined houses trả missing; không suy chuẩn khoa học dự báo |
| K09 Khu vực | bản địa, lịch/era, chu kỳ và transliteration | người rà ngôn ngữ bản địa; không coi Saju/Weton/Maya là alias một hàm |
| K10 Số–tên | reduction, Y, tên gốc, 23 components, PSYCHO17 rule | arithmetic hand vectors; bảng/nhãn phải ghi edition; không suy nhân cách từ tính đúng |
| K11 Bát Cực/80 | 64 cặp, 0/5, positional rules, residues, context | bộ 64+biên+chuỗi; mỗi claim thứ bậc/chế hóa cần nguồn; bảng không đủ xác nhận advanced |
| K12 Tên | NFC, ngôn ngữ, transliteration, từ nguyên và brand | native reviewer; giữ raw name; chữ khác ngữ nghĩa dù normalize gần nhau |
| K13 Hình thái | feature extraction vs nhận định; consent ảnh; dữ liệu sinh trắc | không suy nhân cách/trí tuệ/đạo đức từ mặt/tay/giọng; pháp lý và data minimization trước pilot |
| K14 Biểu tượng | deck/text edition, draw mechanism, community permission | seed replay cho demo; không dùng biểu tượng làm dữ kiện lịch sử hoặc dự báo sức khỏe |
| K15 Hệ tổng hợp có quyền | nguồn Human Design/Gene Keys, license code/text/trademark | có thể nghiên cứu metadata; chưa có license không chép bảng/text vào sản phẩm |
| K16 HNH/nội tâm | ngữ pháp gốc, source type, user-selected practice | phản ví dụ, quyền không đồng ý, không ép tín ngưỡng; original content review |
| K17 Tâm lý | instrument, version, keying, missing policy, validation population | IPIP public domain không tự xác nhận bản dịch/norm Việt; back translation và validation riêng |
| K18 Công việc/nguồn lực | kỹ năng quan sát được, đơn vị tiền, FX nguồn, quyền nhiều người | cash integer overflow, mixed currency reject; role evidence; không hiring/credit score biểu tượng |
| K19 Sinh hoạt/đồng nhịp | tự thuật, thời gian, sensor precision, 12 trường và selection bias | nhật ký trước/sau; confounding; không suy nguyên nhân từ đồng biến hoặc kê điều trị |
| K20 Kỹ thuật | provenance, policy, report semantics, evaluation leakage | negative tests, signed receipts, freeze impact, không cộng claim chung nguồn thành nhiều bằng chứng |

## Quy trình lấy nguồn và giải quyết bất đồng

Mỗi rule record: source_id, author/community, title, edition, language, page/section, excerpt hash, reader, original/translation relation, rights scope, rule statement, variant_id, input/output, counterexample, unresolved_conflict. Có nguồn nhưng chưa đọc trang liên quan phải ghi `LOCATED_NOT_READ`; có text chưa rõ quyền ghi `RIGHTS_PENDING`. Nguồn web chính thức bên dưới chỉ hỗ trợ các phần đã nêu, không chứng thực toàn bộ truyền thống.

Với BCLC/NUM23 đã tìm thêm nguồn web nhưng chưa có full-text edition đủ để đóng các quy tắc 0/5 và toàn bộ nhãn/biến thể. Các trang thương mại hoặc bibliography chỉ là đầu mối; không được nâng thành source-approved formula. Công việc tiếp theo: lấy bản hợp pháp từ chủ quyền/thư viện, ghi edition/trang, hai reviewer độc lập trích rule, chạy case bất đồng, chốt variant bằng quyết định method council.

Hai nguồn xung đột → lưu cả hai; không bỏ phiếu đa số URL. Xác định khác input, thuật ngữ, thời đại, lịch hay rule. Nếu không giải được, phát hành dưới variants riêng có nhãn hoặc `not_applicable`; không trộn hệ số trung bình.

## Provenance và HNH

Node nguồn, profile version, rule, calculation, observation, interpretation và action là các đối tượng riêng. Edge `derived_from`, `used`, `revision_of` giữ hướng; cấm chu trình chứng minh. Kết quả từ cùng DOB thuộc cùng dependency group. Tham khảo mô hình entity/activity/agent và derivation của [W3C PROV-O](https://www.w3.org/TR/prov-o/); không bắt buộc dùng RDF cho MVP.

HNH rule mẫu: nếu user_goal=learning và observation có lịch học tự khai, đề xuất một thử nghiệm chia phiên học; kết quả symbolic chỉ mở câu hỏi, không làm bằng chứng user có năng lực/tính cách đó. Output có claim_refs, applicability, counterexample, user_can_disagree, action_option. Nếu chỉ có DOB/tên thì không viết tiểu sử, chẩn đoán hoặc năm thành bại. Các câu hỏi 8×8 Bát Cực được ghi editorial draft, không gán nguồn cổ truyền.

## Test kế hoạch

Mỗi method: hand oracle, độc lập implementation, boundary, null/missing, invalid, variant disagreement, locale, output-schema, unauthorized và withdrawn-release. Dữ liệu ngày/giờ test DST gap/fold và precision interval; dùng version tzdb đã pin. [IANA](https://www.iana.org/time-zones/theory) lưu ý hạn chế dữ liệu lịch sử; [JPL](https://ssd.jpl.nasa.gov/horizons/manual.html) phân biệt reference frame/time scale; [HKO](https://www.hko.gov.hk/en/gts/time/conversion.htm) cung cấp bảng đối chiếu theo phạm vi công bố. Không tuyên bố đã kiểm toàn bảng chỉ vì đã mở trang chỉ mục.
