// Missionsziele. Reihenfolge = roter Faden der Kampagne. Ein Ziel gilt als
// erreicht, sobald `test` einmal wahr wird.
// Texte: Sprachdateien, `obj.<id>` und (optional) `obj.<id>.hint`.

const slotOk = (state, key) => state.ship.slots.some((s) => s.m === key && s.st === 'ok');

export const OBJECTIVES = [
  { id: 'survey', test: (s) => Object.values(s.systems).some((x) => x.s > 0) },
  { id: 'mine', test: (s) => s.mining.length > 0 },
  { id: 'drive', test: (s) => slotOk(s, 'drive') },
  { id: 'refinery', test: (s) => slotOk(s, 'refinery') },
  { id: 'lab', test: (s) => slotOk(s, 'lab') && (s.tech.active || s.tech.done.length > 0) },
  { id: 'probe', test: (s) => s.stats.probes > 0 || s.probes.length > 0 },
  { id: 'jump', test: (s) => s.stats.jumps > 0 },
  { id: 'beacon1', test: (s) => s.quest.frags.length >= 1 },
  { id: 'expand', test: (s) => s.ship.tier >= 1 },
  { id: 'bay', test: (s) => s.ship.slots.some((x) => x.ty !== 'gen' && x.ty !== 'core') },
  { id: 'contact', test: (s) => s.civs.some((c) => c.met) },
  { id: 'pirates', test: (s) => s.stats.wins > 0 },
  { id: 'dock', test: (s) => s.docked.length > 0 },
  { id: 'beacons', test: (s) => s.quest.frags.length >= 5 },
  { id: 'gatekey', test: (s) => s.tech.done.includes('wormhole1') },
  { id: 'ashen', test: (s) => s.quest.ashen >= 3 },
  { id: 'home', test: (s) => !!s.quest.won },
];

export function checkObjectives(state, g, d) {
  for (const o of OBJECTIVES) {
    if (state.quest.done[o.id]) continue;
    if (o.test(state, g, d)) {
      state.quest.done[o.id] = Math.floor(state.day) || 1;
      const p = { text: `@obj.${o.id}` };
      state.log.unshift({ d: Math.floor(state.day), m: 'log.objective', p, k: 'quest' });
      (state._fx || (state._fx = [])).push({ type: 'log', m: 'log.objective', p, kind: 'quest' }, { type: 'dirty' });
    }
  }
}

export const currentObjective = (state) => OBJECTIVES.find((o) => !state.quest.done[o.id]) || null;
