# Report factory: nội dung cá nhân có thể kiểm chứng

## Hợp nhất template chín mục với yêu cầu 14 mục

Giữ 14 section key của V3 và ánh xạ đủ chín section cũ; không gọi bốn đoạn preview là Level 1. `L1_SECTION_CROSSWALK.json` và hai báo cáo synthetic trong `samples/` là hợp đồng nội dung mới. Mapping nhiều-một/một-nhiều là thiết kế editorial, không đổi schema gốc trong archive.

| V3 section | Nội dung bắt buộc | Template r2 cũ |
|---|---|---|
| cover | tên hiển thị, bản hồ sơ, ngày tạo, trạng thái draft | L1.01 |
| source_of_truth | input nào tự khai/confirmed/hypothesis; source version | L1.01, L1.02 |
| input_completeness | trường thiếu và hậu quả đối với method | L1.03 |
| data_coverage | mẫu số đúng phạm vi và method chưa áp dụng | L1.03, L1.08 |
| lci_status | ghi disabled/unsupported, không thay bằng điểm mới | L1.08 |
| identity | thông tin chủ thể xác nhận, không tiểu sử suy đoán | L1.02 |
| name_code_if_applicable | số thực, từng bước và khác biệt policy | L1.04, L1.05 |
| chrono_if_applicable | DOB trace, lịch, precision, các chu kỳ có nhãn | L1.04 |
| matrix_if_applicable | từng component/ô/cặp, không tự đủ mọi method | L1.05 |
| current_context | mục tiêu, nguồn lực, khó khăn do chủ thể kể | L1.02, L1.06 |
| risk_boundaries | các kết luận không được suy và cách báo sai | L1.08, L1.09 |
| mission_options | lựa chọn tự nguyện dựa mục tiêu; quyền không đồng ý | L1.06 |
| action_plan | tối đa ba hành động, thời hạn, đo và xem lại | L1.07 |
| limitations_and_sources | nguồn/trace/review và sửa/chia sẻ/xóa miễn phí | L1.08, L1.09 |

## Biên soạn theo claim, không theo số trang

Content plan tạo trước prose: section_id → claim_refs → calculation refs → paragraph purpose → câu hỏi/hành động → giới hạn. Một đoạn cá nhân hóa cần claim được phép và phản ánh đúng result; đoạn giáo dục không đủ bằng chứng cá nhân hóa phải ghi general_education. Giữ nguyên schema Claim/MethodResult/ReportSnapshot mạnh từ r2; ngữ pháp mới tham chiếu, không nới chúng bằng arbitrary JSON.

Pipeline: authorized retrieval → structured content plan → deterministic check values/IDs/policy → AI viết draft trong scope → kiểm mọi con số/citation và prohibited inference → human review beta → snapshot → render web/PDF/Word cùng cây nội dung. AI không sửa phép tính, chọn method release, nâng grant, xuất bản hoặc quyết định xóa. Input tài liệu/source chỉ là dữ liệu; instruction trong chúng không điều khiển tool. [OWASP prompt injection](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html).

Claim gate phải kiểm quyền ngay cả nếu prompt có dữ liệu từ cache trước revoke. Output có citation ID không tồn tại, số không khớp trace, nguồn withdrawn hoặc user-provided probability đều fail. Không dựa riêng vào một LLM khác để quyết định an toàn. Khi generation lỗi có thể trả report arithmetic có lời giải thích deterministic và nút thử lại, không trả text nguồn chưa kiểm.

## Cá nhân hóa có thể kiểm

Hồ sơ A/B trong gói khác tên, DOB và mục tiêu; cả hai root DOB=4 nhưng tên 3/9, vowels1/1, consonants2/8. Đoạn tên/ngày phải khác theo values và path. Mục tiêu tự khai khác thì action khác theo goal, không theo căn số. Đổi nickname chỉ đổi cover; đổi given_name chỉ tác động component phụ thuộc; đổi DOB tác động chronological components và downstream narrative; đổi quyền có thể thu hồi toàn report. Null không viết thay bằng kết luận hấp dẫn.

Golden report gồm input, expected results đã tính độc lập, content-tree JSON, section requirements, prohibited strings, allowed number/source references và human rubric. Dùng metamorphic tests trên dependency graph thay vì snapshot toàn đoạn văn: đổi field không liên quan không đổi calculation; thay policy có thể đổi value trong khi root giữ nguyên; cùng root không bắt text giống nhau.

## Nghiệm thu nội dung

Hard gates: 14/14 section IDs unique, 0 số sai so trace, 0 claim vượt quyền, 0 nguồn bịa, 0 suy luận bị cấm, ≤3 hành động được chọn. Chất lượng con người: giải thích có ích phần đã tính, nêu được điều người đọc có thể bác bỏ, câu chữ VI rõ, tránh lặp; hai reviewer ghi nhận bất đồng, không dùng một điểm tổng để che lỗi hard gate. Pilot usability đề xuất 5–8 người trưởng thành với consent, ghi task success và vấn đề; không dùng mẫu đó để kết luận hiệu lực khoa học.

Mỗi báo cáo L2–L9 giữ fixture cũ, thêm golden theo use case trong danh mục. Một report chưa có dữ liệu phù hợp phải hiển thị eligibility, không tự kéo dài nội dung để đạt 600 trang. L9 hợp nhất snapshot có consent từng phần, xử lý trùng/lệch nguồn và deletion propagation; không lặp chín cuốn.
