// Spieleraktionen. Jede Funktion hat die Form aktion(state, g, ...argumente),
// prüft selbst, ob sie erlaubt ist, und liefert { ok, msg }. Die Oberfläche
// ruft nur diese Funktionen auf und verändert den Spielstand nie direkt.
//
// `msg` und `reason` sind übersetzbare Einträge [schluessel, werte]
// (siehe core/i18n.js), nie fertiger Text.

import { derive } from './derive.js';
import { genSystem, depositLeft, dist, ANOMALY_TYPES } from './galaxy.js';
import { MODULES, HULL_TIERS, BAYS, GRADES, costAt, repairCost, emptySlot, slotMaxLv, fitsBay } from '../data/modules.js';
import { TECH, techName } from '../data/tech.js';
import { RES, FUEL_PER_LY, PROBE_COST } from '../data/resources.js';
import { CIVS, relTier, GIFT_SIZE, GIFT_COOLDOWN, GUEST_MIN_REL } from '../data/civs.js';
import { POSTS, MAX_CHARS, PORTRAIT_RANGES, BACKGROUNDS, TRAITS, RANKS } from '../data/crew.js';
import { ITEMS, INV_SLOTS, slotKind } from '../data/items.js';
import { SHIPS } from '../data/ships.js';
import { hash32 } from '../core/rng.js';
import { randomOfficer } from './state.js';
import { canPay, pay, log, fx, gain, addItem } from './sim.js';

const ok = (key, p) => ({ ok: true, msg: key ? [key, p] : '' });
const no = (key, p) => ({ ok: false, msg: [key, p] });
const bad = (key, p) => ({ ok: false, reason: [key, p] });
const fine = { ok: true, reason: '' };
const lacking = (cost) => no('err.lack', { cost: { $cost: cost } });
const needTech = (id) => ['err.needTech', { name: techName(id) }];

// ---------- Reise ----------

export function jumpInfo(state, g, target) {
  const d = derive(state);
  const from = state.ship.star;
  const ly = dist(g, from, target);
  const fuel = Math.ceil(ly * FUEL_PER_LY * d.fuelMul);
  const days = ly / d.speed;
  let reason = '';
  if (target === from) reason = ['err.here'];
  else if (state.ship.travel) reason = ['err.inTransit'];
  else if (!d.driveOk) reason = ['err.driveDamaged'];
  else if (ly > d.range) reason = ['err.outOfRange', { ly: Math.round(ly), range: Math.round(d.range) }];
  else if (state.res.fuel < fuel) reason = ['err.fuel', { n: fuel }];
  else if (state.invest) reason = ['err.investRunning'];
  return { ly, fuel, days, range: d.range, ok: !reason, reason };
}

export function jump(state, g, target) {
  const info = jumpInfo(state, g, target);
  if (!info.ok) return { ok: false, msg: info.reason };
  state.res.fuel -= info.fuel;
  state.ship.travel = { from: state.ship.star, to: target, t: 0, dur: Math.max(0.5, info.days) };
  state.mining = [];
  state.survey = null;
  log(state, 'log.jump', { ly: Math.round(info.ly), days: Math.round(info.days * 10) / 10 }, 'nav');
  fx(state, 'dirty');
  return ok();
}

// ---------- Sonden ----------

export function probeInfo(state, g, target) {
  const d = derive(state);
  const from = state.ship.travel ? state.ship.travel.from : state.ship.star;
  const ly = dist(g, from, target);
  const ss = state.systems[target];
  let reason = '';
  if (state.ship.travel) reason = ['err.inTransit'];
  else if (target === from) reason = ['err.here'];
  else if (ss && ss.s >= (d.flags.probeDeep ? 2 : 1)) reason = ['err.probeKnown'];
  else if (state.probes.some((p) => p.to === target)) reason = ['err.probeUnderway'];
  else if (state.probes.length >= d.probeCap) reason = ['err.probeCap', { n: d.probeCap }];
  else if (ly > d.probeRange) reason = ['err.probeRange', { ly: Math.round(ly), range: Math.round(d.probeRange) }];
  else if (!canPay(state, PROBE_COST)) reason = ['err.lack', { cost: { $cost: PROBE_COST } }];
  return { ly, days: ly / d.probeSpeed, range: d.probeRange, cap: d.probeCap, cost: PROBE_COST, ok: !reason, reason };
}

