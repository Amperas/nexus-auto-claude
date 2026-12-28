// Missionsziele. Reihenfolge = roter Faden der Kampagne. Ein Ziel gilt als
// erreicht, sobald `test` einmal wahr wird.

const slotOk = (state, key) => state.ship.slots.some((s) => s.m === key && s.st === 'ok');

export const OBJECTIVES = [
  { id: 'survey', text: 'Das Heimatsystem erkunden', hint: 'ARGOS scannt bereits. Lass die Zeit laufen (Leertaste).', test: (s) => Object.values(s.systems).some((x) => x.s > 0) },
  { id: 'mine', text: 'Bergbaudrohnen auf ein Vorkommen ansetzen', hint: 'Ansicht „System": Drohnen einem Planeten zuweisen.', test: (s) => s.mining.length > 0 },
  { id: 'drive', text: 'Den Sprungantrieb reparieren', hint: 'Ansicht „Schiff": beschädigtes Modul auswählen und reparieren.', test: (s) => slotOk(s, 'drive') },
  { id: 'refinery', text: 'Die Raffinerie wieder in Betrieb nehmen', hint: 'Ohne Raffinerie gibt es weder Legierungen noch Deuterium.', test: (s) => slotOk(s, 'refinery') },
  { id: 'lab', text: 'Die Wissenschaftssektion reparieren und ein Forschungsprojekt starten', hint: 'Ansicht „Forschung".', test: (s) => slotOk(s, 'lab') && (s.tech.active || s.tech.done.length > 0) },
  { id: 'jump', text: 'Den ersten Sprung in ein fremdes System wagen', hint: 'Ansicht „Galaxie": Stern in Reichweite wählen.', test: (s) => s.stats.jumps > 0 },
  { id: 'beacon1', text: 'Dem schwachen Signal folgen: das erste Leitfeuer finden', hint: 'Auf der Galaxiekarte markiert.', test: (s) => s.quest.frags.length >= 1 },
  { id: 'expand', text: 'Die Schiffshülle erweitern', hint: 'Erforsche „Strukturerweiterung I".', test: (s) => s.ship.tier >= 1 },
  { id: 'contact', text: 'Kontakt zu einer fremden Zivilisation aufnehmen', hint: '', test: (s) => s.civs.some((c) => c.met) },
  { id: 'beacons', text: 'Alle fünf Leitfeuer-Fragmente bergen', hint: 'Jedes Leitfeuer weist den Weg zum nächsten.', test: (s) => s.quest.frags.length >= 5 },
  { id: 'gatekey', text: '„Wurmloch-Stabilisierung" erforschen', hint: '', test: (s) => s.tech.done.includes('d6') },
  { id: 'home', text: 'Das Tor im Zentrum der Galaxie erreichen und heimkehren', hint: '', test: (s) => !!s.quest.won },
];

export function checkObjectives(state, g, d) {
  for (const o of OBJECTIVES) {
    if (state.quest.done[o.id]) continue;
    if (o.test(state, g, d)) {
      state.quest.done[o.id] = Math.floor(state.day) || 1;
      state.log.unshift({ d: Math.floor(state.day), t: `Missionsziel erreicht: ${o.text}.`, k: 'quest' });
      (state._fx || (state._fx = [])).push({ type: 'log', text: `Missionsziel erreicht: ${o.text}.`, kind: 'quest' }, { type: 'dirty' });
    }
  }
}

export const currentObjective = (state) => OBJECTIVES.find((o) => !state.quest.done[o.id]) || null;
