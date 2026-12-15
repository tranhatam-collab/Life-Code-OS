# Kiểm duyệt độc lập và kế hoạch thực thi Life Code OS · 15/12/2026

**HOLD phát hành. Hai đội có thể bắt đầu các việc chặng đầu.** Phần dừng vì quota được tiếp nhận dưới dạng nhật ký tiến độ. Dòng “Ran oracle-test” chưa có kết quả hoặc bộ vector kèm theo trong nội dung bàn giao. Bản này kiểm lại trên nguồn hiện có và dùng chung với tổng kế hoạch r3.

| Lớp bằng chứng | Đã kiểm | Kết luận trong phạm vi |
|---|---|---|
| Kế hoạch và mẫu UI | Repo `tranhatam-collab/Life-Code-OS`, nhánh `codex/complete-upgrade-plan-2026-10-20` tại `6578a59a43b4afa451bf32c2f41cf105b6a65cd2`. Ba cụm bằng chứng 01/12 và hồ sơ HOLD cục bộ được giữ làm tài liệu tham khảo. | Kế hoạch điều phối và nguồn UI đã nhận diện. |
| Phase 1 committed | Runtime `feat/runtime-trust-core-l1@fba58c4b47859d19328ce50f09f93d2fe5d57e87`. Node v22.22.3, cài dependency từ lockfile offline, `npm run test:all` trên bản trích Git. | **173/173 Worker test**, 0 skip, exit 0. Engine, report, build Pages 22 tệp và hai script rehearsal chạy đạt. Đây là kiểm local với harness SQLite. |
| Thay đổi phương pháp chưa commit | Cùng runtime HEAD, 6 file method sửa và 6 file mới trong snapshot có hash. `npm run test:all` dừng ở Worker suite. Các bước engine, report, build và rehearsal được chạy riêng. | **172/173**, 0 skip. Ca Bát Cực Wave 2 thất bại. Bốn bước chạy riêng đều exit 0. |
| Kiểm tra method trực tiếp | 16 lời gọi với dữ liệu synthetic trả object. Hai ca kiểm giá trị xác nhận DST fold/gap và bốn cặp strict của `12034` với hai cặp unresolved. Ngày âm 10/02/2024 được ghi vào log để đối chiếu. | **18/18** kiểm thăm dò cục bộ. Chỉ hai ca có kỳ vọng chính xác trong lượt này. Cần thêm oracle độc lập theo từng trường trước khi nghiệm thu phương pháp. |
| Mẫu UI duyệt local | Bản `docs/local-preview/life-code-os` trên nhánh kế hoạch. Playwright thực hiện menu bằng bàn phím, chọn tầng, đổi mẫu A/B, đổi VI/EN, kiểm ảnh, giảm chuyển động và tràn ngang. | Chrome **4/4 viewport** (320, 390, 768, 1440 px). Firefox/WebKit của bộ công cụ hiện tại thiếu binary nên chưa chạy lại. Lượt trước 27/11 được lưu riêng. |
| Remote | `git ls-remote` xác nhận đầu runtime ở `ac421ad5971c46b79fb3350e5e2d6bca76748f7a`, nhánh kế hoạch ở `a0a3bd64cc20dc07c054d4979d44dafc684ee7e0`, main ở `99b402764437f81859fa0cd3a3af860125f7bd52`. | Phase 1, WIP và bộ giao mới chưa có chung ứng viên trên remote. CI/PR, staging Worker/D1, IdP, restore provider và deployment của snapshot này chưa xác minh. |

[Biên nhận và hash](evidence/RECEIPT.json) · [Log Phase 1](evidence/runtime-head.log) · [Log WIP](evidence/runtime-worktree.log) · [Smoke method](evidence/method-smoke.log) · [Kiểm UI](evidence/ui-browser.log)

## Vấn đề cần đóng

