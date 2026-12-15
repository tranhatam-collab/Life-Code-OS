// ==============================================================================
// Level 1 Deterministic Orchestrator — 14-Section Content Tree & Deep Provenance
// Closes AF-13, AF-15, AF-16 & DEC15-04:
//   - Deep recursive canonical JSON hashing (nested field changes always change hash)
//   - Strict separation of Self-Reported Inputs, Verified Math Trace, & Bounded Insights
//   - Up to 3 actions anchored directly to user-declared goals with user_can_disagree
// ==============================================================================

import { executeMethod } from "../methods/method-registry.mjs";

/**
 * Recursively canonicalize any JSON value by sorting object keys at EVERY nesting level.
 * Fixes the classic JS bug `JSON.stringify(obj, Object.keys(obj).sort())` which dropped nested keys.
 */
export function canonicalizeDeep(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalizeDeep(item === undefined ? null : item)).join(",")}]`;
  }
  const keys = Object.keys(value)
    .filter((k) => value[k] !== undefined)
    .sort();
  const entries = keys.map((k) => `${JSON.stringify(k)}:${canonicalizeDeep(value[k])}`);
  return `{${entries.join(",")}}`;
}

export async function computeProvenanceHash(payload) {
  const serialized = canonicalizeDeep(payload);
  const data = new TextEncoder().encode(serialized);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function buildClaimGraph({ num23, batCuc, profile }) {
  const c = num23.components;
  const bc = batCuc.summary;
  const claims = [];

  claims.push({
    claim_id: "claim-lp",
    source_method: "NUM23",
    component_key: "life_path",
    value: c.life_path,
    statement: `NUM23.components.life_path = ${c.life_path} (variant=${num23.provenance.life_path_variant}, path=${c.life_path_path.join(" -> ")})`,
    confidence: 1.0,
    evidence_ref: "NUM23.components.life_path",
    source_kind: "deterministic_calculation",
    interpretive: false,
  });

  claims.push({
    claim_id: "claim-destiny",
    source_method: "NUM23",
    component_key: "destiny_expression",
    value: c.destiny_expression,
    statement: `NUM23.components.destiny_expression = ${c.destiny_expression} (path=${c.destiny_path.join(" -> ")})`,
    confidence: 1.0,
    evidence_ref: "NUM23.components.destiny_expression",
    source_kind: "deterministic_calculation",
    interpretive: false,
  });

  claims.push({
    claim_id: "claim-soul",
    source_method: "NUM23",
    component_key: "soul_urge",
    value: c.soul_urge,
    statement:
      c.soul_urge === null
        ? `NUM23.components.soul_urge = null (reason=${c.unresolved_reason})`
        : `NUM23.components.soul_urge = ${c.soul_urge} (y_policy=${num23.provenance.y_policy})`,
    confidence: c.soul_urge === null ? 0 : 1.0,
    evidence_ref: "NUM23.components.soul_urge",
    source_kind: "deterministic_calculation",
    interpretive: false,
  });

  claims.push({
    claim_id: "claim-personality",
    source_method: "NUM23",
    component_key: "personality",
    value: c.personality,
    statement:
      c.personality === null
        ? `NUM23.components.personality = null (reason=${c.unresolved_reason})`
        : `NUM23.components.personality = ${c.personality} (y_policy=${num23.provenance.y_policy})`,
    confidence: c.personality === null ? 0 : 1.0,
    evidence_ref: "NUM23.components.personality",
    source_kind: "deterministic_calculation",
    interpretive: false,
  });

  claims.push({
    claim_id: "claim-batcuc-balance",
    source_method: "BAT_CUC",
    component_key: "energy_balance_ratio",
    value: bc.energy_balance_ratio,
    statement: `BAT_CUC.summary.strict_coverage = ${bc.strict_coverage} (${bc.resolved_base_pairs}/${bc.total_segments} base-64 pairs; unresolved_0_5=${bc.unresolved_0_5_pairs}; diagnostic_bridges=${bc.diagnostic_bridge_count})`,
    confidence: 1.0,
    evidence_ref: "BAT_CUC.summary.energy_balance_ratio",
    source_kind: "deterministic_calculation",
    interpretive: false,
  });

  if (profile.birth_time) {
    claims.push({
      claim_id: "claim-input-time",
      source_method: "SELF_REPORTED",
      component_key: "birth_time",
      value: profile.birth_time,
      statement: `Self-reported birth_time = ${profile.birth_time} (unverified user intake; timezone=${profile.timezone || "Asia/Ho_Chi_Minh"})`,
      confidence: 0.0,
      evidence_ref: "profile.birth_time",
      source_kind: "self_reported_input",
      interpretive: false,
    });
  }

  return claims;
}

function buildUserAnchoredActions({ profile, num23, batCuc, options }) {
  const c = num23.components;
  const bc = batCuc.summary;
  const declaredGoals = Array.isArray(options?.user_goals)
    ? options.user_goals.filter((g) => typeof g === "string" && g.trim()).slice(0, 3)
    : Array.isArray(profile?.metadata?.goals)
      ? profile.metadata.goals.filter((g) => typeof g === "string" && g.trim()).slice(0, 3)
      : [];

  const actions = [];
  if (declaredGoals.length > 0) {
    declaredGoals.forEach((goal, idx) => {
      actions.push(
        `${idx + 1}. **Thử nghiệm 30 ngày cho mục tiêu tự khai (“${goal}”):** Chia thành 1 khung thực hành cố định 20 phút/ngày, ghi nhật ký 2 lần/tuần và tự đánh giá mức phù hợp (bạn có quyền điều chỉnh hoặc từ chối gợi ý này).`
      );
    });
  } else {
    actions.push(
      `1. **Chọn 1 mục tiêu tự khai cho 30 ngày:** Vì hồ sơ chưa ghi nhận mục tiêu cá nhân, hãy xác định 1 trọng tâm cụ thể (học tập, công việc, sức khỏe hoặc tài chính) để liên kết với khung quan sát chu kỳ (năm tham chiếu ${c.cycles.reference_year}).`
    );
    if (c.karmic_lessons.length > 0) {
      actions.push(
        `2. **Câu hỏi tự quan sát (từ nhóm số vắng mặt ${c.karmic_lessons.join(", ")}):** Ghi lại 1 tình huống trong tuần mà bạn cảm thấy cần thêm cấu trúc hoặc kỹ năng bổ trợ; kiểm chứng bằng trải nghiệm thực tế, không mặc định là khuyết điểm.`
      );
    } else {
      actions.push(
        `2. **Rà soát nguồn dữ kiện & giả thuyết:** Xác nhận độ chính xác của tên gọi thường dùng (\`${num23.provenance.name_nfc}\`) và bổ sung giờ sinh (nếu muốn mở rộng sang Bát Tự/Tử Vi/Chiêm Tinh).`
      );
    }
    actions.push(
      `3. **Kiểm chứng định kỳ sau 14 ngày:** Đối chiếu nhật ký hành vi thật với chu kỳ quan sát hiện tại (Personal Year ${c.cycles.personal_year}, Bát Cực strict coverage ${Math.round(bc.strict_coverage * 100)}%) và đánh dấu điểm Đúng / Chưa đúng với bản thân.`
    );
  }
  return actions.slice(0, 3);
}

