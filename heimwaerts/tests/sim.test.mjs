// Tests für den Simulationskern. Start: `npm test` im Ordner heimwaerts/.
import test from 'node:test';
import assert from 'node:assert/strict';

import { buildGalaxy, genSystem, reachable, dist, BASE_RANGE, GALAXY_RADIUS, starName } from '../src/sim/galaxy.js';
import { newGame, serialize, deserialize } from '../src/sim/state.js';
import { step, enterSystem, STEP } from '../src/sim/sim.js';
import { derive } from '../src/sim/derive.js';
import * as act from '../src/sim/actions.js';
import { buildEvent, chooseEvent, EVENTS } from '../src/sim/events.js';
import { TECH, TECH_LINES, BRANCHES, MOD_FLAT, techCost } from '../src/data/tech.js';
import { MODULES, HULL_TIERS, BAYS, GRADES, CATEGORIES } from '../src/data/modules.js';
import { MOD_KEYS } from '../src/sim/derive.js';
import { POSTS, BACKGROUNDS, TRAITS, MAX_CHARS } from '../src/data/crew.js';
import { ITEMS, INV_SLOTS } from '../src/data/items.js';
import { SHIPS } from '../src/data/ships.js';
import { CIVS } from '../src/data/civs.js';
import { RES } from '../src/data/resources.js';
import { OBJECTIVES } from '../src/sim/quest.js';
import { describeShipInterior, describeSurface, heightAt, homeRoom } from '../src/world/scene.js';
import { t, tx, setLang, languages } from '../src/i18n/index.js';
import { dictionary } from '../src/core/i18n.js';

const SEED = 20387;
const g = buildGalaxy(SEED);

function start(seed = SEED, galaxy = g) {
  const s = newGame({ seed });
  enterSystem(s, galaxy, galaxy.start);
  s.event = null;
  return s;
}

function run(s, days, galaxy = g) {
  for (let t = 0; t < days; t += STEP) {
    if (s.event) chooseEvent(s, galaxy, buildEvent(s, galaxy), 0);
    step(s, galaxy, STEP);
  }
}

test('Galaxie: 10.000 Sterne, deterministisch, innerhalb des Radius', () => {
  assert.equal(g.count, 10000);
  const g2 = buildGalaxy(SEED);
  assert.deepEqual(Array.from(g.x.slice(0, 50)), Array.from(g2.x.slice(0, 50)));
  assert.equal(g.start, g2.start);
  assert.deepEqual(g.beacons, g2.beacons);
  for (let i = 0; i < g.count; i++) assert.ok(Math.hypot(g.x[i], g.y[i]) <= GALAXY_RADIUS + 1);
  assert.notEqual(buildGalaxy(SEED + 1).x[10], g.x[10]);
});

test('Galaxie: Kampagne ist auf mehreren Seeds lösbar', () => {
  for (const seed of [SEED, 1, 42, 777, 123456, 987654321]) {
    const gg = seed === SEED ? g : buildGalaxy(seed);
    assert.equal(new Set(gg.beacons).size, 5, `fünf verschiedene Leitfeuer (Seed ${seed})`);
    assert.ok(gg.beacons.every((b) => b >= 0));
    const near = reachable(gg, gg.start, BASE_RANGE);
    assert.ok(near[gg.beacons[0]], `erstes Leitfeuer mit Startantrieb erreichbar (Seed ${seed})`);
    assert.ok(near[gg.civs[0].home], `erste Zivilisation mit Startantrieb erreichbar (Seed ${seed})`);
    const far = reachable(gg, gg.start, BASE_RANGE * 2.25); // nach d1 + d3 + d4
    for (const b of gg.beacons) assert.ok(far[b], `Leitfeuer erreichbar (Seed ${seed})`);
    assert.ok(far[gg.gate], `Tor erreichbar (Seed ${seed})`);
    assert.equal(gg.civs.length, 8);
    assert.equal(new Set(gg.civs.map((c) => c.home)).size, 8);
  }
});

test('Systeme: stabil und mit Inhalt', () => {
  const a = genSystem(g, 1234), b = genSystem(buildGalaxy(SEED), 1234);
  assert.equal(a.name, b.name);
  assert.deepEqual(a.planets.map((p) => p.type), b.planets.map((p) => p.type));
  const home = genSystem(g, g.start);
  assert.equal(home.planets.length, 5);
  assert.ok(home.planets.some((p) => p.dep.ore) && home.planets.some((p) => p.dep.gas));
  assert.equal(genSystem(g, g.beacons[2]).anomalies[0].type, 'beacon');
  assert.equal(starName(g, g.gate), 'Oculus');
  let anomalies = 0;
  for (let i = 0; i < 2000; i++) anomalies += genSystem(g, i).anomalies.length;
  assert.ok(anomalies > 200 && anomalies < 900, `Anomalien in 2000 Systemen: ${anomalies}`);
});

