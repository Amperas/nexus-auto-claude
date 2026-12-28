// Abgeleitete Werte: alles, was sich aus Modulen, Technologien, Charakteren,
// Gästen und angedockten Schiffen ergibt. Wird pro Simulationsschritt neu
// berechnet und nie gespeichert.

import { MODULES, BAY_BONUS } from '../data/modules.js';
import { TECH } from '../data/tech.js';
import { POSTS, BACKGROUNDS, TRAITS, MAX_CHARS } from '../data/crew.js';
import { ITEMS } from '../data/items.js';
import { SHIPS } from '../data/ships.js';
import { BASE_CAP, SHIP_SPEED, PROBE_RANGE, PROBE_SPEED, FUEL_TRICKLE } from '../data/resources.js';
import { CIVS } from '../data/civs.js';
import { BASE_RANGE } from './galaxy.js';

// Alle Boni, die Technologien, Charaktere, Ausrüstung, Gäste und Schiffe geben können.
export const MOD_KEYS = ['range', 'fuelCost', 'speed', 'fuelTrickle', 'evade', 'attack', 'defense', 'armor', 'salvage', 'dmgControl',
  'repair', 'stealth', 'fighter', 'escort', 'casualty', 'mining', 'gasMining', 'crystalMining', 'oreMining', 'suppliesMining',
  'exoticMining', 'dronesFlat', 'cap', 'refine', 'assemble', 'energy', 'build', 'buildCost', 'jobsFlat', 'upkeep', 'berths',
  'docksFlat', 'bayBonus', 'yardSpeed', 'research', 'artifact', 'survey', 'xp', 'probeRange', 'probeSpeed', 'probesFlat',
  'moraleTarget', 'heal', 'suppliesProd', 'crewNeed', 'guestMul', 'robots', 'robotsFlat', 'production', 'trade', 'diplomacy'];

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
  const guestMul = 1 + m.guestMul;
  for (const o of state.chars) {
    const post = POSTS.find((p) => p.id === o.post);
    if (!post) continue;
    m[post.mod] += post.per * o.skill;
    if (post.also) m[post.also] += post.per * o.skill;
    add(m, (BACKGROUNDS.find((b) => b.id === o.bg) || {}).mods);
    for (const t of o.traits) add(m, (TRAITS.find((x) => x.id === t) || {}).mods);
    for (const it of Object.values(o.inv || {})) if (it && ITEMS[it]) add(m, ITEMS[it].mods);
  }
  for (const ci of state.guests || []) add(m, CIVS[ci] && CIVS[ci].guest && CIVS[ci].guest.mods, guestMul);
  for (const sh of state.docked || []) add(m, SHIPS[sh.cls] && SHIPS[sh.cls].mods);
  return { m, flags };
}

/** Köpfe aller fremden Kontingente an Bord. */
export const guestCount = (state) => (state.guests || []).reduce((n, ci) => n + ((CIVS[ci] && CIVS[ci].guest && CIVS[ci].guest.size) || 0), 0);

export const BASE_BERTHS = 450;
export const BASE_CHARS = 4;

const FX_KEYS = ['research', 'supplies', 'drones', 'refine', 'assemble', 'build', 'cap', 'crewCap', 'robots', 'attack', 'defense',
  'survey', 'morale', 'heal', 'artifact', 'fuelBurn', 'range', 'jobs', 'charCap', 'xp', 'diplomacy', 'upkeep', 'yard', 'probeRange',
  'probes', 'cyber', 'wing', 'salvage', 'docks'];
// Wirkungen, die nichts mit „Leistung" zu tun haben, bekommen keinen Sektionsbonus.
const NO_BAY = new Set(['fuelBurn', 'upkeep', 'yard', 'cyber', 'docks', 'jobs', 'charCap', 'probes']);