export function generate14SectionReportMarkdown({ profile, num23, batCuc, claims, provenanceHash, executedAt, options = {} }) {
  const c = num23.components;
  const bc = batCuc.summary;
  const actions = buildUserAnchoredActions({ profile, num23, batCuc, options });
  const allDigitsLp = c.life_path_variants.all_digits;
  const redCompLp = c.life_path_variants.reduced_components;
  const variantDiffNote =
    allDigitsLp.value !== redCompLp.value
      ? `Chú ý khác biệt trường phái: biến thể \`all_digits\` cho **${allDigitsLp.value}** (\`${allDigitsLp.path.join(" → ")}\`), trong khi \`reduced_components\` cho **${redCompLp.value}** (\`${redCompLp.path.join(" → ")}\`).`
      : `Hai biến thể \`all_digits\` và \`reduced_components\` cùng cho giá trị **${c.life_path}** (\`${allDigitsLp.path.join(" → ")}\`).`;

  const birthTimeNote = profile.birth_time
    ? `${profile.birth_time} (${profile.timezone || "Asia/Ho_Chi_Minh"} — dữ kiện tự khai)`
    : "Chưa cung cấp (hệ thống giữ nguyên trạng thái thiếu, không tự điền giờ mặc định)";

  const bridgeSummary =
    batCuc.diagnostic_bridges.length > 0
      ? `Phát hiện ${batCuc.diagnostic_bridges.length} cầu nối 0/5 ở bảng phụ chẩn đoán (${batCuc.diagnostic_bridges.map((b) => `\`${b.raw_span}\`→${b.bridged_pair}`).join(", ")}) — **không cộng vào tỷ lệ độ phủ nền** theo LOCK-04.`
      : "Không phát sinh cầu nối 0/5 ở bảng phụ chẩn đoán.";

  return `# Báo Cáo Life Code Cấp 1 — Hồ Sơ Khởi Đầu & Dấu Vết Tính Toán (Self Signal)

