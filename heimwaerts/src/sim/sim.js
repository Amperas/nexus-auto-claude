// Simulationskern. `step` rückt die Welt um `dt` Tage vor und kennt keine
// Oberfläche: Alles, was der Spieler sehen soll, landet im Logbuch oder als
// kurzlebiges Signal in `state._fx` (wird von der Oberfläche abgeholt).
//
// Texte entstehen hier nie. Das Logbuch speichert Schlüssel und Werte
// (siehe core/i18n.js) und wird erst bei der Anzeige übersetzt.

import { derive, miningMul } from './derive.js';
import { relTier, CIVS } from '../data/civs.js';
import { genSystem, depositLeft, pirateActivity, GALAXY_RADIUS } from './galaxy.js';
import { TECH, techCost, techName } from '../data/tech.js';
import { MODULES, HULL_TIERS, emptySlot } from '../data/modules.js';
import { DRONE_RATE, CREW_UPKEEP } from '../data/resources.js';
import { SHIPS, SHIP_NAMES } from '../data/ships.js';
import { MAX_SKILL } from '../data/crew.js';
import { mulberry32, hash32 } from '../core/rng.js';
import { checkObjectives } from './quest.js';

export const STEP = 0.05; // Tage pro Simulationsschritt
export const CREW_GROWTH = 0.08; // Menschen, die pro Tag nachwachsen (mal Medizin-Bonus)

export function rnd(state) {
  state.rc = (state.rc | 0) + 1;
  return mulberry32(hash32(state.seed, 7919 * state.rc))();
}

export function fx(state, type, data = {}) {
  (state._fx || (state._fx = [])).push({ type, ...data });
}

/** Logbuch-Eintrag: Schlüssel + Werte, übersetzt wird bei der Anzeige. */
export function log(state, key, params, kind = 'info') {
  const e = { d: Math.floor(state.day), m: key, k: kind };
  if (params) e.p = params;
  state.log.unshift(e);
  if (state.log.length > 250) state.log.length = 250;
  fx(state, 'log', { m: key, p: params, kind });
}

export function gain(state, res, n) {
  const before = state.res[res] || 0;
  const after = Math.max(0, Math.min(Math.max(state.cap, before), before + n));
  state.res[res] = after;
  return after - before;
}

export const canPay = (state, cost) => Object.entries(cost || {}).every(([k, v]) => (state.res[k] || 0) >= v);

export function pay(state, cost) {
  for (const [k, v] of Object.entries(cost || {})) state.res[k] -= v;
}

export function addResearch(state, pts) {
  const id = state.tech.active;
  if (id) state.tech.prog[id] = (state.tech.prog[id] || 0) + pts;
  else state.tech.bank = Math.min(20000, (state.tech.bank || 0) + pts);
}

export function addItem(state, id, n = 1) {
  state.locker[id] = Math.min(999, (state.locker[id] || 0) + n);
}

/** Nimmt ein Schiff an einen freien Dockplatz. Liefert es oder null. */
export function dockShip(state, cls, name) {
  if (!SHIPS[cls] || derive(state).docksFree <= 0) return null;
  state.cc = (state.cc | 0) + 1;
  const ship = { id: `s${state.cc}`, cls, name: name || SHIP_NAMES[Math.floor(rnd(state) * SHIP_NAMES.length)], hp: 100 };
  state.docked.push(ship);
  fx(state, 'dirty');
  return ship;
}

/** Legt den Systemeintrag an und startet bei Bedarf die Erkundung. */
export function enterSystem(state, g, id) {
  state.ship.star = id;
  state.ship.travel = null;
  state.mining = [];
  state.invest = null;
  let ss = state.systems[id];
  if (!ss) ss = state.systems[id] = { s: 0, m: {}, a: [] };
  if (!ss.v) { ss.v = 1; state.stats.visited++; }
  const d = derive(state);
  state.survey = ss.s === 0 || (ss.s === 1 && d.flags.deepScan) ? { left: 4, total: 4 } : null;
  return ss;
}

