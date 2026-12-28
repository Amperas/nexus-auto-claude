// Mittelgroße Schiffe, die am Träger andocken können: Geleitschiffe aus der
// eigenen Werft, zivile Schiffe und Verbündete. Jedes belegt einen Dockplatz.
// Texte: Sprachdateien, `shipcls.<id>` und `shipcls.<id>.desc`.
//
//   attack/defense  Beitrag im Gefecht (mal Geleit-Bonus)
//   mods            dauerhafte Boni, solange das Schiff angedockt ist
//   crew            Besatzung, die das Schiff bindet (0 = eigene Leute)
//   cost/days/tech  nur für Schiffe aus der eigenen Werft
//   yard            nötige Stufe der Werft

export const SHIPS = {
  corvette: { kind: 'mil', attack: 14, defense: 6, crew: 20, cost: { metal: 500, parts: 300 }, days: 30, tech: 'shipyard1', yard: 1, color: '#ef5d4f' },
  frigate: { kind: 'mil', attack: 32, defense: 14, crew: 45, cost: { metal: 1100, parts: 700, crystal: 150 }, days: 50, tech: 'shipyard2', yard: 2, color: '#ef5d4f' },
  destroyer: { kind: 'mil', attack: 70, defense: 32, crew: 80, cost: { metal: 2600, parts: 1600, crystal: 400, exotic: 30 }, days: 80, tech: 'shipyard3', yard: 4, color: '#ef5d4f' },
  scout: { kind: 'aux', attack: 2, defense: 2, crew: 8, mods: { survey: 0.25, probeRange: 0.2 }, cost: { metal: 350, parts: 260, crystal: 60 }, days: 24, tech: 'shipyard1', yard: 1, color: '#9fb4ff' },
  freighter: { kind: 'aux', attack: 0, defense: 3, crew: 12, mods: { cap: 0.2, mining: 0.05 }, cost: { metal: 600, parts: 250 }, days: 30, tech: 'shipyard1', yard: 1, color: '#b08968' },
  tender: { kind: 'aux', attack: 0, defense: 4, crew: 25, mods: { repair: 1, heal: 0.5 }, cost: { metal: 900, parts: 600, crystal: 120 }, days: 40, tech: 'shipyard2', yard: 2, color: '#8fd67c' },
  yacht: { kind: 'civ', attack: 0, defense: 1, crew: 0, mods: { diplomacy: 6, moraleTarget: 3, trade: 0.1 }, color: '#e0c27a' },
  survivor: { kind: 'mil', attack: 22, defense: 10, crew: 0, color: '#c9d3e0' },
  ally: { kind: 'mil', attack: 40, defense: 22, crew: 0, color: '#5fd4e6' },
};

export const SHIP_NAMES = [
  'Aurora', 'Brigant', 'Cassin', 'Dorn', 'Eisvogel', 'Falke', 'Greif', 'Halcyon', 'Iltis', 'Juno', 'Kestrel', 'Luchs',
  'Morgenrot', 'Nordlicht', 'Orkan', 'Pallas', 'Quell', 'Rabe', 'Sperber', 'Tarn', 'Ulme', 'Vesper', 'Wiesel', 'Zenit',
];
