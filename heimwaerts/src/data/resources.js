// Ressourcen. Reihenfolge = Anzeige in der Kopfleiste.

export const RES_ORDER = ['metal', 'parts', 'fuel', 'supplies', 'ore', 'gas', 'crystal', 'exotic'];

export const RES = {
  metal: { name: 'Legierungen', color: '#b9c4d2', desc: 'Raffiniertes Erz. Baustoff für Hülle und Module.' },
  parts: { name: 'Bauteile', color: '#f2a93b', desc: 'Im Assembler gedruckte Komponenten.' },
  fuel: { name: 'Deuterium', color: '#5fd4e6', desc: 'Treibstoff für Reaktoren und Sprungantrieb.' },
  supplies: { name: 'Versorgung', color: '#8fd67c', desc: 'Nahrung, Wasser, Medikamente für die Besatzung.' },
  ore: { name: 'Erz', color: '#b08968', desc: 'Rohstoff. Die Raffinerie macht daraus Legierungen.' },
  gas: { name: 'Rohgas', color: '#9fb4ff', desc: 'Rohstoff. Die Raffinerie gewinnt daraus Deuterium.' },
  crystal: { name: 'Kristalle', color: '#d58cff', desc: 'Für Elektronik, Sensoren und Bauteile.' },
  exotic: { name: 'Exotenmaterie', color: '#ff6fa8', desc: 'Selten. Für fortgeschrittene Technik.' },
};

export const START_RES = { metal: 190, parts: 70, fuel: 120, supplies: 320, ore: 40, gas: 0, crystal: 25, exotic: 0 };

export const BASE_CAP = 1000;
export const DRONE_RATE = 2; // Einheiten pro Drohne und Tag
export const CREW_UPKEEP = 0.01; // Versorgung pro Kopf und Tag
export const FUEL_TRICKLE = 0.3; // Bussard-Kollektor: verhindert, dass man strandet
export const FUEL_PER_LY = 0.06;
export const SHIP_SPEED = 60; // Lichtjahre pro Tag