test('Daten: Technologien und Module verweisen auf Existierendes', () => {
  for (const [id, t] of Object.entries(TECH)) {
    for (const r of t.req) assert.ok(TECH[r], `${id} verlangt ${r}`);
    for (const r of t.req) assert.ok(TECH[r].tier <= t.tier, `${id}: Voraussetzung ${r} liegt nicht später`);
    for (const k of Object.keys(t.mods)) assert.ok(MOD_KEYS.includes(k), `${id}: unbekannter Bonus ${k}`);
    assert.ok(techCost(id) > 0 && BRANCHES.some((b) => b.id === t.branch), id);
  }
  for (const k of MOD_FLAT) assert.ok(MOD_KEYS.includes(k), k);
  for (const [k, m] of Object.entries(MODULES)) {
    if (m.tech) assert.ok(TECH[m.tech], `${k} verlangt ${m.tech}`);
    assert.ok(BAYS[m.bay] && (m.bay === 'core' || CATEGORIES.includes(m.cat)), k);
  }
  for (const h of HULL_TIERS.slice(1)) assert.ok(TECH[h.tech]);
  for (const b of Object.values(BAYS)) if (b.tech) assert.ok(TECH[b.tech]);
  for (const gr of GRADES.slice(2)) assert.ok(TECH[gr.tech]);
  for (const [k, sh] of Object.entries(SHIPS)) if (sh.tech) assert.ok(TECH[sh.tech], k);
  for (const [k, it] of Object.entries(ITEMS)) {
    if (it.tech) assert.ok(TECH[it.tech], k);
    for (const m of Object.keys(it.mods)) assert.ok(MOD_KEYS.includes(m), `${k}: ${m}`);
  }
  for (const list of [BACKGROUNDS, TRAITS]) for (const x of list) for (const m of Object.keys(x.mods)) assert.ok(MOD_KEYS.includes(m), `${x.id}: ${m}`);
  for (const p of POSTS) assert.ok(MOD_KEYS.includes(p.mod) && (!p.also || MOD_KEYS.includes(p.also)), p.id);
  for (const kind of ['intro', 'artifact', 'derelict', 'ruins', 'signal', 'hazard', 'beacon', 'gate', 'firstContact', 'patrol', 'meteor', 'drift', 'crew',
    'pirates', 'ashenWake', 'ashenHunter', 'yacht', 'survivor', 'allyEscort', 'recruit']) assert.ok(EVENTS[kind], kind);
});

test('Technologiebaum: weit über 250 Technologien in Entwicklungsstufen, alles erreichbar', () => {
  const n = Object.keys(TECH).length;
  assert.ok(n > 300, `${n} Technologien`);
  assert.ok(Object.values(TECH_LINES).filter((l) => l.stages >= 3).length > 60, 'viele Linien mit drei und mehr Stufen');
  for (const b of BRANCHES) assert.ok(Object.values(TECH).filter((x) => x.branch === b.id).length >= 20, b.id);
  // Mit allen Fragmenten und erwachter Aschenflotte muss sich jede Technologie erforschen lassen
  const s = start();
  s.quest.frags = [0, 1, 2, 3, 4]; s.quest.ashen = 1;
  s.ship.slots.find((x) => x.m === 'drive').st = 'ok';
  let progress = true;
  while (progress) {
    progress = false;
    for (const id of Object.keys(TECH)) if (act.techStatus(s, id) === 'open') { s.tech.done.push(id); progress = true; }
  }
  assert.equal(s.tech.done.length, n, 'keine Technologie ist unerreichbar');
  const d = derive(s);
  for (const [k, v] of Object.entries(d)) if (typeof v === 'number') assert.ok(Number.isFinite(v), k);
  assert.ok(d.range > BASE_RANGE * 3 && d.fuelMul > 0.2 && d.costMul >= 0.5 && d.upkeepMul >= 0.3);
});

test('Start: Erkundung, Abbau, Reparatur, Forschung', () => {
  const s = start();
  assert.equal(derive(s).driveOk, false);
  run(s, 6);
  assert.equal(s.systems[g.start].s, 1, 'Heimatsystem erkundet');
  assert.ok(act.autoAssign(s, g).ok);
  assert.equal(act.dronesFree(s), 0);
  const ore0 = s.res.ore;
  run(s, 5);
  assert.ok(s.res.ore > ore0 || s.res.gas > 0 || s.res.crystal > 25, 'Drohnen fördern');

  const drive = s.ship.slots.findIndex((x) => x.m === 'drive');
  assert.ok(act.repair(s, g, drive).ok);
  assert.equal(act.repair(s, g, drive).ok, false, 'keine doppelte Reparatur');
  run(s, 12);
  assert.equal(s.ship.slots[drive].st, 'ok');
  assert.ok(derive(s).range > 0);

  const lab = s.ship.slots.findIndex((x) => x.m === 'lab');
  assert.ok(act.repair(s, g, lab).ok);
  run(s, 10);
  assert.ok(act.setResearch(s, g, 'coil1').ok);
  assert.equal(act.setResearch(s, g, 'coil2').ok, false, 'Stufe II ist noch gesperrt');
  run(s, 60);
  assert.ok(s.tech.done.includes('coil1'), 'Sprungspulen I erforscht');
  assert.ok(Math.abs(derive(s).range - BASE_RANGE * 1.12) < 1);
  assert.equal(act.techStatus(s, 'coil2'), 'open');
  assert.ok(s.quest.done.survey && s.quest.done.mine && s.quest.done.drive);
});

