// Ereignisse. Jedes Ereignis hält die Zeit an, bis der Spieler entscheidet.
//
// Ein neues Ereignis: Eintrag in EVENTS mit `title`, `text`, `art` (Schlüssel
// für ein Bild aus assets/art, siehe art/STYLEGUIDE.md) und `choices`.
// `run` verändert den Spielstand und liefert das Ergebnis.
//
// Alle Texte sind übersetzbare Einträge [schluessel, werte] (core/i18n.js);
// die Texte selbst stehen in den Sprachdateien unter `ev.<ereignis>.*`.

import { CIVS } from '../data/civs.js';
import { FIND_POOL } from '../data/items.js';
import { derive } from './derive.js';
import { genSystem, starName, GALAXY_RADIUS, dist } from './galaxy.js';
import { rnd, gain, addResearch, fight, log, fx, addItem, dockShip, pirateStrength } from './sim.js';
import { addChar, shiftRel } from './actions.js';

// Stärke der Aschenflotte am Tor. Das Endspiel verlangt eine ausgebaute Flotte:
// Geschütze, Staffeln und Geleitschiffe zusammen, nicht nur Forschung.
export const ASHEN_VANGUARD = 2400;
export const ASHEN_FLAGSHIP = 4800;

const between = (state, a, b) => Math.round(a + rnd(state) * (b - a));
const T = (key, p) => [key, p];

/** Lädt Beute ein und liefert sie als übersetzbaren Wert. */
function loot(state, bag, mul = 1) {
  const got = {};
  for (const [k, v] of Object.entries(bag)) {
    const n = Math.round(gain(state, k, v * mul));
    if (n > 0) got[k] = n;
  }
  return Object.keys(got).length ? { $cost: got } : '@misc.storesFull';
}

function closeAnomaly(state, ev) {
  const ss = state.systems[ev.star];
  if (ss && !ss.a.includes(ev.a)) ss.a.push(ev.a);
}

/** Gelegentlicher Fund: ein Ausrüstungsstück für das Magazin. */
function maybeItem(state, chance) {
  if (rnd(state) >= chance) return '';
  const id = FIND_POOL[Math.floor(rnd(state) * FIND_POOL.length)];
  addItem(state, id);
  return T('ev.foundItem', { name: `@item.${id}` });
}

function nextBeaconHint(state, g) {
  const next = [0, 1, 2, 3, 4].find((i) => !state.quest.frags.includes(i));
  if (next === undefined) return T('ev.beacon.all');
  if (!state.quest.known.includes(next)) state.quest.known.push(next);
  return T('ev.beacon.next', { name: starName(g, g.beacons[next]) });
}

const lossText = (res) => (res.shipLost ? T('ev.shipLost', { name: res.shipLost }) : '');

/** Plünderung: ein Anteil der Lager geht verloren. Liefert die Verluste als Wert. */
function plunder(state, share) {
  const got = {};
  for (const k of ['metal', 'parts', 'fuel', 'supplies', 'crystal']) {
    const n = Math.floor(state.res[k] * share);
    if (n > 0) { state.res[k] -= n; got[k] = n; }
  }
  return Object.keys(got).length ? { $cost: got } : '@misc.nothing';
}

