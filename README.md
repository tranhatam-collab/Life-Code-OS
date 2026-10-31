# Life-Code-OS

## Bản điều phối hợp nhất sau đối chiếu toàn diện — `2026-10-30.r3`

Điểm bắt đầu duy nhất hiện hành nằm tại [tổng kế hoạch đối chiếu toàn hệ thống](docs/upgrade/2026-10-30-r3/MASTER_PLAN_RECONCILED.md), [đặc tả thực thi Chặng 1 P0 Containment](docs/upgrade/2026-10-30-r3/backend/P0_CONTAINMENT_IMPLEMENTATION_SPEC.md) và [hàng đợi Sprint 28 gói AF](docs/upgrade/2026-10-30-r3/execution/SPRINT_EXECUTION_QUEUE.json). Bản `2026-10-30.r3` khóa 5 định hướng kiến trúc Chặng 1–2 (`LOCK-01..05`), đóng đủ 25 thao tác OpenAPI 3.1 cho lát cắt Level 1 khép kín, hợp nhất sổ 53 quyết định (`Q1–Q53`) và sổ 26 finding xuyên thế hệ. Trạng thái phát hành vẫn **HOLD**; thực thi code Chặng 1 phải tách nhánh sạch từ `main`.

## Bổ sung sau audit — nghiên cứu cập nhật ngày 30/10/2026

Bắt đầu tại [tổng kế hoạch sau audit a0a3bd64](docs/upgrade/2026-10-29-r2/MASTER_PLAN.md) và [bàn giao DEV](docs/upgrade/2026-10-29-r2/execution/DEV_HANDOFF.md). Phần bổ sung đối chiếu 14 finding, đặc tả Trust Core, dữ liệu, method core, 13 API cho luồng Level 1, 16 đề xuất quyền V3, báo cáo 14 mục và chương trình nghiên cứu toàn bộ 62 phương pháp. Các bản cũ dưới đây được giữ nguyên để truy vết. Đây là cập nhật kế hoạch; các finding runtime và quyết định phát hành vẫn HOLD cho tới khi có bằng chứng triển khai/kiểm thử đúng candidate.

## Tổng kế hoạch và bàn giao DEV ngày 29 tháng 10 năm 2026

Mở [tổng kế hoạch hợp nhất V1, V2, V3 và local r2](docs/upgrade/2026-10-29/MASTER_PLAN.md), [hướng dẫn nhận việc](docs/upgrade/2026-10-29/START_HERE.md) và [báo cáo bàn giao](docs/upgrade/2026-10-29/INTEGRATION_AND_DEV_HANDOFF_REPORT.md). Bộ mới giữ nguyên nguồn cũ, bổ sung 316 bản ghi kế hoạch, 45 decision packet, hợp đồng 62 adapter/99 API/28 sản phẩm/69 màn hình/chín cấp báo cáo và truy vết 407 dòng. Đây là bản điều phối kế hoạch hiện tại; trạng thái thực thi cần receipt riêng.

Phạm vi cập nhật là tài liệu local và công cụ kiểm tra kế hoạch. Release vẫn HOLD. Chi tiết áp dụng tại [Document Authority ngày 29/10](docs/upgrade/2026-10-29/DOCUMENT_AUTHORITY.md); các bản ngày 20/10 và nội dung phía dưới giữ nguyên để đối chiếu lịch sử.

## Cập nhật bộ kế hoạch ngày 20 tháng 10 năm 2026

Theo yêu cầu Founder, bộ kế hoạch chuẩn bị dev hợp nhất nằm tại [docs/upgrade](docs/upgrade/README.md), kèm toàn bộ 149 tệp gốc ngày 11/10 được bảo toàn, registry mở rộng và demo tổng hợp. Đội phát triển bắt đầu tại [DEV Start Here](docs/upgrade/2026-10-20/00_Doc_truoc/DEV_START_HERE_2026-10-20.md).

