// Außerirdische Zivilisationen. Die Heimatsysteme werden beim Erzeugen der
// Galaxie verteilt (sim/galaxy.js); hier stehen nur Charakter und Handel.
// Texte: Sprachdateien, `civ.<id>`, `.kind`, `.desc`, `.hello`, `.guest`;
// Stufen des Verhältnisses: `rel.<id>`.
//
//   temper  wie sie auf die drei Erstkontakt-Haltungen reagieren
//           [Grußbotschaft, Funkstille, Waffen scharf]
//   trade   Tauschangebote, sobald das Verhältnis nicht feindselig ist
//   likes   Ressource, über die sie sich als Geschenk besonders freuen
//   guest   Kontingent, das bei gutem Verhältnis an Bord kommen kann
//           (size = Köpfe, belegt Quartiere, zählt als Arbeitskraft)

export const CIVS = [
  {
    id: 'vael', color: '#f2c14e',
    temper: [25, 5, -20],
    likes: 'crystal',
    guest: { size: 40, mods: { cap: 0.15, diplomacy: 8 } },
    trade: [
      { give: { metal: 40 }, get: { fuel: 60 } },
      { give: { metal: 30 }, get: { supplies: 80 } },
      { give: { crystal: 30 }, get: { parts: 30 } },
      { give: { exotic: 5 }, get: { parts: 120 } },
    ],
  },
  {
    id: 'orrim', color: '#c98f5a',
    temper: [15, 10, -15],
    likes: 'supplies',
    guest: { size: 60, mods: { mining: 0.25 } },
    trade: [
      { give: { supplies: 60 }, get: { ore: 200 } },
      { give: { parts: 20 }, get: { crystal: 60 } },
      { give: { fuel: 40 }, get: { metal: 60 } },
    ],
  },
  {
    id: 'thessari', color: '#ef5d4f',
    temper: [-5, -10, 15],
    likes: 'metal',
    guest: { size: 70, mods: { attack: 0.25, defense: 0.1 } },
    trade: [
      { give: { metal: 80 }, get: { parts: 50 } },
      { give: { exotic: 4 }, get: { fuel: 150 } },
    ],
  },
  {
    id: 'ix', color: '#7aa2ff',
    temper: [10, 15, -30],
    likes: 'crystal',
    guest: { size: 30, mods: { research: 0.15, build: 0.1 } },
    trade: [
      { give: { crystal: 50 }, get: { parts: 70 } },
      { give: { ore: 150 }, get: { metal: 100 } },
    ],
  },
  {
    id: 'nuun', color: '#8fd67c',
    temper: [20, 0, -25],
    likes: 'fuel',
    guest: { size: 40, mods: { research: 0.2, artifact: 0.2 } },
    trade: [
      { give: { crystal: 40 }, get: { fuel: 120 } },
      { give: { exotic: 3 }, get: { supplies: 200 } },
    ],
  },
  {
    id: 'kharr', color: '#c06bd6',
    temper: [-15, 5, -10],
    likes: 'supplies',
    guest: { size: 80, mods: { repair: 1.0, production: 0.04 } },
    trade: [{ give: { supplies: 120 }, get: { exotic: 4 } }],
  },
  {
    id: 'silent', color: '#9aa7b8',
    temper: [0, 15, -40],
    likes: 'parts',
    guest: null,
    trade: [],
  },
  {
    id: 'ael', color: '#5fd4e6',
    temper: [20, 5, -30],
    likes: 'parts',
    guest: { size: 30, mods: { range: 0.2, survey: 0.3 } },
    trade: [
      { give: { exotic: 6 }, get: { crystal: 200 } },
      { give: { parts: 60 }, get: { exotic: 6 } },
    ],
  },
];

// Stufen des Verhältnisses (rel von -100 bis 100)
export const REL_TIERS = [
  { min: 60, id: 'ally', color: '#8fd67c' },
  { min: 30, id: 'friend', color: '#5fd4e6' },
  { min: -5, id: 'neutral', color: '#b9c4d2' },
  { min: -30, id: 'tense', color: '#f2a93b' },
  { min: -101, id: 'hostile', color: '#ef5d4f' },
];

export const relTier = (rel) => REL_TIERS.find((t) => rel >= t.min);

export const GIFT_SIZE = 50;       // Einheiten pro Geschenk
export const GIFT_COOLDOWN = 20;   // Tage zwischen zwei Geschenken an dasselbe Volk
export const GUEST_MIN_REL = 30;   // ab hier kommt ein Kontingent an Bord