export const EVENTS = {
  intro: (state) => ({
    title: T('ev.intro.title'),
    art: 'event.intro',
    text: T('ev.intro.text', { ship: state.ship.name, crew: Math.round(state.crew.count) }),
    choices: [{ label: T('ev.intro.go'), run: () => null }],
  }),

  artifact: (state, g, ev) => ({
    title: T('ev.artifact.title'),
    art: 'event.artifact',
    text: T('ev.artifact.text'),
    choices: [
      {
        label: T('ev.artifact.a'), hint: T('ev.artifact.aHint'),
        run: () => {
          const d = derive(state);
          const pts = Math.round(between(state, 80, 180) * d.artifactMul);
          addResearch(state, pts);
          const got = loot(state, { exotic: between(state, 2, 6) });
          closeAnomaly(state, ev);
          return T('ev.artifact.aRes', { pts, got, item: maybeItem(state, 0.35) });
        },
      },
      {
        label: T('ev.artifact.b'), hint: T('ev.artifact.bHint'),
        run: () => {
          const got = loot(state, { parts: between(state, 30, 60), crystal: between(state, 20, 45) });
          closeAnomaly(state, ev);
          return T('ev.artifact.bRes', { got });
        },
      },
    ],
  }),

  derelict: (state, g, ev) => ({
    title: T('ev.derelict.title'),
    art: 'event.derelict',
    text: T('ev.derelict.text'),
    choices: [
      {
        label: T('ev.derelict.a'), hint: T('ev.derelict.aHint'),
        run: () => {
          const got = loot(state, { metal: between(state, 60, 160), parts: between(state, 20, 60) }, derive(state).salvageMul);
          closeAnomaly(state, ev);
          return T('ev.derelict.aRes', { got, item: maybeItem(state, 0.2) });
        },
      },
      {
        label: T('ev.derelict.b'), hint: T('ev.derelict.bHint'),
        run: () => {
          closeAnomaly(state, ev);
          const roll = rnd(state);
          if (roll < 0.2) {
            const dmg = between(state, 4, 9);
            state.ship.hull = Math.max(5, state.ship.hull - dmg);
            return T('ev.derelict.bBoom', { ship: state.ship.name, dmg });
          }
          if (roll < 0.6) {
            const d = derive(state);
            const n = Math.min(between(state, 5, 18), Math.max(0, d.berths - d.aboard));
            if (n <= 0) return T('ev.derelict.bFull', { ship: state.ship.name });
            state.crew.count += n;
            return T('ev.derelict.bCrew', { n });
          }
          const pts = between(state, 60, 140);
          addResearch(state, pts);
          return T('ev.derelict.bData', { pts });
        },
      },
    ],
  }),

  ruins: (state, g, ev) => ({
    title: T('ev.ruins.title'),
    art: 'event.ruins',
    text: T('ev.ruins.text'),
    choices: [
      {
        label: T('ev.ruins.a'), hint: T('ev.ruins.aHint'),
        run: () => {
          const pts = Math.round(between(state, 100, 220) * derive(state).artifactMul);
          addResearch(state, pts);
          closeAnomaly(state, ev);
          return T('ev.ruins.aRes', { pts, item: maybeItem(state, 0.3) });
        },
      },
      {
        label: T('ev.ruins.b'), hint: T('ev.ruins.bHint'),
        run: () => {
          const got = loot(state, { crystal: between(state, 80, 180) });
          closeAnomaly(state, ev);
          return T('ev.ruins.bRes', { got });
        },
      },
    ],
  }),

  signal: (state, g, ev) => ({
    title: T('ev.signal.title'),
    art: 'event.signal',
    text: T('ev.signal.text'),
    choices: [
      {
        label: T('ev.signal.a'),
        run: () => {
          closeAnomaly(state, ev);
          let best = -1, bd = Infinity;
          g.civs.forEach((c, i) => {
            const dd = dist(g, ev.star, c.home);
            if (!state.civs[i].known && !state.civs[i].met && dd < bd) { bd = dd; best = i; }
          });
          if (best < 0) {
            const pts = between(state, 40, 90);
            addResearch(state, pts);
            return T('ev.signal.aKnown', { pts });
          }
          state.civs[best].known = true;
          return T('ev.signal.aCiv', { name: starName(g, g.civs[best].home), civ: `@civ.${CIVS[best].id}` });
        },
      },
      { label: T('ev.signal.b'), run: () => { closeAnomaly(state, ev); return null; } },
    ],
  }),

  hazard: (state, g, ev) => {
    const rad = Math.hypot(g.x[ev.star], g.y[ev.star]);
    // Stärke einmal würfeln und am Ereignis merken, damit sie stabil bleibt
    if (ev.str == null) ev.str = Math.round(8 + 34 * (1 - rad / GALAXY_RADIUS) + rnd(state) * 6);
    const strength = ev.str;
    const attack = Math.round(derive(state).attack);
    return {
      title: T('ev.hazard.title'),
      art: 'event.hazard',
      text: T('ev.hazard.text', { strength, attack }),
      choices: [
        {
          label: T('ev.battle'), hint: T('ev.battleHint', { attack, strength }),
          run: () => {
            const res = fight(state, strength);
            if (res.win) {
              closeAnomaly(state, ev);
              const got = loot(state, { metal: between(state, 40, 110), parts: between(state, 20, 50), exotic: rnd(state) < 0.3 ? 2 : 0 }, derive(state).salvageMul);
              return T('ev.hazard.win', { dmg: res.dmg, got, loss: lossText(res) });
            }
            return T('ev.hazard.lose', { ship: state.ship.name, dmg: res.dmg, lost: res.lost, loss: lossText(res) });
          },
        },
        {
          label: T('ev.hazard.evade'), hint: T('ev.cost', { cost: { $cost: { fuel: 10 } } }),
          run: () => {
            state.res.fuel = Math.max(0, state.res.fuel - 10);
            return T('ev.hazard.evadeRes');
          },
        },
      ],
    };
  },

  beacon: (state, g, ev) => {
    const idx = genSystem(g, ev.star).anomalies[ev.a].idx;
    return {
      title: T('ev.beacon.title'),
      art: 'event.beacon',
      text: T('ev.beacon.text', { ship: state.ship.name }),
      choices: [{
        label: T('ev.beacon.a'),
        run: () => {
          if (!state.quest.frags.includes(idx)) state.quest.frags.push(idx);
          closeAnomaly(state, ev);
          addResearch(state, 120);
          fx(state, 'dirty');
          return T('ev.beacon.aRes', { n: state.quest.frags.length, pts: 120, hint: nextBeaconHint(state, g) });
        },
      }],
    };
  },

  gate: (state, g, ev) => {
    const ready = state.quest.frags.length >= 5 && state.tech.done.includes('wormhole1');
    if (!ready) {
      return {
        title: T('ev.gate.title'),
        art: 'event.gate',
        text: T('ev.gate.closed', { n: state.quest.frags.length }),
        choices: [{ label: T('ev.gate.later'), run: () => null }],
      };
    }
    if (!(state.quest.ashen >= 1)) state.quest.ashen = 1;
    if (state.quest.ashen < 3) {
      // Die Aschenflotte hält das Tor: erst die Vorhut, dann das Flaggschiff
      const stage = state.quest.ashen;
      const strength = stage === 1 ? ASHEN_VANGUARD : ASHEN_FLAGSHIP;
      const attack = Math.round(derive(state).attack);
      return {
        title: T(`ev.gate.guard${stage}.title`),
        art: 'event.hazard',
        text: T(`ev.gate.guard${stage}.text`, { strength, attack }),
        choices: [
          {
            label: T('ev.battle'), hint: T('ev.battleHint', { attack, strength }),
            run: () => {
              const res = fight(state, strength);
              if (!res.win) return T('ev.gate.guardLose', { ship: state.ship.name, dmg: res.dmg, lost: res.lost, loss: lossText(res) });
              state.quest.ashen = stage + 1;
              addResearch(state, 400 * stage);
              const got = loot(state, { exotic: 20 * stage, parts: 200 * stage }, derive(state).salvageMul);
              return T(`ev.gate.guard${stage}.win`, { dmg: res.dmg, got, loss: lossText(res) });
            },
          },
          { label: T('ev.gate.withdraw'), run: () => T('ev.gate.withdrawRes') },
        ],
      };
    }
    return {
      title: T('ev.gate.openTitle'),
      art: 'event.gate',
      text: T('ev.gate.open'),
      choices: [{
        label: T('ev.gate.home'),
        run: () => {
          state.quest.won = Math.floor(state.day);
          closeAnomaly(state, ev);
          log(state, 'log.won', { ship: state.ship.name, days: Math.floor(state.day) }, 'quest');
          return T('ev.gate.homeRes', { ship: state.ship.name, days: Math.floor(state.day), crew: Math.round(state.crew.count) });
        },
      }],
    };
  },

  firstContact: (state, g, ev) => {
    const def = CIVS[ev.civ];
    const bonus = derive(state).diplomacy;
    const meet = (i) => () => {
      const c = state.civs[ev.civ];
      c.met = true; c.known = true;
      c.rel = Math.max(-100, Math.min(100, def.temper[i] + (i === 0 ? bonus : 0)));
      log(state, 'log.firstContact', { civ: `@civ.${def.id}`, kind: `@civ.${def.id}.kind` }, 'quest');
      fx(state, 'dirty');
      const mood = c.rel >= 15 ? 'open' : c.rel <= -10 ? 'cold' : 'wait';
      return T('ev.contact.res', { what: T(`ev.contact.res${i}`, { ship: state.ship.name }), mood: `@ev.contact.mood.${mood}` });
    };
    return {
      title: T('ev.contact.title', { civ: `@civ.${def.id}` }),
      art: `civ.${def.id}`,
      text: T(`civ.${def.id}.hello`, { ship: state.ship.name }),
      choices: [
        { label: T('ev.contact.a'), hint: T('ev.contact.aHint'), run: meet(0) },
        { label: T('ev.contact.b'), hint: T('ev.contact.bHint'), run: meet(1) },
        { label: T('ev.contact.c'), hint: T('ev.contact.cHint'), run: meet(2) },
      ],
    };
  },

  patrol: (state, g, ev) => {
    const def = CIVS[ev.civ];
    if (ev.str == null) ev.str = Math.round(18 + rnd(state) * 22 + Math.min(state.day, 3000) * 0.05);
    const attack = Math.round(derive(state).attack);
    return {
      title: T('ev.patrol.title', { civ: `@civ.${def.id}` }),
      art: `civ.${def.id}`,
      text: T('ev.patrol.text', { civ: `@civ.${def.id}`, ship: state.ship.name, strength: ev.str, attack }),
      choices: [
        {
          label: T('ev.tribute'), hint: T('ev.cost', { cost: { $cost: { metal: 60 } } }),
          run: () => {
            if (state.res.metal < 60) return T('ev.patrol.noTribute');
            state.res.metal -= 60;
            shiftRel(state, ev.civ, 8);
            return T('ev.patrol.tributeRes');
          },
        },
        {
          label: T('ev.battle'), hint: T('ev.battleHint', { attack, strength: ev.str }),
          run: () => {
            const res = fight(state, ev.str);
            shiftRel(state, ev.civ, -10);
            return T(res.win ? 'ev.patrol.win' : 'ev.patrol.lose', { ship: state.ship.name, dmg: res.dmg, lost: res.lost, loss: lossText(res) });
          },
        },
      ],
    };
  },

  // Raumpiraten: die Bedrohung der mittleren Spielphase. Ein für den Krieg
  // gebauter Träger, der ohne Geschwader und mit leeren Magazinen dasteht.
  pirates: (state, g, ev) => {
    if (ev.str == null) ev.str = pirateStrength(state, g, ev.star ?? state.ship.star);
    const d = derive(state);
    const attack = Math.round(d.attack);
    const tribute = {};
    for (const k of ['metal', 'parts', 'fuel', 'supplies']) { const n = Math.ceil(state.res[k] * 0.12 / 5) * 5; if (n > 0) tribute[k] = n; }
    return {
      title: T(ev.raid ? 'ev.pirates.raidTitle' : 'ev.pirates.title'),
      art: 'event.hazard',
      text: T(ev.raid ? 'ev.pirates.raidText' : 'ev.pirates.text', { ship: state.ship.name, strength: ev.str, attack }),
      choices: [
        {
          label: T('ev.battle'), hint: T('ev.battleHint', { attack, strength: ev.str }),
          run: () => {
            const res = fight(state, ev.str);
            if (res.win) {
              const got = loot(state, { metal: between(state, 40, 120) + ev.str, parts: between(state, 20, 60) + ev.str * 0.5, fuel: between(state, 20, 60) }, derive(state).salvageMul);
              return T('ev.pirates.win', { dmg: res.dmg, got, loss: lossText(res), item: maybeItem(state, 0.25) });
            }
            return T('ev.pirates.lose', { ship: state.ship.name, dmg: res.dmg, lost: res.lost, taken: plunder(state, 0.2), loss: lossText(res) });
          },
        },
        {
          label: T('ev.tribute'), hint: T('ev.cost', { cost: { $cost: tribute } }),
          run: () => {
            for (const [k, v] of Object.entries(tribute)) state.res[k] = Math.max(0, state.res[k] - v);
            return T('ev.pirates.tributeRes', { taken: { $cost: tribute } });
          },
        },
        {
          label: T('ev.pirates.flee'), hint: T('ev.pirates.fleeHint', { pct: Math.round(d.evade * 100), cost: { $cost: { fuel: 15 } } }),
          run: () => {
            state.res.fuel = Math.max(0, state.res.fuel - 15);
            if (rnd(state) < d.evade) return T('ev.pirates.fleeOk', { ship: state.ship.name });
            const dmg = Math.max(2, Math.round((ev.str * 0.5) / (1 + d.defense / 20)));
            state.ship.hull = Math.max(5, state.ship.hull - Math.min(40, dmg));
            return T('ev.pirates.fleeFail', { dmg: Math.min(40, dmg), taken: plunder(state, 0.1) });
          },
        },
      ],
    };
  },

  // Nach der Wurmloch-Stabilisierung erwacht, was das Tor bewacht.
  ashenWake: (state) => ({
    title: T('ev.ashenWake.title'),
    art: 'event.gate',
    text: T('ev.ashenWake.text', { ship: state.ship.name }),
    choices: [{ label: T('ev.ashenWake.go'), run: () => null }],
  }),

  ashenHunter: (state, g, ev) => {
    if (ev.str == null) ev.str = Math.round(600 + rnd(state) * 300);
    const d = derive(state);
    const attack = Math.round(d.attack);
    return {
      title: T('ev.ashenHunter.title'),
      art: 'event.hazard',
      text: T('ev.ashenHunter.text', { strength: ev.str, attack }),
      choices: [
        {
          label: T('ev.battle'), hint: T('ev.battleHint', { attack, strength: ev.str }),
          run: () => {
            const res = fight(state, ev.str);
            if (!res.win) return T('ev.ashenHunter.lose', { ship: state.ship.name, dmg: res.dmg, lost: res.lost, loss: lossText(res) });
            const pts = between(state, 200, 400);
            addResearch(state, pts);
            return T('ev.ashenHunter.win', { dmg: res.dmg, pts, got: loot(state, { exotic: between(state, 6, 14), parts: between(state, 80, 160) }, derive(state).salvageMul), loss: lossText(res) });
          },
        },
        {
          label: T('ev.pirates.flee'), hint: T('ev.pirates.fleeHint', { pct: Math.round(d.evade * 100), cost: { $cost: { fuel: 25 } } }),
          run: () => {
            state.res.fuel = Math.max(0, state.res.fuel - 25);
            if (rnd(state) < d.evade) return T('ev.ashenHunter.fleeOk');
            const res = fight(state, ev.str * 0.6);
            return T('ev.ashenHunter.fleeFail', { dmg: res.dmg, loss: lossText(res) });
          },
        },
      ],
    };
  },

  // Andocken: Dafür wurde der Träger einmal gebaut.
  yacht: (state) => ({
    title: T('ev.yacht.title'),
    art: 'event.derelict',
    text: T('ev.yacht.text', { ship: state.ship.name }),
    choices: [
      {
        label: T('ev.yacht.a'), hint: T('ev.yacht.aHint'),
        run: () => {
          const sh = dockShip(state, 'yacht');
          if (!sh) return T('ev.noDock');
          state.crew.morale = Math.min(100, state.crew.morale + 3);
          return T('ev.yacht.aRes', { name: sh.name });
        },
      },
      {
        label: T('ev.yacht.b'), hint: T('ev.cost', { cost: { $cost: { parts: 20 } } }),
        run: () => {
          if (state.res.parts < 20) return T('ev.yacht.bNo');
          state.res.parts -= 20;
          return T('ev.yacht.bRes', { got: loot(state, { crystal: between(state, 40, 90), supplies: between(state, 40, 80) }) });
        },
      },
      { label: T('ev.decline'), run: () => null },
    ],
  }),

  survivor: (state) => ({
    title: T('ev.survivor.title'),
    art: 'event.derelict',
    text: T('ev.survivor.text', { ship: state.ship.name }),
    choices: [
      {
        label: T('ev.survivor.a'), hint: T('ev.cost', { cost: { $cost: { metal: 80, parts: 40 } } }),
        run: () => {
          if (state.res.metal < 80 || state.res.parts < 40) return T('ev.survivor.aNo');
          const sh = dockShip(state, 'survivor');
          if (!sh) return T('ev.noDock');
          state.res.metal -= 80; state.res.parts -= 40;
          const d = derive(state);
          const n = Math.min(between(state, 12, 30), Math.max(0, d.berths - d.aboard));
          state.crew.count += n;
          const c = addChar(state, 7);
          return T('ev.survivor.aRes', { name: sh.name, n, who: c ? T('ev.survivor.who', { name: c.name }) : '' });
        },
      },
      {
        label: T('ev.survivor.b'), hint: T('ev.survivor.bHint'),
        run: () => T('ev.survivor.bRes', { got: loot(state, { fuel: between(state, 20, 50) }) }),
      },
    ],
  }),

  allyEscort: (state, g, ev) => {
    const def = CIVS[ev.civ] || CIVS[0];
    return {
      title: T('ev.ally.title', { civ: `@civ.${def.id}` }),
      art: `civ.${def.id}`,
      text: T('ev.ally.text', { civ: `@civ.${def.id}`, ship: state.ship.name }),
      choices: [
        {
          label: T('ev.ally.a'),
          run: () => {
            const sh = dockShip(state, 'ally');
            return sh ? T('ev.ally.aRes', { name: sh.name }) : T('ev.noDock');
          },
        },
        { label: T('ev.decline'), run: () => null },
      ],
    };
  },

  recruit: (state) => ({
    title: T('ev.recruit.title'),
    art: 'event.crew',
    text: T('ev.recruit.text'),
    choices: [
      {
        label: T('ev.recruit.a'),
        run: () => {
          if (state.chars.length >= derive(state).charCap) return T('ev.recruit.full');
          const c = addChar(state, 3);
          return c ? T('ev.recruit.aRes', { name: c.name, bg: `@bg.${c.bg}` }) : T('ev.recruit.full');
        },
      },
      {
        label: T('ev.recruit.b'),
        run: () => { state.crew.morale = Math.min(100, state.crew.morale + 3); return T('ev.recruit.bRes'); },
      },
    ],
  }),

  meteor: (state) => ({
    title: T('ev.meteor.title'),
    art: 'event.hazard',
    text: T('ev.meteor.text'),
    choices: [{
      label: T('ev.meteor.a'),
      run: () => {
        const dmg = Math.max(1, Math.round(between(state, 3, 9) / (1 + derive(state).defense / 20)));
        state.ship.hull = Math.max(5, state.ship.hull - dmg);
        return T('ev.meteor.aRes', { dmg });
      },
    }],
  }),

  drift: (state) => ({
    title: T('ev.drift.title'),
    art: 'event.derelict',
    text: T('ev.drift.text'),
    choices: [{
      label: T('ev.drift.a'),
      run: () => T('ev.drift.aRes', { got: loot(state, { metal: between(state, 30, 80), crystal: between(state, 10, 40) }, derive(state).salvageMul) }),
    }],
  }),

  crew: (state) => ({
    title: T('ev.crew.title'),
    art: 'event.crew',
    text: T('ev.crew.text'),
    choices: [
      {
        label: T('ev.crew.a'), hint: T('ev.cost', { cost: { $cost: { supplies: 20 } } }),
        run: () => {
          state.res.supplies = Math.max(0, state.res.supplies - 20);
          state.crew.morale = Math.min(100, state.crew.morale + 8);
          return T('ev.crew.aRes');
        },
      },
      {
        label: T('ev.crew.b'),
        run: () => {
          state.crew.morale = Math.max(0, state.crew.morale - 5);
          return T('ev.crew.bRes');
        },
      },
    ],
  }),
};

export function buildEvent(state, g) {
  const ev = state.event;
  if (!ev) return null;
  const make = EVENTS[ev.kind];
  return make ? make(state, g, ev) : null;
}

/** Führt eine Entscheidung aus. Liefert das Ergebnis als übersetzbaren Eintrag oder null. */
export function chooseEvent(state, g, built, index) {
  const choice = built.choices[index];
  if (!choice) return null;
  const result = choice.run();
  if (result) log(state, 'log.event', { title: built.title, result }, 'event');
  state.event = null;
  fx(state, 'dirty');
  return result;
}