Phạm vi supersede: các phát biểu bên dưới về README là authority duy nhất, thiết kế đã khóa và sản phẩm đã đủ điều kiện code/release cần áp dụng theo [Document Authority](docs/upgrade/2026-10-20/00_Doc_truoc/DOCUMENT_AUTHORITY.md) cùng FPOS hiện hành. Nội dung cũ được giữ nguyên làm nguồn đối chiếu; các quyết định sản phẩm, công thức, quyền nguồn và release chưa có receipt vẫn cần review. Release hiện HOLD. Cập nhật này không triển khai ứng dụng hoặc sửa runtime.

Dưới đây là **README.md bản khóa chuẩn duy nhất** để làm **single source of truth** cho toàn bộ hệ Life Code OS.
Anh có thể copy nguyên khối này vào file:

```text
README.md
```

````md
# Life Code OS

**Mật Mã Đời Người**  
**Huyền Nhân Học – Human Life Intelligence System**

---

## 1. Mục đích của README này

Đây là **tài liệu gốc duy nhất** để khóa toàn bộ định hướng của hệ thống Life Code OS.

Từ thời điểm này:

- mọi đội ngũ phải bám README này
- mọi tài liệu con phải không được mâu thuẫn với README này
- mọi code, database, API, web, app, AI, report đều phải đi theo đúng logic tại đây
- không được tự ý đổi tên hệ, đổi flow, đổi level, đổi report language nếu chưa cập nhật README này trước

README này là:

- **single source of truth**
- **master memory document**
- **project contract**
- **system manifesto + technical north star**

---

## 2. Life Code OS là gì

**Life Code OS** là một **Human Life Intelligence System**.

Nó là một hệ thống phân tích cấu trúc đời người dựa trên:

- dữ liệu sinh
- chu kỳ thời gian
- họ tên và ngôn ngữ
- hành vi
- hình thái cơ thể
- bối cảnh xã hội
- dữ liệu biến cố thực tế

để tạo ra:

- Life Code Index
- Adjusted Life Code Index
- timeline cuộc đời
- risk map
- wealth pattern
- relationship pattern
- mission path
- kế hoạch hành động thực tế

---

## 3. Life Code OS không phải là gì

Life Code không phải:

- bói toán
- fortune telling
- fate reading
- hệ phán quyết định mệnh
- công cụ tiên tri tuyệt đối
- công cụ dự đoán ngày chết
- công cụ thay thế ý chí con người
- công cụ thao túng người dùng dễ tổn thương

Life Code phải luôn được hiểu là:

- hệ phân tích cấu trúc
- hệ đọc chu kỳ
- hệ dự báo xác suất
- hệ hướng dẫn chuyển hóa

---

## 4. Tuyên ngôn bắt buộc

Life Code phải tuân thủ 8 nguyên tắc:

1. **Không tuyệt đối hóa số phận**  
   Mọi kết luận đều là xác suất, không phải định mệnh cố định.

2. **Không kết luận từ một lớp đơn lẻ**  
   Mọi nhận định mạnh phải có cross-layer agreement.

3. **Mọi output phải có confidence**  
   Không có confidence thì không được dùng kết luận mạnh.

4. **Mọi forecast phải có điều kiện đúng và điều kiện sai**  
   Không được viết như lời tiên tri.

5. **Mọi output phải dẫn tới hành động**  
   Nếu chỉ mô tả mà không chuyển thành hành động, hệ chưa hoàn chỉnh.

6. **Mọi layer thiếu dữ liệu phải được đánh dấu rõ**  
   Không tự bịa score.

7. **AI chỉ là tầng tăng cường, không phá triết lý gốc**  
   Rule-based architecture là nền trước.

8. **Con người luôn có khả năng đổi quỹ đạo**  
   Life Code đọc trajectory, không đọc fixed fate.

---

## 5. Trục tư duy bắt buộc của toàn hệ

Toàn hệ phải đi theo trục:

**Triết lý → Dữ liệu → Công thức → Engine → Web → App → AI → Báo cáo đầu ra**

