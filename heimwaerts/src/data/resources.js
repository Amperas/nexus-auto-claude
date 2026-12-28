// Ressourcen. Reihenfolge = Anzeige in der Kopfleiste.
// Namen und Beschreibungen: Sprachdateien, Schlüssel `res.<id>` und `res.<id>.desc`.

export const RES_ORDER = ['metal', 'parts', 'fuel', 'supplies', 'ore', 'gas', 'crystal', 'exotic'];

export const RES = {
  metal: { color: '#b9c4d2' },
  parts: { color: '#f2a93b' },
  fuel: { color: '#5fd4e6' },
  supplies: { color: '#8fd67c' },
  ore: { color: '#b08968' },
  gas: { color: '#9fb4ff' },
  crystal: { color: '#d58cff' },
  exotic: { color: '#ff6fa8' },
};

export const START_RES = { metal: 190, parts: 70, fuel: 120, supplies: 320, ore: 40, gas: 0, crystal: 25, exotic: 0 };

export const BASE_CAP = 1000;
export const DRONE_RATE = 2; // Einheiten pro Drohne und Tag
export const CREW_UPKEEP = 0.01; // Versorgung pro Kopf und Tag
export const FUEL_TRICKLE = 0.3; // Bussard-Kollektor: verhindert, dass man strandet
export const FUEL_PER_LY = 0.06;
export const SHIP_SPEED = 60; // Lichtjahre pro Tag

// Sonden
export const PROBE_RANGE = 520; // Lichtjahre ab dem Trägerschiff
export const PROBE_SPEED = 140; // Lichtjahre pro Tag
export const PROBE_COST = { parts: 8, fuel: 6 };