test('Sprung: Reichweite, Treibstoff, Ankunft', () => {
  const s = start();
  s.ship.slots.find((x) => x.m === 'drive').st = 'ok';
  let target = -1, farAway = -1;
  for (let i = 0; i < g.count; i++) {
    const d = dist(g, g.start, i);
    if (i !== g.start && d < BASE_RANGE && target < 0) target = i;
    if (d > BASE_RANGE * 2 && farAway < 0) farAway = i;
  }
  assert.equal(act.jump(s, g, farAway).ok, false);
  const fuel = s.res.fuel;
  assert.ok(act.jump(s, g, target).ok);
  assert.ok(s.res.fuel < fuel);
  assert.equal(act.jump(s, g, target).ok, false, 'kein Sprung im Transit');
  run(s, 12);
  assert.equal(s.ship.star, target);
  assert.equal(s.ship.travel, null);
  assert.ok(s.systems[target]);
  assert.equal(s.stats.jumps, 1);
});

test('Bauen, Ausbauen, Hülle erweitern', () => {
  const s = start();
  const empty = s.ship.slots.findIndex((x) => !x.m);
  assert.equal(act.build(s, g, empty, 'weapons').ok, false, 'Waffen brauchen Technologie');
  assert.ok(act.build(s, g, empty, 'storage').ok);
  run(s, 10);
  assert.equal(s.ship.slots[empty].st, 'ok');
  assert.ok(derive(s).cap > 1000);
  assert.equal(act.expandHull(s, g).ok, false);
  s.tech.done.push('print1', 'frame1');
  Object.assign(s.res, { metal: 900, parts: 600 });
  assert.ok(act.expandHull(s, g).ok);
  run(s, 40);
  assert.equal(s.ship.tier, 1);
  assert.equal(s.ship.slots.length, HULL_TIERS[1].slots);
  assert.equal(act.dismantle(s, g, 0).ok, false, 'Brücke bleibt');
});

test('Ereignisse: Leitfeuer liefert Fragmente, Tor braucht alle fünf', () => {
  const s = start();
  for (let k = 0; k < 5; k++) {
    enterSystem(s, g, g.beacons[k]);
    s.event = { kind: 'beacon', star: g.beacons[k], a: 0 };
    const text = chooseEvent(s, g, buildEvent(s, g), 0);
    assert.ok(tx(text).includes(`Fragment ${k + 1} von 5`));
  }
  assert.equal(s.quest.frags.length, 5);
  assert.equal(act.techStatus(s, 'wormhole1'), 'locked');
  enterSystem(s, g, g.gate);
  s.event = { kind: 'gate', star: g.gate, a: 0 };
  chooseEvent(s, g, buildEvent(s, g), 0);
  assert.equal(s.quest.won, null);
  s.tech.done.push('wormhole1');
  // Die Aschenflotte hält das Tor: Vorhut, dann Flaggschiff
  for (const stage of [1, 2]) {
    s.event = { kind: 'gate', star: g.gate, a: 0 };
    const built = buildEvent(s, g);
    assert.equal(built.choices.length, 2);
    chooseEvent(s, g, built, 0);
    assert.equal(s.quest.ashen, 1, 'ohne Bewaffnung kein Durchkommen');
    assert.equal(s.quest.won, null);
    s.ship.hull = 100;
    for (let i = 2; i < 14; i++) s.ship.slots[i] = { m: 'weapons', lv: 10, st: 'ok', on: true, ty: 'mil', gr: 4 };
    for (const [id, x] of Object.entries(TECH)) if (x.mods.attack && !s.tech.done.includes(id)) s.tech.done.push(id);
    s.event = { kind: 'gate', star: g.gate, a: 0 };
    chooseEvent(s, g, buildEvent(s, g), 0);
    if (stage === 1) { assert.equal(s.quest.ashen, 2); s.quest.ashen = 1; for (let i = 2; i < 12; i++) s.ship.slots[i] = { m: 'weapons', lv: 1, st: 'ok', on: true, ty: 'gen', gr: 1 }; s.quest.ashen = 2; break; }
  }
  for (let i = 2; i < 14; i++) s.ship.slots[i] = { m: 'weapons', lv: 10, st: 'ok', on: true, ty: 'mil', gr: 4 };
  s.ship.hull = 100;
  s.event = { kind: 'gate', star: g.gate, a: 0 };
  chooseEvent(s, g, buildEvent(s, g), 0);
  assert.equal(s.quest.ashen, 3, 'Flaggschiff besiegt');
  s.event = { kind: 'gate', star: g.gate, a: 0 };
  chooseEvent(s, g, buildEvent(s, g), 0);
  assert.notEqual(s.quest.won, null);
});

