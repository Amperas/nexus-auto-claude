// Simulationskern. `step` rückt die Welt um `dt` Tage vor und kennt keine
// Oberfläche: Alles, was der Spieler sehen soll, landet im Logbuch oder als
// kurzlebiges Signal in `state._fx` (wird von der Oberfläche abgeholt).

import { derive, miningMul } from './derive.js';
import { relTier } from '../data/civs.js';
import { genSystem, depositLeft, ANOMALY_TYPES, starName } from './galaxy.js';
import { TECH, techCost } from '../data/tech.js';
import { MODULES, HULL_TIERS } from '../data/modules.js';
import { RES, DRONE_RATE, CREW_UPKEEP, FUEL_TRICKLE } from '../data/resources.js';
import { CIVS } from '../data/civs.js';
import { mulberry32, hash32 } from '../core/rng.js';
import { checkObjectives } from './quest.js';

export const STEP = 0.05; // Tage pro Simulationsschritt

export function rnd(state) {
  state.rc = (state.rc | 0) + 1;
  return mulberry32(hash32(state.seed, 7919 * state.rc))();
}

export function fx(state, type, data = {}) {
  (state._fx || (state._fx = [])).push({ type, ...data });
}

export function log(state, text, kind = 'info') {
  state.log.unshift({ d: Math.floor(state.day), t: text, k: kind });
  if (state.log.length > 250) state.log.length = 250;
  fx(state, 'log', { text, kind });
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
  else state.tech.bank = Math.min(2000, (state.tech.bank || 0) + pts);
}

/** Legt den Systemeintrag an und startet bei Bedarf die Erkundung. */
export function enterSystem(state, g, id) {
  state.ship.star = id;
  state.ship.travel = null;
  state.mining = [];
  state.invest = null;
  let ss = state.systems[id];
  if (!ss) {
    ss = state.systems[id] = { s: 0, m: {}, a: [] };
    state.stats.visited++;
  }
  const d = derive(state);
  state.survey = ss.s === 0 || (ss.s === 1 && d.flags.deepScan) ? { left: 4, total: 4 } : null;
  return ss;
}

function finishJob(state, job) {
  const slot = state.ship.slots[job.slot];
  if (job.type === 'hull') {
    state.ship.tier++;
    const tier = HULL_TIERS[state.ship.tier];
    while (state.ship.slots.length < tier.slots) state.ship.slots.push({ m: null, lv: 0, st: 'empty', on: true });
    state.ship.hull = Math.min(100, state.ship.hull + 20);
    log(state, `Hüllenausbau abgeschlossen: Die ${state.ship.name} ist jetzt ein ${tier.name} mit ${tier.slots} Modulplätzen.`, 'good');
  } else if (slot && slot.m) {
    const def = MODULES[slot.m];
    if (job.type === 'build') { slot.st = 'ok'; slot.lv = 1; log(state, `${def.name} fertiggestellt.`, 'good'); }
    if (job.type === 'upgrade') { slot.lv++; log(state, `${def.name} auf Stufe ${slot.lv} ausgebaut.`, 'good'); }
    if (job.type === 'repair') { slot.st = 'ok'; log(state, `${def.name} repariert und wieder in Betrieb.`, 'good'); }
  }
  job.done = true;
  fx(state, 'dirty');
}

function completeTech(state, id) {
  const t = TECH[id];
  state.tech.done.push(id);
  state.tech.active = null;
  delete state.tech.prog[id];
  if (t.flags && t.flags.includes('beaconMap')) state.quest.known = [0, 1, 2, 3, 4];
  log(state, `Forschung abgeschlossen: ${t.name}. ${t.desc}`, 'tech');
  fx(state, 'dirty');
}

function arrive(state, g) {
  const id = state.ship.travel.to;
  const first = !state.systems[id];
  enterSystem(state, g, id);
  state.stats.jumps++;
  const sys = genSystem(g, id);
  log(state, `Ankunft im System ${sys.name} (${sys.cls.name}).${first ? ' ARGOS beginnt mit der Erkundung.' : ''}`, 'nav');

  const ci = g.civOf[id];
  const tier = ci >= 0 && state.civs[ci].met ? relTier(state.civs[ci].rel).id : '';
  if (ci >= 0 && !state.civs[ci].met) {
    state.event = { kind: 'firstContact', civ: ci };
  } else if (tier === 'hostile' && rnd(state) < 0.6) {
    state.event = { kind: 'patrol', civ: ci };
  } else if (tier === 'ally' && first) {
    gain(state, 'fuel', 30);
    gain(state, 'supplies', 30);
    log(state, `${CIVS[ci].name}: Verbündete Versorger gehen längsseits und füllen Deuterium und Vorräte auf.`, 'good');
  } else if (first && rnd(state) < 0.1) {
    state.event = { kind: ['meteor', 'drift', 'crew'][Math.floor(rnd(state) * 3)] };
  }
  fx(state, 'arrive');
  fx(state, 'dirty');
}

