// Offiziersposten, Werdegänge und Eigenschaften.

export const POSTS = [
  { id: 'co', name: 'Kommandant', dept: 'Führung', color: '#f2a93b', mod: 'production', per: 0.01, bonus: 'Produktion aller Abteilungen +1 % je Stufe' },
  { id: 'xo', name: 'Erster Offizier', dept: 'Führung', color: '#e0c27a', mod: 'crewNeed', per: -0.03, bonus: 'Besatzungsbedarf −3 % je Stufe' },
  { id: 'eng', name: 'Chefingenieur', dept: 'Technik', color: '#e07b39', mod: 'build', per: 0.05, bonus: 'Bauvorhaben +5 % je Stufe' },
  { id: 'sci', name: 'Wissenschaftsoffizier', dept: 'Forschung', color: '#5fd4e6', mod: 'research', per: 0.05, bonus: 'Forschung +5 % je Stufe' },
  { id: 'tac', name: 'Taktischer Offizier', dept: 'Taktik', color: '#ef5d4f', mod: 'attack', per: 0.06, also: 'defense', bonus: 'Angriff und Verteidigung +6 % je Stufe' },
  { id: 'med', name: 'Schiffsarzt', dept: 'Medizin', color: '#8fd67c', mod: 'moraleTarget', per: 3, bonus: 'Moral +3 je Stufe' },
];

export const RANKS = ['Leutnant', 'Oberleutnant', 'Kapitänleutnant', 'Korvettenkapitän', 'Fregattenkapitän', 'Kapitän'];

export const BACKGROUNDS = [
  { id: 'academy', name: 'Flottenakademie', mods: { production: 0.02 }, text: 'Jahrgangsbeste, Stabslaufbahn, kennt jede Dienstvorschrift.' },
  { id: 'militia', name: 'Kolonialmiliz', mods: { defense: 0.08 }, text: 'Hat Außenposten mit zu wenig Leuten und zu wenig Munition gehalten.' },
  { id: 'prospector', name: 'Tiefraum-Prospektion', mods: { mining: 0.08 }, text: 'Jahre auf Erzfrachtern am Rand des besiedelten Raums.' },
  { id: 'science', name: 'Forschungskorps', mods: { research: 0.06 }, text: 'Kam für ein Experiment an Bord und ist geblieben.' },
  { id: 'medical', name: 'Sanitätsdienst', mods: { moraleTarget: 4 }, text: 'Feldlazarette, Seuchenschiffe, Evakuierungen.' },
  { id: 'yard', name: 'Werftdienst', mods: { build: 0.08 }, text: 'Hat Schiffe wie dieses gebaut und weiß, wo sie nachgeben.' },
  { id: 'intel', name: 'Nachrichtendienst', mods: { survey: 0.15 }, text: 'Redet wenig über frühere Verwendungen.' },
];

export const TRAITS = [
  { id: 'discipline', name: 'Eiserne Disziplin', mods: { crewNeed: -0.05 }, text: 'Besatzungsbedarf −5 %' },
  { id: 'improviser', name: 'Improvisationstalent', mods: { build: 0.08 }, text: 'Bauvorhaben +8 %' },
  { id: 'curious', name: 'Neugierig', mods: { research: 0.06 }, text: 'Forschung +6 %' },
  { id: 'cautious', name: 'Vorsichtig', mods: { defense: 0.1 }, text: 'Verteidigung +10 %' },
  { id: 'daring', name: 'Draufgänger', mods: { attack: 0.1 }, text: 'Angriff +10 %' },
  { id: 'nose', name: 'Prospektorennase', mods: { mining: 0.08 }, text: 'Abbau +8 %' },
  { id: 'diplomat', name: 'Diplomatisch', mods: { diplomacy: 10 }, text: 'Erstkontakte verlaufen besser' },
  { id: 'frugal', name: 'Sparsam', mods: { fuelCost: -0.06 }, text: 'Sprungkosten −6 %' },
  { id: 'beloved', name: 'Beliebt', mods: { moraleTarget: 5 }, text: 'Moral +5' },
  { id: 'augmented', name: 'Kybernetisch erweitert', mods: { survey: 0.15 }, text: 'Erkundung +15 %' },
  { id: 'xenophile', name: 'Xenophil', mods: { artifact: 0.15 }, text: 'Artefakte bringen 15 % mehr' },
  { id: 'logistician', name: 'Logistiker', mods: { cap: 0.1 }, text: 'Lagerkapazität +10 %' },
];

export const FIRST_NAMES = [
  'Mara', 'Jonas', 'Aylin', 'Tomasz', 'Ines', 'Kofi', 'Lena', 'Rafael', 'Yuki', 'Henrik', 'Samira', 'David',
  'Nadja', 'Emeka', 'Katrin', 'Luis', 'Priya', 'Mikael', 'Hanna', 'Omar', 'Elif', 'Viktor', 'Chiara', 'Tariq',
  'Freya', 'Andrej', 'Malia', 'Jannik', 'Sun-Hee', 'Matteo',
];

export const LAST_NAMES = [
  'Brandt', 'Okafor', 'Lindqvist', 'Yamada', 'Kowalski', 'Demir', 'Santos', 'Reuter', 'Novak', 'Achterberg',
  'Mbeki', 'Hartmann', 'Iyer', 'Castellano', 'Vogel', 'Petrenko', 'Nakamura', 'Falk', 'Rahimi', 'Sørensen',
  'Weiss', 'Adeyemi', 'Kessler', 'Marchetti', 'Thalberg', 'Dvořák', 'Engel', 'Moreau', 'Park', 'Sturm',
];

// Wertebereiche der Porträt-Parameter (siehe ui/portrait.js)
export const PORTRAIT_RANGES = { skin: 8, face: 3, hair: 9, hairColor: 8, eyes: 6, brows: 3, mouth: 3, beard: 5, extra: 5, age: 3 };