test('Spielstand: Speichern und Laden ist verlustfrei, Müll wird abgewiesen', () => {
  const s = start();
  run(s, 20);
  act.autoAssign(s, g);
  const json = serialize(s);
  const back = deserialize(json);
  assert.equal(back.seed, s.seed);
  assert.equal(Math.round(back.day), Math.round(s.day));
  assert.deepEqual(back.ship.slots, s.ship.slots);
  assert.deepEqual(back.chars.map((o) => o.name), s.chars.map((o) => o.name));
  assert.equal(back.paused, true);
  run(back, 5);
  assert.throws(() => deserialize('{"foo":1}'));
  assert.throws(() => deserialize('kein json'));
  const odd = deserialize(JSON.stringify({ seed: 5, v: 1, res: { metal: 'x' }, ship: { tier: 99, slots: [{ m: 'gibtsnicht' }, { m: 'lab', lv: 2, st: 'ok' }] },
    officers: [{ name: 5, post: 'sci', rank: 'Kapitän', portrait: { hair: 999 } }], tech: { done: ['d1', 'i3', 'w2'], active: 'd2', prog: { d2: 10 } },
    log: [{ d: 3, t: 'Alter Eintrag', k: 'info' }], systems: { 7: { s: 1, m: {}, a: [] } } }));
  assert.equal(odd.res.metal, 0);
  assert.equal(odd.ship.tier, HULL_TIERS.length - 1);
  assert.equal(odd.chars[0].portrait.hair, 8);
  assert.equal(odd.chars[0].rank, 5, 'Dienstgrad der ersten Version wird übernommen');
  assert.equal(odd.ship.slots[1].ty, 'gen');
  assert.equal(odd.ship.slots[1].gr, 1);
  assert.ok(odd.tech.done.includes('coil1') && odd.tech.done.includes('frame1') && odd.tech.done.includes('fighters1'), 'alte Technologien werden übersetzt');
  assert.equal(odd.tech.active, 'inject1');
  assert.equal(odd.tech.prog.inject1, 10);
  assert.equal(tx(odd.log[0]), 'Alter Eintrag');
  assert.equal(odd.systems[7].v, 1);
  assert.equal(odd.v, 2);
});

test('Langlauf: 400 Tage ohne Eingriff bleiben stabil', () => {
  const s = start();
  run(s, 400);
  for (const [k, v] of Object.entries(s.res)) assert.ok(Number.isFinite(v) && v >= 0, `${k} = ${v}`);
  assert.ok(s.crew.count > 0 && s.crew.morale >= 0 && s.crew.morale <= 100);
  assert.ok(s.ship.hull > 0 && s.ship.hull <= 100);
});

test('Diplomatie: Geschenke, Kontingente an Bord, Quartiere als Grenze', () => {
  const s = start();
  const ci = 1; // Orrim
  const home = g.civs[ci].home;
  assert.equal(act.gift(s, g, ci, 'metal').ok, false, 'ohne Kontakt kein Geschenk');
  enterSystem(s, g, home);
  s.event = { kind: 'firstContact', civ: ci };
  chooseEvent(s, g, buildEvent(s, g), 0);
  assert.equal(s.civs[ci].met, true);
  s.civs[ci].rel = 10; // unabhängig von den zufälligen Eigenschaften des Stabs
  const rel0 = s.civs[ci].rel;
  assert.equal(act.takeAboard(s, g, ci).ok, false, 'Verhältnis reicht noch nicht');
  s.res.supplies = 500;
  assert.ok(act.gift(s, g, ci, 'supplies').ok);
  assert.equal(s.civs[ci].rel, rel0 + 12, 'Lieblingsgeschenk zählt doppelt');
  assert.equal(act.gift(s, g, ci, 'supplies').ok, false, 'Wartezeit zwischen Geschenken');
  s.civs[ci].rel = 35;
  const before = derive(s);
  assert.ok(act.takeAboard(s, g, ci).ok);
  const after = derive(s);
  assert.equal(after.workforce - before.workforce, 60);
  assert.ok(after.m.mining > before.m.mining);
  assert.equal(act.takeAboard(s, g, ci).ok, false, 'nicht doppelt');
  s.crew.count = after.berths; // Schiff voll
  s.civs[0].met = true; s.civs[0].rel = 50;
  enterSystem(s, g, g.civs[0].home);
  assert.equal(act.guestInfo(s, g, 0).ok, false, 'keine freien Quartiere');
  const back = deserialize(serialize(s));
  assert.deepEqual(back.guests, [ci]);
  assert.ok(act.dismissGuests(s, g, ci).ok);
  assert.equal(derive(s).guests, 0);
});

test('Aktionen: einheitliche Signatur (state, g, ...)', () => {
  // Die Oberfläche ruft jede Aktion als fn(state, g, ...args) auf.
  const src = Object.entries(act).filter(([, f]) => typeof f === 'function');
  const helpers = new Set(['dronesFree', 'moduleUnlocked', 'hullInfo', 'techStatus', 'tradeYield', 'shiftRel', 'recruitInfo', 'addChar']);
  for (const [name, f] of src) {
    if (helpers.has(name)) continue;
    const params = f.toString().match(/^function\s*\w*\(([^)]*)\)/)[1].split(',').map((x) => x.trim());
    assert.equal(params[0], 'state', name);
    assert.equal(params[1], 'g', `${name} erwartet g als zweiten Parameter`);
  }
});