/** Schickt eine Sonde voraus. Sie erkundet das Zielsystem, ohne dass das Schiff hinfliegt. */
export function launchProbe(state, g, target) {
  const info = probeInfo(state, g, target);
  if (!info.ok) return { ok: false, msg: info.reason };
  pay(state, PROBE_COST);
  state.probes.push({ from: state.ship.star, to: target, t: 0, dur: Math.max(0.3, info.days) });
  log(state, 'log.probeLaunch', { name: genSystem(g, target).name, days: Math.round(info.days * 10) / 10 }, 'nav');
  fx(state, 'dirty');
  return ok();
}

// ---------- Abbau ----------

export function dronesFree(state) {
  const used = state.mining.reduce((n, a) => n + a.n, 0);
  return derive(state).drones - used;
}

export function assignDrone(state, g, p, res, delta) {
  if (state.ship.travel) return no('err.noMiningTransit');
  const ss = state.systems[state.ship.star];
  if (!ss || ss.s < 1) return no('err.notSurveyed');
  const sys = genSystem(g, state.ship.star);
  if (res === 'exotic' && !derive(state).flags.exoticMining) return { ok: false, msg: needTech('exotrap1') };
  let a = state.mining.find((x) => x.p === p && x.r === res);
  if (delta > 0) {
    if (depositLeft(sys, ss, p, res) <= 0) return no('err.depleted');
    if (dronesFree(state) < delta) return no('err.noDrone');
    if (!a) state.mining.push((a = { p, r: res, n: 0 }));
    a.n += delta;
  } else if (a) {
    a.n = Math.max(0, a.n + delta);
    if (a.n === 0) state.mining = state.mining.filter((x) => x !== a);
  }
  fx(state, 'dirty');
  return ok();
}

/** Verteilt freie Drohnen auf die Ressourcen, von denen am wenigsten da ist. */
export function autoAssign(state, g) {
  const ss = state.systems[state.ship.star];
  if (state.ship.travel || !ss || ss.s < 1) return no('err.notSurveyed');
  const sys = genSystem(g, state.ship.star);
  const d = derive(state);
  let free = dronesFree(state);
  if (free <= 0) return no('err.noDroneFree');
  const options = [];
  sys.planets.forEach((pl, p) => {
    for (const res of Object.keys({ ...pl.dep, ...(ss.s >= 2 ? pl.hidden : {}) })) {
      if (res === 'exotic' && !d.flags.exoticMining) continue;
      if (depositLeft(sys, ss, p, res) > 0) options.push({ p, res });
    }
  });
  if (!options.length) return no('err.nothingToMine');
  const load = (o) => state.mining.filter((a) => a.r === o.res).reduce((n, a) => n + a.n, 0);
  while (free > 0) {
    options.sort((a, b) => (state.res[a.res] + load(a) * 60) - (state.res[b.res] + load(b) * 60));
    assignDrone(state, g, options[0].p, options[0].res, 1);
    free--;
  }
  return ok();
}

/** Wiederholt die Erkundung, sobald der Tiefenscan erforscht ist. */
export function rescan(state, g) {
  const ss = state.systems[state.ship.star];
  if (state.ship.travel || !ss) return no('err.notInTransit');
  if (state.survey) return no('err.surveyRunning');
  if (ss.s >= 2) return no('err.fullySurveyed');
  if (ss.s === 1 && !derive(state).flags.deepScan) return { ok: false, msg: needTech('deepscan1') };
  state.survey = { left: 4, total: 4 };
  fx(state, 'dirty');
  return ok();
}

export function investigate(state, g, a) {
  if (state.ship.travel) return no('err.notInTransit');
  const ss = state.systems[state.ship.star];
  const sys = genSystem(g, state.ship.star);
  const an = sys.anomalies[a];
  if (!an || !ss || ss.s < 1) return no('err.notSurveyed');
  if (ss.a.includes(a)) return no('err.alreadyInvestigated');
  if (state.invest) return no('err.investRunning');
  const days = ANOMALY_TYPES[an.type].days;
  state.invest = { a, left: days, total: days };
  log(state, 'log.investStart', { what: `@anom.${an.type}`, name: sys.name }, 'nav');
  fx(state, 'dirty');
  return ok();
}

// ---------- Schiff: Module ----------

export function moduleUnlocked(state, key) {
  const def = MODULES[key];
  return !def.tech || state.tech.done.includes(def.tech);
}

