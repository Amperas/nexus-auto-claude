// Technologiebaum.
//
// Der Baum besteht aus LINIEN mit mehreren Entwicklungsstufen. Aus jeder
// Linie entstehen Knoten `<linie><stufe>`, z. B. coil1 … coil5. Jede Stufe
// setzt die vorherige voraus und kostet nach ihrem Rang (TIER_COST).
//
//   [id, zweig, rang, stufen, wirkung, optionen]
//
//   wirkung    additive Boni pro Stufe, z. B. { range: 0.12 } = +12 %.
//              Ein Array gibt jeder Stufe eigene Werte.
//   optionen   step   Rangabstand zwischen den Stufen (Standard 2)
//              tiers  Ränge der Stufen einzeln
//              req    Voraussetzungen der ersten Stufe (Knoten-IDs)
//              flags  { stufe: [fähigkeiten] }
//              frags  nötige Leitfeuer-Fragmente (Zahl oder Array je Stufe)
//              need   Bedingung aus der Kampagne (z. B. 'ashen')
//
// Namen: Sprachdateien, `tech.<linie>` und `tech.<linie>.desc`. Die
// Beschreibung der Wirkung entsteht automatisch aus `wirkung` und `flags`.
// Was eine Technologie freischaltet, steht beim Freigeschalteten selbst
// (Module, Sektionen, Hüllenstufen, Schiffsklassen, Ausrüstung).

// Forschungspunkte je Rang. Die Kurve bestimmt die Länge der Kampagne; `npm run balance` misst sie.
export const TIER_COST = [0, 60, 160, 360, 750, 1400, 2500, 6000, 12000, 22000, 40000, 70000, 120000];
export const MAX_TIER = TIER_COST.length - 1;

export const BRANCHES = [
  { id: 'drive', color: '#5fd4e6' },
  { id: 'weapons', color: '#ef5d4f' },
  { id: 'defense', color: '#7aa2ff' },
  { id: 'flight', color: '#6fe0c8' },
  { id: 'mining', color: '#b08968' },
  { id: 'industry', color: '#f2a93b' },
  { id: 'structure', color: '#c9d3e0' },
  { id: 'science', color: '#8fd67c' },
  { id: 'probe', color: '#9fb4ff' },
  { id: 'medicine', color: '#ff8fb0' },
  { id: 'cyber', color: '#c06bd6' },
  { id: 'xeno', color: '#e0c27a' },
];

// Boni, die als feste Zahl gelten (alle anderen sind Prozentwerte).
export const MOD_FLAT = new Set(['armor', 'dronesFlat', 'jobsFlat', 'docksFlat', 'berths', 'robotsFlat', 'probesFlat', 'moraleTarget', 'diplomacy', 'fuelTrickle', 'heal']);

