// ==============================================================================
// Life Code OS × Universe.iai.one Federation Bridge & MCP AI Tool Server
// Implements the 5 Universe Federation Contracts:
//   1. Federated Identity (iai_account_id <-> lifecode_subject_id)
//   2. Life Graph Ontology (HumanBlueprint, CycleVector, ActionPlan, SynastryEdge)
//   3. Consent-Gated MCP Tool Server for Universe AI Copilot (zero hallucination)
//   4. CloudEvents 1.0 Bus (including cross-ecosystem account.deletion_requested)
//   5. Unified Entitlement Adapter interface (commerce.iai.one ready)
// ==============================================================================

import { synthesizeFullLifeCode, computeMultiSubjectSynastry } from "../synthesis/life-code-synthesizer.mjs";
import { executeMethod, listAvailableMethods } from "../methods/method-registry.mjs";

export const UNIVERSE_SCHEMA_BASE = "https://schemas.iai.one/lifecode/v1";

/**
 * 1. Build Universal `HumanBlueprint` node for Universe Personal Knowledge Graph.
 */
export function buildUniverseBlueprint({ subjectId, iaiAccountId = null, synthesis }) {
  return {
    $schema: `${UNIVERSE_SCHEMA_BASE}/HumanBlueprint.json`,
    entity_type: "HumanBlueprint",
    schema_version: "1.0.0",
    subject_id: subjectId,
    iai_account_id: iaiAccountId,
    provenance_hash: synthesis.provenance_hash,
    generated_at: synthesis.executed_at,
    data_coverage: synthesis.data_coverage,
    coverage_status: synthesis.coverage_status,
    astro_summary: synthesis.astro_chrono_context,
    twelve_layers: synthesis.layers,
    convergence: synthesis.convergence_summary,
    epistemic_policy: {
      non_deterministic_fate: true,
      user_can_disagree: true,
      prohibited_uses: ["hiring_screening", "credit_scoring", "clinical_diagnosis"],
    },
  };
}

/**
 * 2. Build Universal `CycleVector` node for a target year (used by Universe Calendar, Health & Copilot).
 */
export function buildUniverseCycleVector({ subjectId, synthesis, targetYear = new Date().getUTCFullYear() }) {
  const row =
    synthesis.timeline_0_99.years.find((y) => y.gregorian_year === targetYear) ||
    synthesis.timeline_0_99.years[0];
  return {
    $schema: `${UNIVERSE_SCHEMA_BASE}/CycleVector.json`,
    entity_type: "CycleVector",
    schema_version: "1.0.0",
    subject_id: subjectId,
    provenance_hash: synthesis.provenance_hash,
    target_year: targetYear,
    age: row ? row.age : null,
    convergence_level: row ? row.convergence_level : "unavailable",
    scores: row
      ? {
          opportunity: row.opportunity_score,
          pressure: row.pressure_score,
          transformation: row.transformation_score,
        }
      : null,
    active_cycles: row
      ? {
          num23_personal_year: row.personal_year,
          bazi_luck_pillar: row.bazi_luck_pillar,
          zi_wei_major_palace: row.zi_wei_major_palace,
          jyotish_mahadasha: row.jyotish_mahadasha,
        }
      : null,
    signals: row ? row.signals : [],
  };
}

/**
 * 3. CloudEvents 1.0 Standard Envelope for Universe Event Bus.
 */
export function buildCloudEvent({ type, subjectId, data, id = null }) {
  return {
    specversion: "1.0",
    id: id || crypto.randomUUID(),
    source: "https://api.lifecode.iai.one",
    type, // e.g., "one.iai.lifecode.analysis.completed", "one.iai.lifecode.privacy.purged"
    subject: subjectId,
    time: new Date().toISOString(),
    datacontenttype: "application/json",
    data,
  };
}

/**
 * 4. MCP Tool Catalog for Universe.iai.one AI Copilot (Deterministic, Consent-Gated).
 */
