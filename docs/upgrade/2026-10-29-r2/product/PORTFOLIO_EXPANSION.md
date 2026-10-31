# Mở rộng toàn bộ danh mục đã đề xuất

`PORTFOLIO_CONTINUITY.json` giữ snapshot chính xác 28 products, 69 screens và 9 report contracts. Các nhánh dưới đây giữ mục tiêu cũ và chỉ định đầu ra thực tế trước khi giao dev.

| Nhánh | Kết quả người dùng | Điều kiện riêng và demo nghiệm thu |
|---|---|---|
| Guest/Free/Numbers | dùng thử, hồ sơ căn bản, so tên/số | guest stateless, quota dễ hiểu; free export/delete; không xếp SIM đổi vận |
| L1 | hiểu dữ kiện/phép tính, hành động30ngày | 14 mục, 2golden khác nhau, sửa version, source trace |
| L2 | nhu cầu/giá trị do chủ thể xác nhận | questionnaire đúng instrument và context; disagreement giữ nguyên |
| L3 | hành vi trong tình huống | observation theo thời gian, phản ví dụ, không nhãn nhân cách suy từ số |
| L4 | vai trò/công việc/nguồn lực | skills evidence, kịch bản ngân sách integer/currency, thiếu FX không cộng |
| L5 | quan hệ và ranh giới | grant từng chủ thể; revoke một người không lộ qua report của người kia |
| L6 | dòng đời và kịch bản | events tự thuật tách symbolic cycles/plan; date precision; không predicted fate |
| L7 | cơ thể/môi trường/sinh hoạt | phạm vi thông tin phù hợp, clinical review khi cần; không chẩn đoán từ số/ảnh |
| L8 | ý nghĩa/phụng sự | hướng tự chọn, quyền từ chối, kế hoạch và review; không nhiệm vụ linh hồn áp đặt |
| L9 | hồ sơ hợp nhất | dedup claims, conflict sources, source revisions, snapshot xóa/thu hồi |
| AI Companion/Expert | giải thích và đồng hành trong scope | explicit tool permissions, appointment/cancellation, practitioner access expiry |
| Practice | quản lý case, lịch và review | case ownership, professional boundaries, dual-role conflict, grants field-level |
| Academy Foundation/Pro/Trainer | học phương pháp và thực hành | 9×120phút giữ scope; rubric tính đúng/phản biện/ethics; supervised case synthetic; chứng chỉ nội bộ có expiry/revoke, không bằng lâm sàng |
| Family | kế hoạch chung có quyền riêng | adults consent từng phần; minor country/guardian gate riêng; không suy quyền từ quan hệ gia đình |
| Organization | học tập và hợp tác | không suy điểm nhân sự/tuyển dụng từ symbolic; threshold aggregates và chống tái nhận diện; membership revocation |
| API/Publishing | cấp phép công cụ và xuất bản | tenant quota, per-purpose tokens, content rights; private artifact retrieval; không dump personal reports |
| Regional/licensing | vận hành theo lãnh thổ | legal entity/data role, license/trademark, language/native reviewer, training/support/exit continuity |

## Thương mại và vận hành

Order được server tạo từ pricing version đã duyệt; integer minor units/currency, entitlement chỉ sau webhook signature+event dedupe+reconciliation. Redirect success không cấp quyền. Refund state machine phải revoke/retain đúng phần dịch vụ đã dùng theo điều khoản; chargeback/webhook trùng/sai thứ tự/timeout cần fixture. Pricing/legal/provider chưa xác định thì sandbox, không hiển thị mua thật.

Cost model theo một report: compute+storage+AI input/output+render+support/refund reserve. Ghi từng currency, đơn giá/nguồn/ngày, usage giả định và p50/p95; chưa có quote thì null. Quota enforcement server-side trước job và có spending stop; không quảng cáo AI unlimited. Stage đầu đo cost bằng synthetic, rồi Founder chọn mức trần và giá.

Support có luồng sửa dữ kiện, giải thích nội dung, yêu cầu xóa và khiếu nại; quyền dữ liệu không bị giữ vì chưa mua gói. Nội dung về sức khỏe/tài chính cần đúng người review phạm vi; country/legal register là công việc lấy ý kiến, không phải lời xác nhận tuân thủ pháp luật trong đợt này.

## Academy chín buổi

1. Dữ kiện, quyền và nguồn; 2. Ngày/tên/uncertainty; 3. Quy tắc và trace; 4. Biến thể/phản ví dụ; 5. Các cặp/ma trận có giới hạn nguồn; 6. HNH hỏi và kiểm tự thuật; 7. Report14mục; 8. Hành động/theo dõi/sửa sai; 9. Capstone và review. Mỗi buổi120phút chia mục tiêu/đọc nguồn/bài tập/thảo luận/kiểm tra; học liệu có version và quyền. Pro thêm supervised cases, Trainer thêm teach-back/rubric độc lập; giờ học không tự tạo quyền nghề nghiệp.
