# Lộ Trình Thực Thi Theo Sprint · Life Code OS (`SPRINT_EXECUTION_ROADMAP`)

> Mục tiêu: Biến toàn bộ phạm vi **316 đầu việc, 28 AF, 10 BE, 99 API, 62 phương pháp, 28 sản phẩm, 69 màn hình, 12 Demos và liên kết `Universe.iai.one`** thành **4 Sprint tuần tự, không chồng chéo**, đảm bảo mỗi Sprint đều có ứng viên chạy được và tiêu chí nghiệm thu đo đếm được.

---

## Tổng Quan 4 Sprint Từ Ngày 1 Đến Ra Mắt Toàn Hệ

```text
[ĐÃ XONG CỤC BỘ: Phase 1 + DEC15-01..05 + 180 Tests + Chrome/WebKit E2E + CI Hardened]
        │
        ▼
┌──────────────────────────────────────────────────────────────────────┐
│ SPRINT 0 (Ngày 1–2): Kích Hoạt Hạ Tầng Staging, CI & Chốt Danh Sách │
│ Mục tiêu: Đưa ứng viên 94e750f lên Remote/CI + Staging Cloudflare   │
└──────────────────────────────────┬───────────────────────────────────┘
                                   ▼
┌──────────────────────────────────────────────────────────────────────┐
│ SPRINT 1 (Tuần 1–2): Khép L1 Staging, Real OIDC, D1 Drill & 11 Demo │
│ Mục tiêu: Đóng DEC15-06 cho Level 1 -> Founder xét mở HOLD L1 Pilot │
└──────────────────────────────────┬───────────────────────────────────┘
                                   ▼
┌──────────────────────────────────────────────────────────────────────┐
│ SPRINT 2 (Tuần 3–6): Commerce Sandbox, Golden Oracles & L2–L5 UI    │
│ Mục tiêu: Đóng Demo D12, ký số Export, PWA, K17–K19 & gói L2–L5     │
└──────────────────────────────────┬───────────────────────────────────┘
                                   ▼
┌──────────────────────────────────────────────────────────────────────┐
│ SPRINT 3 (Tuần 7–12): L6–L9, 62 Methods Admission & Live Universe   │
│ Mục tiêu: 28 sản phẩm/69 màn hình, Academy/Family/Org & Universe    │
└──────────────────────────────────────────────────────────────────────┘
```

---

## Chi Tiết Từng Sprint & Điểm Giao Nhau Giữa Hai Đội

### Sprint 0 — Kích Hoạt Remote, CI & Staging Cô Lập (Ngày 1–2)
**Mục tiêu:** Chấm dứt tình trạng "local đi trước remote", mở môi trường staging Cloudflare tách biệt hoàn toàn với production `life-code-db`, chốt tên thành viên hai đội và 8 quyết định cấp tốc của Founder.

| Đội | Ticket cần xong | Phụ thuộc | Tiêu chí qua Sprint 0 |
|---|---|---|---|
| **Team 1** | `T1-01` (Push nhánh & chạy CI xanh), `T1-02` (Tạo `life-code-db-staging`, apply 16 migrations, deploy `life-code-api-staging`) | Quyền GitHub push & `CF_API_TOKEN` | GitHub Actions `Validate and Test Worker` & `Validate and Build Pages Bundle` xanh 100%; `https://life-code-api-staging...workers.dev/health` trả `200`. |
| **Team 2** | `T2-01` (Smoke local `dev:local` + deploy Pages `preview` nối sang Worker staging) | `T1-02` trả URL staging | URL Cloudflare Pages `preview` mở được `index.html` và `bao-cao-life-code.html` không lỗi CORS/Console. |
| **Founder + PM** | Điền [SUBMISSION_AND_ROSTER_TEMPLATE.md](SUBMISSION_AND_ROSTER_TEMPLATE.md) & duyệt **8 quyết định Nhóm B** trong [FOUNDER_DECISION_FASTTRACK.md](FOUNDER_DECISION_FASTTRACK.md) | Không | Có tên chủ trì Team 1, Team 2, QA độc lập và quyết định nhà cung cấp IdP / Pháp nhân / Pilot Quota. |

---

### Sprint 1 — Khép Cổng Level 1 Staging & Đủ Điều Kiện Xét Mở `HOLD` Pilot (Tuần 1–2)
**Mục tiêu:** Đóng toàn bộ nợ thực thi trên môi trường Cloudflare thật (`DEC15-03`, `DEC15-05`, `DEC15-06`), hoàn tất 11/12 Demos (`D01–D11`; `D12` chờ sandbox thương mại ở Sprint 2) và nghiệm thu đầy đủ để trình Founder xét duyệt mở **Level 1 Closed Pilot**.