const LINES = [
  // ----- Antrieb -----
  ['coil', 'drive', 1, 5, { range: 0.12 }, { step: 1 }],
  ['inject', 'drive', 2, 4, { fuelCost: -0.1 }, { req: ['coil1'] }],
  ['warp', 'drive', 3, 5, { range: 0.15, speed: 0.15 }, { step: 1, req: ['coil2'] }],
  ['bussard', 'drive', 2, 3, { fuelTrickle: 0.4 }, {}],
  ['inertia', 'drive', 4, 3, { speed: 0.2, evade: 0.08 }, { req: ['warp1'] }],
  ['grav', 'drive', 5, 3, { range: 0.25 }, { req: ['warp2'] }],
  ['microjump', 'drive', 7, 2, { evade: 0.15 }, { req: ['inertia2'] }],
  ['transit', 'drive', 8, 3, { range: 0.3, speed: 0.25 }, { step: 1, req: ['grav2'] }],
  ['wormhole', 'drive', 11, 1, {}, { req: ['transit3'], flags: { 1: ['gateKey'] }, frags: 5 }],

  // ----- Waffen -----
  ['massdriver', 'weapons', 1, 5, { attack: 0.08 }, {}],
  ['plasma', 'weapons', 3, 5, { attack: 0.1 }, { step: 1, req: ['massdriver1'] }],
  ['targeting', 'weapons', 4, 4, { attack: 0.1 }, { req: ['massdriver2'] }],
  ['ecm', 'weapons', 4, 3, { defense: 0.05, evade: 0.06 }, { req: ['massdriver1'] }],
  ['torpedo', 'weapons', 5, 4, { attack: 0.12 }, { req: ['plasma2'] }],
  ['boarding', 'weapons', 5, 2, { salvage: 0.25 }, { step: 3, req: ['massdriver2'] }],
  ['rail', 'weapons', 6, 3, { attack: 0.1 }, { req: ['massdriver3'] }],
  ['beam', 'weapons', 9, 3, { attack: 0.18 }, { step: 1, req: ['plasma5'] }],

  // ----- Verteidigung -----
  ['ablative', 'defense', 1, 5, { armor: 4, defense: 0.05 }, {}],
  ['deflector', 'defense', 2, 5, { defense: 0.1 }, { req: ['ablative1'] }],
  ['bulkhead', 'defense', 2, 3, { dmgControl: 0.2 }, { step: 3 }],
  ['pdc', 'defense', 3, 4, { defense: 0.08 }, { req: ['ablative2'] }],
  ['regen', 'defense', 4, 4, { repair: 0.5 }, { req: ['ablative2'] }],
  ['stealth', 'defense', 5, 3, { stealth: 0.15 }, { req: ['bulkhead1'] }],
  ['phase', 'defense', 8, 3, { defense: 0.2 }, { step: 1, req: ['deflector3'] }],
  ['citadel', 'defense', 9, 2, { armor: 12 }, { req: ['ablative5'] }],

  // ----- Flugbetrieb -----
  ['fighters', 'flight', 3, 5, { fighter: 0.12 }, { req: ['bayflight1', 'massdriver1'] }],
  ['shuttle', 'flight', 3, 3, { survey: 0.1 }, { req: ['bayflight1'] }],
  ['catapult', 'flight', 4, 3, { fighter: 0.08 }, { req: ['fighters1'] }],
  ['cap', 'flight', 4, 3, { defense: 0.08 }, { req: ['fighters1'] }],
  ['recovery', 'flight', 5, 2, { salvage: 0.2 }, { step: 3, req: ['shuttle1'] }],
  ['pilotai', 'flight', 6, 3, { fighter: 0.1, casualty: -0.05 }, { req: ['fighters2'] }],
  ['bomber', 'flight', 6, 3, { fighter: 0.08 }, { req: ['fighters2'] }],
  ['escort', 'flight', 6, 3, { escort: 0.05 }, { req: ['shipyard1'] }],
  ['carriercmd', 'flight', 7, 3, { escort: 0.15 }, { req: ['escort1'] }],

  // ----- Ressourcenabbau -----
  ['swarm', 'mining', 1, 5, { mining: 0.1 }, {}],
  ['deepscan', 'mining', 2, 1, {}, { req: ['swarm1'], flags: { 1: ['deepScan'] } }],
  ['skimmer', 'mining', 2, 4, { gasMining: 0.25 }, { req: ['swarm1'] }],
  ['dronebay', 'mining', 2, 3, { dronesFlat: 2 }, { step: 3 }],
  ['prospect', 'mining', 3, 3, { survey: 0.2 }, { req: ['deepscan1'] }],
  ['drill', 'mining', 3, 4, { crystalMining: 0.25 }, { req: ['swarm2'] }],
  ['corebore', 'mining', 3, 4, { oreMining: 0.25 }, { req: ['swarm2'] }],
  ['hauler', 'mining', 4, 3, { mining: 0.06, cap: 0.05 }, { req: ['swarm2'] }],
  ['bio', 'mining', 4, 2, { suppliesMining: 0.4 }, { step: 3 }],
  ['exotrap', 'mining', 6, 3, { exoticMining: 0.3 }, { req: ['drill2'], flags: { 1: ['exoticMining'] } }],

  // ----- Industrie -----
  ['catalysis', 'industry', 1, 5, { refine: 0.15 }, {}],
  ['print', 'industry', 1, 5, { assemble: 0.15 }, {}],
  ['logistics', 'industry', 2, 4, { cap: 0.15 }, {}],
  ['fusion', 'industry', 2, 4, { energy: 0.1 }, {}],
  ['nano', 'industry', 3, 4, { build: 0.15 }, { req: ['print2'] }],
  ['recycling', 'industry', 3, 3, { upkeep: -0.06, buildCost: -0.03 }, {}],
  ['alloys', 'industry', 4, 3, { buildCost: -0.05 }, { req: ['catalysis2'] }],
  ['autofab', 'industry', 5, 3, { jobsFlat: 1 }, { req: ['nano1'] }],
  ['antimatter', 'industry', 8, 2, { energy: 0.1 }, { req: ['fusion3'] }],

  // ----- Struktur & Ausbau -----
  ['frame', 'structure', 2, 7, {}, { tiers: [2, 3, 5, 6, 8, 9, 11], req: ['print1'] }],
  ['bayind', 'structure', 2, 1, {}, {}],
  ['baysci', 'structure', 2, 1, {}, {}],
  ['baymed', 'structure', 3, 1, {}, {}],
  ['bayflight', 'structure', 3, 1, {}, {}],
  ['baymil', 'structure', 3, 1, {}, {}],
  ['slotgrade', 'structure', 3, 3, {}, { tiers: [3, 6, 9] }],
  ['habitat', 'structure', 3, 3, { berths: 120 }, {}],
  ['docking', 'structure', 4, 4, [{}, { docksFlat: 1 }, { docksFlat: 1 }, { docksFlat: 1 }], { req: ['bayflight1'] }],
  ['integrity', 'structure', 4, 3, { armor: 3, repair: 0.25 }, {}],
  ['synergy', 'structure', 5, 3, { bayBonus: 0.1 }, { req: ['slotgrade1'] }],
  ['shipyard', 'structure', 5, 3, { yardSpeed: 0.25 }, { req: ['bayind1', 'docking1'] }],

  // ----- Wissenschaft -----
  ['network', 'science', 1, 5, { research: 0.1 }, {}],
  ['xenoling', 'science', 2, 3, { diplomacy: 6 }, { req: ['network1'], flags: { 1: ['xenoLing'] } }],
  ['archive', 'science', 2, 2, { research: 0.05 }, { step: 3 }],
  ['xenoarch', 'science', 3, 4, { artifact: 0.15 }, { req: ['xenoling1'] }],
  ['theory', 'science', 3, 4, { research: 0.08 }, { req: ['network1'] }],
  ['aicore', 'science', 4, 4, { research: 0.12 }, { req: ['network2'] }],
  ['sim', 'science', 4, 3, { xp: 0.2 }, { req: ['network2'] }],
  ['observatory', 'science', 5, 3, { survey: 0.15 }, { req: ['baysci1'] }],
  ['carto', 'science', 6, 1, {}, { req: ['xenoarch2'], flags: { 1: ['beaconMap'] } }],

  // ----- Sonden & Erkundung -----
  ['probe', 'probe', 1, 5, { probeRange: 0.25 }, {}],
  ['sensortech', 'probe', 1, 4, { survey: 0.15 }, {}],
  ['probedrive', 'probe', 2, 4, { probeSpeed: 0.3 }, { req: ['probe1'] }],
  ['probesense', 'probe', 3, 3, { survey: 0.1 }, { req: ['probe1'], flags: { 2: ['probeDeep'] } }],
  ['magazine', 'probe', 3, 3, { probesFlat: 2 }, { req: ['probe1'] }],
  ['longscan', 'probe', 3, 3, {}, { req: ['sensortech1'], flags: { 1: ['longScan'], 2: ['anomScan'], 3: ['threatScan'] } }],
  ['relay', 'probe', 4, 3, { probeRange: 0.3 }, { req: ['probe2'] }],
  ['astro', 'probe', 4, 3, { fuelCost: -0.05, speed: 0.1 }, { req: ['sensortech2'] }],
  ['scoutdrone', 'probe', 5, 2, { survey: 0.25 }, { step: 3, req: ['probesense1'] }],

  // ----- Medizin -----
  ['fieldmed', 'medicine', 1, 4, { moraleTarget: 3, heal: 0.2 }, {}],
  ['psych', 'medicine', 2, 3, { moraleTarget: 4 }, {}],
  ['nutri', 'medicine', 2, 3, { suppliesProd: 0.15 }, {}],
  ['trauma', 'medicine', 3, 3, { casualty: -0.2 }, { req: ['fieldmed1'] }],
  ['epidem', 'medicine', 3, 2, { moraleTarget: 2, heal: 0.2 }, { step: 3, req: ['fieldmed1'] }],
  ['cryo', 'medicine', 4, 3, { upkeep: -0.06 }, { req: ['baymed1'] }],
  ['gene', 'medicine', 5, 3, { crewNeed: -0.03 }, { req: ['baymed1', 'fieldmed2'] }],
  ['neuro', 'medicine', 5, 2, { xp: 0.1 }, { req: ['trauma1'] }],
  ['xenomed', 'medicine', 6, 2, { guestMul: 0.15, diplomacy: 4 }, { req: ['xenoling2'] }],
  ['longevity', 'medicine', 8, 2, { heal: 0.5, moraleTarget: 3 }, { req: ['gene2'] }],

  // ----- Kybernetik & Robotik -----
  ['robotics', 'cyber', 2, 5, { robots: 0.15 }, { req: ['print1'] }],
  ['exo', 'cyber', 3, 3, { crewNeed: -0.04 }, { req: ['robotics1'] }],
  ['repairbots', 'cyber', 4, 3, { repair: 0.5 }, { req: ['robotics1'] }],
  ['autodoc', 'cyber', 4, 2, { heal: 0.4 }, { step: 3, req: ['robotics2'] }],
  ['prosthetics', 'cyber', 4, 2, { casualty: -0.15 }, { step: 3, req: ['fieldmed2'] }],
  ['implants', 'cyber', 5, 4, { xp: 0.1 }, { req: ['neuro1', 'baymed1'], flags: { 2: ['implant2'], 4: ['implant3'] } }],
  ['swarmai', 'cyber', 5, 3, { mining: 0.05, build: 0.05 }, { req: ['robotics2'] }],
  ['link', 'cyber', 6, 3, { production: 0.03 }, { req: ['implants1'] }],
  ['android', 'cyber', 7, 3, { robotsFlat: 40 }, { req: ['robotics3'] }],

  // ----- Xenotechnik & Diplomatie -----
  ['protocol', 'xeno', 2, 4, { diplomacy: 5 }, { req: ['xenoling1'] }],
  ['tradelaw', 'xeno', 3, 3, { trade: 0.15 }, { req: ['protocol1'] }],
  ['culture', 'xeno', 3, 3, { moraleTarget: 3, diplomacy: 3 }, { req: ['protocol1'] }],
  ['embassy', 'xeno', 4, 2, { diplomacy: 3 }, { step: 3, req: ['protocol1'] }],
  ['builder', 'xeno', 4, 4, { research: 0.08, range: 0.08 }, { frags: [1, 2, 3, 4] }],
  ['integration', 'xeno', 5, 3, { guestMul: 0.2 }, { req: ['protocol2'] }],
  ['alientech', 'xeno', 5, 3, { artifact: 0.15, salvage: 0.1 }, { req: ['xenoarch1'] }],
  ['exotech', 'xeno', 7, 3, { energy: 0.08, attack: 0.06 }, { req: ['exotrap1'] }],
  ['ashen', 'xeno', 10, 3, { attack: 0.15, defense: 0.15 }, { step: 1, need: 'ashen' }],
];

