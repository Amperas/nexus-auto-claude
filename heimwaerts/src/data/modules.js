// Schiffsmodule und Hüllenstufen.
//
// Ein neues Modul hinzufügen: hier einen Eintrag ergänzen. Die Simulation
// summiert alle `fx`-Werte (mal Stufe) automatisch, siehe sim/derive.js.
//
//   energy  > 0 erzeugt, < 0 verbraucht (pro Stufe)
//   crew    benötigte Besatzung pro Stufe
//   fx      Wirkung pro Stufe (Schlüssel siehe derive.js)
//   tech    nötige Technologie (optional)
//   fixed   kann weder gebaut noch demontiert werden

export const HULL_TIERS = [
  { name: 'Havarist', cls: 'Notbetrieb', slots: 14 },
  { name: 'Geschwaderträger', cls: 'Klasse II', slots: 20, cost: { metal: 400, parts: 200 }, days: 30, tech: 'i3' },
  { name: 'Flottenträger', cls: 'Klasse III', slots: 28, cost: { metal: 900, parts: 450, crystal: 120 }, days: 45, tech: 'i5' },
  { name: 'Schlachtträger', cls: 'Klasse IV', slots: 38, cost: { metal: 1800, parts: 900, exotic: 20 }, days: 60, tech: 'i7' },
  { name: 'Archenschiff', cls: 'Klasse V', slots: 50, cost: { metal: 3500, parts: 1800, exotic: 60 }, days: 90, tech: 'i8' },
];