| Mã | Bằng chứng hiện tại | Điều kiện đóng | Chủ trì |
|---|---|---|---|
| DEC15-01 | Test Bát Cực chờ nhãn `latent/amplified`. Adapter WIP trả `latent_0/amplified_5/contains_0_and_5` với `unresolved_0_5`. Ca strict nhỏ cho kết quả như thiết kế. | Chốt wire enum và adapter tương thích với consumer. Chứng minh 64 cặp nền, 36 cặp chứa 0/5, số cặp đúng n−1 và bridge đứng ngoài coverage. Cập nhật schema, frontend, tài liệu và kỳ vọng test theo cùng hợp đồng. | Team 1, Team 2 xác nhận consumer |
| DEC15-02 | Registry nhập sáu method. Năm module mới chưa có đường từ registry/API trong snapshot đã đọc. Một số caller hiện điền giờ mặc định, dù kernel biểu diễn date-only, gap và fold. | Mỗi method ID có schema, variant, trạng thái availability và chính sách thiếu giờ/địa điểm. Hai UTC candidate cần được giữ khi chưa chọn. Các triển khai thiếu nguồn hoặc quyền đứng ở research. Từng cổng API phải kiểm response thực. | Team 1 |
| DEC15-03 | Phase 1 dùng `db.batch()`. Phần consent được kiểm trước batch, còn predicate cuối trong outbox ràng buộc lease/run. Replay so scope nhưng chưa thấy so digest của payload chuẩn hóa ở nhánh replay. | Trên D1 thực, xác minh CAS, revoke xảy ra đồng thời, retry sau lỗi, lease hết hạn và idempotency với cùng key khác payload. Xác nhận giao dịch và số bản ghi trước/sau. Kiểm auth/IdP và purge/restore qua môi trường cô lập. | Team 1 |
| DEC15-04 | Content tree hiện có định danh nguồn cho các claim mẫu. Report còn gọi ngày sinh là xác thực và có gợi ý từ chỉ số biểu tượng. Phép băm provenance dùng danh sách key cấp đầu khi serialize, cần kiểm độ nhạy với thay đổi field lồng. | Tách nguồn tự khai, phép tính và diễn giải. Kiểm một field lồng thay đổi có làm đổi digest nếu thuộc input được chốt. Report A/B và revision khác nhau đúng phần phụ thuộc, mục tiêu hành động từ người dùng, chuỗi claim → run → input/rule/release truy vết được. | Team 1 sở hữu digest, Team 2 sở hữu nội dung |
| DEC15-05 | Preview tĩnh có tương tác riêng và hai hồ sơ synthetic. Preview chưa nối intake, API, báo cáo thực, lỗi, export hoặc chính sách dữ liệu. | Port giao diện giữ nhận diện và tương tác từ file đã băm. Nghiệm thu luồng L1 end-to-end trên đúng ứng viên, Safari Firefox và thiết bị thật theo phạm vi hỗ trợ, bàn phím, zoom/reflow, focus, tương phản, giảm chuyển động, trạng thái lỗi và rút quyền. | Team 2 |
| DEC15-06 | Remote chưa có cùng SHA với bản local đã kiểm. | Hai đội nộp ứng viên theo đúng nguồn, CI, deployment ID, digest Worker/Pages, D1 bindings đã xác minh, diễn tập restore, rollback và sign-off theo môi trường. | Team 1 chuẩn bị, Team 2 nghiệm thu bề mặt |