| Đội | Ticket cần xong | Gói kế hoạch phủ | Tiêu chí qua Sprint 1 (Gate mở L1 Pilot) |
|---|---|---|---|
| **Team 1** | `T1-03` (Real OIDC token/JWKS adapter `BE-02`), `T1-04` (Real D1 concurrency/Cron/revoke/idempotency), `T1-05` (Real D1 Backup/Restore drill & 40-table purge), `T1-06` (Staging Security & SAST/Trivy/Gitleaks), `T1-07` (Demos `D02–D07`, `D11` trên staging) | `AF-01..AF-15`, `AF-20`, `AF-28`, `BE-01..BE-06`, `BE-08` | Không còn `501 Oidc Adapter Incomplete`; D1 staging chứng minh CAS + Cron outbox + restore drill có receipt thật; 0 lỗ hổng Critical/High; `D02–D07, D11` PASS trên staging. |
| **Team 2** | `T2-02` (Nâng cấp `bat-dau`, `dashboard`, `account`, `timeline-cuoc-doi` lên `lc-v2.js`), `T2-03` (Firefox + thiết bị iOS/Android thật), `T2-04` (WCAG 2.2 AA audit), `T2-05` (Biên tập & thẩm định nội dung 14 mục A/B), `T2-06` (UI xử lý `409/412` revision conflict & Diff), `T2-07` (Nối Check-in thật vào D1), `T2-08` (Demos `D01, D08, D09, D10` trên staging), `T2-09` (Song ngữ VI/EN đủ luồng L1) | `AF-16..AF-18`, `AF-21`, `BE-07`, `BE-09` | Chrome + Safari/WebKit + Firefox + iOS/Android thật PASS; WCAG 2.2 AA PASS; A/B khác biệt thực chất; `D01, D08, D09, D10` PASS trên staging. |
| **Independent Review + Founder** | Nghiệm thu chéo trên đúng SHA/digest staging; rà `G01–G08`, `G10–G12` và `RG0–RG13` cho phạm vi L1 Pilot (lưu ý `G09` Commerce giữ `HOLD` tới Sprint 2) | `G01–G12`, `RG0–RG13` | Hồ sơ **Staging Verified** hoàn chỉnh; Founder ký duyệt **L1 Closed Pilot (miễn phí / không thu tiền)**. |

---

### Sprint 2 — Thương Mại Sandbox, Đối Chiếu Thiên Văn Độc Lập & Sản Phẩm L2–L5 (Tuần 3–6)
**Mục tiêu:** Mở khóa thương mại có đối soát (`G09`, Demo `D12`), nâng chuẩn học thuật của 16 bộ môn lên mức kiểm chứng độc lập JPL/HKO/Astrodienst, hoàn thiện trải nghiệm PWA và tung chuỗi sản phẩm L2–L5 + K17–K19.

| Đội | Ticket cần xong | Gói kế hoạch phủ | Tiêu chí qua Sprint 2 |
|---|---|---|---|
| **Team 1** | `T1-08` (Bộ vector Golden Oracle JPL Horizons / HKO / Astrodienst), `T1-09` (6 API thương mại sandbox + Demo `D12`), `T1-10` (Signed Export URLs có kiểm soát thu hồi), `T1-11` (Hoàn thiện hợp đồng 74 API mở rộng `BE-10`), `T1-12` (API lưu trữ D1 cho K17 IPIP & Event Calibration) | `AF-19`, `AF-22`, `AF-26`, `BE-10`, `G09` | `D12` PASS (trùng webhook, lệch thứ tự, refund, đối soát ledger); Signed Export kiểm tra thu hồi sau khi revoke; 100% 16 bộ môn có sai số ghi rõ theo JPL/HKO/Astrodienst. |
| **Team 2** | `T2-10` (Biểu đồ Timeline 0–99 đa hệ trực quan + form hiệu chuẩn biến cố thực), `T2-11` (PWA manifest, cache offline tự hủy khi rút quyền, mẫu In/PDF 14 mục), `T2-12` (Màn hình & luồng `LC-L2..LC-L5`, `LC-FREE`, `LC-NUMBERS`, `LC-NUM-ATLAS`, bài trắc nghiệm K17 IPIP 50 câu) | `LC-L2..L5`, `LC-FREE`, `LC-NUMBERS`, `LC-NUM-ATLAS`, `Q28`, `Q49` | PWA chạy ổn định, xóa sạch cache khi revoke; K17 IPIP không tự điền câu bỏ trống; bộ sản phẩm L2–L5 qua QA staging. |

---

