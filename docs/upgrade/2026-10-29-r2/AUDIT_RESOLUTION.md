# Đối chiếu 14 kết luận audit

Nguồn audit được giữ nguyên tại `../sources/audit-a0a3bd64-2026-10-29/`. Các probe nhập vào là bằng chứng của người audit, không đổi thành kết quả chạy mới. Source đã đối chiếu session/build/workflows, method router/catalog và receipt tại candidate a0a3bd64.

## LC-AUD-01 — session

Hash trong session_token có thể được dùng trực tiếp như bearer do fallback so khớp token thô.

Phương án: Loại bỏ fallback mơ hồ. Chỉ nhận raw credential để băm và so với digest; có scheme/version rõ hoặc thu hồi legacy theo quy trình; không nâng quyền từ bearer legacy.

Thực thi: AF-02; [đặc tả](backend/TRUST_CORE_AND_CONTAINMENT.md). Trạng thái runtime: OPEN.

Nghiệm thu: raw token hợp lệ được nhận; stored digest và digest-of-digest bị từ chối; request bị từ chối không sửa session; migration lỗi không cho phép request.

## LC-AUD-02 — intake

POST /api/v1/life-code-data vẫn tạo và lưu hồ sơ mới khi không có session nhưng có name.

Phương án: Containment mặc định deny; guest compute phải stateless và synthetic/public scope; persistent intake chỉ sau account/subject/purpose/basis được kiểm tra.

Thực thi: AF-03; [đặc tả](backend/TRUST_CORE_AND_CONTAINMENT.md). Trạng thái runtime: OPEN.

Nghiệm thu: anonymous không có DB write; invalid/revoked bearer không rơi về tạo guest profile; input score/weight không có thẩm quyền.

## LC-AUD-03 — engine

Endpoint vẫn trả LCI từ score/weight client và timeline Math.sin; một lớp đạt full, điểm vượt 100 vẫn được nhận.

Phương án: Cách ly experimental_legacy và khóa route thật; không sửa threshold để tạo năm sứ mệnh; coverage do server-defined requirements.

Thực thi: AF-04; [đặc tả](backend/TRUST_CORE_AND_CONTAINMENT.md). Trạng thái runtime: OPEN.

Nghiệm thu: single layer không tạo full toàn hồ sơ; score 500/confidence 2 bị từ chối; legacy routes disabled by default; timeline không có generated fate claims.

## LC-AUD-04 — deployment

Nhánh review không auto-deploy bởi push nhưng workflow_dispatch và merge main có thể triển khai không qua gates. Pages luôn --branch=main, commit-dirty=true.

Phương án: Tách doc review và runtime changes bằng quy trình không phá lịch sử; thêm branch/ref guard, protected environment, required validation, artifact receipt và safe rollback.

Thực thi: AF-06; [đặc tả](backend/TRUST_CORE_AND_CONTAINMENT.md). Trạng thái runtime: OPEN.

Nghiệm thu: dispatch trên review ref không được tới deploy step; merge chỉ qua scope được duyệt; Pages/Worker có receipt tách riêng.

## LC-AUD-05 — public_bundle

prepare-pages.sh dùng denylist; tools/, api/, engine/ và .env marker lọt dist trong thử nghiệm synthetic.

Phương án: Build bằng allowlist và fail khi artifact chứa nội dung ngoài danh mục; không chỉ thêm một số mục exclude.

Thực thi: AF-05; [đặc tả](backend/TRUST_CORE_AND_CONTAINMENT.md). Trạng thái runtime: OPEN.

Nghiệm thu: tools/api/engine/.env markers không xuất hiện; asset manifest exact; không gói hồ sơ/evidence/fixtures riêng tư.

## LC-AUD-06 — reference_dispatcher

Dispatcher V3 tra property trên object thường nên constructor/toString bị coi là method; constructor trả nguyên score/probability client.

Phương án: Giữ archive nguyên; tạo adapter mới dùng Map/Object.hasOwn, schema trước dispatch và validate envelope sau xử lý.

Thực thi: AF-09; [đặc tả](methods/METHOD_CORE_AND_RESEARCH.md). Trạng thái runtime: OPEN.

Nghiệm thu: constructor/toString/__proto__/method không có trong registry bị từ chối; output ngoài result contract bị chặn.

## LC-AUD-07 — schema_runtime

Demo nhận profile là array, birth_time 99:99 và trường ngoài schema; lifetime giữ trường tùy ý rồi gắn self_report.

Phương án: Input/output schema ở ranh giới mỗi adapter; object không nhận array; đóng additionalProperties phù hợp; phân biệt self_report với derived/model fields.

Thực thi: AF-09, AF-13; [đặc tả](methods/METHOD_CORE_AND_RESEARCH.md). Trạng thái runtime: OPEN.

