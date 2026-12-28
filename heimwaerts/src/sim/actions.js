// Spieleraktionen. Jede Funktion hat die Form aktion(state, g, ...argumente),
// prüft selbst, ob sie erlaubt ist, und liefert { ok, msg }. Die Oberfläche ruft nur diese Funktionen auf und
// verändert den Spielstand nie direkt.

import { derive } from './derive.js';
import { genSystem, depositLeft, dist, ANOMALY_TYPES } from './galaxy.js';
import { MODULES, HULL_TIERS, costAt, repairCost } from '../data/modules.js';
import { TECH } from '../data/tech.js';
import { RES, FUEL_PER_LY } from '../data/resources.js';
import { CIVS, relTier, GIFT_SIZE, GIFT_COOLDOWN, GUEST_MIN_REL } from '../data/civs.js';
import { canPay, pay, log, fx, gain } from './sim.js';

const ok = (msg = '') => ({ ok: true, msg });
const no = (msg) => ({ ok: false, msg });

export function costText(cost) {
  return Object.entries(cost || {}).map(([k, v]) => `${v} ${RES[k].name}`).join(', ');
}

// ---------- Reise ----------

export function jumpInfo(state, g, target) {
  const d = derive(state);
  const from = state.ship.star;
  const ly = dist(g, from, target);
  const fuel = Math.ceil(ly * FUEL_PER_LY * d.fuelMul);
  const days = ly / d.speed;
  let reason = '';
  if (target === from) reason = 'Hier befindet sich das Schiff.';
  else if (state.ship.travel) reason = 'Das Schiff ist bereits im Transit.';
  else if (!d.driveOk) reason = 'Der Sprungantrieb ist beschädigt.';
  else if (ly > d.range) reason = `Außer Reichweite (${Math.round(ly)} von ${Math.round(d.range)} Lj).`;
  else if (state.res.fuel < fuel) reason = `Zu wenig Deuterium (${fuel} nötig).`;
  else if (state.invest) reason = 'Eine Untersuchung läuft noch.';
  return { ly, fuel, days, range: d.range, ok: !reason, reason };
}

export function jump(state, g, target) {
  const info = jumpInfo(state, g, target);
  if (!info.ok) return no(info.reason);
  state.res.fuel -= info.fuel;
  state.ship.travel = { from: state.ship.star, to: target, t: 0, dur: Math.max(0.5, info.days) };
  state.mining = [];
  state.survey = null;
  log(state, `Sprung eingeleitet: ${Math.round(info.ly)} Lichtjahre, Ankunft in ${info.days.toFixed(1)} Tagen.`, 'nav');
  fx(state, 'dirty');
  return ok();
}

// ---------- Abbau ----------

export function dronesFree(state) {
  const used = state.mining.reduce((n, a) => n + a.n, 0);
  return derive(state).drones - used;
}

