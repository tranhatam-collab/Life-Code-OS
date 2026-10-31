# Candidate, receipt và phân phối

Receipt nhập nguồn tại 336ef35a là lịch sử hợp lệ và được giữ nguyên. `CANDIDATE_BASELINE_RECEIPT.json` ghi commit đã audit a0a3bd64, parent, tree và blob/hash của runtime. Manifest phần bổ sung ghi các file kế hoạch mới riêng. Không nhúng SHA của commit chưa tạo vào chính commit đó; receipt sau commit có thể ở sidecar hoặc commit kế tiếp, với candidate được chứng minh ghi rõ.

Trình kiểm tra `tools/planning/audit_followup/verify_followup.py` kiểm Git candidate theo receipt riêng, byte của nguồn và các bản nền, cấu trúc registry, schema/examples, phụ thuộc và manifest. Không sửa checker lịch sử để đổi đối tượng nó từng chứng minh. `.DS_Store` cục bộ không thuộc manifest cũ; byte của file đã theo dõi vẫn phải đúng.

Các lớp bằng chứng gồm: archive đầu vào; committed SHA/tree; patch/manifest; schema validation; unit test đúng candidate; integration staging; deploy artifact; runtime version; diễn tập vận hành; người phê duyệt. Một lớp NOT_CHECKED không được suy thành PASS từ kết quả lớp khác.

Gói mới là **delta planning**: phần bổ sung, audit nguyên bản, helpers, manifest và tham chiếu base commit. Cần repository hoặc bộ cũ để đọc đầy đủ lịch sử; đây không phải gói thay thế độc lập. Không nhúng lại ZIP 82 MB cùng các ZIP lồng trong đó. Gói lớn sau này có thể dùng release assets hoặc kho artifact có quyền truy cập và retention được chọn. GitHub hỗ trợ release gắn tag và asset; đợt này chưa upload release. [GitHub releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases).

Phục hồi: checkout base commit → kiểm manifest bản nền → giải nén delta và đối chiếu path/hash → đọc master bổ sung. Không tự chạy code/migration nằm trong nguồn. Manifest tự loại chính nó; receipt digest ZIP đặt ngoài ZIP để tránh vòng hash. Không xóa nguồn hay viết lại lịch sử nhằm giảm kích thước.