Nghiệm thu: array profile bị từ chối; invalid time bị từ chối hoặc giữ raw-unconfirmed rõ; unknown fields không đi vào claims; declared schema và runtime đồng thuận.

## LC-AUD-08 — reports

Bốn đoạn đọc của hai hồ sơ synthetic khác nhau giống nhau khi cùng số module; L2–L9 được code đánh NOT_GENERATED.

Phương án: Xây content plan theo claims, method trace, câu hỏi/goal; mỗi cấp có golden report và diff semantics; dữ liệu thiếu không bịa nhưng phần có thể tính phải được giải thích.

Thực thi: AF-16; [đặc tả](product/REPORT_FACTORY_AND_L1.md). Trạng thái runtime: OPEN.

Nghiệm thu: thay dữ kiện chỉ đổi phần phụ thuộc; có giải thích số thực tính của hồ sơ; L1 đủ 14 mục; 9 contracts không bị coi là 9 engine đã chạy.

## LC-AUD-09 — api_contracts

81/99 API đích còn blockers:65 generic success,10 thiếu typed success,6 ReferenceResult;16 V3 operations thiếu action/resource cụ thể.

Phương án: Đóng contract theo vertical slice, typed responses/errors/state/permissions/idempotency và ví dụ positive/negative.

Thực thi: AF-13, AF-22; [đặc tả](backend/API_AND_VERTICAL_SLICE.md). Trạng thái runtime: OPEN.

Nghiệm thu: SDK chỉ sinh cho slice có contract hoàn chỉnh; every operation có quyền cụ thể; schema semantic review không chỉ resolve refs.

## LC-AUD-10 — receipts

--portable bỏ kiểm tra Git và protected runtime; non-portable lại so HEAD với intake 336ef35a, không phải commit mới a0a3bd64.

Phương án: Giữ intake receipt; thêm post-commit candidate receipt liên kết parent/source-tree/current SHA và app diff; tách bundle,source,test,runtime,approval receipts.

Thực thi: AF-01, AF-28; [đặc tả](evidence/CANDIDATE_AND_DELIVERY.md). Trạng thái runtime: OPEN.

Nghiệm thu: không sửa lịch sử intake để làm pass; non-portable kiểm exact candidate mới; portable receipt scope vẫn planning-only.

## LC-AUD-11 — HNH_and_methods

62 adapter là phạm vi tích hợp; source_reference_flag_count=11, production_released_count=0.

Phương án: Nghiệm thu từng method pack: nguồn/edition,rule/input/output,variants,trace,golden,negative,report và reviewer; bảo toàn các môn chưa hoàn tất.

Thực thi: AF-10, AF-12, AF-23; [đặc tả](methods/METHOD_CORE_AND_RESEARCH.md). Trạng thái runtime: OPEN.

Nghiệm thu: từng mục cần đáp ứng source-to-report chain; không công bố prediction validity từ tính xác định.

## LC-AUD-12 — session

expires_at rỗng/null/không parse được được nhận; fallback có thể cập nhật hàng trước kiểm revoked/expiry.

Phương án: Validate expiry hữu hạn, hợp lệ và còn hạn; kiểm revoked/expiry trước mọi write; không swallow lỗi ngoài trường hợp đã phân loại.

Thực thi: AF-02; [đặc tả](backend/TRUST_CORE_AND_CONTAINMENT.md). Trạng thái runtime: OPEN.

Nghiệm thu: invalid/missing/expired/revoked đều reject; reject không sửa token.

## LC-AUD-13 — profiles

Session start hoặc life-code-data upsert profile dùng payload.birth_* || null, có thể thay dữ kiện đang có bằng null khi không gửi lại.

Phương án: Tách session, profile update và analysis; absent khác explicit null; khóa version/concurrency; không rewrite profile ngoài request được phép.

Thực thi: AF-03, AF-08; [đặc tả](backend/DATA_JOBS_MIGRATION.md). Trạng thái runtime: OPEN.

Nghiệm thu: đăng nhập/khởi chạy lại không xóa birth fields; PATCH omitted khác explicit null; report cũ giữ snapshot.

## LC-AUD-14 — archive

ZIP 82,721,403 byte được commit, cùng nhiều archive/snapshot lồng nhau.

Phương án: Giữ audit checkpoint; các gói lớn về sau dùng Releases/LFS hoặc kho artifact có digest/retention theo quyết định, không force-push lịch sử.

Thực thi: AF-28; [đặc tả](evidence/CANDIDATE_AND_DELIVERY.md). Trạng thái runtime: OPEN.

Nghiệm thu: path/hash crosswalk nguồn không mất; reader start chỉ một canonical root.
