// ==============================================================================
// Method Core 06: Mayan Dreamspell / Tzolkin Canonical Adapter
// Addresses AF-23: Kin 1..260, 20 Solar Seals, 13 Galactic Tones
// ==============================================================================

const SOLAR_SEALS = [
  "Red Dragon (Imix)", "White Wind (Ik)", "Blue Night (Akbal)", "Yellow Seed (Kan)",
  "Red Serpent (Chicchan)", "White World-Bridger (Cimi)", "Blue Hand (Manik)", "Yellow Star (Lamat)",
  "Red Moon (Muluc)", "White Dog (Oc)", "Blue Monkey (Chuen)", "Yellow Human (Eb)",
  "Red Skywalker (Ben)", "White Wizard (Ix)", "Blue Eagle (Men)", "Yellow Warrior (Cib)",
  "Red Earth (Caban)", "White Mirror (Etznab)", "Blue Storm (Cauac)", "Yellow Sun (Ahau)",
];

const GALACTIC_TONES = [
  "Magnetic (1)", "Lunar (2)", "Electric (3)", "Self-Existing (4)",
  "Overtone (5)", "Rhythmic (6)", "Resonant (7)", "Galactic (8)",
  "Solar (9)", "Planetary (10)", "Spectral (11)", "Crystal (12)", "Cosmic (13)",
];

export function computeMayanKin({ birthDate }) {
  const parts = birthDate.split("-").map(Number);
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));

  // Dreamspell base alignment: July 26, 1987 is Kin 34 (White Galactic Wizard)
  const baseDate = new Date(Date.UTC(1987, 6, 26));
  const diffDays = Math.round((d.getTime() - baseDate.getTime()) / (24 * 3600 * 1000));

  let kin = ((34 + diffDays) % 260);
  if (kin <= 0) kin += 260;

  const sealIdx = (kin - 1) % 20;
  const toneIdx = (kin - 1) % 13;

  return {
    method_id: "MAYAN",
    method_version: "2026.1.0",
    kin,
    solar_seal: SOLAR_SEALS[sealIdx],
    galactic_tone: GALACTIC_TONES[toneIdx],
    signature: `${GALACTIC_TONES[toneIdx].split(" ")[0]} ${SOLAR_SEALS[sealIdx].split(" ")[1]}`,
  };
}