test('Sonden: vorausschicken, Bericht, Grenzen', () => {
  const s = start();
  let near = -1, far = -1;
  for (let i = 0; i < g.count; i++) {
    const d = dist(g, g.start, i);
    if (i !== g.start && d < 300 && near < 0) near = i;
    if (d > 3000 && far < 0) far = i;
  }
  assert.equal(act.launchProbe(s, g, far).ok, false, 'außerhalb der Sondenreichweite');
  const parts = s.res.parts;
  assert.ok(act.launchProbe(s, g, near).ok);
  assert.ok(s.res.parts < parts);
  assert.equal(act.launchProbe(s, g, near).ok, false, 'nicht zweimal dasselbe Ziel');
  assert.equal(s.probes.length, 1);
  const other = [...Array(g.count).keys()].find((i) => i !== near && i !== g.start && dist(g, g.start, i) < 400);
  assert.equal(act.launchProbe(s, g, other).ok, false, 'nur eine Sonde ohne Sondenrampe');
  run(s, 6);
  assert.equal(s.probes.length, 0);
  assert.equal(s.systems[near].s, 1, 'System ist erkundet, ohne dass das Schiff dort war');
  assert.ok(!s.systems[near].v);
  assert.equal(s.stats.visited, 1);
  assert.ok(s.log.some((e) => e.m === 'log.probeReport'));
  assert.equal(act.launchProbe(s, g, near).ok, false, 'bereits erkundet');
  assert.ok(s.quest.done.probe);
  // Ankunft im sondierten System: keine erneute Erkundung nötig, zählt aber als Besuch
  s.ship.slots.find((x) => x.m === 'drive').st = 'ok';
  assert.ok(act.jump(s, g, near).ok);
  run(s, 8);
  assert.equal(s.ship.star, near);
  assert.equal(s.stats.visited, 2);
});

test('Modulplätze: Sektionen, Ausbaustufen, Sektionsbonus', () => {
  const s = start();
  Object.assign(s.res, { metal: 5000, parts: 5000, crystal: 2000, exotic: 200 });
  s.cap = 9000;
  const i = s.ship.slots.findIndex((x) => !x.m);
  assert.equal(act.convertBay(s, g, i, 'flight').ok, false, 'Flugdecks brauchen Forschung');
  assert.equal(act.convertBay(s, g, 0, 'sci').ok, false, 'Kernsektion bleibt');
  s.tech.done.push('bayflight1', 'baysci1', 'massdriver1', 'fighters1', 'slotgrade1');
  assert.equal(act.build(s, g, i, 'fighters').ok, false, 'Jäger brauchen ein Flugdeck');
  assert.ok(act.convertBay(s, g, i, 'flight').ok);
  assert.equal(act.build(s, g, i, 'fighters').ok, false, 'während des Umbaus gesperrt');
  run(s, 14);
  assert.equal(s.ship.slots[i].ty, 'flight');
  const atk0 = derive(s).attack;
  assert.ok(act.build(s, g, i, 'fighters').ok);
  run(s, 20);
  assert.ok(derive(s).attack > atk0 + 10, 'Jägerstaffel erhöht die Angriffsstärke');
  assert.equal(act.convertBay(s, g, i, 'sci').ok, false, 'Staffel braucht das Flugdeck');
  // Labor: Universalplatz gegen Forschungssektion
  const lab = s.ship.slots.findIndex((x) => x.m === 'lab');
  s.ship.slots[lab].st = 'ok';
  const r0 = derive(s).fx.research;
  assert.ok(act.convertBay(s, g, lab, 'sci').ok);
  run(s, 14);
  assert.ok(derive(s).fx.research > r0, 'Sektionsbonus wirkt');
  // Ausbaustufe begrenzt die Modulstufe
  s.ship.slots[lab].lv = 3;
  assert.equal(act.upgrade(s, g, lab).ok, false, 'Stufe 4 braucht einen verstärkten Platz');
  assert.ok(act.upgradeSlot(s, g, lab).ok);
  run(s, 16);
  assert.equal(s.ship.slots[lab].gr, 2);
  assert.ok(act.upgrade(s, g, lab).ok);
  assert.equal(act.upgradeSlot(s, g, lab).ok, false, 'Stufe III braucht weitere Forschung');
  assert.ok(s.quest.done.bay);
});