> **Minh bạch nguồn dữ kiện (Epistemic Boundary):** Báo cáo tách bạch giữa (1) Dữ kiện do người dùng tự khai, (2) Phép tính toán học tất định theo phiên bản quy tắc đã khóa, và (3) Gợi ý tự quan sát & hành động có thể điều chỉnh. Không dự đoán định mệnh hay thay thế quyết định cá nhân.

**Chủ thể (tự khai):** ${profile.full_name} (\`NFC: ${num23.provenance.name_nfc}\`)  
**Ngày sinh tự khai (self_reported):** ${profile.birth_date}  
**Giờ sinh tự khai:** ${birthTimeNote}  
**Thời điểm biên dịch:** ${executedAt}  
**Mã bảo chứng nguồn gốc (Deep Canonical SHA-256):** \`${provenanceHash}\`  

---

## 1. Tổng Quan Dữ Kiện & Chỉ Số Cốt Lõi (NUM23 v${num23.method_version})
- **Đường Đời (Life Path):** **${c.life_path}** (root: \`${c.life_path_root}\`, trace: \`${c.life_path_path.join(" → ")}\`)
  - ${variantDiffNote}
- **Tổng Tên / Biểu Đạt (Destiny / Expression):** **${c.destiny_expression}** (trace: \`${c.destiny_path.join(" → ")}\`)
- **Nguyên Âm / Động Lực Nội Tâm (Soul Urge):** **${c.soul_urge === null ? "Chưa xác định (`Y_POLICY_UNRESOLVED`)" : c.soul_urge}**
- **Phụ Âm / Biểu Hiện Bên Ngoài (Personality):** **${c.personality === null ? "Chưa xác định (`Y_POLICY_UNRESOLVED`)" : c.personality}**
- **Ngày Sinh (Birthday Number):** **${c.birthday_number}** · **Trưởng Thành (Maturity):** **${c.maturity_number}**

## 2. Phân Tích Nguyên Âm & Chính Sách Chữ Y (Soul Urge)
- Kết quả tính toán: **${c.soul_urge === null ? "null (Y_POLICY_UNRESOLVED)" : c.soul_urge}** (nguồn: \`NUM23.components.soul_urge\`, \`y_policy=${num23.provenance.y_policy}\`).
- Dấu vết rút gọn: ${c.soul_urge_path ? `\`${c.soul_urge_path.join(" → ")}\`` : "Tạm dừng vì tên chứa chữ Y chưa chọn chính sách nguyên âm/phụ âm."}
- *Gợi ý tự quan sát:* Chỉ số này thuộc hệ quy chiếu biểu tượng số–tên; hãy đối chiếu với cảm nhận động lực thực tế của bạn và đánh dấu đồng thuận hoặc khác biệt.

## 3. Phân Tích Tổng Tên & Chuyển Tự (Destiny / Expression)
- Tên gốc giữ nguyên: \`${num23.provenance.name_raw}\` → Chuyển tự ASCII tham chiếu: \`${num23.provenance.full_name_clean}\`.
- Tổng chữ số theo bảng Pythagorean: **${c.destiny_expression}** (trace: \`${c.destiny_path.join(" → ")}\`, cầu nối Life Path–Destiny: \`${c.bridges.life_path_destiny}\`).

## 4. Phân Tích Phụ Âm & Ấn Tượng Giao Tiếp (Personality)
- Kết quả tính toán: **${c.personality === null ? "null (Y_POLICY_UNRESOLVED)" : c.personality}** (nguồn: \`NUM23.components.personality\`).
- Dấu vết rút gọn: ${c.personality_path ? `\`${c.personality_path.join(" → ")}\`` : "Chưa giải do chính sách chữ Y."}

