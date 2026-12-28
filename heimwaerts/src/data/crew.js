// Posten, Werdegänge, Eigenschaften und Namen der Charaktere.
// Texte: Sprachdateien (`post.<id>`, `post.<id>.dept`, `rank.<n>`, `bg.<id>`,
// `bg.<id>.desc`, `trait.<id>`). Die Wirkung wird aus `mods` beschrieben.
//
// Bis zu MAX_CHARS Charaktere können an Bord geführt werden. Wer einen
// Posten hat, wirkt mit seinem Posten-Bonus; Werdegang, Eigenschaften und
// Ausrüstung wirken ebenfalls nur auf einem Posten.

export const MAX_CHARS = 100;
export const MAX_SKILL = 10;

//   mod/per  Bonus je Erfahrungsstufe; `also` bekommt denselben Wert
export const POSTS = [
  { id: 'co', color: '#f2a93b', mod: 'production', per: 0.01 },
  { id: 'xo', color: '#e0c27a', mod: 'crewNeed', per: -0.02 },
  { id: 'eng', color: '#e07b39', mod: 'build', per: 0.04 },
  { id: 'sci', color: '#5fd4e6', mod: 'research', per: 0.04 },
  { id: 'tac', color: '#ef5d4f', mod: 'attack', per: 0.04, also: 'defense' },
  { id: 'med', color: '#8fd67c', mod: 'moraleTarget', per: 2 },
  { id: 'cag', color: '#6fe0c8', mod: 'fighter', per: 0.05 },
  { id: 'ops', color: '#b08968', mod: 'mining', per: 0.04 },
  { id: 'env', color: '#e0c27a', mod: 'diplomacy', per: 2 },
  { id: 'cyb', color: '#c06bd6', mod: 'robots', per: 0.05, also: 'repair' },
];

export const RANKS = 6; // rank.0 … rank.5

export const BACKGROUNDS = [
  { id: 'academy', mods: { production: 0.02 } },
  { id: 'militia', mods: { defense: 0.08 } },
  { id: 'prospector', mods: { mining: 0.08 } },
  { id: 'science', mods: { research: 0.06 } },
  { id: 'medical', mods: { moraleTarget: 4 } },
  { id: 'yard', mods: { build: 0.08 } },
  { id: 'intel', mods: { survey: 0.15 } },
  { id: 'pilot', mods: { fighter: 0.1 } },
  { id: 'trader', mods: { trade: 0.1 } },
  { id: 'cybertech', mods: { robots: 0.1 } },
];

export const TRAITS = [
  { id: 'discipline', mods: { crewNeed: -0.05 } },
  { id: 'improviser', mods: { build: 0.08 } },
  { id: 'curious', mods: { research: 0.06 } },
  { id: 'cautious', mods: { defense: 0.1 } },
  { id: 'daring', mods: { attack: 0.1 } },
  { id: 'nose', mods: { mining: 0.08 } },
  { id: 'diplomat', mods: { diplomacy: 10 } },
  { id: 'frugal', mods: { fuelCost: -0.06 } },
  { id: 'beloved', mods: { moraleTarget: 5 } },
  { id: 'augmented', mods: { survey: 0.15 } },
  { id: 'xenophile', mods: { artifact: 0.15 } },
  { id: 'logistician', mods: { cap: 0.1 } },
  { id: 'ace', mods: { fighter: 0.1 } },
  { id: 'tinkerer', mods: { robots: 0.1 } },
  { id: 'mentor', mods: { xp: 0.15 } },
  { id: 'evasive', mods: { evade: 0.08 } },
  { id: 'scavenger', mods: { salvage: 0.15 } },
  { id: 'pathfinder', mods: { probeRange: 0.15 } },
];

export const FIRST_NAMES = [
  'Mara', 'Jonas', 'Aylin', 'Tomasz', 'Ines', 'Kofi', 'Lena', 'Rafael', 'Yuki', 'Henrik', 'Samira', 'David',
  'Nadja', 'Emeka', 'Katrin', 'Luis', 'Priya', 'Mikael', 'Hanna', 'Omar', 'Elif', 'Viktor', 'Chiara', 'Tariq',
  'Freya', 'Andrej', 'Malia', 'Jannik', 'Sun-Hee', 'Matteo', 'Ada', 'Bashir', 'Carla', 'Dmitri', 'Esra', 'Finn',
  'Greta', 'Hiro', 'Imani', 'Jurek', 'Kalinda', 'Leon', 'Mirela', 'Nuno', 'Oksana', 'Pavel', 'Rania', 'Sven',
  'Talia', 'Ugo', 'Vera', 'Wanjiru', 'Xavier', 'Yara', 'Zoran', 'Anouk', 'Bela', 'Ciro', 'Dalia', 'Eero',
];

export const LAST_NAMES = [
  'Brandt', 'Okafor', 'Lindqvist', 'Yamada', 'Kowalski', 'Demir', 'Santos', 'Reuter', 'Novak', 'Achterberg',
  'Mbeki', 'Hartmann', 'Iyer', 'Castellano', 'Vogel', 'Petrenko', 'Nakamura', 'Falk', 'Rahimi', 'Sørensen',
  'Weiss', 'Adeyemi', 'Kessler', 'Marchetti', 'Thalberg', 'Dvořák', 'Engel', 'Moreau', 'Park', 'Sturm',
  'Albrecht', 'Banerjee', 'Calloway', 'Dragan', 'Eklund', 'Farouk', 'Gallo', 'Haddad', 'Ilves', 'Jansen',
  'Kimura', 'Lorenz', 'Mwangi', 'Navarro', 'Olsen', 'Popescu', 'Quint', 'Rosales', 'Sato', 'Tanaka',
  'Ulrich', 'Varga', 'Winter', 'Xu', 'Yilmaz', 'Zeller', 'Abara', 'Bergström', 'Costa', 'Diallo',
];

// Wertebereiche der Porträt-Parameter (siehe ui/portrait.js)
export const PORTRAIT_RANGES = { skin: 8, face: 3, hair: 9, hairColor: 8, eyes: 6, brows: 3, mouth: 3, beard: 5, extra: 5, age: 3 };

// Dienstgrade der ersten Spielstand-Version (als Text gespeichert)
export const RANKS_V1 = ['Leutnant', 'Oberleutnant', 'Kapitänleutnant', 'Korvettenkapitän', 'Fregattenkapitän', 'Kapitän'];
