# Sổ nghiên cứu bổ sung — cập nhật 30/10/2026

Phạm vi: tài liệu chính thức về bảo mật, hợp đồng, dữ liệu, nguồn gốc, lịch/thiên văn, Unicode, đo lường và UX; đối chiếu code/công thức trong dự án. Các nguồn dài được đọc ở phần liên quan, không tuyên bố đã đọc toàn bộ tiêu chuẩn hoặc sách. Ngày tìm nguồn ban đầu29/10, tiếp tục30/10; URL `current/latest` phải pin phiên bản khi DEV chọn dependency. Những kiến nghị thiết kế bên dưới là suy luận của dự án từ nguồn, không phải nguyên văn yêu cầu của tất cả tiêu chuẩn.

| ID | Nguồn chính thức và phần đã kiểm | Áp dụng cụ thể | Giới hạn |
|---|---|---|---|
| R-A01 | [OWASP Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html): expiration, renewal, lifecycle | server expiry, revoke, re-auth; đối chiếu LC-AUD01/12 | không chứng minh patch đã an toàn |
| R-A02 | [GitHub environments](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments): required reviewers, branch/tag, plan availability | guard cả dispatch và push, đọc lại environment | chưa đọc provider settings của repo |
| R-A03 | [JSON Schema object](https://json-schema.org/understanding-json-schema/reference/object): additionalProperties và composition | schema đóng; cẩn trọng allOf | validate syntax không đủ business rules |
| R-A04 | [JSON Schema type/format](https://json-schema.org/understanding-json-schema/reference/type): format assertion | bắt date/time parser thực; từ chối99:99 | support format tùy validator |
| R-A05 | [RFC9457](https://www.rfc-editor.org/rfc/rfc9457.html): problem details | Lỗi HTTP có code/request_id, không rò dữ liệu | Mã lỗi miền nghiệp vụ là thiết kế dự án |
| R-A06 | [RFC9110](https://www.rfc-editor.org/rfc/rfc9110.html): conditional requests/If-Match | Chống cập nhật bản cũ bằng strong ETag và transaction | Không tự bảo vệ cạnh tranh trong DB |
| R-A07 | [PostgreSQL row security](https://www.postgresql.org/docs/current/ddl-rowsecurity.html): owner bypass, constraints | Role app không dùng owner/BYPASSRLS; test khác tenant | Không tuyên bố D1 có RLS tương đương |
| R-A08 | [W3C WCAG2.2](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html): mục2.5.8 | Target24px cùng ngoại lệ; design ưu tiên44px | Không đủ chứng nhận WCAG toàn site |
| R-A09 | [IANA theory](https://www.iana.org/time-zones/theory): scope/historical accuracy | Lưu zone, version, precision và DST candidates | Trước1970 cần nguồn bổ sung |
| R-A10 | [Unicode UAX15](https://www.unicode.org/reports/tr15/): normalization | Giữ raw/NFC; chuyển tự riêng | Normalization không là dịch nghĩa |
| R-A11 | [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/manual.html): frames, time scales | Oracle thiên văn cần frame, observer, time basis | Không chứng minh diễn giải chiêm tinh |
| R-A12 | [HKO calendar](https://www.hko.gov.hk/en/gts/time/conversion.htm): chỉ mục1901–2100 | Đối chiếu lịch trong phạm vi công bố | Chưa đọc200bảng năm; không đồng nhất mọi lịch Việt |
| R-A13 | [IPIP permission](https://ipip.ori.org/newPermission.htm): public domain | Quyền item/scales theo nguồn | Không tự xác nhận bản dịch, norm hoặc clinical use |
| R-A14 | [W3C PROV-O](https://www.w3.org/TR/prov-o/): entity/activity/derivation | Đồ thị nguồn và cạnh revision | Không bắt buộc RDF; không tự xác nhận hiệu lực bằng chứng |
| R-A15 | [OWASP prompt injection](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html): tool boundary | Kiểm quyền ngoài LLM, kiểm claims và tool calls | Lọc prompt không bảo đảm chống injection |
| R-A16 | [GitHub releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases): tag/assets | Delta và manifest, tránh ZIP lồng nhau | Chưa upload hoặc chọn retention |
| R-A17 | [IPIP scoring](https://ipip.ori.org/newScoringInstructions.htm): keyed responses | Giữ instrument version và reverse keying | Cần đọc đúng scale/item trước implement |
| R-A18 | [HKO24tiết khí](https://www.hko.gov.hk/en/gts/time/24solarterms.htm): solar longitude | Tách mốc thiên văn và quy tắc đổi trụ | Không tự chọn trường phái Bát Tự |
| R-A19 | [USNO solar coordinates](https://aa.usno.navy.mil/faq/sun_approx): approximate model | Đầu mối oracle và sai số để review | Chưa dùng làm engine production |
| R-A20 | [RFC 9700](https://www.rfc-editor.org/rfc/rfc9700.html): mục 2.1, 2.2, 2.4, PKCE S256, issuer và replay | Authorization code, ràng buộc callback, tránh password grant | Chưa chọn IdP, thư viện hoặc đăng ký client |
| R-A21 | [Cloudflare D1Database](https://developers.cloudflare.com/d1/worker-api/d1-database/): prepare và batch transaction | Guard CAS, insert version và outbox cùng giao dịch; thêm ca zero-row update | Chưa chạy D1 transaction/race test; thiết kế SQL cần chứng minh riêng |
| R-A22 | [Stripe webhooks](https://docs.stripe.com/webhooks): raw body, chữ ký, duplicate, event ordering và xử lý async | Inbox bền vững và reducer idempotent theo trạng thái | Là nguồn kỹ thuật tham khảo; chưa chọn Stripe hoặc payment provider |

## Câu hỏi nghiên cứu đã chuyển thành quyết định thiết kế

- Session: digest/credential không phân biệt được trong cột cũ → scheme mới và re-auth khi không đủ provenance; không dùng fallback lookup.
- Schema: `format` thường chỉ là annotation → validator có assertion/date parser, test invalid ngày/giờ và array profile.
- Quyền: RLS không bảo vệ mọi role → service-account tests và kiểm quyền cả job/cache/export, không chỉ endpoint đầu vào.
- Công thức: cùng root có thể khác compound/variant → giữ path và policy digest, report giải thích riêng.
- Lịch: timezone và thời gian thiên văn không thay thế nhau → UTC candidates và time-scale metadata riêng.
- Nội dung: quyền dùng item không là bằng chứng bản dịch đo đúng → instrument-specific validation work trước sử dụng rộng.
- UX: một giao diện có screenshot đẹp không chứng minh flow → task-based test trên mobile/desktop và accessibility.

## Các nguồn còn thiếu, không được giả là đã nghiên cứu xong

BCLC0/5, thứ bậc/chế hóa; NUM23 đủ23component theo edition; Psychomatrix17 và các số phụ; văn bản Tử Vi/Bát Tự/Kỳ Môn/Lục Nhâm/Thái Ất; hệ Ấn Độ/khu vực; quyền Human Design/Gene Keys; bản dịch instrument; nội dung bản địa và ý kiến pháp lý từng quốc gia. Các tìm kiếm đầu mối cho BCLC và thư mục sách số–tên chưa cung cấp toàn văn, edition và trang đủ để đóng method release. Không dùng trang thương mại, snippet hoặc nguồn lặp từ cùng một tác giả để giả nhiều bằng chứng độc lập.

Mỗi packet phương pháp chỉ ra output cần lấy: source bản hợp pháp, chapter/page, variant, rule, golden tự tính, counterexample, sample report và reviewer. Chi phí mua nguồn/license/cố vấn phải xin báo giá thực tế, không tự đặt số. Ghi bằng chứng đã đọc/đã được quyền ở cấp rule; việc “đã biết tên sách” không làm phần này complete.

## Nghiên cứu thực nghiệm và sản phẩm sau này

Đặt riêng ba protocol: (a) arithmetic correctness bằng oracle độc lập, (b) usability/comprehension bằng task và phỏng vấn, (c) predictive validation chỉ khi có claim cụ thể, target/horizon/population, preregistration, holdout, calibration và baseline so sánh. Cấm dùng (a) hoặc cảm nhận từ (b) làm bằng chứng cho (c). Ghi feedback phát sinh sau đọc report là `observed_after_report` để tránh vòng tự xác nhận; không trộn vào dữ liệu độc lập trước report.