test('Dock und Werft: Schiffe bauen, andocken, im Gefecht einsetzen', () => {
  const s = start();
  Object.assign(s.res, { metal: 8000, parts: 8000, crystal: 2000 });
  s.cap = 9000;
  assert.equal(act.buildShip(s, g, 'corvette').ok, false, 'ohne Werft kein Schiff');
  s.tech.done.push('bayflight1', 'bayind1', 'docking1', 'shipyard1');
  const free = s.ship.slots.map((x, i) => (x.m ? -1 : i)).filter((i) => i >= 0);
  s.ship.slots[free[0]] = { m: 'shipyard', lv: 1, st: 'ok', on: true, ty: 'ind', gr: 1 };
  assert.equal(act.buildShip(s, g, 'corvette').ok, false, 'kein Dockplatz');
  s.ship.slots[free[1]] = { m: 'dock', lv: 2, st: 'ok', on: true, ty: 'flight', gr: 1 };
  assert.equal(derive(s).docks, 2);
  assert.equal(act.buildShip(s, g, 'frigate').ok, false, 'Fregatten brauchen mehr Forschung');
  assert.ok(act.buildShip(s, g, 'corvette').ok);
  assert.equal(act.buildShip(s, g, 'scout').ok, false, 'Werft ist belegt');
  const atk0 = derive(s).attack;
  run(s, 40);
  assert.equal(s.docked.length, 1);
  assert.equal(s.docked[0].cls, 'corvette');
  assert.ok(derive(s).attack > atk0 + 10);
  assert.ok(s.quest.done.dock);
  // Eine Jacht bittet um einen Liegeplatz
  s.event = { kind: 'yacht' };
  chooseEvent(s, g, buildEvent(s, g), 0);
  assert.equal(s.docked.length, 2);
  assert.ok(derive(s).diplomacy >= 6);
  assert.equal(derive(s).docksFree, 0);
  s.event = { kind: 'yacht' };
  chooseEvent(s, g, buildEvent(s, g), 0);
  assert.equal(s.docked.length, 2, 'kein Platz, kein Andocken');
  const back = deserialize(serialize(s));
  assert.deepEqual(back.docked, s.docked);
  assert.ok(act.releaseShip(s, g, s.docked[1].id).ok);
  assert.equal(s.docked.length, 1);
});

test('Raumpiraten: Kampf, Tribut, Flucht', () => {
  const s = start();
  s.day = 200;
  s.event = { kind: 'pirates', star: g.start };
  let built = buildEvent(s, g);
  assert.equal(built.choices.length, 3);
  const strength = s.event.str;
  assert.ok(strength > derive(s).attack * 2, 'der Träger ist den Piraten anfangs unterlegen');
  const metal = s.res.metal;
  chooseEvent(s, g, built, 1); // Tribut
  assert.ok(s.res.metal < metal);
  s.event = { kind: 'pirates', star: g.start };
  const hull = s.ship.hull;
  chooseEvent(s, g, buildEvent(s, g), 0); // aussichtsloser Kampf
  assert.ok(s.ship.hull < hull);
  assert.equal(s.stats.wins, 0);
  for (let i = 10; i < 14; i++) s.ship.slots[i] = { m: 'weapons', lv: 3, st: 'ok', on: true, ty: 'mil', gr: 1 };
  s.ship.hull = 100;
  s.event = { kind: 'pirates', star: g.start };
  chooseEvent(s, g, buildEvent(s, g), 0);
  assert.equal(s.stats.wins, 1);
  step(s, g, STEP);
  assert.ok(s.quest.done.pirates);
});

test('Charaktere: bis zu 100, Posten, Ausrüstung', () => {
  const s = start();
  assert.equal(s.chars.length, POSTS.length);
  assert.equal(derive(s).charCap, 10);
  assert.equal(act.recruit(s, g).ok, false, 'Stab ist voll');
  // Großer Stab: Akademien schaffen Plätze
  for (let i = 10; i < 14; i++) s.ship.slots[i] = { m: 'academy', lv: 5, st: 'ok', on: true, ty: 'gen', gr: 2 };
  assert.equal(derive(s).charCap, MAX_CHARS);
  s.res.supplies = 9000; s.cap = 9000;
  while (s.chars.length < MAX_CHARS) { s.threat.recruit = -999; assert.ok(act.recruit(s, g).ok); }
  assert.equal(act.recruit(s, g).ok, false);
  assert.equal(new Set(s.chars.map((c) => c.id)).size, MAX_CHARS, 'eindeutige Kennungen');
  const reserve = s.chars.find((c) => !c.post);
  const sci = s.chars.find((c) => c.post === 'sci');
  assert.ok(act.assignPost(s, g, reserve.id, 'sci').ok);
  assert.equal(sci.post, null, 'wer dort saß, geht in die Reserve');
  assert.equal(s.chars.filter((c) => c.post === 'sci').length, 1);
  // Ausrüstung
  const survey0 = derive(s).m.survey;
  assert.ok(act.equip(s, g, reserve.id, 'tool', 'scanner').ok);
  assert.ok(derive(s).m.survey > survey0);
  assert.equal(s.locker.scanner, undefined);
  assert.equal(act.equip(s, g, reserve.id, 'suit', 'scanner').ok, false, 'falscher Platz');
  assert.equal(act.equip(s, g, reserve.id, 'implant1', 'neurallink').ok, false, 'nicht im Magazin');
  assert.equal(act.craft(s, g, 'neurallink').ok, false, 'Implantate brauchen Forschung');
  Object.assign(s.res, { parts: 500, crystal: 500, metal: 500 });
  assert.ok(act.craft(s, g, 'toolkit').ok);
  assert.ok(act.equip(s, g, reserve.id, 'tool', 'toolkit').ok);
  assert.equal(s.locker.scanner, 1, 'das abgelegte Stück liegt wieder im Magazin');
  const back = deserialize(serialize(s));
  assert.equal(back.chars.length, MAX_CHARS);
  assert.equal(back.chars.find((c) => c.id === reserve.id).inv.tool, 'toolkit');
  assert.ok(act.editChar(s, g, reserve.id, { name: '  Ada Test  ', rank: 3 }).ok);
  assert.equal(reserve.name, 'Ada Test');
  assert.ok(act.dismissChar(s, g, reserve.id).ok);
  assert.equal(s.chars.length, MAX_CHARS - 1);
});