export const MODULES = {
  bridge: {
    name: 'Brücke & KI-Kern', cat: 'Führung', fixed: true, max: 3,
    cost: { parts: 120, crystal: 60, exotic: 8 }, days: 24, energy: -5, crew: 20,
    fx: { research: 1 },
    desc: 'Sitz von ARGOS, der Schiffs-KI. Koordiniert alle Abteilungen.',
  },
  drive: {
    name: 'Sprungantrieb', cat: 'Führung', fixed: true, max: 4,
    cost: { metal: 160, parts: 90, exotic: 6 }, days: 20, energy: -8, crew: 15,
    fx: { range: 0.15 },
    desc: 'Faltet den Raum für Sprünge zwischen Sternen. Jede Stufe erhöht die Reichweite.',
  },
  reactor: {
    name: 'Fusionsreaktor', cat: 'Versorgung', max: 5,
    cost: { metal: 80, parts: 30 }, days: 12, energy: 30, crew: 12,
    fx: { fuelBurn: 0.15 },
    desc: 'Liefert Energie und verbrennt dabei laufend etwas Deuterium.',
  },
  quarters: {
    name: 'Mannschaftsquartiere', cat: 'Versorgung', max: 4,
    cost: { metal: 60, parts: 10 }, days: 8, energy: -2, crew: 0,
    fx: { crewCap: 150, morale: 3 },
    desc: 'Kojen, Messe, Freizeitdecks. Platz für mehr Besatzung, bessere Moral.',
  },
  hydro: {
    name: 'Hydroponik', cat: 'Versorgung', max: 5,
    cost: { metal: 50, parts: 15 }, days: 8, energy: -4, crew: 10,
    fx: { supplies: 5 },
    desc: 'Algentanks und Gewächsdecks. Erzeugt Versorgungsgüter.',
  },
  medbay: {
    name: 'Medizinstation', cat: 'Versorgung', max: 4,
    cost: { metal: 60, parts: 30 }, days: 10, energy: -4, crew: 10,
    fx: { morale: 8, heal: 1 },
    desc: 'Lazarett und Trauma-Chirurgie. Hält die Besatzung einsatzfähig.',
  },
  storage: {
    name: 'Frachtraum', cat: 'Versorgung', max: 5,
    cost: { metal: 60 }, days: 6, energy: -1, crew: 2,
    fx: { cap: 1500 },
    desc: 'Erhöht die Lagerkapazität für jede Ressource.',
  },
  hangar: {
    name: 'Drohnenhangar', cat: 'Industrie', max: 5,
    cost: { metal: 70, parts: 25 }, days: 10, energy: -3, crew: 12,
    fx: { drones: 3 },
    desc: 'Startet Bergbaudrohnen, die Vorkommen im aktuellen System abbauen.',
  },
  refinery: {
    name: 'Raffinerie', cat: 'Industrie', max: 5, toggle: true,
    cost: { metal: 90, parts: 30 }, days: 12, energy: -8, crew: 14,
    fx: { refine: 6 },
    desc: 'Verarbeitet Erz zu Legierungen und Rohgas zu Deuterium (2 : 1).',
  },
  assembler: {
    name: 'Assembler', cat: 'Industrie', max: 5, toggle: true,
    cost: { metal: 100, parts: 20, crystal: 10 }, days: 14, energy: -8, crew: 12,
    fx: { assemble: 1.5, build: 0.15 },
    desc: 'Industrieller 3D-Drucker. Fertigt Bauteile aus Legierungen und Kristallen, beschleunigt Bauvorhaben.',
  },
  robotics: {
    name: 'Roboterlabor', cat: 'Industrie', max: 5, tech: 'i4',
    cost: { metal: 120, parts: 60, crystal: 30 }, days: 16, energy: -8, crew: 8,
    fx: { robots: 45, build: 0.1, jobs: 1 },
    desc: 'Baut Arbeitsroboter. Sie ersetzen fehlende Besatzung und erlauben parallele Bauvorhaben.',
  },
  lab: {
    name: 'Wissenschaftssektion', cat: 'Forschung', max: 5,
    cost: { metal: 80, parts: 40, crystal: 20 }, days: 14, energy: -6, crew: 14,
    fx: { research: 3 },
    desc: 'Labore und Rechenkerne. Erzeugt Forschungspunkte.',
  },
  sensors: {
    name: 'Sensorphalanx', cat: 'Forschung', max: 4,
    cost: { metal: 60, parts: 40, crystal: 20 }, days: 10, energy: -5, crew: 6,
    fx: { survey: 0.5 },
    desc: 'Beschleunigt die Erkundung von Systemen und die Untersuchung von Anomalien.',
  },
  xenolab: {
    name: 'Xeno-Archiv', cat: 'Forschung', max: 3, tech: 's4',
    cost: { metal: 100, parts: 60, exotic: 5 }, days: 16, energy: -6, crew: 10,
    fx: { research: 2, artifact: 0.5 },
    desc: 'Analysiert Artefakte und fremde Technik. Funde bringen deutlich mehr Erkenntnis.',
  },
  weapons: {
    name: 'Waffenbatterie', cat: 'Taktik', max: 5, tech: 'w1',
    cost: { metal: 100, parts: 50 }, days: 12, energy: -6, crew: 12,
    fx: { attack: 10 },
    desc: 'Massenbeschleuniger in gepanzerten Türmen.',
  },
  fighters: {
    name: 'Jägerhangar', cat: 'Taktik', max: 5, tech: 'w2',
    cost: { metal: 120, parts: 70 }, days: 14, energy: -4, crew: 20,
    fx: { attack: 14, defense: 3 },
    desc: 'Eine Staffel Abfangjäger. Das Kernstück eines Trägers.',
  },
  shields: {
    name: 'Schildgenerator', cat: 'Taktik', max: 5, tech: 'v2',
    cost: { metal: 90, parts: 50, crystal: 30 }, days: 12, energy: -8, crew: 6,
    fx: { defense: 12 },
    desc: 'Deflektorfeld gegen Beschuss und Trümmer.',
  },
};

export const CATEGORIES = ['Versorgung', 'Industrie', 'Forschung', 'Taktik'];

// Zustand des Wracks beim Spielstart: [Modul, Status]
export const START_SLOTS = [
  ['bridge', 'ok'], ['drive', 'damaged'], ['reactor', 'ok'], ['quarters', 'ok'],
  ['hydro', 'ok'], ['hangar', 'ok'], ['assembler', 'ok'], ['refinery', 'damaged'],
  ['lab', 'damaged'], ['medbay', 'damaged'],
];

export function costAt(def, level) {
  const out = {};
  const f = 1 + 0.75 * (level - 1);
  for (const [k, v] of Object.entries(def.cost || {})) out[k] = Math.round((v * f) / 5) * 5;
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
