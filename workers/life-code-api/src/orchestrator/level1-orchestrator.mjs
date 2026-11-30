// ==============================================================================
// Level 1 Deterministic Orchestrator — Enhanced 14-Section Content Tree
// Addresses AF-13, AF-15, AF-16: 14 sections, structured claim graph, <=3 actions
// ==============================================================================

import { executeMethod } from "../methods/method-registry.mjs";

export async function computeProvenanceHash(payload) {
  const serialized = JSON.stringify(payload, Object.keys(payload).sort());
  const data = new TextEncoder().encode(serialized);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function buildClaimGraph({ num23, batCuc }) {
  const c = num23.components;
  const bc = batCuc.summary;
  const claims = [];

  // Deterministic computed components: confidence=1.0 (exact calc), not interpretive 0.7
  claims.push({
    claim_id: "claim-lp",
    source_method: "NUM23",
    component_key: "life_path",
    value: c.life_path,
    statement: `NUM23.components.life_path = ${c.life_path}`,
    confidence: 1.0,
    evidence_ref: "NUM23.components.life_path",
    interpretive: false,
  });

  claims.push({
    claim_id: "claim-destiny",
    source_method: "NUM23",
    component_key: "destiny_expression",
    value: c.destiny_expression,
    statement: `NUM23.components.destiny_expression = ${c.destiny_expression}`,
    confidence: 1.0,
    evidence_ref: "NUM23.components.destiny_expression",
    interpretive: false,
  });

  claims.push({
    claim_id: "claim-soul",
    source_method: "NUM23",
    component_key: "soul_urge",
    value: c.soul_urge,
    statement: `NUM23.components.soul_urge = ${c.soul_urge}`,
    confidence: 1.0,
    evidence_ref: "NUM23.components.soul_urge",
    interpretive: false,
  });

  claims.push({
    claim_id: "claim-personality",
    source_method: "NUM23",
    component_key: "personality",
    value: c.personality,
    statement: `NUM23.components.personality = ${c.personality}`,
    confidence: 1.0,
    evidence_ref: "NUM23.components.personality",
    interpretive: false,
  });

  claims.push({
    claim_id: "claim-batcuc-balance",
    source_method: "BAT_CUC",
    component_key: "energy_balance_ratio",
    value: bc.energy_balance_ratio,
    statement: `BAT_CUC.summary.energy_balance_ratio = ${bc.energy_balance_ratio}`,
    confidence: 1.0,
    evidence_ref: "BAT_CUC.summary.energy_balance_ratio",
    interpretive: false,
  });

  return claims;
}

export function generate14SectionReportMarkdown({ profile, num23, batCuc, claims, provenanceHash, executedAt }) {
  const c = num23.components;
  const bc = batCuc.summary;

  // Derive top 3 priority actions based strictly on calculated components (AF-16: <= 3 actions)
  const actions = [];
  if (c.karmic_lessons.length > 0) {
    actions.push(`1. **Học hỏi bài học số ${c.karmic_lessons[0]}:** Rèn luyện sự kiên nhẫn và kỷ luật trong quản lý năng lượng cá nhân.`);
  } else {
    actions.push(`1. **Tối ưu hóa thế mạnh đường đời ${c.life_path}:** Tập trung nguồn lực vào các dự án phù hợp với sứ mệnh cốt lõi.`);
  }
  if (bc.energy_balance_ratio < 0.6) {
    actions.push(`2. **Điều hòa trường năng lượng số:** Bổ sung các dãy số mang năng lượng Thiên Y hoặc Sinh Khí để nâng cao cát khí.`);
  } else {
    actions.push(`2. **Duy trì trường cát khí:** Phát huy năng lượng quý nhân phù trợ từ ${bc.auspicious_count} cặp cát tinh hiện có.`);
  }
  actions.push(`3. **Đồng bộ nhịp vận niên ${c.cycles.personal_year}:** Lập kế hoạch hành động tương thích với chu kỳ năm cá nhân ${c.cycles.personal_year}.`);

  return `# Báo Cáo Life Code Cấp 1 — Nhận Diện Bản Thể & Định Vị Năng Lượng Toàn Diện

**Chủ thể:** ${profile.full_name}  
**Ngày sinh xác thực:** ${profile.birth_date}  
**Thời gian xử lý:** ${executedAt}  
**Mã xác thực nguồn gốc (Provenance Hash):** \`${provenanceHash}\`  

---

## 1. Tổng Quan Bản Mệnh & Chỉ Số Cốt Lõi
- **Đường Đời (Life Path):** **${c.life_path}**
- **Sứ Mệnh (Destiny / Expression):** **${c.destiny_expression}**
- **Linh Hồn (Soul Urge):** **${c.soul_urge}**
- **Nhân Cách (Personality):** **${c.personality}**
- **Ngày Sinh (Birthday Number):** **${c.birthday_number}**
- **Trưởng Thành (Maturity Number):** **${c.maturity_number}**

## 2. Năng Lượng Bản Thể & Tâm Hồn (Soul Urge)
Chỉ số tính được: **${c.soul_urge}** (nguồn: NUM23.components.soul_urge). Không suy diễn tính cách hoặc quyết định ngoài số liệu này.

## 3. Biểu Đạt & Sứ Mệnh Cuộc Đời (Destiny / Expression)
Chỉ số tính được: **${c.destiny_expression}** (nguồn: NUM23.components.destiny_expression). Life path liên quan: **${c.life_path}** (nguồn: NUM23.components.life_path).

## 4. Nhân Cách & Tác Phong Đối Ngoại (Personality)
Chỉ số tính được: **${c.personality}** (nguồn: NUM23.components.personality).

## 5. Năng Lực Tiềm Ẩn & Bài Học Nghiệp (Karmic Lessons & Debts)
- **Nợ Nghiệp:** ${c.karmic_debts.length > 0 ? c.karmic_debts.map((k) => `Số ${k}`).join(", ") : "Không phát hiện nợ nghiệp trọng yếu."}
- **Bài Học Nghiệp Cần Rèn Giũa:** ${c.karmic_lessons.length > 0 ? c.karmic_lessons.map((l) => `Bài học ${l}`).join(", ") : "Hệ thống các số cơ bản được cân bằng đầy đủ."}
- **Chỉ Số Tự Tin Tiềm Thức:** **${c.subconscious_confidence}/9**
- **Đam Mê Ẩn Giấu (Hidden Passion):** Số **${c.hidden_passion.join(", ")}**

## 6. Bản Đồ 4 Đỉnh Cao Cuộc Đời (Pinnacles)
1. **Đỉnh cao 1 (0 – ${c.pinnacles[0].end_age} tuổi):** Mang năng lượng rung động **${c.pinnacles[0].value}**.
2. **Đỉnh cao 2 (${c.pinnacles[1].start_age} – ${c.pinnacles[1].end_age} tuổi):** Mang năng lượng rung động **${c.pinnacles[1].value}**.
3. **Đỉnh cao 3 (${c.pinnacles[2].start_age} – ${c.pinnacles[2].end_age} tuổi):** Mang năng lượng rung động **${c.pinnacles[2].value}**.
4. **Đỉnh cao 4 (${c.pinnacles[3].start_age} tuổi trở đi):** Mang năng lượng rung động **${c.pinnacles[3].value}**.

## 7. 4 Thử Thách Rèn Giũa (Challenges)
- **Thử thách 1:** Rung động **${c.challenges[0].value}** — Trọng tâm vượt qua rào cản cá nhân giai đoạn đầu đời.
- **Thử thách 2:** Rung động **${c.challenges[1].value}** — Trọng tâm cân bằng trách nhiệm và tự do.
- **Thử thách 3 (Cốt lõi):** Rung động **${c.challenges[2].value}** — Thử thách chính yếu cần làm chủ suốt cuộc đời.
- **Thử thách 4:** Rung động **${c.challenges[3].value}** — Thử thách hậu vận hướng tới sự thảnh thơi nội tâm.

## 8. Vận Niên Cá Nhân & Chu Kỳ Thời Gian (Personal Cycles)
- **Năm Tham Chiếu:** ${c.cycles.reference_year}
- **Năm Cá Nhân (Personal Year):** **${c.cycles.personal_year}**
- **Tháng Cá Nhân Hiện Tại:** **${c.cycles.personal_month}**
- **Ngày Cá Nhân:** **${c.cycles.personal_day}**

## 9. Ma Trận Năng Lượng Số (Bát Cực Linh Số — Cát / Hung)
- **Tỷ lệ Cát Tinh:** **${Math.round(bc.energy_balance_ratio * 100)}%**
- **Năng lượng chủ đạo:** **${bc.dominant_energy === "auspicious" ? "Cát Khí Hanh Thông" : "Cần Cân Bằng Năng Lượng"}**
- **Tổng số phân đoạn năng lượng:** ${bc.total_segments} (Cát tinh: ${bc.auspicious_count}, Hung tinh: ${bc.inauspicious_count})

## 10. Phân Tích Dãy Số Nhận Dạng & Năng Lượng Đồng Hành
- **Dãy số phân tích:** \`${batCuc.provenance.input_digits}\`
- **Phân bổ Tinh Diệu:**
  - Sinh Khí: ${bc.star_distribution.SINH_KHI} | Diên Niên: ${bc.star_distribution.DIEN_NIEN}
  - Thiên Y: ${bc.star_distribution.THIEN_Y} | Phục Vị: ${bc.star_distribution.PHUC_VI}
  - Tuyệt Mệnh: ${bc.star_distribution.TUYET_MENH} | Họa Hại: ${bc.star_distribution.HOA_HAI}
  - Lục Sát: ${bc.star_distribution.LUC_SAT} | Ngũ Quỷ: ${bc.star_distribution.NGU_QUY}

## 11. Tương Tác Mối Quan Hệ & Đồng Nhịp Xã Hội
Chỉ số Thái độ tính được: **${c.attitude_number}** (nguồn: NUM23.components.attitude_number). Chỉ số Cân bằng tính được: **${c.balance_number}** (nguồn: NUM23.components.balance_number). Không suy luận ổn định quan hệ ngoài hai số liệu này.

## 12. Chu Kỳ Thời Gian Quan Sát (không dự báo chắc chắn)
Chỉ số năm cá nhân tính được là **${c.cycles.personal_year}** (nguồn: NUM23.cycles.personal_year). Diễn giải cửa sổ cơ hội ngoài số liệu này cần nguồn bổ sung và không được suy ra chắc chắn từ một mình chỉ số.

## 13. Hành Động Trọng Tâm (Tối đa 3 hành động)
${actions.join("\n")}

## 14. Xác Thực Kỹ Thuật, Quyền Riêng Tư & Bản Quyền
- **Động cơ thực thi:** Life Code OS v2.0 Deterministic Runtime
- **Claim Graph Verification:** ${claims.length} luận điểm cá nhân được bảo chứng bằng dữ liệu nguồn bất biến.
- **Bảo mật:** Dữ liệu thuộc quyền sở hữu độc quyền của chủ thể. Không thu thập, không buôn bán thông tin cho bên thứ ba.
`;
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

  // 3. Construct Structured Claim Graph (AF-15)
  const claims = buildClaimGraph({ num23: num23Result, batCuc: batCucResult });

  // 4. Provenance & Cryptographic Signature
  const executedAt = new Date().toISOString();
  const provenancePayload = {
    profile_id: profile.id || "unspecified",
    full_name: profile.full_name,
    birth_date: profile.birth_date,
    executed_methods: executedMethods,
    claims_count: claims.length,
    executed_at: executedAt,
  };
  const provenanceHash = await computeProvenanceHash(provenancePayload);

  // 5. Generate 14-Section Level 1 Report Markdown (AF-16)
  const reportMarkdown = generate14SectionReportMarkdown({
    profile,
    num23: num23Result,
    batCuc: batCucResult,
    claims,
    provenanceHash,
    executedAt,
  });

  return {
    level: 1,
    status: "completed",
    executed_at: executedAt,
    provenance_hash: provenanceHash,
    executed_methods: executedMethods,
    claim_graph: claims,
    results,
    report_markdown: reportMarkdown,
  };
}