const slotBusy = (state, i) => state.jobs.some((j) => j.slot === i);

export function build(state, g, i, key) {
  const slot = state.ship.slots[i];
  const def = MODULES[key];
  if (!slot || slot.m) return no('err.slotTaken');
  if (!def || def.fixed) return no('err.cantBuild');
  if (!moduleUnlocked(state, key)) return { ok: false, msg: needTech(def.tech) };
  if (!fitsBay(def, slot)) return no('err.needBay', { bay: `@bay.${def.bay}` });
  if (slotBusy(state, i)) return no('err.slotBusy');
  const cost = costAt(def, 1, derive(state).costMul);
  if (!canPay(state, cost)) return lacking(cost);
  pay(state, cost);
  state.ship.slots[i] = { ...slot, m: key, lv: 0, st: 'building', on: true };
  state.jobs.push({ type: 'build', slot: i, left: def.days, total: def.days });
  log(state, 'log.buildStart', { name: `@mod.${key}` }, 'build');
  fx(state, 'dirty');
  return ok();
}

export function upgradeInfo(state, g, i) {
  const slot = state.ship.slots[i];
  const def = slot && MODULES[slot.m];
  if (!def || slot.st !== 'ok') return bad('err.notReady');
  const cost = costAt(def, slot.lv + 1, derive(state).costMul);
  if (slot.lv >= def.max) return { ...bad('err.maxLevel'), cost: null };
  if (slot.lv >= slotMaxLv(slot, def)) return { ...bad('err.gradeLimit', { lv: slotMaxLv(slot, def) }), cost };
  if (slotBusy(state, i)) return { ...bad('err.slotBusy'), cost };
  if (!canPay(state, cost)) return { ...bad('err.lack', { cost: { $cost: cost } }), cost };
  return { ...fine, cost, days: def.days * (1 + 0.5 * slot.lv) };
}

export function upgrade(state, g, i) {
  const info = upgradeInfo(state, g, i);
  if (!info.ok) return { ok: false, msg: info.reason };
  const slot = state.ship.slots[i];
  pay(state, info.cost);
  state.jobs.push({ type: 'upgrade', slot: i, left: info.days, total: info.days });
  log(state, 'log.upgradeStart', { name: `@mod.${slot.m}`, lv: slot.lv + 1 }, 'build');
  fx(state, 'dirty');
  return ok();
}

export function repair(state, g, i) {
  const slot = state.ship.slots[i];
  const def = slot && MODULES[slot.m];
  if (!def || slot.st !== 'damaged') return no('err.nothingToRepair');
  if (slotBusy(state, i)) return no('err.repairRunning');
  const cost = repairCost(def, slot.lv);
  if (!canPay(state, cost)) return lacking(cost);
  pay(state, cost);
  const days = def.days * 0.5;
  state.jobs.push({ type: 'repair', slot: i, left: days, total: days });
  log(state, 'log.repairStart', { name: `@mod.${slot.m}` }, 'build');
  fx(state, 'dirty');
  return ok();
}

export function dismantle(state, g, i) {
  const slot = state.ship.slots[i];
  const def = slot && MODULES[slot.m];
  if (!def) return no('err.slotEmpty');
  if (def.fixed) return no('err.fixedModule');
  if (slotBusy(state, i)) return no('err.slotBusy');
  const back = costAt(def, Math.max(1, slot.lv));
  for (const [k, v] of Object.entries(back)) gain(state, k, Math.round(v * 0.5));
  state.ship.slots[i] = { ...emptySlot(), ty: slot.ty, gr: slot.gr };
  log(state, 'log.dismantled', { name: `@mod.${slot.m}` }, 'build');
  fx(state, 'dirty');
  return ok();
}

export function toggle(state, g, i) {
  const slot = state.ship.slots[i];
  const def = slot && MODULES[slot.m];
  if (!def || !def.toggle) return no('err.noToggle');
  slot.on = slot.on === false;
  fx(state, 'dirty');
  return ok();
}

export function setMetalReserve(state, g, v) {
  state.policy.metalReserve = Math.max(0, Math.min(20000, Math.round(v / 20) * 20));
  fx(state, 'dirty');
  return ok();
}

// ---------- Schiff: Modulplätze entwickeln ----------

