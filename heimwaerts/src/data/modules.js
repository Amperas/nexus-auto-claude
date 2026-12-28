// Schiffsmodule, Modulplätze und Hüllenstufen.
// Namen und Beschreibungen stehen in den Sprachdateien (`mod.<id>`, `mod.<id>.desc`).
//
// Ein neues Modul hinzufügen: hier einen Eintrag ergänzen und in jeder
// Sprache `mod.<id>` und `mod.<id>.desc` anlegen. Die Simulation summiert
// alle `fx`-Werte (mal Stufe) automatisch, siehe sim/derive.js.
//
//   cat     Kategorie in der Bauliste (siehe CATEGORIES)
//   bay     Sektionstyp, in dem das Modul einen Bonus bekommt (siehe BAYS)
//   need    true: darf nur in einer Sektion dieses Typs stehen
//   energy  > 0 erzeugt, < 0 verbraucht (pro Stufe)
//   crew    benötigte Besatzung pro Stufe
//   fx      Wirkung pro Stufe (Schlüssel siehe derive.js)
//   tech    nötige Technologie (optional)
//   fixed   kann weder gebaut noch demontiert werden
//   max     höchste Stufe (zusätzlich begrenzt die Ausbaustufe des Modulplatzes)

export const HULL_TIERS = [
  { slots: 14 },
  { slots: 20, cost: { metal: 400, parts: 200 }, days: 30, tech: 'frame1' },
  { slots: 28, cost: { metal: 900, parts: 450, crystal: 120 }, days: 45, tech: 'frame2' },
  { slots: 38, cost: { metal: 1800, parts: 900, exotic: 20 }, days: 60, tech: 'frame3' },
  { slots: 50, cost: { metal: 3500, parts: 1800, exotic: 60 }, days: 90, tech: 'frame4' },
  { slots: 64, cost: { metal: 6500, parts: 3400, crystal: 900, exotic: 140 }, days: 120, tech: 'frame5' },
  { slots: 80, cost: { metal: 12000, parts: 6500, crystal: 2000, exotic: 320 }, days: 160, tech: 'frame6' },
  { slots: 96, cost: { metal: 22000, parts: 12000, crystal: 4500, exotic: 700 }, days: 220, tech: 'frame7' },
];

// Sektionstypen der Modulplätze. `gen` ist der Universalplatz.
// Ein spezialisierter Platz gibt passenden Modulen BAY_BONUS auf ihre Wirkung.
export const BAYS = {
  core: { color: '#f2a93b' },
  gen: { color: '#8ea0b8' },
  flight: { color: '#5fd4e6', tech: 'bayflight1', cost: { metal: 120, parts: 60 }, days: 10 },
  sci: { color: '#8fd67c', tech: 'baysci1', cost: { metal: 100, parts: 60, crystal: 30 }, days: 10 },
  med: { color: '#ff8fb0', tech: 'baymed1', cost: { metal: 100, parts: 70, crystal: 20 }, days: 10 },
  ind: { color: '#e07b39', tech: 'bayind1', cost: { metal: 140, parts: 50 }, days: 10 },
  mil: { color: '#ef5d4f', tech: 'baymil1', cost: { metal: 160, parts: 70 }, days: 10 },
};
export const BAY_ORDER = ['gen', 'flight', 'sci', 'med', 'ind', 'mil'];
export const BAY_BONUS = 0.25;

// Ausbaustufen eines Modulplatzes: begrenzen die Stufe des Moduls darin.
export const GRADES = [
  null,
  { maxLv: 3 },
  { maxLv: 5, tech: 'slotgrade1', cost: { metal: 150, parts: 80 }, days: 12 },
  { maxLv: 8, tech: 'slotgrade2', cost: { metal: 500, parts: 280, crystal: 90 }, days: 20 },
  { maxLv: 10, tech: 'slotgrade3', cost: { metal: 1500, parts: 900, crystal: 300, exotic: 30 }, days: 32 },
];