export function assignDrone(state, g, p, res, delta) {
  if (state.ship.travel) return no('Im Transit ist kein Abbau möglich.');
  const ss = state.systems[state.ship.star];
  if (!ss || ss.s < 1) return no('Das System ist noch nicht erkundet.');
  const sys = genSystem(g, state.ship.star);
  if (res === 'exotic' && !derive(state).flags.exoticMining) return no('Benötigt die Technologie „Exotenfallen".');
  let a = state.mining.find((x) => x.p === p && x.r === res);
  if (delta > 0) {
    if (depositLeft(sys, ss, p, res) <= 0) return no('Das Vorkommen ist erschöpft.');
    if (dronesFree(state) < delta) return no('Keine freie Drohne. Baue Drohnenhangars aus.');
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
  if (state.ship.travel || !ss || ss.s < 1) return no('Das System ist noch nicht erkundet.');
  const sys = genSystem(g, state.ship.star);
  const d = derive(state);
  let free = dronesFree(state);
  if (free <= 0) return no('Keine freie Drohne.');
  const options = [];
  sys.planets.forEach((pl, p) => {
    for (const res of Object.keys({ ...pl.dep, ...(ss.s >= 2 ? pl.hidden : {}) })) {
      if (res === 'exotic' && !d.flags.exoticMining) continue;
      if (depositLeft(sys, ss, p, res) > 0) options.push({ p, res });
    }
  });
  if (!options.length) return no('Hier gibt es nichts abzubauen.');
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
  if (state.ship.travel || !ss) return no('Im Transit nicht möglich.');
  if (state.survey) return no('Die Erkundung läuft bereits.');
  if (ss.s >= 2) return no('Dieses System ist bereits vollständig erkundet.');
  if (ss.s === 1 && !derive(state).flags.deepScan) return no('Benötigt die Technologie „Tiefenscan".');
  state.survey = { left: 4, total: 4 };
  fx(state, 'dirty');
  return ok();
}

export function investigate(state, g, a) {
  if (state.ship.travel) return no('Im Transit nicht möglich.');
  const ss = state.systems[state.ship.star];
  const sys = genSystem(g, state.ship.star);
  const an = sys.anomalies[a];
  if (!an || !ss || ss.s < 1) return no('Das System ist noch nicht erkundet.');
  if (ss.a.includes(a)) return no('Bereits untersucht.');
  if (state.invest) return no('Es läuft bereits eine Untersuchung.');
  const days = ANOMALY_TYPES[an.type].days;
  state.invest = { a, left: days, total: days };
  log(state, `Untersuchung begonnen: ${ANOMALY_TYPES[an.type].name} im System ${sys.name}.`, 'nav');
  fx(state, 'dirty');
  return ok();
}

// ---------- Schiff ----------

export function moduleUnlocked(state, key) {
  const def = MODULES[key];
  return !def.tech || state.tech.done.includes(def.tech);
}

const slotBusy = (state, i) => state.jobs.some((j) => j.slot === i);

export function build(state, g, i, key) {
  const slot = state.ship.slots[i];
  const def = MODULES[key];
  if (!slot || slot.m) return no('Dieser Platz ist belegt.');
  if (!def || def.fixed) return no('Dieses Modul kann nicht gebaut werden.');
  if (!moduleUnlocked(state, key)) return no(`Benötigt die Technologie „${TECH[def.tech].name}".`);
  const cost = costAt(def, 1);
  if (!canPay(state, cost)) return no(`Es fehlen Ressourcen (${costText(cost)}).`);
  pay(state, cost);
  state.ship.slots[i] = { m: key, lv: 0, st: 'building', on: true };
  state.jobs.push({ type: 'build', slot: i, left: def.days, total: def.days });
  log(state, `Bau begonnen: ${def.name}.`, 'build');
  fx(state, 'dirty');
  return ok();
}

export function upgrade(state, g, i) {
  const slot = state.ship.slots[i];
  const def = slot && MODULES[slot.m];
  if (!def || slot.st !== 'ok') return no('Das Modul ist nicht betriebsbereit.');
  if (slot.lv >= def.max) return no('Maximale Stufe erreicht.');
  if (slotBusy(state, i)) return no('An diesem Modul wird bereits gearbeitet.');
  const cost = costAt(def, slot.lv + 1);
  if (!canPay(state, cost)) return no(`Es fehlen Ressourcen (${costText(cost)}).`);
  pay(state, cost);
  const days = def.days * (1 + 0.5 * slot.lv);
  state.jobs.push({ type: 'upgrade', slot: i, left: days, total: days });
  log(state, `Ausbau begonnen: ${def.name} auf Stufe ${slot.lv + 1}.`, 'build');
  fx(state, 'dirty');
  return ok();
}

export function repair(state, g, i) {
  const slot = state.ship.slots[i];
  const def = slot && MODULES[slot.m];
  if (!def || slot.st !== 'damaged') return no('Hier gibt es nichts zu reparieren.');
  if (slotBusy(state, i)) return no('Die Reparatur läuft bereits.');
  const cost = repairCost(def, slot.lv);
  if (!canPay(state, cost)) return no(`Es fehlen Ressourcen (${costText(cost)}).`);
  pay(state, cost);
  const days = def.days * 0.5;
  state.jobs.push({ type: 'repair', slot: i, left: days, total: days });
  log(state, `Reparatur begonnen: ${def.name}.`, 'build');
  fx(state, 'dirty');
  return ok();
}

export function dismantle(state, g, i) {
  const slot = state.ship.slots[i];
  const def = slot && MODULES[slot.m];
  if (!def) return no('Dieser Platz ist leer.');
  if (def.fixed) return no('Dieses Modul gehört fest zum Schiff.');
  if (slotBusy(state, i)) return no('An diesem Modul wird gerade gearbeitet.');
  const back = costAt(def, Math.max(1, slot.lv));
  for (const [k, v] of Object.entries(back)) gain(state, k, Math.round(v * 0.5));
  state.ship.slots[i] = { m: null, lv: 0, st: 'empty', on: true };
  log(state, `${def.name} demontiert. Die Hälfte des Materials wurde zurückgewonnen.`, 'build');
  fx(state, 'dirty');
  return ok();
}

export function toggle(state, g, i) {
  const slot = state.ship.slots[i];
  const def = slot && MODULES[slot.m];
  if (!def || !def.toggle) return no('Dieses Modul lässt sich nicht abschalten.');
  slot.on = slot.on === false;
  fx(state, 'dirty');
  return ok();
}

export function setMetalReserve(state, g, v) {
  state.policy.metalReserve = Math.max(0, Math.min(5000, Math.round(v / 20) * 20));
  fx(state, 'dirty');
  return ok();
}

export function hullInfo(state) {
  const next = HULL_TIERS[state.ship.tier + 1];
  if (!next) return { next: null, ok: false, reason: 'Die größte Ausbaustufe ist erreicht.' };
  let reason = '';
  if (state.jobs.some((j) => j.type === 'hull')) reason = 'Der Ausbau läuft bereits.';
  else if (!state.tech.done.includes(next.tech)) reason = `Benötigt die Technologie „${TECH[next.tech].name}".`;
  else if (!canPay(state, next.cost)) reason = 'Es fehlen Ressourcen.';
  return { next, ok: !reason, reason };
}

export function expandHull(state, g) {
  const info = hullInfo(state);
  if (!info.ok) return no(info.reason);
  pay(state, info.next.cost);
  state.jobs.push({ type: 'hull', slot: -1, left: info.next.days, total: info.next.days });
  log(state, `Hüllenausbau begonnen: ${info.next.name} (${info.next.cls}).`, 'build');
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
  return 'open';
}

export function setResearch(state, g, id) {
  const st = techStatus(state, id);
  if (st === 'done') return no('Bereits erforscht.');
  if (st === 'locked') return no('Die Voraussetzungen fehlen noch.');
  state.tech.active = id;
  if (state.tech.bank > 0) {
    state.tech.prog[id] = (state.tech.prog[id] || 0) + state.tech.bank;
    state.tech.bank = 0;
  }
  log(state, `Neues Forschungsprojekt: ${TECH[id].name}.`, 'tech');
  fx(state, 'dirty');
  return ok();
}

// ---------- Kontakte ----------

export function tradeInfo(state, g, ci) {
  const c = state.civs[ci];
  if (!c.met) return { ok: false, reason: 'Noch kein Kontakt.' };
  if (c.rel < -5) return { ok: false, reason: 'Sie verweigern den Handel.' };
  if (state.ship.travel || g.civOf[state.ship.star] !== ci) return { ok: false, reason: 'Handel ist nur in ihrem Hoheitsgebiet möglich.' };
  return { ok: true, reason: '' };
}

export function trade(state, g, ci, oi) {
  const info = tradeInfo(state, g, ci);
  if (!info.ok) return no(info.reason);
  const offer = CIVS[ci].trade[oi];
  if (!offer) return no('Dieses Angebot gibt es nicht.');
  if (!canPay(state, offer.give)) return no(`Es fehlen Ressourcen (${costText(offer.give)}).`);
  pay(state, offer.give);
  for (const [k, v] of Object.entries(offer.get)) gain(state, k, v);
  state.civs[ci].rel = Math.min(100, state.civs[ci].rel + 1);
  log(state, `Handel mit ${CIVS[ci].name}: ${costText(offer.give)} gegen ${costText(offer.get)}.`, 'info');
  fx(state, 'dirty');
  return ok();
}

// ---------- Diplomatie ----------

const inTerritory = (state, g, ci) => !state.ship.travel && g.civOf[state.ship.star] === ci;

function shiftRel(state, ci, delta) {
  const c = state.civs[ci];
  const before = relTier(c.rel);
  c.rel = Math.max(-100, Math.min(100, c.rel + delta));
  const after = relTier(c.rel);
  if (after.id !== before.id) log(state, `Verhältnis zu ${CIVS[ci].name}: jetzt „${after.name}".`, delta > 0 ? 'good' : 'bad');
}

/** Funkbotschaft: kostet nichts, wirkt wenig, geht von überall. */
export function hail(state, g, ci) {
  const c = state.civs[ci];
  if (!c.met) return no('Noch kein Kontakt.');
  const wait = Math.ceil(30 - (state.day - c.hail));
  if (wait > 0) return no(`Die letzte Botschaft ist noch unbeantwortet (${wait} Tage).`);
  c.hail = state.day;
  shiftRel(state, ci, 2 + derive(state).m.diplomacy / 10);
  log(state, `Botschaft an ${CIVS[ci].name} gesendet.`, 'info');
  fx(state, 'dirty');
  return ok();
}

export function giftInfo(state, g, ci) {
  const c = state.civs[ci];
  if (!c.met) return { ok: false, reason: 'Noch kein Kontakt.' };
  if (!inTerritory(state, g, ci)) return { ok: false, reason: 'Geschenke lassen sich nur in ihrem Hoheitsgebiet übergeben.' };
  const wait = Math.ceil(GIFT_COOLDOWN - (state.day - c.gift));
  if (wait > 0) return { ok: false, reason: `Das nächste Geschenk wird in ${wait} Tagen angenommen.` };
  return { ok: true, reason: '' };
}

export function gift(state, g, ci, res) {
  const info = giftInfo(state, g, ci);
  if (!info.ok) return no(info.reason);
  if (!RES[res] || (state.res[res] || 0) < GIFT_SIZE) return no(`Dafür fehlen ${GIFT_SIZE} ${RES[res] ? RES[res].name : 'Einheiten'}.`);
  state.res[res] -= GIFT_SIZE;
  state.civs[ci].gift = state.day;
  const liked = CIVS[ci].likes === res;
  log(state, `Geschenk an ${CIVS[ci].name}: ${GIFT_SIZE} ${RES[res].name}.${liked ? ' Es wird mit sichtlicher Freude angenommen.' : ''}`, 'info');
  shiftRel(state, ci, liked ? 12 : 6);
  fx(state, 'dirty');
  return ok();
}

export function guestInfo(state, g, ci) {
  const def = CIVS[ci], c = state.civs[ci], d = derive(state);
  if (!def.guest) return { ok: false, reason: 'Dieses Volk entsendet niemanden.' };
  if (state.guests.includes(ci)) return { ok: false, reason: 'Das Kontingent ist bereits an Bord.' };
  if (!c.met) return { ok: false, reason: 'Noch kein Kontakt.' };
  if (c.rel < GUEST_MIN_REL) return { ok: false, reason: `Erst bei freundlichem Verhältnis (ab ${GUEST_MIN_REL}).` };
  if (!inTerritory(state, g, ci)) return { ok: false, reason: 'Die Aufnahme ist nur in ihrem Hoheitsgebiet möglich.' };
  if (d.aboard + def.guest.size > d.berths) return { ok: false, reason: `Zu wenig Quartiere (${def.guest.size} Plätze nötig, ${Math.max(0, d.berths - d.aboard)} frei).` };
  return { ok: true, reason: '' };
}

export function takeAboard(state, g, ci) {
  const info = guestInfo(state, g, ci);
  if (!info.ok) return no(info.reason);
  state.guests.push(ci);
  shiftRel(state, ci, 5);
  log(state, `${CIVS[ci].guest.name} an Bord genommen (${CIVS[ci].guest.size} Köpfe). ${CIVS[ci].guest.text}.`, 'good');
  fx(state, 'dirty');
  return ok();
}

export function dismissGuests(state, g, ci) {
  if (!state.guests.includes(ci)) return no('Dieses Kontingent ist nicht an Bord.');
  state.guests = state.guests.filter((x) => x !== ci);
  shiftRel(state, ci, -8);
  log(state, `${CIVS[ci].guest.name} hat das Schiff verlassen.`, 'info');
  fx(state, 'dirty');
  return ok();
}