export function bayInfo(state, g, i, type) {
  const slot = state.ship.slots[i];
  const bay = BAYS[type];
  if (!slot || !bay || type === 'core') return bad('err.cantConvert');
  if (slot.ty === 'core') return bad('err.coreSlot');
  if (slot.ty === type) return bad('err.sameBay');
  if (slotBusy(state, i)) return bad('err.slotBusy');
  if (bay.tech && !state.tech.done.includes(bay.tech)) return { ok: false, reason: needTech(bay.tech) };
  if (slot.m && MODULES[slot.m].need && MODULES[slot.m].bay !== type) return bad('err.moduleNeedsBay', { name: `@mod.${slot.m}`, bay: `@bay.${MODULES[slot.m].bay}` });
  const cost = bay.cost || { metal: 40 };
  if (!canPay(state, cost)) return { ...bad('err.lack', { cost: { $cost: cost } }), cost };
  return { ...fine, cost, days: bay.days || 6 };
}

/** Baut einen Modulplatz zu einer spezialisierten Sektion um (oder zurück zum Universalplatz). */
export function convertBay(state, g, i, type) {
  const info = bayInfo(state, g, i, type);
  if (!info.ok) return { ok: false, msg: info.reason };
  pay(state, info.cost);
  state.jobs.push({ type: 'bay', slot: i, ty: type, left: info.days, total: info.days });
  log(state, 'log.bayStart', { n: i + 1, bay: `@bay.${type}` }, 'build');
  fx(state, 'dirty');
  return ok();
}

export function gradeInfo(state, g, i) {
  const slot = state.ship.slots[i];
  if (!slot) return bad('err.cantConvert');
  const next = GRADES[(slot.gr || 1) + 1];
  if (!next) return bad('err.maxGrade');
  if (slotBusy(state, i)) return bad('err.slotBusy');
  if (!state.tech.done.includes(next.tech)) return { ok: false, reason: needTech(next.tech), cost: next.cost };
  if (!canPay(state, next.cost)) return { ...bad('err.lack', { cost: { $cost: next.cost } }), cost: next.cost };
  return { ...fine, cost: next.cost, days: next.days, gr: slot.gr + 1, maxLv: next.maxLv };
}

/** Verstärkt einen Modulplatz: höhere Ausbaustufe, höhere Modulstufen möglich. */
export function upgradeSlot(state, g, i) {
  const info = gradeInfo(state, g, i);
  if (!info.ok) return { ok: false, msg: info.reason };
  pay(state, info.cost);
  state.jobs.push({ type: 'grade', slot: i, gr: info.gr, left: info.days, total: info.days });
  log(state, 'log.gradeStart', { n: i + 1, gr: info.gr }, 'build');
  fx(state, 'dirty');
  return ok();
}

export function hullInfo(state) {
  const next = HULL_TIERS[state.ship.tier + 1];
  if (!next) return { next: null, ok: false, reason: ['err.maxHull'] };
  let reason = '';
  if (state.jobs.some((j) => j.type === 'hull')) reason = ['err.hullRunning'];
  else if (!state.tech.done.includes(next.tech)) reason = needTech(next.tech);
  else if (!canPay(state, next.cost)) reason = ['err.lack', { cost: { $cost: next.cost } }];
  return { next, tier: state.ship.tier + 1, ok: !reason, reason };
}

export function expandHull(state, g) {
  const info = hullInfo(state);
  if (!info.ok) return { ok: false, msg: info.reason };
  pay(state, info.next.cost);
  state.jobs.push({ type: 'hull', slot: -1, left: info.next.days, total: info.next.days });
  log(state, 'log.hullStart', { cls: `@hull.${info.tier}` }, 'build');
  fx(state, 'dirty');
  return ok();
}

// ---------- Werft und Dock ----------

export function shipInfo(state, g, cls) {
  const def = SHIPS[cls], d = derive(state);
  if (!def || !def.cost) return bad('err.cantBuildShip');
  if (d.yard < 1) return bad('err.needYard');
  if (!state.tech.done.includes(def.tech)) return { ok: false, reason: needTech(def.tech) };
  if (d.yard < def.yard) return bad('err.yardLevel', { lv: def.yard });
  if (state.yard) return bad('err.yardBusy');
  if (d.docksFree <= 0) return bad('err.noDock');
  if (!canPay(state, def.cost)) return { ...bad('err.lack', { cost: { $cost: def.cost } }) };
  return fine;
}