export function derive(state) {
  const { m, flags } = computeMods(state);
  const fx = {};
  for (const k of FX_KEYS) fx[k] = 0;
  let supply = 10, demand = 0, crewNeed = 0, driveOk = false, driveLv = 1;
  const bayMul = 1 + BAY_BONUS + m.bayBonus;

  for (const s of state.ship.slots) {
    if (!s.m || s.st !== 'ok') continue;
    const def = MODULES[s.m];
    if (s.m === 'drive') { driveOk = true; driveLv = s.lv; }
    if (def.toggle && s.on === false) continue;
    if (def.energy > 0) supply += def.energy * s.lv;
    else demand -= def.energy * s.lv;
    crewNeed += def.crew * s.lv;
    const f = def.bay !== 'core' && s.ty === def.bay ? bayMul : 1;
    for (const [k, v] of Object.entries(def.fx || {})) fx[k] += v * (k === 'range' ? s.lv - 1 : s.lv) * (NO_BAY.has(k) ? 1 : f);
  }

  // Angedockte Schiffe
  let escortAtk = 0, escortDef = 0, shipCrew = 0;
  for (const sh of state.docked || []) {
    const c = SHIPS[sh.cls];
    if (!c) continue;
    escortAtk += c.attack * (sh.hp / 100);
    escortDef += c.defense * (sh.hp / 100);
    shipCrew += c.crew;
  }

  supply = 10 + (supply - 10) * (1 + m.energy);
  if (state.res.fuel <= 0) supply = 10 + (supply - 10) * 0.4; // Reaktoren im Notbetrieb
  crewNeed = (crewNeed + shipCrew) * Math.max(0.3, 1 + m.crewNeed);
  const guests = guestCount(state);
  const robots = fx.robots * (1 + m.robots) + m.robotsFlat;
  const workforce = state.crew.count + guests + robots;
  const energyEff = demand > 0 ? Math.min(1, supply / demand) : 1;
  const crewEff = crewNeed > 0 ? Math.min(1, workforce / crewNeed) : 1;
  const moraleEff = 0.7 + 0.3 * (state.crew.morale / 100);
  const eff = energyEff * crewEff * moraleEff * (1 + m.production);

  const range = driveOk ? BASE_RANGE * (1 + m.range + fx.range) : 0;
  const wing = fx.wing * (1 + m.fighter);
  const escortMul = 1 + m.escort;
  const docks = fx.docks + m.docksFlat;
  return {
    m, flags, fx, eff, energyEff, crewEff, moraleEff,
    supply: Math.round(supply), demand: Math.round(demand),
    crewNeed: Math.round(crewNeed), workforce: Math.round(workforce), guests, robots: Math.round(robots),
    berths: BASE_BERTHS + fx.crewCap + m.berths, aboard: Math.round(state.crew.count + guests),
    cap: Math.round((BASE_CAP + fx.cap) * (1 + m.cap)),
    drones: Math.floor(fx.drones + m.dronesFlat),
    research: fx.research * (1 + m.research) * eff,
    refine: fx.refine * (1 + m.refine) * eff,
    assemble: fx.assemble * (1 + m.assemble) * eff,
    supplies: fx.supplies * (1 + m.suppliesProd) * eff,
    upkeepMul: Math.max(0.3, 1 + m.upkeep + fx.upkeep),
    fuelTrickle: FUEL_TRICKLE + m.fuelTrickle,
    buildSpeed: 1 + fx.build + m.build,
    buildSlots: Math.min(8, Math.floor(1 + fx.jobs + m.jobsFlat)),
    costMul: Math.max(0.5, 1 + m.buildCost),
    surveySpeed: 1 + fx.survey + m.survey,
    wing: Math.round(wing), escortAtk: Math.round(escortAtk * escortMul), escortDef: Math.round(escortDef * escortMul),
    attack: (4 + fx.attack + wing + escortAtk * escortMul) * (1 + m.attack),
    defense: (2 + fx.defense + m.armor + escortDef * escortMul) * (1 + m.defense),
    evade: Math.min(0.9, 0.45 + m.evade),
    stealth: Math.min(0.85, m.stealth),
    salvageMul: 1 + m.salvage + fx.salvage,
    casualtyMul: Math.max(0.15, 1 + m.casualty) / (1 + 0.15 * (fx.heal + m.heal)),
    dmgControl: Math.min(0.85, m.dmgControl),
    fuelBurn: fx.fuelBurn,
    driveOk, driveLv, range,
    speed: SHIP_SPEED * (1 + m.speed),
    fuelMul: Math.max(0.2, 1 + m.fuelCost),
    artifactMul: 1 + m.artifact + fx.artifact,
    xpMul: 1 + m.xp + fx.xp,
    diplomacy: m.diplomacy + fx.diplomacy,
    tradeMul: 1 + m.trade,
    moraleTarget: Math.max(5, Math.min(100, 50 + fx.morale + m.moraleTarget)),
    charCap: Math.min(MAX_CHARS, BASE_CHARS + fx.charCap),
    docks, docksFree: docks - (state.docked || []).length - (state.yard ? 1 : 0),
    yard: fx.yard, yardSpeed: fx.yard > 0 ? (0.6 + 0.4 * fx.yard) * (1 + m.yardSpeed) : 0,
    probeCap: Math.floor(1 + fx.probes + m.probesFlat),
    probeRange: PROBE_RANGE * (1 + m.probeRange + fx.probeRange),
    probeSpeed: PROBE_SPEED * (1 + m.probeSpeed),
    cyber: fx.cyber,
  };
}

/** Abbaurate einer Drohne für eine Ressource (ohne Effizienz). */
export function miningMul(d, res) {
  let f = 1 + d.m.mining;
  if (res === 'gas') f += d.m.gasMining;
  if (res === 'crystal') f += d.m.crystalMining;
  if (res === 'ore') f += d.m.oreMining;
  if (res === 'supplies') f += d.m.suppliesMining;
  if (res === 'exotic') f = (f + d.m.exoticMining) * 0.15;
  return f;
}