### Sprint 3 — Toàn Bộ Danh Mục L6–L9, 62 Bộ Môn & Liên Kết Sống `Universe.iai.one` (Tuần 7–12)
**Mục tiêu:** Hoàn thiện tầm nhìn hệ điều hành đời sống toàn diện (**28 sản phẩm, 69 màn hình, 62 bộ môn phân tầng minh bạch**) và đấu nối trực tiếp với hệ sinh thái **`Universe.iai.one`**.

| Đội | Ticket cần xong | Gói kế hoạch phủ | Tiêu chí qua Sprint 3 |
|---|---|---|---|
| **Team 1** | `T1-13` (Hội đồng Method Admission cho 46/62 phương pháp nghiên cứu còn lại), `T1-14` (Đấu nối sống `id.iai.one` OIDC + Cloudflare Queues CloudEvents 1.0 + Live MCP Tool Server cho Universe AI Copilot), `T1-15` (SLO/Load test, cảnh báo vận hành `ALERT_WEBHOOK_URL`, quy trình rollback tự động) | `AF-06`, `AF-23`, `G10`, `UNIVERSE_FEDERATION_CONTRACT_V1` | Mỗi method mở mới có đủ Passport/Rights/Golden Oracle; `Universe.iai.one` gọi được `lifecode.get_blueprint` & `lifecode.get_cycle_vector` có kiểm tra consent và xóa đồng bộ khi nhận sự kiện `account.deletion_requested`. |
| **Team 2** | `T2-13` (Giao diện `LC-L6..L9`, Synastry hai chủ thể có đồng thuận kép, AI Companion chuẩn `A0–A3` có kill-switch, Practice/Family/Organization/Academy/Publishing), `T2-14` (Bộ vận hành Pilot: Support Playbook, đo độ hiểu nội dung, xử lý phàn nàn, nghiệm thu Pilot) | `AF-24`, `AF-25`, `AF-27`, 69 màn hình, `G12` | Đủ 28 sản phẩm có gate riêng; Synastry từ chối nếu thiếu đồng thuận của 1 trong 2 chủ thể; bộ tài liệu Support & Pilot đạt nghiệm thu. |

---

## Bảng Ánh Xạ Truy Vết Toàn Bộ 12 Demos (`D01–D12`)

| Demo | Trọng tâm kiểm chứng | Chủ trì | Hỗ trợ | Sprint chạy trên Staging | Ticket |
|---|---|---|---|---|---|
| `D01` | Hai hồ sơ A/B khác trace, tên và nội dung thực chất | Team 2 | Team 1 | Sprint 1 | `T2-05`, `T2-08` |
| `D02` | Thiếu DOB / giờ sinh / chính sách Y -> trả `null` đúng chỗ | Team 1 | Team 2 | Sprint 1 | `T1-07` |
| `D03` | Input độc (`constructor`, array, `99:99`, trường lạ) bị từ chối sớm | Team 1 | Team 2 | Sprint 1 | `T1-07` |
| `D04` | Digest làm bearer, token revoked/hết hạn -> `401`, `0` ghi DB | Team 1 | Team 2 | Sprint 1 | `T1-07` |
| `D05` | Khác chủ thể hoặc grant thu hồi giữa job -> chặn đọc/ghi/xuất | Team 1 | Team 2 | Sprint 1 | `T1-04`, `T1-07` |
| `D06` | Module lỗi, cancel, queue gửi trùng -> partial rõ, không nhân đôi | Team 1 | Team 2 | Sprint 1 | `T1-04`, `T1-07` |
| `D07` | BCLC `12034`, `150034`, nguồn mâu thuẫn -> giữ raw span, `unresolved` | Team 1 | Team 2 | Sprint 1 | `T1-07` |
| `D08` | Sửa DOB đồng thời 2 client -> CAS `409/412`, giữ snapshot cũ | Team 2 | Team 1 | Sprint 1 | `T2-06`, `T2-08` |
| `D09` | Mobile, desktop, bàn phím, offline -> cùng ý nghĩa, sync rõ | Team 2 | Team 1 | Sprint 1–2 | `T2-03`, `T2-08`, `T2-11` |
| `D10` | Export, revoke, link hết hạn -> cùng content tree, kiểm lại quyền | Team 2 | Team 1 | Sprint 1–2 | `T1-10`, `T2-08` |
| `D11` | Marker ngoài allowlist, dispatch sai ref -> chặn build & deploy | Team 1 | Team 2 | Sprint 1 | `T1-01`, `T1-07` |
| `D12` | Webhook trùng, lệch thứ tự, refund -> đối soát ledger & entitlement | Team 1 | Team 2 | Sprint 2 | `T1-09` |