export const TECH = {};
export const TECH_LINES = {};

for (const [line, branch, tier, stages, mods, o] of LINES) {
  TECH_LINES[line] = { id: line, branch, stages, nodes: [] };
  for (let s = 1; s <= stages; s++) {
    const id = `${line}${s}`;
    const t = Math.min(MAX_TIER, o.tiers ? o.tiers[s - 1] : tier + (s - 1) * (o.step || 2));
    TECH[id] = {
      id, line, stage: s, stages, branch, tier: t,
      req: s === 1 ? [...(o.req || [])] : [`${line}${s - 1}`],
      mods: Array.isArray(mods) ? mods[s - 1] || {} : mods,
      flags: (o.flags && o.flags[s]) || [],
      frags: Array.isArray(o.frags) ? o.frags[s - 1] : o.frags || 0,
      need: o.need || null,
    };
    TECH_LINES[line].nodes.push(id);
  }
}

export const techCost = (id) => TIER_COST[TECH[id].tier];

// Spielstände der ersten Version kannten 35 Technologien mit anderen IDs.
export const TECH_V1 = {
  d1: 'coil1', d2: 'inject1', d3: 'warp1', d4: 'grav1', d5: 'transit1', d6: 'wormhole1',
  w1: 'massdriver1', w2: 'fighters1', w3: 'plasma1', w4: 'targeting1', w5: 'torpedo1',
  v1: 'ablative1', v2: 'deflector1', v3: 'pdc1', v4: 'regen1', v5: 'phase1',
  m1: 'swarm1', m2: 'deepscan1', m3: 'skimmer1', m4: 'drill1', m5: 'exotrap1',
  i1: 'catalysis1', i2: 'print1', i3: 'frame1', i4: 'robotics1', i5: 'frame2', i6: 'nano1', i7: 'frame3', i8: 'frame4',
  s1: 'network1', s2: 'fieldmed1', s3: 'xenoling1', s4: 'xenoarch1', s5: 'aicore1', s6: 'carto1',
};

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
/** Name einer Technologie als übersetzbarer Wert (siehe core/i18n.js). */
export const techName = (id) => {
  const t = TECH[id];
  return t.stages > 1 ? ['tech.fmt', { name: `@tech.${t.line}`, n: ROMAN[t.stage - 1] }] : `@tech.${t.line}`;
};