export function buildShip(state, g, cls) {
  const info = shipInfo(state, g, cls);
  if (!info.ok) return { ok: false, msg: info.reason };
  pay(state, SHIPS[cls].cost);
  state.yard = { cls, left: SHIPS[cls].days, total: SHIPS[cls].days };
  log(state, 'log.shipStart', { cls: `@shipcls.${cls}` }, 'build');
  fx(state, 'dirty');
  return ok();
}

/** Entlässt ein angedocktes Schiff. Eigene Schiffe werden abgewrackt (ein Drittel Material zurück). */
export function releaseShip(state, g, id) {
  const sh = state.docked.find((x) => x.id === id);
  if (!sh) return no('err.noSuchShip');
  state.docked = state.docked.filter((x) => x !== sh);
  for (const [k, v] of Object.entries(SHIPS[sh.cls].cost || {})) gain(state, k, Math.round(v / 3));
  log(state, 'log.shipReleased', { name: sh.name, cls: `@shipcls.${sh.cls}` }, 'info');
  fx(state, 'dirty');
  return ok();
}

// ---------- Forschung ----------

export function techStatus(state, id) {
  const t = TECH[id];
  if (state.tech.done.includes(id)) return 'done';
  if (state.tech.active === id) return 'active';
  if (!t.req.every((r) => state.tech.done.includes(r))) return 'locked';
  if (t.frags && state.quest.frags.length < t.frags) return 'locked';
  if (t.need === 'ashen' && !(state.quest.ashen >= 1)) return 'locked';
  return 'open';
}

export function setResearch(state, g, id) {
  if (!TECH[id]) return no('err.locked');
  const st = techStatus(state, id);
  if (st === 'done') return no('err.researched');
  if (st === 'locked') return no('err.locked');
  state.tech.active = id;
  if (state.tech.bank > 0) {
    state.tech.prog[id] = (state.tech.prog[id] || 0) + state.tech.bank;
    state.tech.bank = 0;
  }
  log(state, 'log.researchStart', { name: techName(id) }, 'tech');
  fx(state, 'dirty');
  return ok();
}

// ---------- Kontakte ----------

export function tradeInfo(state, g, ci) {
  const c = state.civs[ci];
  if (!c.met) return bad('err.noContact');
  if (c.rel < -5) return bad('err.tradeRefused');
  if (state.ship.travel || g.civOf[state.ship.star] !== ci) return bad('err.tradeTerritory');
  return fine;
}

/** Was ein Angebot gerade bringt (Handelsboni eingerechnet). */
export function tradeYield(state, offer) {
  const mul = derive(state).tradeMul;
  return Object.fromEntries(Object.entries(offer.get).map(([k, v]) => [k, Math.round(v * mul)]));
}

export function trade(state, g, ci, oi) {
  const info = tradeInfo(state, g, ci);
  if (!info.ok) return { ok: false, msg: info.reason };
  const offer = CIVS[ci].trade[oi];
  if (!offer) return no('err.noOffer');
  if (!canPay(state, offer.give)) return lacking(offer.give);
  const get = tradeYield(state, offer);
  pay(state, offer.give);
  for (const [k, v] of Object.entries(get)) gain(state, k, v);
  state.civs[ci].rel = Math.min(100, state.civs[ci].rel + 1);
  log(state, 'log.trade', { civ: `@civ.${CIVS[ci].id}`, give: { $cost: offer.give }, get: { $cost: get } }, 'info');
  fx(state, 'dirty');
  return ok();
}

// ---------- Diplomatie ----------

const inTerritory = (state, g, ci) => !state.ship.travel && g.civOf[state.ship.star] === ci;

export function shiftRel(state, ci, delta) {
  const c = state.civs[ci];
  const before = relTier(c.rel);
  c.rel = Math.max(-100, Math.min(100, c.rel + delta));
  const after = relTier(c.rel);
  if (after.id !== before.id) log(state, 'log.relChange', { civ: `@civ.${CIVS[ci].id}`, tier: `@rel.${after.id}` }, delta > 0 ? 'good' : 'bad');
}

/** Funkbotschaft: kostet nichts, wirkt wenig, geht von überall. */
export function hail(state, g, ci) {
  const c = state.civs[ci];
  if (!c.met) return no('err.noContact');
  const wait = Math.ceil(30 - (state.day - c.hail));
  if (wait > 0) return no('err.hailWait', { n: wait });
  c.hail = state.day;
  shiftRel(state, ci, 2 + derive(state).diplomacy / 10);
  log(state, 'log.hail', { civ: `@civ.${CIVS[ci].id}` }, 'info');
  fx(state, 'dirty');
  return ok();
}

