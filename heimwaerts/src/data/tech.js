// Technologiebaum.
//
//   branch  Zweig (Zeile im Baum)      tier  Stufe 1–6 (Spalte, bestimmt die Kosten)
//   req     Voraussetzungen            mods  additive Boni, z. B. range: 0.25 = +25 %
//   flags   schaltet Fähigkeiten frei  frags benötigte Leitfeuer-Fragmente
//
// Welche Module oder Hüllenstufen eine Technologie freischaltet, steht bei
// den Modulen selbst (`tech` in data/modules.js).

export const TIER_COST = [0, 60, 150, 320, 600, 1000, 1600];

export const BRANCHES = [
  { id: 'drive', name: 'Antrieb', color: '#5fd4e6' },
  { id: 'weapons', name: 'Waffen', color: '#ef5d4f' },
  { id: 'defense', name: 'Verteidigung', color: '#7aa2ff' },
  { id: 'mining', name: 'Ressourcenabbau', color: '#b08968' },
  { id: 'industry', name: 'Industrie & Ausbau', color: '#f2a93b' },
  { id: 'science', name: 'Wissenschaft & Leben', color: '#8fd67c' },
];

export const TECH = {
  // Antrieb
  d1: { name: 'Spulen-Rekalibrierung', branch: 'drive', tier: 1, req: [], mods: { range: 0.25 }, desc: 'Sprungreichweite +25 %.' },
  d2: { name: 'Deuterium-Einspritzung', branch: 'drive', tier: 2, req: ['d1'], mods: { fuelCost: -0.25 }, desc: 'Sprünge verbrauchen 25 % weniger Deuterium.' },
  d3: { name: 'Krümmungsfeld Mk II', branch: 'drive', tier: 3, req: ['d2'], mods: { range: 0.4, speed: 0.5 }, desc: 'Reichweite +40 %, Reisegeschwindigkeit +50 %.' },
  d4: { name: 'Gravitationslotsung', branch: 'drive', tier: 4, req: ['d3'], mods: { range: 0.6 }, desc: 'Reichweite +60 %. Die Lücken zwischen den Spiralarmen werden passierbar.' },
  d5: { name: 'Transit-Resonanz', branch: 'drive', tier: 5, req: ['d4'], mods: { range: 1.0, speed: 0.5 }, desc: 'Reichweite +100 %, Reisegeschwindigkeit +50 %.' },
  d6: { name: 'Wurmloch-Stabilisierung', branch: 'drive', tier: 6, req: ['d5'], frags: 5, flags: ['gateKey'], desc: 'Hält ein Wurmloch lange genug offen, um ein Schiff dieser Größe hindurchzubringen. Benötigt alle fünf Leitfeuer-Fragmente.' },

  // Waffen
  w1: { name: 'Massenbeschleuniger', branch: 'weapons', tier: 1, req: [], desc: 'Schaltet die Waffenbatterie frei.' },
  w2: { name: 'Jägerstaffeln', branch: 'weapons', tier: 2, req: ['w1'], desc: 'Schaltet den Jägerhangar frei.' },
  w3: { name: 'Plasmalanzen', branch: 'weapons', tier: 3, req: ['w1'], mods: { attack: 0.4 }, desc: 'Angriffsstärke +40 %.' },
  w4: { name: 'Zielverbund-KI', branch: 'weapons', tier: 4, req: ['w2', 'w3'], mods: { attack: 0.3 }, desc: 'ARGOS koordiniert alle Geschütze. Angriffsstärke +30 %.' },
  w5: { name: 'Antimaterie-Torpedos', branch: 'weapons', tier: 5, req: ['w4'], mods: { attack: 0.6 }, desc: 'Angriffsstärke +60 %.' },

  // Verteidigung
  v1: { name: 'Ablativpanzerung', branch: 'defense', tier: 1, req: [], mods: { defense: 0.2, armor: 6 }, desc: 'Grundschutz der Hülle, Verteidigung +20 %.' },
  v2: { name: 'Deflektorschilde', branch: 'defense', tier: 2, req: ['v1'], desc: 'Schaltet den Schildgenerator frei.' },
  v3: { name: 'Nahbereichsabwehr', branch: 'defense', tier: 3, req: ['v1'], mods: { defense: 0.3 }, desc: 'Verteidigung +30 %.' },
  v4: { name: 'Regenerative Hülle', branch: 'defense', tier: 4, req: ['v3'], mods: { repair: 1.5 }, desc: 'Die Hülle repariert sich deutlich schneller selbst.' },
  v5: { name: 'Phasenschilde', branch: 'defense', tier: 5, req: ['v2', 'v4'], mods: { defense: 0.6 }, desc: 'Verteidigung +60 %.' },

  // Ressourcenabbau
  m1: { name: 'Schwarm-Protokolle', branch: 'mining', tier: 1, req: [], mods: { mining: 0.25 }, desc: 'Drohnen bauen 25 % schneller ab.' },
  m2: { name: 'Tiefenscan', branch: 'mining', tier: 2, req: ['m1'], flags: ['deepScan'], desc: 'Erkundungen finden auch verborgene Vorkommen.' },
  m3: { name: 'Gasriesen-Skimmer', branch: 'mining', tier: 3, req: ['m1'], mods: { gasMining: 0.6 }, desc: 'Rohgas-Abbau +60 %.' },
  m4: { name: 'Resonanzbohrer', branch: 'mining', tier: 4, req: ['m2'], mods: { crystalMining: 0.6, mining: 0.15 }, desc: 'Kristall-Abbau +60 %, sonstiger Abbau +15 %.' },
  m5: { name: 'Exotenfallen', branch: 'mining', tier: 5, req: ['m4'], flags: ['exoticMining'], desc: 'Drohnen können Exotenmaterie fördern.' },

  // Industrie & Ausbau
  i1: { name: 'Raffinerie-Katalyse', branch: 'industry', tier: 1, req: [], mods: { refine: 0.3 }, desc: 'Raffinerien arbeiten 30 % schneller.' },
  i2: { name: 'Präzisionsdruck', branch: 'industry', tier: 1, req: [], mods: { assemble: 0.3 }, desc: 'Assembler fertigen 30 % schneller.' },
  i3: { name: 'Strukturerweiterung I', branch: 'industry', tier: 2, req: ['i2'], desc: 'Erlaubt den Ausbau zum Geschwaderträger (20 Modulplätze).' },
  i4: { name: 'Robotik', branch: 'industry', tier: 2, req: ['i2'], desc: 'Schaltet das Roboterlabor frei.' },
  i5: { name: 'Strukturerweiterung II', branch: 'industry', tier: 3, req: ['i3'], desc: 'Erlaubt den Ausbau zum Flottenträger (28 Modulplätze).' },
  i6: { name: 'Nanofertigung', branch: 'industry', tier: 4, req: ['i4'], mods: { build: 0.5 }, desc: 'Bauvorhaben 50 % schneller.' },
  i7: { name: 'Strukturerweiterung III', branch: 'industry', tier: 4, req: ['i5'], desc: 'Erlaubt den Ausbau zum Schlachtträger (38 Modulplätze).' },
  i8: { name: 'Strukturerweiterung IV', branch: 'industry', tier: 5, req: ['i7', 'i6'], desc: 'Erlaubt den Ausbau zum Archenschiff (50 Modulplätze).' },

  // Wissenschaft & Leben
  s1: { name: 'Laborvernetzung', branch: 'science', tier: 1, req: [], mods: { research: 0.2 }, desc: 'Forschung +20 %.' },
  s2: { name: 'Feldmedizin', branch: 'science', tier: 1, req: [], mods: { moraleTarget: 8 }, desc: 'Bessere Versorgung Verwundeter. Moral +8.' },
  s3: { name: 'Xenolinguistik', branch: 'science', tier: 2, req: ['s1'], flags: ['xenoLing'], mods: { diplomacy: 10 }, desc: 'ARGOS lernt fremde Sprachen. Erstkontakte verlaufen besser.' },
  s4: { name: 'Xeno-Archäologie', branch: 'science', tier: 3, req: ['s3'], mods: { artifact: 0.25 }, desc: 'Schaltet das Xeno-Archiv frei. Artefakte bringen 25 % mehr.' },
  s5: { name: 'KI-Kern-Erweiterung', branch: 'science', tier: 4, req: ['s4'], mods: { research: 0.35 }, desc: 'ARGOS erhält zusätzliche Rechenkerne. Forschung +35 %.' },
  s6: { name: 'Erbauer-Kartografie', branch: 'science', tier: 5, req: ['s4'], flags: ['beaconMap'], desc: 'Entschlüsselt die Sternkarten der Erbauer. Alle Leitfeuer erscheinen auf der Karte.' },
};

export const techCost = (id) => TIER_COST[TECH[id].tier];