Nếu lệch trục này, hệ sẽ rơi vào một trong ba lỗi:

- đẹp mà rỗng
- code được mà không đúng
- hay nhưng không kiểm định được

---

## 6. Tên chuẩn toàn hệ

### 6.1. Tên hệ sản phẩm

**Life Code OS**  
**Mật Mã Đời Người**  
**Huyền Nhân Học – Human Life Intelligence System**

### 6.2. Domain

- Web (công khai): `lifecode.iai.one`
- API: `api.lifecode.iai.one`
- Admin: `admin.lifecode.iai.one`

*(Hostname cũ trong bản nháp `life.code.iai.one` được thay bằng một cấp subdomain cho DNS đơn giản; kế hoạch Git + Cloudflare: [docs/GIT_CLOUDFLARE_LIFECODE.md](./docs/GIT_CLOUDFLARE_LIFECODE.md).)*

### 6.3. Tên repo

`life-code-os`

### 6.4. Tên Pages project

`life-code-os` (trùng tên project trên Cloudflare Dashboard)

### 6.5. Tên Worker API

`life-code-api`

### 6.6. Tên D1 database

- Production: `life-code-db-prod`
- Staging: `life-code-db-staging`

### 6.7. Tên R2 buckets

- Assets: `life-code-assets-prod`
- Private: `life-code-private-prod`

### 6.8. D1 / R2 bindings

- D1 binding: `DB`
- R2 assets binding: `ASSETS`
- R2 private binding: `PRIVATE_ASSETS`

---

## 7. Ngôn ngữ chuẩn toàn hệ

### Không dùng

- Chapter
- Lesson
- Fate reading
- Fortune telling

### Dùng thống nhất

- Level
- Life Layer
- Insight Layer
- Signal
- Pattern
- Field
- Direction
- Window
- Strategy
- Mission

---

## 8. Tên chuẩn 9 Levels

1. **Self Signal**
2. **Inner Architecture**
3. **Behavior Code**
4. **Work & Wealth Code**
5. **Relationship Field**
6. **Life Timeline**
7. **Body Intelligence**
8. **Mission Path**
9. **Full Life Code**

---

## 9. Logic chuẩn của 9 Levels

Mỗi level phải khác nhau ở 5 thứ:

1. đầu vào dữ liệu  
2. engine được dùng  
3. độ sâu phân tích  
4. đầu ra báo cáo  
5. hành động gợi ý

---

## 10. Mô tả chuẩn 9 Levels

### Level 1 – Self Signal

**Mục tiêu**  
Cho người dùng bản đồ nền đầu tiên: tôi là ai ở tầng cấu trúc.

**Input**
- full_name
- date_of_birth
- time_of_birth
- place_of_birth
- gender
- current_location cơ bản

**Engines**
- Birth Chrono Code
- Name Code
- Numerological Base
- Basic Cycle Analysis

**Output**
- core identity sơ bộ
- life code index sơ bộ
- điểm mạnh bẩm sinh
- vùng rủi ro đầu tiên
- chu kỳ hiện tại
- tín hiệu nhiệm vụ sơ bộ
- hành động 30 ngày

**Report**
- `Level1_SelfSignal_Report`

**Độ dài**
- 30–50 trang

---

### Level 2 – Inner Architecture

**Mục tiêu**  
Đi vào cấu trúc nội tâm sâu hơn và hướng 3 năm.

**Input**
- dữ liệu Level 1
- social context cơ bản
- life phase detail
- mini questionnaire

**Engines**
- Level 1 engines
- Birth Matrix mở rộng
- 9-year cycle
- 27-year cycle
- Social Fate Base
- Deep Structure Engine

**Output**
- inner architecture
- deep pattern
- pattern đổi hướng
- risk map sơ bộ
- wealth tendency sơ bộ
- relationship tendency sơ bộ
- 3-year direction
- 90-day focus

**Report**
- `Level2_InnerArchitecture_Report`