export const MODULES = {
  // ----- Führung -----
  bridge: { cat: 'command', bay: 'core', fixed: true, max: 5, cost: { parts: 120, crystal: 60, exotic: 8 }, days: 24, energy: -5, crew: 20, fx: { research: 1, charCap: 6 } },
  drive: { cat: 'command', bay: 'core', fixed: true, max: 6, cost: { metal: 160, parts: 90, exotic: 6 }, days: 20, energy: -8, crew: 15, fx: { range: 0.15 } },
  academy: { cat: 'command', bay: 'gen', max: 5, tech: 'sim1', cost: { metal: 120, parts: 80, crystal: 40 }, days: 16, energy: -4, crew: 8, fx: { charCap: 8, xp: 0.2 } },
  embassy: { cat: 'command', bay: 'gen', max: 5, tech: 'embassy1', cost: { metal: 110, parts: 70, crystal: 40 }, days: 16, energy: -3, crew: 10, fx: { diplomacy: 4, morale: 1 } },

  // ----- Versorgung -----
  reactor: { cat: 'supply', bay: 'ind', max: 10, cost: { metal: 80, parts: 30 }, days: 12, energy: 30, crew: 12, fx: { fuelBurn: 0.15 } },
  amreactor: { cat: 'supply', bay: 'ind', max: 8, tech: 'antimatter1', cost: { metal: 400, parts: 260, exotic: 30 }, days: 30, energy: 140, crew: 16, fx: { fuelBurn: 0.1 } },
  quarters: { cat: 'supply', bay: 'gen', max: 10, cost: { metal: 60, parts: 10 }, days: 8, energy: -2, crew: 0, fx: { crewCap: 150, morale: 2 } },
  cryobay: { cat: 'supply', bay: 'med', max: 6, tech: 'cryo1', cost: { metal: 140, parts: 90, crystal: 30 }, days: 14, energy: -6, crew: 4, fx: { crewCap: 260, upkeep: -0.03 } },
  hydro: { cat: 'supply', bay: 'gen', max: 10, cost: { metal: 50, parts: 15 }, days: 8, energy: -4, crew: 10, fx: { supplies: 5 } },
  recdeck: { cat: 'supply', bay: 'gen', max: 6, tech: 'psych1', cost: { metal: 90, parts: 40 }, days: 10, energy: -3, crew: 6, fx: { morale: 5 } },
  storage: { cat: 'supply', bay: 'ind', max: 10, cost: { metal: 60 }, days: 6, energy: -1, crew: 2, fx: { cap: 1500 } },

  // ----- Industrie -----
  hangar: { cat: 'industry', bay: 'ind', max: 10, cost: { metal: 70, parts: 25 }, days: 10, energy: -3, crew: 12, fx: { drones: 3 } },
  refinery: { cat: 'industry', bay: 'ind', max: 10, toggle: true, cost: { metal: 90, parts: 30 }, days: 12, energy: -8, crew: 14, fx: { refine: 6 } },
  assembler: { cat: 'industry', bay: 'ind', max: 10, toggle: true, cost: { metal: 100, parts: 20, crystal: 10 }, days: 14, energy: -8, crew: 12, fx: { assemble: 1.5, build: 0.1 } },
  robotics: { cat: 'industry', bay: 'ind', max: 10, tech: 'robotics1', cost: { metal: 120, parts: 60, crystal: 30 }, days: 16, energy: -8, crew: 8, fx: { robots: 45, build: 0.08, jobs: 0.5 } },
  shipyard: { cat: 'industry', bay: 'ind', need: true, max: 6, tech: 'shipyard1', cost: { metal: 600, parts: 300, crystal: 80 }, days: 36, energy: -14, crew: 30, fx: { yard: 1, build: 0.05 } },

  // ----- Forschung -----
  lab: { cat: 'science', bay: 'sci', max: 10, cost: { metal: 80, parts: 40, crystal: 20 }, days: 14, energy: -6, crew: 14, fx: { research: 3 } },
  sensors: { cat: 'science', bay: 'sci', max: 8, cost: { metal: 60, parts: 40, crystal: 20 }, days: 10, energy: -5, crew: 6, fx: { survey: 0.4 } },
  xenolab: { cat: 'science', bay: 'sci', max: 8, tech: 'xenoarch1', cost: { metal: 100, parts: 60, exotic: 5 }, days: 16, energy: -6, crew: 10, fx: { research: 2, artifact: 0.3 } },
  observatory: { cat: 'science', bay: 'sci', need: true, max: 6, tech: 'observatory1', cost: { metal: 160, parts: 110, crystal: 80 }, days: 20, energy: -8, crew: 8, fx: { research: 2, survey: 0.3, probeRange: 0.1 } },
  probebay: { cat: 'science', bay: 'flight', max: 8, tech: 'probe1', cost: { metal: 90, parts: 60, crystal: 20 }, days: 12, energy: -4, crew: 6, fx: { probes: 2 } },

  // ----- Medizin & Kybernetik -----
  medbay: { cat: 'medical', bay: 'med', max: 10, cost: { metal: 60, parts: 30 }, days: 10, energy: -4, crew: 10, fx: { morale: 5, heal: 1 } },
  cyberlab: { cat: 'medical', bay: 'med', need: true, max: 8, tech: 'implants1', cost: { metal: 140, parts: 120, crystal: 60 }, days: 18, energy: -8, crew: 10, fx: { cyber: 1, xp: 0.1, heal: 0.5 } },
  genlab: { cat: 'medical', bay: 'med', need: true, max: 6, tech: 'gene1', cost: { metal: 120, parts: 100, crystal: 60, exotic: 4 }, days: 18, energy: -7, crew: 10, fx: { heal: 1, research: 1, morale: 2 } },

  // ----- Flugbetrieb -----
  fighters: { cat: 'flight', bay: 'flight', need: true, max: 10, tech: 'fighters1', cost: { metal: 120, parts: 70 }, days: 14, energy: -4, crew: 20, fx: { wing: 14, defense: 3 } },
  bombers: { cat: 'flight', bay: 'flight', need: true, max: 8, tech: 'bomber1', cost: { metal: 180, parts: 110, crystal: 30 }, days: 18, energy: -5, crew: 24, fx: { wing: 24 } },
  shuttles: { cat: 'flight', bay: 'flight', max: 6, tech: 'shuttle1', cost: { metal: 100, parts: 60 }, days: 12, energy: -3, crew: 10, fx: { survey: 0.3, salvage: 0.1 } },
  dock: { cat: 'flight', bay: 'flight', max: 6, tech: 'docking1', cost: { metal: 220, parts: 120 }, days: 18, energy: -4, crew: 10, fx: { docks: 1 } },

  // ----- Taktik -----
  weapons: { cat: 'tactical', bay: 'mil', max: 10, tech: 'massdriver1', cost: { metal: 100, parts: 50 }, days: 12, energy: -6, crew: 12, fx: { attack: 10 } },
  torpedo: { cat: 'tactical', bay: 'mil', need: true, max: 8, tech: 'torpedo1', cost: { metal: 200, parts: 140, exotic: 6 }, days: 18, energy: -8, crew: 14, fx: { attack: 26 } },
  railgun: { cat: 'tactical', bay: 'mil', need: true, max: 6, tech: 'rail1', cost: { metal: 320, parts: 180, crystal: 60 }, days: 22, energy: -16, crew: 16, fx: { attack: 40 } },
  shields: { cat: 'tactical', bay: 'mil', max: 10, tech: 'deflector1', cost: { metal: 90, parts: 50, crystal: 30 }, days: 12, energy: -8, crew: 6, fx: { defense: 12 } },
  pdc: { cat: 'tactical', bay: 'mil', max: 8, tech: 'pdc1', cost: { metal: 110, parts: 60 }, days: 12, energy: -5, crew: 8, fx: { defense: 9, attack: 2 } },
};