function finishJob(state, job) {
  const slot = state.ship.slots[job.slot];
  if (job.type === 'hull') {
    state.ship.tier++;
    const tier = HULL_TIERS[state.ship.tier];
    while (state.ship.slots.length < tier.slots) state.ship.slots.push(emptySlot());
    state.ship.hull = Math.min(100, state.ship.hull + 20);
    log(state, 'log.hullDone', { ship: state.ship.name, cls: `@hull.${state.ship.tier}`, slots: tier.slots }, 'good');
  } else if (job.type === 'bay' && slot) {
    slot.ty = job.ty;
    log(state, 'log.bayDone', { n: job.slot + 1, bay: `@bay.${job.ty}` }, 'good');
  } else if (job.type === 'grade' && slot) {
    slot.gr = Math.max(slot.gr || 1, job.gr);
    log(state, 'log.gradeDone', { n: job.slot + 1, gr: job.gr }, 'good');
  } else if (slot && slot.m) {
    const name = `@mod.${slot.m}`;
    if (job.type === 'build') { slot.st = 'ok'; slot.lv = 1; log(state, 'log.buildDone', { name }, 'good'); }
    if (job.type === 'upgrade') { slot.lv++; log(state, 'log.upgradeDone', { name, lv: slot.lv }, 'good'); }
    if (job.type === 'repair') { slot.st = 'ok'; log(state, 'log.repairDone', { name }, 'good'); }
  }
  job.done = true;
  fx(state, 'dirty');
}

function completeTech(state, id) {
  const t = TECH[id];
  state.tech.done.push(id);
  state.tech.active = null;
  delete state.tech.prog[id];
  if (t.flags.includes('beaconMap')) state.quest.known = [0, 1, 2, 3, 4];
  log(state, 'log.techDone', { name: techName(id) }, 'tech');
  if (t.flags.includes('gateKey') && !state.quest.ashen) { state.quest.ashen = 1; state.event = { kind: 'ashenWake' }; }
  fx(state, 'dirty');
}

/** Stärke eines Piratenverbands: wächst mit der Zeit und zur Mitte der Galaxie hin. */
export function pirateStrength(state, g, star) {
  const rad = Math.hypot(g.x[star], g.y[star]) / GALAXY_RADIUS;
  return Math.round((8 + Math.min(state.day, 5000) * 0.1 + 30 * (1 - rad)) * (0.8 + rnd(state) * 0.5));
}

function arrive(state, g) {
  const id = state.ship.travel.to;
  const first = !(state.systems[id] && state.systems[id].v);
  enterSystem(state, g, id);
  state.stats.jumps++;
  const sys = genSystem(g, id);
  log(state, first ? 'log.arriveFirst' : 'log.arrive', { name: sys.name, cls: `@star.${sys.cls.k}` }, 'nav');

  const ci = g.civOf[id];
  const tier = ci >= 0 && state.civs[ci].met ? relTier(state.civs[ci].rel).id : '';
  const d = derive(state);
  const calm = state.day - state.threat.last;
  if (ci >= 0 && !state.civs[ci].met) {
    state.event = { kind: 'firstContact', civ: ci };
  } else if (tier === 'hostile' && rnd(state) < 0.6) {
    state.event = { kind: 'patrol', civ: ci };
  } else if (state.quest.ashen >= 1 && !state.quest.won && ci < 0 && id !== g.gate && calm > 6 && rnd(state) < 0.12) {
    state.event = { kind: 'ashenHunter', star: id };
    state.threat.last = state.day;
  } else if (state.day > 20 && calm > 8 && rnd(state) < pirateActivity(g, id) * (1 - d.stealth)) {
    state.event = { kind: 'pirates', star: id };
    state.threat.last = state.day;
  } else if (tier === 'ally' && first) {
    gain(state, 'fuel', 30);
    gain(state, 'supplies', 30);
    log(state, 'log.allyResupply', { civ: `@civ.${CIVS[ci].id}` }, 'good');
  } else if (first && rnd(state) < 0.14) {
    const pool = ['meteor', 'drift', 'crew', 'recruit'];
    if (d.docksFree > 0) pool.push('yacht', 'survivor');
    if (tier === 'ally' && d.docksFree > 0) pool.push('allyEscort');
    state.event = { kind: pool[Math.floor(rnd(state) * pool.length)], civ: ci };
  }
  fx(state, 'arrive');
  fx(state, 'dirty');
}

function probeArrives(state, g, p) {
  const sys = genSystem(g, p.to);
  const d = derive(state);
  let ss = state.systems[p.to];
  if (!ss) ss = state.systems[p.to] = { s: 0, m: {}, a: [] };
  ss.s = Math.max(ss.s, d.flags.probeDeep ? 2 : 1);
  ss.p = 1;
  state.stats.probes++;
  const ci = g.civOf[p.to];
  if (ci >= 0 && !state.civs[ci].known) state.civs[ci].known = true;
  const act = pirateActivity(g, p.to);
  log(state, 'log.probeReport', {
    name: sys.name, planets: sys.planets.length, anomalies: sys.anomalies.length - ss.a.length,
    extra: ci >= 0 ? ['log.probeCiv', { civ: `@civ.${CIVS[ci].id}` }] : act >= 0.2 ? '@log.probePirates' : '',
  }, 'nav');
  fx(state, 'dirty');
}