test('3D-Vorbereitung: Schiffsinneres und Oberflächen sind deterministisch', () => {
  const s = start();
  const a = describeShipInterior(s), b = describeShipInterior(deserialize(serialize(s)));
  assert.deepEqual(a, b);
  assert.equal(a.rooms.length, s.ship.slots.length);
  assert.ok(a.rooms.every((r) => Number.isFinite(r.x) && r.w > 0));
  assert.ok(homeRoom(s, s.chars[0]) >= 0);
  const su = describeSurface(g, g.start, 0), su2 = describeSurface(buildGalaxy(SEED), g.start, 0);
  assert.deepEqual(su, su2);
  assert.equal(heightAt(su, 12.5, -40), heightAt(su2, 12.5, -40));
  assert.ok(Math.abs(heightAt(su, 12.5, -40) - heightAt(su, 13.5, -40)) < 20, 'Gelände ist stetig');
  assert.ok(su.sites.some((x) => x.kind === 'landing'));
  assert.equal(describeSurface(g, g.start, 99), null);
});

test('Wirtschaft: Der Assembler lässt Legierungen übrig, die Besatzung wächst nach', () => {
  const s = newGame({ seed: 5 });
  enterSystem(s, g, g.start);
  s.event = null;
  s.ship.hull = 100;
  for (const sl of s.ship.slots) if (sl.m) sl.st = 'ok';
  s.res.metal = 300; s.res.crystal = 300; s.res.parts = 0; s.res.supplies = 800;
  s.policy.metalReserve = 0;
  s.crew.count = 200; s.crew.morale = 70;
  run(s, 120);
  assert.ok(s.res.parts > 20, 'der Assembler arbeitet');
  assert.ok(s.res.metal >= s.res.parts - 1, `Legierungen ${s.res.metal} bleiben über den Bauteilen ${s.res.parts}`);
  assert.ok(s.crew.count > 200, 'die Besatzung erholt sich');
  assert.ok(s.crew.count <= derive(s).berths, 'aber nie über die Quartiere hinaus');
  // Bei Hunger wächst niemand nach
  const hungry = newGame({ seed: 5 });
  enterSystem(hungry, g, g.start);
  hungry.event = null; hungry.res.supplies = 0; hungry.crew.count = 200;
  for (const sl of hungry.ship.slots) if (sl.m === 'hydro') sl.st = 'damaged';
  run(hungry, 20);
  assert.ok(hungry.crew.count <= 200);
});

