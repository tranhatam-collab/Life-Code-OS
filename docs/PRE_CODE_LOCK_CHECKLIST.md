# Checklist — Khóa chuẩn trước khi code sâu

**Bổ sung `2026-10-30.r3`:** nhận việc duy nhất theo [tổng kế hoạch hợp nhất `2026-10-30-r3`](upgrade/2026-10-30-r3/MASTER_PLAN_RECONCILED.md), [đặc tả P0 Containment](upgrade/2026-10-30-r3/backend/P0_CONTAINMENT_IMPLEMENTATION_SPEC.md), [25 API lát cắt L1](upgrade/2026-10-30-r3/backend/OPENAPI_L1_COMPLETE_SLICE.json) và [sổ 26 finding](upgrade/2026-10-30-r3/CROSS_GENERATION_AUDIT_LEDGER.json). Thực thi code bắt buộc tạo nhánh sạch từ `main`, không gộp kho nén kế hoạch vào nhánh deploy.

**Bổ sung 2026-10-30:** dùng [bàn giao sau audit](upgrade/2026-10-29-r2/execution/DEV_HANDOFF.md) và [14 finding](upgrade/2026-10-29-r2/AUDIT_RESOLUTION.md). Trước khi giao một slice phải kiểm semantic contract, source/variant, quyền, test âm tính và candidate. Schema examples hoặc số test portable không thay bằng chứng ứng dụng. 13 API L1 và 16 permission mapping mới là đề xuất cần review, không là runtime đã đóng.

**Bổ sung 2026-10-29:** nhận việc theo [bộ bàn giao DEV hiện tại](upgrade/2026-10-29/START_HERE.md), [316 task contract](upgrade/2026-10-29/execution/TASK_DEV_CONTRACTS.json), [20 work order](upgrade/2026-10-29/execution/INTEGRATION_WORK_ORDERS.json) và [45 decision packet](upgrade/2026-10-29/execution/DECISION_EXECUTION_PACKETS.json). Dấu chọn lịch sử không thay receipt đúng candidate, quyền nguồn, kiểm thử âm tính, reviewer hoặc release gate. Khóa scope và file allowlist trước khi code; bộ tài liệu này chưa triển khai ứng dụng.

**Bổ sung 2026-10-20:** checklist này giữ làm nguồn thiết kế cũ. Các dấu đã chọn phía dưới cần revalidation theo [bộ chuẩn bị dev hiện tại](upgrade/2026-10-20/00_Doc_truoc/DEV_START_HERE_2026-10-20.md), method/source/rights registry và FPOS gate mapping. Không dùng checklist cũ thay approval của baseline mới. Phạm vi supersede là lời khẳng định đã khóa/đã sẵn sàng; giữ nội dung và lịch sử kiểm tra cũ để truy vết.

Nguồn: `README.md` mục **30**, **31**, **32**. Đánh dấu `[x]` khi đã chốt trong docs/code; mọi thay đổi sau đó phải cập nhật README trước (mục 33).

**Tài liệu đã có (tiến độ Trục B):**

- [GLOSSARY.md](./GLOSSARY.md) — bản khóa ngôn ngữ v1 (tên hệ, 9 level, thuật ngữ cấm/dùng, LCI)  
- [DATA_MODEL.md](./DATA_MODEL.md) — 5 profile (README §16)  
- [REPORT_LAYERS.md](./REPORT_LAYERS.md) — 4 lớp report (README §11)  
- [schemas/engine-output-v1.schema.json](./schemas/engine-output-v1.schema.json) — JSON engine output (README §17)  
- [OUTPUT_CONTRACT_V1.md](./OUTPUT_CONTRACT_V1.md) — output contract v1 (README §17)  
- [CORE_OUTPUT_CODES.md](./CORE_OUTPUT_CODES.md) — core output codes (README §18)  
- [LEVELS_ARCHITECTURE_V1.md](./LEVELS_ARCHITECTURE_V1.md) — kiến trúc Input/Engine/Output 9 level + widgets + unlock flow
- [REPORT_GENERATOR_ARCHITECTURE_V1.md](./REPORT_GENERATOR_ARCHITECTURE_V1.md) — pipeline + templates system (README §21)
- [ETHICS_GUARDRAILS_V1.md](./ETHICS_GUARDRAILS_V1.md) — đạo đức/guardrails (README §4 + §26)
- [LCI_FORMULA_V1.md](./LCI_FORMULA_V1.md) — Life Code Index formula v1 (README §19)
- [TIMELINE_ALGORITHM_V1.md](./TIMELINE_ALGORITHM_V1.md) — Timeline 0–99 algorithm v1 (Level 6)
- [RISK_WEALTH_MISSION_FORMULAS_V1.md](./RISK_WEALTH_MISSION_FORMULAS_V1.md) — Risk/Wealth/Mission formulas v1
- [AUTOMATIC_REPORT_APP_V1.md](./AUTOMATIC_REPORT_APP_V1.md) — automatic report app v1