export function giftInfo(state, g, ci) {
  const c = state.civs[ci];
  if (!c.met) return bad('err.noContact');
  if (!inTerritory(state, g, ci)) return bad('err.giftTerritory');
  const wait = Math.ceil(GIFT_COOLDOWN - (state.day - c.gift));
  if (wait > 0) return bad('err.giftWait', { n: wait });
  return fine;
}

export function gift(state, g, ci, res) {
  const info = giftInfo(state, g, ci);
  if (!info.ok) return { ok: false, msg: info.reason };
  if (!RES[res] || (state.res[res] || 0) < GIFT_SIZE) return lacking({ [RES[res] ? res : 'metal']: GIFT_SIZE });
  state.res[res] -= GIFT_SIZE;
  state.civs[ci].gift = state.day;
  const liked = CIVS[ci].likes === res;
  log(state, liked ? 'log.giftLiked' : 'log.gift', { civ: `@civ.${CIVS[ci].id}`, n: GIFT_SIZE, res: `@res.${res}` }, 'info');
  shiftRel(state, ci, liked ? 12 : 6);
  fx(state, 'dirty');
  return ok();
}

export function guestInfo(state, g, ci) {
  const def = CIVS[ci], c = state.civs[ci], d = derive(state);
  if (!def.guest) return bad('err.noGuest');
  if (state.guests.includes(ci)) return bad('err.guestAboard');
  if (!c.met) return bad('err.noContact');
  if (c.rel < GUEST_MIN_REL) return bad('err.guestRel', { n: GUEST_MIN_REL });
  if (!inTerritory(state, g, ci)) return bad('err.guestTerritory');
  if (d.aboard + def.guest.size > d.berths) return bad('err.guestBerths', { need: def.guest.size, free: Math.max(0, d.berths - d.aboard) });
  return fine;
}

export function takeAboard(state, g, ci) {
  const info = guestInfo(state, g, ci);
  if (!info.ok) return { ok: false, msg: info.reason };
  state.guests.push(ci);
  shiftRel(state, ci, 5);
  log(state, 'log.guestAboard', { name: `@civ.${CIVS[ci].id}.guest`, n: CIVS[ci].guest.size }, 'good');
  fx(state, 'dirty');
  return ok();
}

export function dismissGuests(state, g, ci) {
  if (!state.guests.includes(ci)) return no('err.guestNotAboard');
  state.guests = state.guests.filter((x) => x !== ci);
  shiftRel(state, ci, -8);
  log(state, 'log.guestLeft', { name: `@civ.${CIVS[ci].id}.guest` }, 'info');
  fx(state, 'dirty');
  return ok();
}

// ---------- Charaktere ----------

const findChar = (state, id) => state.chars.find((c) => c.id === id);
export const RECRUIT_COST = { supplies: 40 };
export const RECRUIT_WAIT = 12;

export function recruitInfo(state) {
  const d = derive(state);
  if (state.chars.length >= MAX_CHARS) return bad('err.charMax', { n: MAX_CHARS });
  if (state.chars.length >= d.charCap) return bad('err.charCap', { n: d.charCap });
  const wait = Math.ceil(RECRUIT_WAIT - (state.day - state.threat.recruit));
  if (wait > 0) return bad('err.recruitWait', { n: wait });
  if (!canPay(state, RECRUIT_COST)) return bad('err.lack', { cost: { $cost: RECRUIT_COST } });
  return fine;
}

/** Fügt einen fertigen Charakter hinzu (Ereignisse, Beförderungen). */
export function addChar(state, seedSalt = 0) {
  if (state.chars.length >= MAX_CHARS) return null;
  state.cc = (state.cc | 0) + 1;
  const c = randomOfficer(hash32(state.seed, 9000 + state.cc * 31 + seedSalt), null);
  c.id = `c${state.cc}-${c.id.slice(2)}`;
  state.chars.push(c);
  fx(state, 'dirty');
  return c;
}

/** Befördert jemanden aus der Besatzung in den Stab (Reserve, ohne Posten). */
export function recruit(state, g) {
  const info = recruitInfo(state);
  if (!info.ok) return { ok: false, msg: info.reason };
  pay(state, RECRUIT_COST);
  state.threat.recruit = state.day;
  const c = addChar(state);
  log(state, 'log.recruit', { name: c.name, bg: `@bg.${c.bg}` }, 'good');
  return ok();
}

