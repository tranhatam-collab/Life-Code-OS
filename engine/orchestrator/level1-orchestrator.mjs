// ==============================================================================
// Level 1 Deterministic Orchestrator
// Addresses AF-13: Level 1 Vertical Slice Deterministic Execution & Provenance
// ==============================================================================

import { executeMethod } from "../methods/method-registry.mjs";

export async function computeProvenanceHash(payload) {
  const serialized = JSON.stringify(payload, Object.keys(payload).sort());
  const data = new TextEncoder().encode(serialized);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function orchestrateLevel1({ profile, options = {} }) {
  if (!profile || !profile.full_name || !profile.birth_date) {
    throw new Error("profile must contain at least full_name and birth_date");
  }

  const executedMethods = [];
  const results = {};

  // 1. Execute NUM23
  const num23Result = executeMethod("NUM23", {
    full_name: profile.full_name,
    birth_date: profile.birth_date,
    y_policy: options.y_policy || "auto",
    reference_date: options.reference_date || null,
  });
  results.NUM23 = num23Result;
  executedMethods.push({ id: "NUM23", version: num23Result.method_version });

  // 2. Execute BAT_CUC
  const digitsToAnalyze =
    profile.digits ||
    profile.metadata?.phone ||
    profile.birth_date.replace(/\D/g, "");

  const batCucResult = executeMethod("BAT_CUC", {
    digits: digitsToAnalyze,
    label: profile.digits_label || "birth_date_digits",
  });
  results.BAT_CUC = batCucResult;
  executedMethods.push({ id: "BAT_CUC", version: batCucResult.method_version });

  // 3. Provenance & Cryptographic Signature
  const executedAt = new Date().toISOString();
  const provenancePayload = {
    profile_id: profile.id || "unspecified",
    full_name: profile.full_name,
    birth_date: profile.birth_date,
    executed_methods: executedMethods,
    executed_at: executedAt,
  };
  const provenanceHash = await computeProvenanceHash(provenancePayload);

  // 4. Generate Level 1 Report Markdown
  const reportMarkdown = renderLevel1ReportMarkdown({
    profile,
    num23: num23Result,
    batCuc: batCucResult,
    provenanceHash,
    executedAt,
  });

  return {
    level: 1,
    status: "completed",
    executed_at: executedAt,
    provenance_hash: provenanceHash,
    executed_methods: executedMethods,
    results,
    report_markdown: reportMarkdown,
  };
}

function renderLevel1ReportMarkdown({ profile, num23, batCuc, provenanceHash, executedAt }) {
  const c = num23.components;
  const bc = batCuc.summary;

  return `# Báo Cáo Life Code Cấp 1 — Nhận Diện Bản Thể & Định Vị Năng Lượng

**Họ và tên:** ${profile.full_name}  
**Ngày sinh:** ${profile.birth_date}  
**Thời gian xử lý:** ${executedAt}  
**Mã xác thực nguồn gốc (Provenance Hash):** \`${provenanceHash}\`  

---

## 1. Bản Đồ Thần Số Học Cốt Lõi (Pythagorean NUM23)

- **Đường Đời (Life Path):** **${c.life_path}**
- **Sứ Mệnh / Biểu Đạt (Destiny):** **${c.destiny_expression}**
- **Linh Hồn (Soul Urge):** **${c.soul_urge}**
- **Nhân Cách (Personality):** **${c.personality}**
- **Ngày Sinh (Birthday Number):** **${c.birthday_number}**
- **Trưởng Thành (Maturity Number):** **${c.maturity_number}**
- **Chỉ Số Thái Độ:** ${c.attitude_number} | **Chỉ Số Cân Bằng:** ${c.balance_number}
- **Nợ Nghiệp (Karmic Debts):** ${c.karmic_debts.length > 0 ? c.karmic_debts.join(", ") : "Không có nợ nghiệp trọng yếu"}
- **Bài Học Nghiệp (Karmic Lessons):** ${c.karmic_lessons.length > 0 ? c.karmic_lessons.join(", ") : "Đầy đủ các trường năng lượng"}
- **Đam Mê Ẩn Giấu (Hidden Passion):** ${c.hidden_passion.join(", ")}

### 4 Đỉnh Cao Cuộc Đời (Pinnacles)
1. Giai đoạn 0–${c.pinnacles[0].end_age} tuổi: **Đỉnh cao ${c.pinnacles[0].value}**
2. Giai đoạn ${c.pinnacles[1].start_age}–${c.pinnacles[1].end_age} tuổi: **Đỉnh cao ${c.pinnacles[1].value}**
3. Giai đoạn ${c.pinnacles[2].start_age}–${c.pinnacles[2].end_age} tuổi: **Đỉnh cao ${c.pinnacles[2].value}**
4. Giai đoạn ${c.pinnacles[3].start_age} tuổi trở đi: **Đỉnh cao ${c.pinnacles[3].value}**

### 4 Thử Thách Cuộc Đời (Challenges)
- Thử thách 1: **${c.challenges[0].value}** | Thử thách 2: **${c.challenges[1].value}**
- Thử thách 3: **${c.challenges[2].value}** | Thử thách 4: **${c.challenges[3].value}**

---

## 2. Phân Tích Trường Năng Lượng Số Học (Bát Cực Linh Số)

- **Dãy số phân tích:** \`${batCuc.provenance.input_digits}\`
- **Tỷ lệ cân bằng Cát / Hung:** **${Math.round(bc.energy_balance_ratio * 100)}% Cát Tinh**
- **Năng lượng chủ đạo:** **${bc.dominant_energy === "auspicious" ? "Cát Khí Vượng" : "Cần Cân Bằng Năng Lượng"}**
- **Tổng số cặp năng lượng:** ${bc.total_segments} (Cát: ${bc.auspicious_count}, Hung: ${bc.inauspicious_count})

### Phân Bổ Tinh Diệu
- Sinh Khí: ${bc.star_distribution.SINH_KHI} | Diên Niên: ${bc.star_distribution.DIEN_NIEN}
- Thiên Y: ${bc.star_distribution.THIEN_Y} | Phục Vị: ${bc.star_distribution.PHUC_VI}
- Tuyệt Mệnh: ${bc.star_distribution.TUYET_MENH} | Họa Hại: ${bc.star_distribution.HOA_HAI}
- Lục Sát: ${bc.star_distribution.LUC_SAT} | Ngũ Quỷ: ${bc.star_distribution.NGU_QUY}

---

## 3. Xác Thực Kỹ Thuật & Quyền Riêng Tư

Báo cáo này được tính toán hoàn toàn xác định (deterministic) thông qua động cơ Life Code OS v2.
Mọi dữ liệu cá nhân được bảo vệ theo nguyên tắc quyền riêng tư có kiểm chứng và chỉ phục vụ mục đích tự nhận thức của chủ thể.
`;
}