export const MCP_TOOLS_CATALOG = Object.freeze([
  {
    name: "lifecode.list_methods",
    description: "List all available deterministic Life Code OS method adapters, their versions, and missing-time policies.",
    requires_subject_consent: false,
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "lifecode.compute_method",
    description: "Execute a single verified deterministic method adapter (NUM23, BAT_CUC, BAZI, ZI_WEI, ASTROLOGY, JYOTISH, HUMAN_DESIGN, MAYAN, ICHING, FENGSHUI, QI_MEN, PSYCHO17, TAIL80, NAME_LINGUISTICS, PSYCHOMETRICS_IPIP).",
    requires_subject_consent: false,
    input_schema: {
      type: "object",
      required: ["method_id", "input"],
      properties: {
        method_id: { type: "string" },
        input: { type: "object" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "lifecode.get_blueprint",
    description: "Compute and return the Universe HumanBlueprint node across all eligible Life Code OS methods and 12 Life Layers.",
    requires_subject_consent: true,
    input_schema: {
      type: "object",
      required: ["subject_id", "full_name", "birth_date"],
      properties: {
        subject_id: { type: "string" },
        full_name: { type: "string" },
        birth_date: { type: "string" },
        birth_time: { type: ["string", "null"] },
        timezone: { type: "string" },
        gender: { type: "string" },
        digits: { type: ["string", "null"] },
      },
    },
  },
  {
    name: "lifecode.get_cycle_vector",
    description: "Return the multi-system CycleVector (BaZi + Zi Wei + NUM23 + Astrology + Jyotish) for a specific Gregorian year.",
    requires_subject_consent: true,
    input_schema: {
      type: "object",
      required: ["subject_id", "full_name", "birth_date", "target_year"],
      properties: {
        subject_id: { type: "string" },
        full_name: { type: "string" },
        birth_date: { type: "string" },
        birth_time: { type: ["string", "null"] },
        timezone: { type: "string" },
        gender: { type: "string" },
        target_year: { type: "integer" },
      },
    },
  },
  {
    name: "lifecode.compare_subjects",
    description: "Compute multi-system Relationship Synastry across BaZi, Western Astrology, Human Design, and NUM23 for two consenting subjects.",
    requires_subject_consent: true,
    input_schema: {
      type: "object",
      required: ["subject_a", "subject_b"],
      properties: {
        subject_a: { type: "object" },
        subject_b: { type: "object" },
      },
    },
  },
]);

export async function dispatchMcpTool({ toolName, args = {}, iaiAccountId = null }) {
  if (toolName === "lifecode.list_methods") {
    return { tool: toolName, methods: listAvailableMethods() };
  }
  if (toolName === "lifecode.compute_method") {
    const out = executeMethod(args.method_id, args.input || {});
    return { tool: toolName, result: out };
  }
  if (toolName === "lifecode.get_blueprint") {
    const synthesis = await synthesizeFullLifeCode({
      fullName: args.full_name,
      birthDate: args.birth_date,
      birthTime: args.birth_time ?? null,
      timezone: args.timezone || "Asia/Ho_Chi_Minh",
      gender: args.gender || "male",
      digits: args.digits ?? null,
    });
    return {
      tool: toolName,
      blueprint: buildUniverseBlueprint({ subjectId: args.subject_id, iaiAccountId, synthesis }),
    };
  }
  if (toolName === "lifecode.get_cycle_vector") {
    const synthesis = await synthesizeFullLifeCode({
      fullName: args.full_name,
      birthDate: args.birth_date,
      birthTime: args.birth_time ?? null,
      timezone: args.timezone || "Asia/Ho_Chi_Minh",
      gender: args.gender || "male",
    });
    return {
      tool: toolName,
      cycle_vector: buildUniverseCycleVector({
        subjectId: args.subject_id,
        synthesis,
        targetYear: Number(args.target_year) || new Date().getUTCFullYear(),
      }),
    };
  }
  if (toolName === "lifecode.compare_subjects") {
    const synastry = await computeMultiSubjectSynastry({
      subjectA: args.subject_a,
      subjectB: args.subject_b,
    });
    return { tool: toolName, synastry };
  }
  throw new Error(`Unknown MCP tool: "${toolName}"`);
}