---

## Giai đoạn khóa chuẩn (mục 31 — thứ tự)

- [x] 1. Khóa ngôn ngữ toàn hệ *(chốt bằng [GLOSSARY.md](./GLOSSARY.md) + [CORE_OUTPUT_CODES.md](./CORE_OUTPUT_CODES.md))*  
- [x] 2. Khóa kiến trúc 9 level *(chốt bằng [LEVELS_ARCHITECTURE_V1.md](./LEVELS_ARCHITECTURE_V1.md))*  
- [x] 3. Khóa kiến trúc report generator *(chốt bằng [REPORT_GENERATOR_ARCHITECTURE_V1.md](./REPORT_GENERATOR_ARCHITECTURE_V1.md) + templates 1–9 trong `docs/report-templates/`)*  
- [x] 4. Khóa output contract *(chốt bằng schema + [OUTPUT_CONTRACT_V1.md](./OUTPUT_CONTRACT_V1.md))*  
- [x] 5. Khóa glossary  

---

## A — Ngôn ngữ

- [x] Tên hệ (chuẩn hiển thị + internal)  
- [x] Tên 9 level (đồng bộ UI / report / API)  
- [x] Tên output (từng loại báo cáo / chỉ số)  
- [x] Glossary (thuật ngữ cấm / bắt buộc — xem README mục 7)  

## B — Sản phẩm (theo level)

- [x] Input từng level  
- [x] Engine từng level  
- [x] Output từng level  
- [x] Độ dài / cấu trúc report  
- [x] Widget từng level  
- [x] Unlock flow  

## C — Report system

- [x] 4 lớp report  
- [x] Templates 1–9  
- [x] Quy ước đặt tên file  
- [x] Quy ước placeholder  
- [x] Render pipeline  

## D — Data model

- [x] Identity profile  
- [x] Input profile  
- [x] Analysis profile  
- [x] Growth profile  
- [x] Event profile  

## E — Engine contracts

- [x] Score  
- [x] Confidence  
- [x] Signals  
- [x] Insights  
- [x] Recommendations  

## F — Ethics (đối chiếu README mục 4 + 26)

- [x] Không ngày chết  
- [x] Không phán quyết tuyệt đối  
- [x] Mọi kết luận mạnh có confidence  
- [x] Forecast có điều kiện đúng/sai  
- [x] Output dẫn tới hành động  

---

## Sau khóa chuẩn — 4 bước kỹ thuật (mục 31)

- [x] Life Code Index formula  
- [x] Timeline 0–99 algorithm  
- [x] Risk / Wealth / Mission formulas  
- [x] Automatic report app  

---

## Definition of Done (mục 32) — mỗi giai đoạn

- [x] Docs chuẩn  
- [x] Code tương ứng  
- [x] Test chạy được  
- [x] Output JSON chuẩn  
- [x] Rule khi thiếu dữ liệu  
- [x] Có confidence trong output  
- [x] Không mâu thuẫn README  

---

## Thứ tự lập trình sau cùng (mục 31)

- [x] Engine (v1: LCI + Timeline + Risk/Wealth/Mission + smoke tests)  
- [x] API (Worker deployed: `/health`, `/api/v1/lci`, `/api/v1/timeline`, `/api/v1/life-code-data`, `/api/v1/profile/:id`, `/api/v1/report`)  
- [x] Web (form nhập liệu → API, dashboard động, engine lab production)  
- [x] App (đã có D1 + session token auth + edit profile + logout + profile settings nâng cao + quản trị phiên theo session + audit logs + rate-limit + contract/rate-limit smoke tests + monitor page nội bộ + ops alert-check endpoint)  
- [x] Report system (templates 1-9, render pipeline level 1-9, PDF export trong Engine Lab)  