## 5. Phân Bổ Tần Suất Chữ Số & Các Nhãn Lịch Sử (Karmic Labels & Distinct Values)
- **Số giá trị chữ số khác nhau xuất hiện trong tên:** **${c.distinct_letter_values_count}/9** *(đếm số lượng giá trị 1..9 khác 0, không phải thước đo tâm lý học)*.
- **Nhóm số vắng mặt trong tên (Karmic Lessons label):** ${c.karmic_lessons.length > 0 ? c.karmic_lessons.join(", ") : "Đủ cả 9 giá trị 1..9."}
- **Nhãn lịch sử trên đường rút gọn (Karmic Debts label):** ${c.karmic_debts.length > 0 ? c.karmic_debts.join(", ") : "Không xuất hiện 13/14/16/19 trên đường rút gọn."}
- **Giá trị xuất hiện nhiều nhất (Hidden Passion):** **${c.hidden_passion.join(", ")}**

## 6. Bốn Giai Đoạn Đỉnh Cao (Pinnacles — Quy Ước Biên Tuổi Rõ)
1. **Pinnacle 1 (0 – ${c.pinnacles[0].end_age} tuổi):** **${c.pinnacles[0].value}** (\`${c.pinnacles[0].path.join(" → ")}\`)
2. **Pinnacle 2 (${c.pinnacles[1].start_age} – ${c.pinnacles[1].end_age} tuổi):** **${c.pinnacles[1].value}** (\`${c.pinnacles[1].path.join(" → ")}\`)
3. **Pinnacle 3 (${c.pinnacles[2].start_age} – ${c.pinnacles[2].end_age} tuổi):** **${c.pinnacles[2].value}** (\`${c.pinnacles[2].path.join(" → ")}\`)
4. **Pinnacle 4 (${c.pinnacles[3].start_age} tuổi trở đi):** **${c.pinnacles[3].value}** (\`${c.pinnacles[3].path.join(" → ")}\`)

## 7. Bốn Trục Thử Thách (Challenges)
- **Challenge 1:** **${c.challenges[0].value}** · **Challenge 2:** **${c.challenges[1].value}** · **Challenge 3:** **${c.challenges[2].value}** · **Challenge 4:** **${c.challenges[3].value}**
- *(Lưu ý quy ước: giá trị \`0\` là kết quả hợp lệ khi hiệu hai thành phần bằng 0, không phải thiếu dữ liệu.)*

## 8. Chu Kỳ Thời Gian Tham Chiếu (Personal Cycles & Period Cycles)
- **Năm tham chiếu:** ${c.cycles.reference_year} → **Personal Year:** **${c.cycles.personal_year}**, **Personal Month:** **${c.cycles.personal_month}**, **Personal Day:** **${c.cycles.personal_day}**.
- **Ba chu kỳ lớn (Period Cycles):** Giai đoạn 1 (Tháng: **${c.period_cycles[0].value}**), Giai đoạn 2 (Ngày: **${c.period_cycles[1].value}**), Giai đoạn 3 (Năm: **${c.period_cycles[2].value}**).

## 9. Kiểm Đếm Bát Cực 64 Cặp Nền (LOCK-04 Strict Adjacent)
- **Độ phủ cặp nền 64 (Strict Coverage):** **${Math.round(bc.strict_coverage * 100)}%** (${bc.resolved_base_pairs}/${bc.total_segments} cặp liền kề thuộc bảng 64; ${bc.unresolved_0_5_pairs} cặp chứa 0/5 giữ trạng thái \`unresolved_0_5\`).
- **Tỷ lệ Cát / Tổng cặp nền đã giải:** **${bc.energy_balance_ratio === null ? "Chưa xác định" : `${Math.round(bc.energy_balance_ratio * 100)}%`}** (Cát: ${bc.auspicious_count}, Hung: ${bc.inauspicious_count}).
- ${bridgeSummary}

## 10. Chi Tiết Chuỗi Số & Phân Bổ 8 Nhóm Sao
- **Dãy số đầu vào (giữ nguyên 0 và 5, không xóa ngầm):** \`${batCuc.provenance.input_digits}\` (${batCuc.provenance.total_digits} chữ số, ${bc.total_segments} cặp liền kề, ${batCuc.transitions.length} chuyển tiếp 3 chữ số).
- **Cặp kết thúc (Ending pair):** ${bc.ending_pair ? `\`${bc.ending_pair.raw_span}\` (${bc.ending_pair.star_name})` : "N/A"}.
- **Phân bổ 8 nhóm:** Sinh Khí: ${bc.star_distribution.SINH_KHI} | Diên Niên: ${bc.star_distribution.DIEN_NIEN} | Thiên Y: ${bc.star_distribution.THIEN_Y} | Phục Vị: ${bc.star_distribution.PHUC_VI} | Tuyệt Mệnh: ${bc.star_distribution.TUYET_MENH} | Họa Hại: ${bc.star_distribution.HOA_HAI} | Lục Sát: ${bc.star_distribution.LUC_SAT} | Ngũ Quỷ: ${bc.star_distribution.NGU_QUY} | Chưa giải (0/5): ${bc.star_distribution.UNRESOLVED_MODIFIER}.