/** Setzt einen Charakter auf einen Posten (oder mit null in die Reserve). Wer dort saß, geht in die Reserve. */
export function assignPost(state, g, id, postId) {
  const c = findChar(state, id);
  if (!c) return no('err.noSuchChar');
  if (postId && !POSTS.some((p) => p.id === postId)) return no('err.noSuchPost');
  if (postId) for (const o of state.chars) if (o.post === postId) o.post = null;
  c.post = postId || null;
  fx(state, 'dirty');
  return ok();
}

export function dismissChar(state, g, id) {
  const c = findChar(state, id);
  if (!c) return no('err.noSuchChar');
  if (state.chars.length <= 1) return no('err.lastChar');
  for (const it of Object.values(c.inv)) if (it) addItem(state, it);
  state.chars = state.chars.filter((x) => x !== c);
  log(state, 'log.charLeft', { name: c.name }, 'info');
  fx(state, 'dirty');
  return ok();
}

/** Übernimmt Änderungen aus dem Charakter-Editor (Name, Werdegang, Eigenschaften, Aussehen). */
export function editChar(state, g, id, data) {
  const c = findChar(state, id);
  if (!c || !data) return no('err.noSuchChar');
  if (typeof data.name === 'string' && data.name.trim()) c.name = data.name.trim().slice(0, 40);
  if (Number.isInteger(data.rank) && data.rank >= 0 && data.rank < RANKS) c.rank = data.rank;
  if (BACKGROUNDS.some((b) => b.id === data.bg)) c.bg = data.bg;
  if (Array.isArray(data.traits)) {
    const tr = [...new Set(data.traits)].filter((t) => TRAITS.some((x) => x.id === t)).slice(0, 2);
    if (tr.length === 2) c.traits = tr;
  }
  if (data.portrait) for (const [k, n] of Object.entries(PORTRAIT_RANGES)) if (Number.isInteger(data.portrait[k])) c.portrait[k] = Math.min(n - 1, Math.max(0, data.portrait[k]));
  if (typeof data.img === 'boolean') c.img = data.img;
  fx(state, 'dirty');
  return ok();
}

// ---------- Ausrüstung ----------

export function itemInfo(state, g, itemId) {
  const it = ITEMS[itemId], d = derive(state);
  if (!it || !it.cost) return bad('err.cantCraft');
  if (it.tech && !state.tech.done.includes(it.tech)) return { ok: false, reason: needTech(it.tech) };
  if (it.slot === 'implant' && d.cyber < 1) return bad('err.needCyberlab');
  if (d.assemble <= 0) return bad('err.needAssembler');
  if (!canPay(state, it.cost)) return bad('err.lack', { cost: { $cost: it.cost } });
  return fine;
}

/** Stellt ein Ausrüstungsstück her; es landet im Schiffsmagazin. */
export function craft(state, g, itemId) {
  const info = itemInfo(state, g, itemId);
  if (!info.ok) return { ok: false, msg: info.reason };
  pay(state, ITEMS[itemId].cost);
  addItem(state, itemId);
  log(state, 'log.crafted', { name: `@item.${itemId}` }, 'build');
  fx(state, 'dirty');
  return ok();
}

/** Legt einem Charakter ein Stück aus dem Magazin an; `itemId` null legt ab. */
export function equip(state, g, id, slot, itemId) {
  const c = findChar(state, id);
  if (!c || !INV_SLOTS.includes(slot)) return no('err.noSuchChar');
  if (itemId) {
    const it = ITEMS[itemId];
    if (!it || it.slot !== slotKind(slot)) return no('err.wrongSlot');
    if (!(state.locker[itemId] > 0)) return no('err.notInLocker');
    if (slot === 'implant2' && !derive(state).flags.implant2) return { ok: false, msg: needTech('implants2') };
    if (it.slot === 'implant' && derive(state).cyber < 1) return no('err.needCyberlab');
    state.locker[itemId]--;
    if (!state.locker[itemId]) delete state.locker[itemId];
  }
  if (c.inv[slot]) addItem(state, c.inv[slot]);
  c.inv[slot] = itemId || null;
  fx(state, 'dirty');
  return ok();
}