**Độ dài**
- 40–60 trang

---

### Level 3 – Behavior Code

**Mục tiêu**  
Kéo hệ từ cấu trúc sang đời sống thật.

**Input**
- dữ liệu Level 2
- questionnaire hành vi đầy đủ
- sleep
- stress
- work
- money
- relationship patterns

**Engines**
- Behavior Engine
- Habit Pattern Engine
- Stress Pattern Engine
- Decision Style Engine
- Recovery Engine

**Output**
- behavior profile
- decision style
- stress pattern
- work behavior
- energy leakage
- recovery mode
- hành vi làm lệch vận
- hành vi nâng vận

**Report**
- `Level3_BehaviorCode_Report`

**Độ dài**
- 50–70 trang

---

### Level 4 – Work & Wealth Code

**Mục tiêu**  
Mở lớp tài chính, nghề nghiệp, tài sản, công việc.

**Input**
- dữ liệu Level 3
- income history
- work history
- money behavior
- risk tolerance
- ownership style

**Engines**
- Wealth Engine
- Work Pattern Engine
- Career Cycle Engine
- Financial Risk Engine

**Output**
- wealth pattern
- money leakage zones
- suitable work archetype
- financial stress windows
- asset direction
- 1-year work and finance guidance

**Report**
- `Level4_WealthCode_Report`

**Độ dài**
- 50–80 trang

---

### Level 5 – Relationship Field

**Mục tiêu**  
Mở tầng quan hệ người với người.

**Input**
- dữ liệu Level 3
- relationship history
- trust pattern
- marriage / breakup history
- friendship / co-founder pattern

**Engines**
- Relationship Engine
- Trust Pattern Engine
- Conflict Trigger Engine
- Attachment Engine
- Human Field Mapping

**Output**
- relationship style
- attachment tendency
- trust pattern
- conflict triggers
- supportive partner type
- destructive partner type
- healing direction

**Report**
- `Level5_RelationshipField_Report`

**Độ dài**
- 50–80 trang

---

### Level 6 – Life Timeline

**Mục tiêu**  
Mở trọn bản đồ thời gian cuộc đời.

**Input**
- dữ liệu Level 1–5
- life events history
- timeline calibration

**Engines**
- Timeline Engine
- Event Probability Engine
- Risk Window Engine
- Peak Window Engine
- Transformation Window Engine
- Mission Activation Engine

**Output**
- timeline 0–99
- 9 giai đoạn đời
- high-risk years
- high-opportunity years
- transformation years
- mission activation years
- current 12-month forecast
- 3-year strategy
- 10-year direction

**Report**
- `Level6_LifeTimeline_Report`

**Độ dài**
- 60–100 trang

---

### Level 7 – Body Intelligence

**Mục tiêu**  
Mở tầng hình thái cơ thể nâng cao.

**Input**
- ảnh mặt chuẩn
- ảnh tay chuẩn
- ảnh chân chuẩn
- ảnh theo thời gian nếu có

**Engines**
- Face Engine
- Hand Engine
- Foot Engine
- Morphology Synthesis Engine

**Output**
- facial stability / tension / openness
- palm resilience / decision power / emotional pattern
- grounding / endurance / survival orientation
- body-life mismatch
- dấu vết áp lực in lên cơ thể

**Report**
- `Level7_BodyIntelligence_Report`

**Độ dài**
- 60–120 trang

---

### Level 8 – Mission Path

**Mục tiêu**  
Đọc nhiệm vụ cuộc đời và hệ chuyển hóa.

**Input**
- dữ liệu Level 1–7 đầy đủ

**Engines**
- Mission Engine
- Repeated Lesson Extractor
- Legacy Orientation Engine
- Transformation Synthesis Engine

**Output**
- mission path
- repeated lessons
- service path
- legacy direction
- stop / build / transform list
- deep 90-day transformation
- 1-year mission plan
- 3-year repositioning roadmap

**Report**
- `Level8_MissionPath_Report`