export function step(state, g, dt) {
  if (state.event) return;
  const d = derive(state);
  const R = state.res;
  state.cap = d.cap;
  state.day += dt;

  // Versorgung und Treibstoff
  gain(state, 'supplies', d.supplies * dt);
  R.supplies = Math.max(0, R.supplies - d.aboard * CREW_UPKEEP * dt);
  gain(state, 'fuel', FUEL_TRICKLE * dt);
  R.fuel = Math.max(0, R.fuel - d.fuelBurn * dt);
  if (R.supplies <= 0) {
    state.crew.count = Math.max(40, state.crew.count - state.crew.count * 0.002 * dt);
    if (!state.starving) { state.starving = true; log(state, 'Die Vorräte sind aufgebraucht. Die Besatzung hungert, erste Ausfälle.', 'bad'); }
  } else if (state.starving && R.supplies > 20) state.starving = false;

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
        log(state, `Vorkommen erschöpft: ${RES[a.r].name} auf ${sys.planets[a.p].name}.`, 'info');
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

  // Assembler: 2 Legierungen + 1 Kristall → 1 Bauteil, oberhalb der Reserve
  if (d.assemble > 0) {
    const spare = Math.max(0, R.metal - (state.policy.metalReserve || 0));
    const n = Math.min(d.assemble * dt, spare / 2, R.crystal, Math.max(0, state.cap - R.parts));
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
        ss.s = d.flags.deepScan ? 2 : 1;
        state.survey = null;
        const open = sys.anomalies.length - ss.a.length;
        log(state, `Erkundung von ${sys.name} abgeschlossen: ${sys.planets.length} Himmelskörper${open > 0 ? `, ${open} ${open === 1 ? 'Auffälligkeit' : 'Auffälligkeiten'}` : ''}.`, 'nav');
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
  }

  // Moral, Hülle, Erfahrung
  const target = d.moraleTarget - (state.starving ? 40 : 0) - (state.ship.hull < 30 ? 10 : 0);
  const diff = target - state.crew.morale;
  state.crew.morale += Math.sign(diff) * Math.min(Math.abs(diff), 0.5 * dt);
  if (state.ship.hull < 100 && R.metal > 20) {
    const rate = 0.15 * (1 + d.m.repair) * dt;
    state.ship.hull = Math.min(100, state.ship.hull + rate);
    R.metal -= rate * 0.6;
  }
  for (const o of state.officers) {
    o.xp += dt;
    if (o.skill < 5 && o.xp >= 120 * o.skill) {
      o.xp = 0; o.skill++;
      log(state, `${o.rank} ${o.name} hat an Erfahrung gewonnen (Stufe ${o.skill}).`, 'good');
      fx(state, 'dirty');
    }
  }

  checkObjectives(state, g, d);
}

/** Kampf gegen einen Gegner der Stärke `strength`. */
export function fight(state, strength) {
  const d = derive(state);
  const roll = 0.8 + rnd(state) * 0.4;
  const win = d.attack * roll >= strength;
  const dmg = Math.max(1, (strength * (win ? 0.35 : 0.9)) / (1 + d.defense / 20));
  state.ship.hull = Math.max(5, state.ship.hull - dmg);
  state.stats.fights++;
  if (!win) {
    const hit = state.ship.slots.filter((s) => s.m && s.st === 'ok' && !MODULES[s.m].fixed);
    if (hit.length && rnd(state) < 0.6) hit[Math.floor(rnd(state) * hit.length)].st = 'damaged';
    state.crew.count = Math.max(40, state.crew.count - Math.round(2 + rnd(state) * 6));
  }
  fx(state, 'dirty');
  return { win, dmg: Math.round(dmg), attack: Math.round(d.attack), strength: Math.round(strength) };
}

export { ANOMALY_TYPES, starName, CIVS };