Bằng chứng bổ sung dùng [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/manual.html) cho phép đối chiếu vị trí thiên thể khi chốt frame, observer và time scale. Dùng [Hong Kong Observatory](https://www.hko.gov.hk/en/gts/time/conversion.htm) để so mốc chung và khai báo khác biệt múi giờ/lịch cho Việt Nam. [Astrodienst](https://www.astro.com/swisseph/swepha_e.htm) là một điểm đối chiếu ephemeris theo cấu hình. Độ khớp thiên văn và hiệu lực của diễn giải cá nhân là hai tiêu chí cần bằng chứng riêng. Đối với UI, [WCAG 2.2](https://www.w3.org/TR/WCAG22/) là chuẩn chuẩn bị đề kiểm, cùng kiểm tác vụ thật và khả năng tiếp cận.

## Phân công và thứ tự

| Chặng | Team 1 · Backend, dữ liệu và phương pháp | Team 2 · Sản phẩm, UI và vận hành người dùng | Kết quả để qua chặng |
|---|---|---|---|
| 0 · Nhận việc | Bảo toàn commit sạch và snapshot WIP; khóa dependency; ưu tiên DEC15-01, D1 và quyền | Khóa preview nguồn và A/B fixture; bắt đầu UX, accessibility và rubric nội dung | Ghi tên người nhận, commit, giao diện hợp đồng, ca tái lập và reviewer. |
| 1 · Khép Level 1 local | Trust Core, profile version, queue, NUM23/BCLC, 25 API và claim output | Trang chủ, intake, Tầng 1, report 14 mục, revision, export, thao tác quyền | Schema + mock/fixture có kiểu + kiểm qua HTTP local. Lỗi quyền và tình trạng thiếu dữ liệu được thể hiện trên UI. |
| 2 · Nghiệm thu tích hợp | D1/IdP cô lập, migration có dữ liệu, retry/cancel/revoke, restore; đảm bảo artifact allowlist | QA xuyên suốt trên mobile/tablet/web, nội dung A/B, hỗ trợ, accessibility và hiệu năng | Nộp 12 demo D01–D12 theo điều kiện áp dụng, ghi rõ ca commerce nếu chờ provider. Chốt CI/ứng viên và reviewer. |
| 3 · Mở rộng theo miền | 74 API, nghiên cứu 62 phương pháp, onboarding method theo nguồn/quyền, commerce sandbox | L2–L9 và toàn bộ danh mục 28 sản phẩm/69 màn hình, Academy, Family, Practice, Organization, lãnh thổ và xuất bản | Nghiệm thu từng sản phẩm và method theo gate riêng. Lịch thực tế chốt theo năng lực đội và phụ thuộc Founder/provider. |

Hai đội nhận việc theo mã trong [Team 1](TEAM_1_BACKEND_METHODS.md), [Team 2](TEAM_2_PRODUCT_UI.md) và [ma trận giao việc](DELIVERY_MATRIX.json). Phạm vi lấy từ 316 bản ghi, 28 AF, 10 BE, 99 API, 62 phương pháp, 28 sản phẩm, 69 màn hình, 9 cấp, 20 gói tích hợp, 53 quyết định, 26 finding và các cổng kiểm soát. Một ID xuất hiện ở nhiều danh mục có thể là cùng một nghĩa vụ. AF-13 thực thi 25 API theo r3.

## Kiểm duyệt khi nộp bài

Codex kiểm độc lập trên đúng SHA/digest mà đội giao, bao gồm trace yêu cầu, diff, migration, schema/fixtures, log có exit code, reviewer nội dung và phạm vi chưa thử. Mỗi đội nộp một bản ghi cho từng gói với các ca đạt, lỗi, skip, rollback, phương án khôi phục và evidence link. Với P0 còn mở, reviewer ghi sai lệch cụ thể rồi trả đúng gói. Với một mục chờ nguồn, quyền hoặc nhà cung cấp, nêu tên vai trò xử lý và điều kiện mở. Cập nhật trạng thái theo phạm vi `LOCAL_VERIFIED`, `STAGING_VERIFIED` hoặc `BLOCKED` sau khi reviewer xác minh. Founder giữ quyết định phát hành trên ứng viên tương ứng.

Các trạng thái nút logic trên board cũ và số 232 lịch sử được giữ làm hồ sơ. Biên nhận 15/12 là bằng chứng mới cho hai snapshot trong lượt này. Chưa có kết quả nghiệm thu sản phẩm ở các tầng ngoài phạm vi kiểm nêu trên.