**Độ dài**
- 80–150 trang

---

### Level 9 – Full Life Code

**Mục tiêu**  
Cuốn sách đời người đầy đủ nhất.

**Input**
- toàn bộ dữ liệu từ mọi level
- timeline thật
- questionnaire đầy đủ
- ảnh đầy đủ
- event calibration

**Engines**
- toàn bộ 12 layer engines
- fusion layer
- forecast layer
- recommendation layer
- AI-assisted synthesis

**Output**
- full core identity
- full life code index
- adjusted index
- risk / wealth / relationship / mission / health scores
- 12 layer synthesis
- timeline 0–99 full
- 12-month forecast
- 3-year strategy
- 10-year direction
- repeated lessons
- full action system

**Report**
- `Level9_FullLifeCodeBook`

**Độ dài**
- 150–600 trang

---

## 11. Bốn lớp bắt buộc của mọi report

Mọi report từ Level 1 đến Level 9 đều phải có:

### 1. Identity Layer
Người này là ai ở tầng cấu trúc

### 2. Analysis Layer
Các pattern, field, signal, score

### 3. Timeline Layer
Người này đang ở chu kỳ nào, sắp vào vùng nào

### 4. Action Layer
Người này cần dừng gì, làm gì, xây gì, bảo vệ gì

---

## 12. 12 Layer Architecture

1. Chrono Code  
2. Name Code  
3. Birth Matrix  
4. Face Code  
5. Hand Code  
6. Foot Code  
7. Behavior Code  
8. Social Fate Code  
9. Relationship Code  
10. Wealth Code  
11. Health Risk Code  
12. Mission Code  

---

## 13. 120 biến số cuộc đời

Life Code phải tổ chức 120 biến đầu vào thành 12 nhóm:

1. Birth System  
2. Name Code  
3. Numerology Core  
4. Time Cycle Variables  
5. Face Morphology  
6. Hand Morphology  
7. Foot Morphology  
8. Personality Variables  
9. Behavior & Habit Variables  
10. Social Context Variables  
11. Life Event Variables  
12. Health & Energy Variables  

Nguyên tắc:
- biến nào không chuẩn hóa được thì chưa cho vào engine
- biến nào không đo được thì không được xem như ground truth
- biến nào chỉ là symbolic features phải gắn cờ rõ

---

## 14. Các nguồn tri thức phải học

Toàn hệ phải học và nghiên cứu ở mức sâu các nhóm sau:

### Triết lý nền
- triết học con người
- triết học hiện sinh
- logic học
- đạo đức học
- triết học khoa học

### Chu kỳ thời gian
- lịch pháp
- múi giờ
- tiết khí
- life stage models
- chu kỳ 9, 12, 27, 60

### Họ tên và ngôn ngữ
- onomastics
- phonosemantics
- Hán Việt
- semantics
- social linguistics

### Hệ ma trận sinh
- numerology
- elemental pattern
- symbolic cycle systems
- destiny axis
- support / conflict logic

### Hình thái
- face morphology
- palmistry feature extraction
- hand morphology
- foot posture
- body tension markers

### Tâm lý học
- Big Five
- attachment theory
- decision theory
- stress response
- habit formation
- behavioral psychology

### Xã hội học
- family systems
- social mobility
- economic layer
- migration context

### Dữ liệu và AI
- ML
- feature engineering
- probabilistic modeling
- Bayesian inference
- computer vision
- NLP
- explainable AI
- model calibration
- bias monitoring

---

## 15. Những gì phải sản xuất thành tài liệu

Không được chỉ có code.  
Phải có toàn bộ hệ tài liệu.

### Triết lý và chuẩn hóa
- manifesto
- foundation
- ethics and limitations
- terminology
- confidence model
- scoring model

### Methodology
- 12 layers framework
- cross-layer validation
- timeline framework
- event taxonomy
- recommendation taxonomy
- mission activation model
- risk window model
- peak window model