test('Sprachen: Deutsch und Englisch sind vollständig und stimmen überein', () => {
  const ids = languages().map((l) => l.id);
  assert.ok(ids.includes('de') && ids.includes('en'));
  const de = dictionary('de');
  const need = [];
  for (const k of Object.keys(RES)) need.push(`res.${k}`, `res.${k}.desc`);
  for (const k of Object.keys(MODULES)) need.push(`mod.${k}`, `mod.${k}.desc`);
  for (const k of Object.keys(BAYS)) need.push(`bay.${k}`, `bay.${k}.desc`);
  for (const k of CATEGORIES) need.push(`cat.${k}`);
  HULL_TIERS.forEach((_, i) => need.push(`hull.${i}`));
  for (const k of Object.keys(TECH_LINES)) need.push(`tech.${k}`);
  for (const b of BRANCHES) need.push(`branch.${b.id}`);
  for (const k of MOD_KEYS) need.push(`fx.${k}`);
  for (const x of Object.values(TECH)) for (const f of x.flags) need.push(`flag.${f}`);
  for (const m of Object.values(MODULES)) for (const k of Object.keys(m.fx || {})) need.push(`fxm.${k}`);
  for (const p of POSTS) need.push(`post.${p.id}`, `post.${p.id}.dept`);
  for (const x of BACKGROUNDS) need.push(`bg.${x.id}`, `bg.${x.id}.desc`);
  for (const x of TRAITS) need.push(`trait.${x.id}`);
  for (const k of Object.keys(ITEMS)) need.push(`item.${k}`);
  for (const k of INV_SLOTS) need.push(`islot.${k}`);
  for (const k of Object.keys(SHIPS)) need.push(`shipcls.${k}`, `shipcls.${k}.desc`);
  for (const c of CIVS) need.push(`civ.${c.id}`, `civ.${c.id}.kind`, `civ.${c.id}.desc`, `civ.${c.id}.hello`, `civ.${c.id}.guest`);
  for (const o of OBJECTIVES) need.push(`obj.${o.id}`);
  for (const k of need) assert.ok(k in de, `fehlt in de: ${k}`);
  const holes = (str) => [...new Set([...String(str).matchAll(/\{(\w+)/g)].map((m) => m[1]))].sort().join(',');
  for (const id of ids) {
    const dict = dictionary(id);
    for (const k of Object.keys(de)) {
      assert.ok(k in dict, `fehlt in ${id}: ${k}`);
      assert.equal(holes(dict[k]), holes(de[k]), `Platzhalter in ${id}: ${k}`);
    }
    for (const k of Object.keys(dict)) assert.ok(k in de, `nur in ${id}: ${k}`);
  }
  // Ein Logbuch-Eintrag erscheint nach dem Sprachwechsel in der neuen Sprache
  const entry = { m: 'log.buildDone', p: { name: '@mod.lab' } };
  setLang('de');
  const a = tx(entry);
  setLang('en');
  const b = tx(entry);
  setLang('de');
  assert.notEqual(a, b);
  assert.ok(!t('ui.pause').startsWith('ui.'));
});

test('Texte: jeder Schlüssel, den Simulation und Ereignisse verwenden, existiert', () => {
  const de = dictionary('de');
  const seen = new Set();
  const walk = (e) => {
    if (e == null || e === '') return;
    if (typeof e === 'string') { if (e.startsWith('@')) seen.add(e.slice(1)); return; }
    if (Array.isArray(e)) { seen.add(e[0]); for (const v of Object.values(e[1] || {})) walk(v); return; }
    if (typeof e === 'object') { if (e.m) { seen.add(e.m); for (const v of Object.values(e.p || {})) walk(v); } else if (e.$list) e.$list.forEach(walk); }
  };
  // Jedes Ereignis einmal aufbauen und jede Entscheidung auf einer frischen Kopie ausführen
  const base = start();
  base.day = 300;
  enterSystem(base, g, g.beacons[0]);
  Object.assign(base.res, { metal: 900, parts: 900, fuel: 500, supplies: 900 });
  base.tech.done.push('docking1');
  base.ship.slots[12] = { m: 'dock', lv: 3, st: 'ok', on: true, ty: 'flight', gr: 1 };
  const kinds = { intro: {}, artifact: { star: g.beacons[0], a: 0 }, derelict: { star: g.beacons[0], a: 0 }, ruins: { star: g.beacons[0], a: 0 }, signal: { star: g.beacons[0], a: 0 },
    hazard: { star: g.beacons[0], a: 0 }, beacon: { star: g.beacons[0], a: 0 }, gate: { star: g.gate, a: 0 }, firstContact: { civ: 2 }, patrol: { civ: 2 }, meteor: {}, drift: {}, crew: {},
    pirates: { star: g.beacons[0] }, ashenWake: {}, ashenHunter: {}, yacht: {}, survivor: {}, allyEscort: { civ: 1 }, recruit: {} };
  for (const [kind, data] of Object.entries(kinds)) {
    for (let c = 0; c < 3; c++) {
      for (const seedShift of [0, 1, 2, 3]) {
        const s = deserialize(serialize(base));
        s.rc = seedShift * 17;
        s.event = { kind, ...data };
        const built = buildEvent(s, g);
        if (!built.choices[c]) continue;
        walk(built.title); walk(built.text);
        for (const ch of built.choices) { walk(ch.label); walk(ch.hint); }
        walk(chooseEvent(s, g, built, c));
        for (const e of s.log) walk(e);
      }
    }
  }
  const long = start();
  run(long, 120);
  for (const e of long.log) walk(e);
  for (const k of seen) assert.ok(k in de, `Schlüssel fehlt: ${k}`);
  assert.ok(seen.size > 120, `${seen.size} Schlüssel geprüft`);
});

test('Oberfläche: jeder Text-Schlüssel der Ansichten existiert in beiden Sprachen', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const { dictionary } = await import('../src/core/i18n.js');
  await import('../src/i18n/index.js');
  const dir = new URL('../src/ui/', import.meta.url);
  const keys = new Set();
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.js')) continue;
    const src = readFileSync(new URL(f, dir), 'utf8');
    for (const m of src.matchAll(/\bt[rx]?\(\s*'((?:ui|err|misc|bay|post)\.[\w.]+)'/g)) keys.add(m[1]);
    for (const m of src.matchAll(/'(ui\.[\w.]+)'/g)) keys.add(m[1]);
    assert.ok(!/['"`][^'"`\n]*[äöüÄÖÜß][^'"`\n]*['"`]/.test(src.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')), `${f}: deutscher Text im Code statt in der Sprachdatei`);
  }
  assert.ok(keys.size > 250, `nur ${keys.size} Schlüssel gefunden`);
  for (const lang of ['de', 'en']) {
    const dict = dictionary(lang);
    for (const k of keys) assert.ok(k in dict, `${lang}: Schlüssel ${k} fehlt`);
  }
});