## 11. Góc Nhìn Tương Tác & Điểm Chưa Đủ Dữ Liệu
- **Chỉ số Thái độ:** **${c.attitude_number}** · **Chỉ số Cân bằng:** **${c.balance_number}** (nguồn: \`NUM23\`).
- **Giới hạn hiện tại ở Level 1:** Chưa có dữ liệu trắc nghiệm tâm lý K17 (IPIP Big Five), lịch sử biến cố quá khứ (Event Calibration) hoặc hồ sơ đối tác (Synastry). Mọi nhận định về quan hệ chỉ mang tính câu hỏi mở cho đến khi bạn bổ sung dữ liệu thực chứng.

## 12. Quan Sát Chu Kỳ & Điều Kiện Kiểm Chứng
- Chỉ số năm cá nhân **${c.cycles.personal_year}** là một khung đặt câu hỏi tự quan sát, **không phải lời dự báo biến cố chắc chắn**.
- Để mở khóa **Bản Đồ Thời Gian 0–99 Đa Hệ (Real Timeline)** đối chiếu đồng quy giữa Bát Tự (Đại Vận), Tử Vi (Đại Hạn), Chiêm Tinh (Transits) và Jyotish (Dasha), hãy bổ sung giờ sinh và nơi sinh ở bước nâng cấp hồ sơ.

## 13. Kế Hoạch Hành Động Trọng Tâm (Tối Đa 3 Hành Động — Gắn Mục Tiêu Người Dùng)
${actions.join("\n")}

## 14. Bảo Chứng Kỹ Thuật, Quyền Không Đồng Ý & Quyền Riêng Tư
- **Động cơ tính toán:** Life Code OS v2.2 Deterministic Runtime (Deep Canonical Provenance).
- **Số lượng Claim truy vết:** ${claims.length} luận điểm gắn trực tiếp mã nguồn (\`claim → run → input/rule/release\`).
- **Quyền phản hồi (\`user_can_disagree: true\`):** Bạn có toàn quyền chỉnh sửa dữ kiện, đánh dấu nội dung chưa phù hợp, rút lại sự đồng thuận (Consent) hoặc yêu cầu xóa toàn bộ dữ liệu bất cứ lúc nào.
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
    life_path_variant: options.life_path_variant || "reduced_components",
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
  const claims = buildClaimGraph({ num23: num23Result, batCuc: batCucResult, profile });

  // 4. Deep Canonical Provenance Hash (sensitive to ALL nested input/option fields — closes DEC15-04)
  const executedAt = options.fixed_executed_at || new Date().toISOString();
  const provenancePayload = {
    schema: "lifecode.provenance.v2",
    profile: {
      id: profile.id || "unspecified",
      full_name: profile.full_name,
      birth_date: profile.birth_date,
      birth_time: profile.birth_time || null,
      timezone: profile.timezone || null,
      digits: digitsToAnalyze,
      metadata: profile.metadata || null,
    },
    options: {
      y_policy: options.y_policy || "auto",
      life_path_variant: options.life_path_variant || "reduced_components",
      reference_date: options.reference_date || null,
      user_goals: options.user_goals || null,
    },
    executed_methods: executedMethods,
    claims_digest_inputs: claims.map((cl) => ({ id: cl.claim_id, val: cl.value, ref: cl.evidence_ref })),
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
    options,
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
    user_can_disagree: true,
  };
}