export const CATEGORIES = ['supply', 'industry', 'science', 'medical', 'flight', 'tactical', 'command'];

// Zustand des Wracks beim Spielstart: [Modul, Status]
export const START_SLOTS = [
  ['bridge', 'ok'], ['drive', 'damaged'], ['reactor', 'ok'], ['quarters', 'ok'],
  ['hydro', 'ok'], ['hangar', 'ok'], ['assembler', 'ok'], ['refinery', 'damaged'],
  ['lab', 'damaged'], ['medbay', 'damaged'],
];

export const emptySlot = () => ({ m: null, lv: 0, st: 'empty', on: true, ty: 'gen', gr: 1 });

export function costAt(def, level, mul = 1) {
  const out = {};
  const f = (1 + 0.75 * (level - 1)) * mul;
  for (const [k, v] of Object.entries(def.cost || {})) out[k] = Math.max(5, Math.round((v * f) / 5) * 5);
  return out;
}

export function repairCost(def, level) {
  const out = {};
  for (const [k, v] of Object.entries(costAt(def, level))) {
    if (k === 'exotic') continue;
    out[k] = Math.max(5, Math.round((v * 0.4) / 5) * 5);
  }
  return out;
}

/** Höchste Modulstufe, die dieser Platz gerade erlaubt. */
export const slotMaxLv = (slot, def) => Math.min(def.max, GRADES[slot.gr || 1].maxLv);

/** Darf das Modul auf diesem Platz stehen? */
export const fitsBay = (def, slot) => (def.bay === 'core' ? slot.ty === 'core' : !def.need || slot.ty === def.bay);
