// Abgeleitete Werte: alles, was sich aus Modulen, Technologien und
// Offizieren ergibt. Wird pro Simulationsschritt neu berechnet und nie
// gespeichert.

import { MODULES } from '../data/modules.js';
import { TECH } from '../data/tech.js';
import { POSTS, BACKGROUNDS, TRAITS } from '../data/crew.js';
import { BASE_CAP, SHIP_SPEED } from '../data/resources.js';
import { CIVS } from '../data/civs.js';
import { BASE_RANGE } from './galaxy.js';

const MOD_KEYS = ['range', 'fuelCost', 'speed', 'attack', 'defense', 'armor', 'mining', 'gasMining', 'crystalMining',
  'refine', 'assemble', 'build', 'research', 'artifact', 'survey', 'repair', 'crewNeed', 'cap', 'production',
  'moraleTarget', 'diplomacy'];

function add(m, mods, f = 1) {
  if (!mods) return;
  for (const [k, v] of Object.entries(mods)) m[k] = (m[k] || 0) + v * f;
}

export function computeMods(state) {
  const m = {};
  for (const k of MOD_KEYS) m[k] = 0;
  const flags = {};
  for (const id of state.tech.done) {
    const t = TECH[id];
    if (!t) continue;
    add(m, t.mods);
    for (const f of t.flags || []) flags[f] = true;
  }
  for (const o of state.officers) {
    const post = POSTS.find((p) => p.id === o.post);
    if (post) {
      m[post.mod] += post.per * o.skill;
      if (post.also) m[post.also] += post.per * o.skill;
    }
    add(m, (BACKGROUNDS.find((b) => b.id === o.bg) || {}).mods);
    for (const t of o.traits) add(m, (TRAITS.find((x) => x.id === t) || {}).mods);
  }
  for (const ci of state.guests || []) add(m, CIVS[ci] && CIVS[ci].guest && CIVS[ci].guest.mods);
  return { m, flags };
}

/** Köpfe aller fremden Kontingente an Bord. */
export const guestCount = (state) => (state.guests || []).reduce((n, ci) => n + ((CIVS[ci] && CIVS[ci].guest && CIVS[ci].guest.size) || 0), 0);

export const BASE_BERTHS = 450;

export function derive(state) {
  const { m, flags } = computeMods(state);
  const fx = { research: 0, supplies: 0, drones: 0, refine: 0, assemble: 0, build: 0, cap: 0, crewCap: 0, robots: 0,
    attack: 0, defense: 0, survey: 0, morale: 0, heal: 0, artifact: 0, fuelBurn: 0, range: 0, jobs: 0 };
  let supply = 10, demand = 0, crewNeed = 0, driveOk = false, driveLv = 1;

  for (const s of state.ship.slots) {
    if (!s.m || s.st !== 'ok') continue;
    const def = MODULES[s.m];
    if (s.m === 'drive') { driveOk = true; driveLv = s.lv; }
    if (def.toggle && s.on === false) continue;
    if (def.energy > 0) supply += def.energy * s.lv;
    else demand -= def.energy * s.lv;
    crewNeed += def.crew * s.lv;
    for (const [k, v] of Object.entries(def.fx || {})) fx[k] += v * (k === 'range' ? s.lv - 1 : s.lv);
  }

  if (state.res.fuel <= 0) supply = 10 + (supply - 10) * 0.4; // Reaktoren im Notbetrieb
  crewNeed *= Math.max(0.3, 1 + m.crewNeed);
  const guests = guestCount(state);
  const workforce = state.crew.count + guests + fx.robots;
  const energyEff = demand > 0 ? Math.min(1, supply / demand) : 1;
  const crewEff = crewNeed > 0 ? Math.min(1, workforce / crewNeed) : 1;
  const moraleEff = 0.7 + 0.3 * (state.crew.morale / 100);
  const eff = energyEff * crewEff * moraleEff * (1 + m.production);

  const range = driveOk ? BASE_RANGE * (1 + m.range + fx.range) : 0;
  return {
    m, flags, fx, eff, energyEff, crewEff, moraleEff,
    supply: Math.round(supply), demand: Math.round(demand),
    crewNeed: Math.round(crewNeed), workforce: Math.round(workforce), guests,
    berths: BASE_BERTHS + fx.crewCap, aboard: Math.round(state.crew.count + guests),
    cap: Math.round((BASE_CAP + fx.cap) * (1 + m.cap)),
    drones: fx.drones,
    research: fx.research * (1 + m.research) * eff,
    refine: fx.refine * (1 + m.refine) * eff,
    assemble: fx.assemble * (1 + m.assemble) * eff,
    supplies: fx.supplies * eff,
    buildSpeed: 1 + fx.build + m.build,
    buildSlots: Math.min(4, 1 + fx.jobs),
    surveySpeed: 1 + fx.survey + m.survey,
    attack: (4 + fx.attack) * (1 + m.attack),
    defense: (2 + fx.defense + m.armor) * (1 + m.defense),
    fuelBurn: fx.fuelBurn,
    driveOk, driveLv, range,
    speed: SHIP_SPEED * (1 + m.speed),
    fuelMul: Math.max(0.2, 1 + m.fuelCost),
    artifactMul: 1 + m.artifact + fx.artifact,
    moraleTarget: Math.max(5, Math.min(100, 50 + fx.morale + m.moraleTarget)),
  };
}

/** Abbaurate einer Drohne für eine Ressource (ohne Effizienz). */
export function miningMul(d, res) {
  let f = 1 + d.m.mining;
  if (res === 'gas') f += d.m.gasMining;
  if (res === 'crystal') f += d.m.crystalMining;
  if (res === 'exotic') f *= 0.15;
  return f;
}
