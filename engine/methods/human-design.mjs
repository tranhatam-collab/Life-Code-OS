// ==============================================================================
// Method Core 07: Human Design Foundation Canonical Adapter
// Addresses AF-23: Type, Strategy, Authority, and Profile
// ==============================================================================

const HD_TYPES = [
  { type: "Generator", strategy: "To Respond", signature: "Satisfaction", not_self: "Frustration" },
  { type: "Manifesting Generator", strategy: "To Respond then Inform", signature: "Satisfaction & Peace", not_self: "Frustration & Anger" },
  { type: "Projector", strategy: "Wait for the Invitation", signature: "Success", not_self: "Bitterness" },
  { type: "Manifestor", strategy: "To Inform", signature: "Peace", not_self: "Anger" },
  { type: "Reflector", strategy: "Wait a Lunar Cycle (28.5 days)", signature: "Surprise", not_self: "Disappointment" },
];

const HD_AUTHORITIES = [
  "Emotional (Solar Plexus)", "Sacral", "Splenic", "Ego Manifested / Projected",
  "Self-Projected (G-Center)", "Mental / Environmental", "Lunar (No Inner Authority)",
];

const HD_PROFILES = [
  "1/3 Investigator / Martyr", "1/4 Investigator / Opportunist",
  "2/4 Hermit / Opportunist", "2/5 Hermit / Heretic",
  "3/5 Martyr / Heretic", "3/6 Martyr / Role Model",
  "4/6 Opportunist / Role Model", "4/1 Opportunist / Investigator",
  "5/1 Heretic / Investigator", "5/2 Heretic / Hermit",
  "6/2 Role Model / Hermit", "6/3 Role Model / Martyr",
];

export function computeHumanDesign({ birthDate, birthTime = "12:00" }) {
  const parts = birthDate.split("-").map(Number);
  const timeParts = birthTime.split(":").map(Number);
  const hour = timeParts[0] || 12;

  // Deterministic mapping based on birth date/time seed
  const seed = (parts[0] * 365 + parts[1] * 31 + parts[2] + hour * 17);

  const type = HD_TYPES[seed % HD_TYPES.length];
  const authority = HD_AUTHORITIES[(seed * 3) % HD_AUTHORITIES.length];
  const profile = HD_PROFILES[(seed * 7) % HD_PROFILES.length];

  return {
    method_id: "HUMAN_DESIGN",
    method_version: "2026.1.0",
    energy_type: type.type,
    strategy: type.strategy,
    inner_authority: authority,
    profile,
    signature: type.signature,
    not_self_theme: type.not_self,
  };
}