### Data
- dataset standard
- dataset schema
- data dictionary
- event labeling guide
- questionnaire specification
- image capture specification

### Technical
- database schema
- API contract
- engine contracts
- pipeline docs
- report generator docs
- admin studio docs

### AI
- feature groups
- training pipeline
- model registry
- evaluation metrics
- bias control
- monitoring
- continuous learning loop

### Product
- roadmap
- pricing
- service packages
- web UI map
- mobile app map
- dashboard widgets
- user flow

---

## 16. Data model chuẩn

Life Code phải có 5 hồ sơ dữ liệu nền:

### 1. Identity Profile
- tên
- ngày sinh
- giờ sinh
- nơi sinh
- giới tính
- vị trí hiện tại
- ngôn ngữ

### 2. Input Profile
- questionnaire
- ảnh
- event history
- social context
- lifestyle markers

### 3. Analysis Profile
- layer results
- index results
- confidence
- insights
- signals

### 4. Growth Profile
- behavior updates
- journals
- follow-up events
- periodic re-analysis

### 5. Event Profile
- raw life events
- category
- severity
- timeline placement
- validation status

---

## 17. Output contract chuẩn của mọi engine

Mọi engine phải trả đúng một cấu trúc thống nhất:

```json
{
  "score": 78,
  "confidence": 0.81,
  "signals": ["high_cycle_sensitivity", "leadership_potential"],
  "insights": [
    "Người này có xu hướng phát triển mạnh ở các giai đoạn chuyển chu kỳ."
  ],
  "recommendations": {
    "stop": [],
    "start": [],
    "protect": [],
    "build": []
  }
}
````

Không được phá contract này.

---

## 18. Output lõi toàn hệ

Các output lõi phải có mã chuẩn và được dùng chung giữa engine, API, web, app, report:

* `life_code_index`
* `adjusted_life_code_index`
* `data_coverage`
* `behavior_pattern`
* `decision_style`
* `stress_pattern`
* `energy_pattern`
* `wealth_score`
* `money_flow_pattern`
* `career_archetype`
* `relationship_score`
* `trust_pattern`
* `conflict_trigger`
* `risk_score`
* `timeline_events`
* `opportunity_windows`
* `transformation_windows`
* `mission_signal`
* `legacy_direction`

---

## 19. Bước 1 đã khóa: Life Code Index

### Mục tiêu

Bước 1 chỉ làm một việc:
**Tạo bộ máy tính Life Code Index chuẩn v1**

### 12 layer chuẩn

1. Chrono Code
2. Name Code
3. Birth Matrix
4. Face Code
5. Hand Code
6. Foot Code
7. Behavior Code
8. Social Fate Code
9. Relationship Code
10. Wealth Code
11. Health Risk Code
12. Mission Code

### Trọng số chuẩn v1

* Chrono Code: 0.15
* Name Code: 0.08
* Birth Matrix: 0.15
* Face Code: 0.08
* Hand Code: 0.10
* Foot Code: 0.05
* Behavior Code: 0.12
* Social Fate Code: 0.07
* Relationship Code: 0.05
* Wealth Code: 0.05
* Health Risk Code: 0.05
* Mission Code: 0.05

### Công thức

**Raw LCI**

```text
LCI = Σ(LayerScore × LayerWeight)
```

**Adjusted LCI**

```text
AdjustedLCI = Σ(LayerScore × LayerWeight × LayerConfidence)
```

**Data Coverage**

```text
DataCoverage = Σ(ValidLayerWeights)
```

**Normalized LCI**

```text
NormalizedLCI = Σ(LayerScore × LayerWeight) / Σ(ValidLayerWeights)
```

### Status chuẩn

* `insufficient`
* `partial`
* `strong`
* `full`

### Rule coverage

* coverage < 0.25 → insufficient
* 0.25 đến < 0.55 → partial
* 0.55 đến < 0.80 → strong
* ≥ 0.80 → full

### Rule thiếu dữ liệu

Khi không có dữ liệu cho một layer:

* score = null
* confidence = 0
* status = "missing"

Không được tự bịa score.

---

## 20. Bước 2, 3, 4, 5 phải đi theo đúng thứ tự

### Bước 2

**Thuật toán Timeline 0–99 tuổi**

### Bước 3

**Thuật toán Risk Score / Wealth Score / Mission Score**

### Bước 4

**Cấu trúc app / engine tạo báo cáo 300–600 trang tự động**

### Bước 5

**Lập trình**

* engine
* API
* web
* app
* report system

Không được nhảy cóc.

---

## 21. Report generator architecture

Pipeline bắt buộc:

**Input → Engine → JSON → Template → HTML → PDF**

### Quy trình chuẩn

1. Input user data
2. Run analysis pipeline
3. Sinh `life_code_data.json`
4. Load template theo level
5. Inject data vào placeholder
6. Render markdown
7. Convert sang html
8. Export pdf / web report

### Tên file template chuẩn

* `level1_self_signal_template.md`
* `level2_inner_architecture_template.md`
* `level3_behavior_code_template.md`
* `level4_work_wealth_code_template.md`
* `level5_relationship_field_template.md`
* `level6_life_timeline_template.md`
* `level7_body_intelligence_template.md`
* `level8_mission_path_template.md`
* `level9_full_life_code_template.md`

### Output bắt buộc

* html
* pdf
* web view
* mobile view

---

## 22. Dashboard widgets theo từng level

### Level 1

* core identity card
* life code index
* cycle now
* 30-day focus

### Level 2

* inner architecture map
* risk base map
* 3-year direction

### Level 3

* behavior radar
* stress profile
* work rhythm

### Level 4

* wealth pattern
* financial leakage map
* work archetype

### Level 5

* relationship field
* trust/conflict map

### Level 6

* timeline 0–99
* risk windows
* peak windows
* transformation windows

### Level 7

* face map
* hand map
* foot grounding map

### Level 8

* mission alignment
* repeated lessons
* service path

### Level 9

* full life dashboard
* timeline navigator
* strategy navigator
* report library

---

## 23. Web phải hiển thị những gì

* giới thiệu hệ thống
* form nhập dữ liệu nền
* upload ảnh
* questionnaire
* snapshot result
* dashboard overview
* timeline 0–99
* year detail
* 3-year view
* risk and peak windows
* mission trend
* recommendations
* report history
* profile history
* behavior/journal updates

---

## 24. App mobile phải có những gì

### App v1

* login
* profile
* snapshot
* dashboard
* daily guidance
* cycle tracker
* reports

### App v2

* face scan
* hand scan
* foot scan
* instant snapshot
* weekly guidance
* event reminders

### App v3

* AI coach
* family mode
* child profile
* team compatibility
* partner compatibility
* adaptive timeline

---

## 25. Admin Studio phải có

* case review
* case validation
* weight adjustment
* rules editor
* dataset labeling
* timeline comparison
* forecast monitoring
* model drift monitoring
* bias dashboard
* confidence anomalies
* research import/export

---

## 26. Bảo mật và đạo đức

### Bảo mật

* mã hóa dữ liệu nhạy cảm
* tách ảnh khỏi dữ liệu hiển thị công khai
* consent versioning
* role-based access
* audit logs
* storage retention rules
* deletion request flow
* private/public separation

### Đạo đức

* không dự đoán ngày chết
* không deterministic fatal claim
* không phán quyết tuyệt đối
* không gắn nhãn phá hủy
* không thao túng người dùng dễ tổn thương
* luôn probability
* luôn confidence
* luôn action

---

## 27. Repo structure chuẩn

```text
life-code-os/
├── README.md
├── _headers
├── app.js
├── index.html
├── robots.txt
├── site.js
├── sitemap.xml
├── style.css
├── docs/
├── database/
├── api/
├── engine/
├── web/
├── mobile/
├── reports/
├── ai/
└── admin/
```

---

## 28. Root deployment chuẩn cho Cloudflare Pages

File static hiện tại để ngay ở root:

* `README.md`
* `_headers`
* `app.js`
* `index.html`
* `robots.txt`
* `site.js`
* `sitemap.xml`
* `style.css`

Không tự ý chuyển sang `public/` nếu chưa khóa lại kiến trúc.

**CI/CD:** push nhánh `main` → GitHub Actions deploy thư mục `dist/` lên Cloudflare Pages project `life-code-os`. Chi tiết secret, DNS và domain `lifecode.iai.one`: [docs/GIT_CLOUDFLARE_LIFECODE.md](./docs/GIT_CLOUDFLARE_LIFECODE.md).

---

## 29. Naming conventions

### Branches

* `main`
* `dev`
* `feature/*`

### Python

* snake_case cho function, file, biến
* PascalCase cho class

### JSON keys

* lower_snake_case hoặc lowerCamelCase theo module, nhưng phải nhất quán

### Report files

* `LevelX_Name_Report`
* templates dùng chữ thường và dấu gạch dưới

---

## 30. Những gì phải hoàn thành trước khi code sâu

### A. Khóa chuẩn ngôn ngữ

* tên hệ
* tên 9 level
* tên output
* glossary

### B. Khóa chuẩn sản phẩm

* input từng level
* engine từng level
* output từng level
* report length
* widget từng level
* unlock flow

### C. Khóa chuẩn report system

* 4 report layers
* templates 1–9
* file naming
* placeholder convention
* render pipeline

### D. Khóa chuẩn data model

* identity profile
* input profile
* analysis profile
* growth profile
* event profile

### E. Khóa chuẩn engine contracts

* score
* confidence
* signals
* insights
* recommendations

### F. Khóa chuẩn ethics

* không ngày chết
* không phán quyết tuyệt đối
* luôn confidence
* luôn probability
* luôn action

---

## 31. Thứ tự triển khai chuẩn

### Giai đoạn khóa chuẩn cuối

1. khóa ngôn ngữ toàn hệ
2. khóa 9 level architecture
3. khóa report generator architecture
4. khóa output contract
5. khóa glossary

### Sau đó mới sang 4 bước kỹ thuật

1. Life Code Index formula
2. Timeline 0–99 algorithm
3. Risk / Wealth / Mission formulas
4. Automatic report app

### Sau đó mới lập trình

* engine
* API
* web
* app
* report system

---

## 32. Definition of Done cho từng giai đoạn

Một giai đoạn chỉ được xem là hoàn thành khi:

* có docs chuẩn
* có file code tương ứng
* có test chạy được
* có output JSON chuẩn
* có rule thiếu dữ liệu
* có confidence
* không mâu thuẫn README này

---

## 33. Quy tắc sửa đổi hệ thống

Từ bây giờ:

* không được sửa hệ bằng trí nhớ
* không được tự ý đổi tên level
* không được tự ý đổi contract của engine
* không được tự ý thay đổi flow sản phẩm

Mọi thay đổi phải cập nhật vào README này trước, rồi mới sửa code.

---

## 34. Kết luận cuối cùng

Life Code OS đã được khóa chuẩn như sau:

* 1 hệ sản phẩm thống nhất
* 9 levels sản phẩm
* 12 layers phân tích
* 120 biến số nền
* 4 lớp report bắt buộc
* 1 trục pipeline thống nhất
* 1 bộ nguyên tắc đạo đức và bảo mật
* 1 lộ trình kỹ thuật cố định
* 1 single source of truth cho toàn hệ

Nói ngắn gọn:

**Toàn bộ hệ đã đủ chuẩn để tiếp tục đi sâu bằng công thức, thuật toán, app tạo báo cáo và lập trình mà không lệch hệ nữa.**

```

Sau README này, bước đúng nhất là tôi viết tiếp **bộ file code hoàn chỉnh của Bước 1 – Life Code Index**, từng file một, theo đúng repo và tên tài nguyên đã khóa.
```