export function step(state, g, dt) {
  if (state.event) return;
  const d = derive(state);
  const R = state.res;
  const day0 = Math.floor(state.day);
  state.cap = d.cap;
  state.day += dt;
  const newDay = Math.floor(state.day) > day0;

  // Versorgung und Treibstoff
  gain(state, 'supplies', d.supplies * dt);
  R.supplies = Math.max(0, R.supplies - d.aboard * CREW_UPKEEP * d.upkeepMul * dt);
  gain(state, 'fuel', d.fuelTrickle * dt);
  R.fuel = Math.max(0, R.fuel - d.fuelBurn * dt);
  if (R.supplies <= 0) {
    state.crew.count = Math.max(40, state.crew.count - state.crew.count * 0.002 * dt);
    if (!state.starving) { state.starving = true; log(state, 'log.starving', null, 'bad'); }
  } else if (state.starving && R.supplies > 20) state.starving = false;
  // Die Besatzung wächst langsam nach (Geburten, geweckte Kälteschläfer), solange
  // Versorgung, Moral und freie Quartiere es erlauben. So bleibt kein Spielstand
  // nach schweren Verlusten dauerhaft verloren.
  if (!state.starving && state.crew.morale >= 50 && d.aboard < d.berths) {
    state.crew.count += Math.min(CREW_GROWTH * (1 + 0.1 * (d.fx.heal + d.m.heal)) * dt, d.berths - d.aboard);
  }

  // Abbau im aktuellen System
  if (!state.ship.travel && state.mining.length) {
    const sys = genSystem(g, state.ship.star);
    const ss = state.systems[state.ship.star];
    let changed = false;
    for (const a of state.mining) {
      const left = depositLeft(sys, ss, a.p, a.r);
      const want = Math.min(left, a.n * DRONE_RATE * miningMul(d, a.r) * d.eff * dt);
      const got = gain(state, a.r, want);
      if (got > 0) ss.m[`${a.p}.${a.r}`] = (ss.m[`${a.p}.${a.r}`] || 0) + got;
      if (left - got <= 0.01) {
        a.n = 0; changed = true;
        log(state, 'log.depleted', { res: `@res.${a.r}`, planet: sys.planets[a.p].name }, 'info');
      }
    }
    if (changed) { state.mining = state.mining.filter((a) => a.n > 0); fx(state, 'dirty'); }
  }

  // Raffinerie: Erz → Legierungen, Rohgas → Deuterium (je 2 : 1)
  if (d.refine > 0) {
    const both = R.ore > 0.01 && R.gas > 0.01;
    const t = d.refine * dt * (both ? 0.5 : 1);
    for (const [from, to] of [['ore', 'metal'], ['gas', 'fuel']]) {
      const use = Math.min(t, R[from], Math.max(0, (state.cap - R[to]) * 2));
      if (use > 0) { R[from] -= use; R[to] += use / 2; }
    }
  }

  // Assembler: 2 Legierungen + 1 Kristall → 1 Bauteil. Er arbeitet nur oberhalb der
  // Reserve und nur, solange weniger Bauteile als Legierungen im Lager sind. So bleibt
  // von beidem etwas übrig, ohne dass man die Reserve ständig nachstellen muss.
  if (d.assemble > 0) {
    const spare = Math.max(0, R.metal - (state.policy.metalReserve || 0));
    const gap = Math.max(0, R.metal - R.parts);
    const n = Math.min(d.assemble * dt, spare / 2, gap / 3, R.crystal, Math.max(0, state.cap - R.parts));
    if (n > 0) { R.metal -= n * 2; R.crystal -= n; R.parts += n; }
  }

  // Forschung
  if (state.tech.active) {
    const id = state.tech.active;
    state.tech.prog[id] = (state.tech.prog[id] || 0) + d.research * dt;
    if (state.tech.prog[id] >= techCost(id)) completeTech(state, id);
  }

  // Bauvorhaben
  if (state.jobs.length) {
    let active = 0;
    for (const job of state.jobs) {
      if (active++ >= d.buildSlots) break;
      job.left -= dt * d.buildSpeed;
      if (job.left <= 0) finishJob(state, job);
    }
    if (state.jobs.some((j) => j.done)) state.jobs = state.jobs.filter((j) => !j.done);
  }

  // Werft
  if (state.yard && d.yardSpeed > 0) {
    state.yard.left -= dt * d.yardSpeed;
    if (state.yard.left <= 0) {
      const cls = state.yard.cls;
      state.yard = null;
      const ship = dockShip(state, cls);
      if (ship) log(state, 'log.shipDone', { cls: `@shipcls.${cls}`, name: ship.name }, 'good');
    }
  }

  // Sonden
  if (state.probes.length) {
    for (const p of state.probes) {
      p.t += dt;
      if (p.t >= p.dur) { p.done = true; probeArrives(state, g, p); }
    }
    if (state.probes.some((p) => p.done)) state.probes = state.probes.filter((p) => !p.done);
  }

  // Reise, Erkundung, Untersuchung
  if (state.ship.travel) {
    state.ship.travel.t += dt;
    if (state.ship.travel.t >= state.ship.travel.dur) arrive(state, g);
  } else {
    if (state.survey) {
      state.survey.left -= dt * d.surveySpeed;
      if (state.survey.left <= 0) {
        const ss = state.systems[state.ship.star];
        const sys = genSystem(g, state.ship.star);
        ss.s = d.flags.deepScan ? 2 : Math.max(1, ss.s);
        state.survey = null;
        const open = sys.anomalies.length - ss.a.length;
        log(state, open > 0 ? 'log.surveyDoneAnom' : 'log.surveyDone', { name: sys.name, planets: sys.planets.length, n: open }, 'nav');
        fx(state, 'dirty');
      }
    }
    if (state.invest) {
      state.invest.left -= dt * d.surveySpeed;
      if (state.invest.left <= 0) {
        const an = genSystem(g, state.ship.star).anomalies[state.invest.a];
        state.event = { kind: an.type, star: state.ship.star, a: state.invest.a };
        state.invest = null;
        fx(state, 'dirty');
      }
    }
    // Überfall auf das liegende Schiff: je länger man in unruhigem Raum bleibt, desto wahrscheinlicher
    if (newDay && !state.event && state.day > 30 && state.day - state.threat.last > 25
      && rnd(state) < pirateActivity(g, state.ship.star) * 0.05 * (1 - d.stealth)) {
      state.event = { kind: 'pirates', star: state.ship.star, raid: 1 };
      state.threat.last = state.day;
    }
  }

  // Moral, Hülle, angedockte Schiffe, Erfahrung
  const target = d.moraleTarget - (state.starving ? 40 : 0) - (state.ship.hull < 30 ? 10 : 0);
  const diff = target - state.crew.morale;
  state.crew.morale += Math.sign(diff) * Math.min(Math.abs(diff), 0.5 * dt);
  if (state.ship.hull < 100 && R.metal > 20) {
    const rate = 0.15 * (1 + d.m.repair) * dt;
    state.ship.hull = Math.min(100, state.ship.hull + rate);
    R.metal -= rate * 0.6;
  }
  for (const sh of state.docked) if (sh.hp < 100) sh.hp = Math.min(100, sh.hp + 0.6 * (1 + d.m.repair) * dt);
  for (const o of state.chars) {
    if (!o.post || o.skill >= MAX_SKILL) continue;
    o.xp += dt * d.xpMul;
    if (o.xp >= 120 * o.skill) {
      o.xp = 0; o.skill++;
      log(state, 'log.skillUp', { rank: `@rank.${o.rank}`, name: o.name, lv: o.skill }, 'good');
      fx(state, 'dirty');
    }
  }

  checkObjectives(state, g, d);
}

/**
 * Kampf gegen einen Gegner der Stärke `strength`.
 * Liefert { win, dmg, attack, strength, lost, shipLost }.
 */
export function fight(state, strength) {
  const d = derive(state);
  const roll = 0.8 + rnd(state) * 0.4;
  const win = d.attack * roll >= strength;
  const dmg = Math.max(1, Math.min(60, (strength * (win ? 0.3 : 0.8)) / (1 + d.defense / 20)));
  state.ship.hull = Math.max(5, state.ship.hull - dmg);
  state.stats.fights++;
  if (win) state.stats.wins++;
  let lost = 0, shipLost = null;
  // Geleitschiffe stehen vorn und bekommen ihren Teil ab
  const escorts = state.docked.filter((s) => SHIPS[s.cls].kind === 'mil');
  if (escorts.length) {
    const sh = escorts[Math.floor(rnd(state) * escorts.length)];
    sh.hp -= (win ? 12 : 45) * (0.6 + rnd(state) * 0.8);
    if (sh.hp <= 0) { shipLost = sh.name; state.docked = state.docked.filter((x) => x !== sh); }
  }
  if (!win) {
    const hit = state.ship.slots.filter((s) => s.m && s.st === 'ok' && !MODULES[s.m].fixed);
    if (hit.length && rnd(state) < 0.6 * (1 - d.dmgControl)) hit[Math.floor(rnd(state) * hit.length)].st = 'damaged';
    lost = Math.round((2 + rnd(state) * 6) * d.casualtyMul);
    state.crew.count = Math.max(40, state.crew.count - lost);
  }
  fx(state, 'dirty');
  return { win, dmg: Math.round(dmg), attack: Math.round(d.attack), strength: Math.round(strength), lost, shipLost };
}
