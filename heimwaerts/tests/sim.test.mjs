// Tests für den Simulationskern. Start: `npm test` im Ordner heimwaerts/.
import test from 'node:test';
import assert from 'node:assert/strict';

import { buildGalaxy, genSystem, reachable, dist, BASE_RANGE, GALAXY_RADIUS, starName } from '../src/sim/galaxy.js';
import { newGame, serialize, deserialize } from '../src/sim/state.js';
import { step, enterSystem, STEP } from '../src/sim/sim.js';
import { derive } from '../src/sim/derive.js';
import * as act from '../src/sim/actions.js';
import { buildEvent, chooseEvent, EVENTS } from '../src/sim/events.js';
import { TECH } from '../src/data/tech.js';
import { MODULES, HULL_TIERS } from '../src/data/modules.js';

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
  assert.equal(starName(g, g.gate), 'Das Auge');
  let anomalies = 0;
  for (let i = 0; i < 2000; i++) anomalies += genSystem(g, i).anomalies.length;
  assert.ok(anomalies > 200 && anomalies < 900, `Anomalien in 2000 Systemen: ${anomalies}`);
});

test('Daten: Technologien und Module verweisen auf Existierendes', () => {
  for (const [id, t] of Object.entries(TECH)) {
    for (const r of t.req) assert.ok(TECH[r], `${id} verlangt ${r}`);
    for (const r of t.req) assert.ok(TECH[r].tier <= t.tier, `${id}: Voraussetzung ${r} liegt nicht später`);
  }
  for (const [k, m] of Object.entries(MODULES)) if (m.tech) assert.ok(TECH[m.tech], `${k} verlangt ${m.tech}`);
  for (const h of HULL_TIERS.slice(1)) assert.ok(TECH[h.tech]);
  for (const kind of ['intro', 'artifact', 'derelict', 'ruins', 'signal', 'hazard', 'beacon', 'gate', 'firstContact', 'meteor', 'drift', 'crew']) assert.ok(EVENTS[kind], kind);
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
  assert.ok(act.setResearch(s, g, 'd1').ok);
  assert.equal(act.setResearch(s, g, 'd2').ok, false, 'd2 ist noch gesperrt');
  run(s, 60);
  assert.ok(s.tech.done.includes('d1'), 'd1 erforscht');
  assert.ok(Math.abs(derive(s).range - BASE_RANGE * 1.25) < 1);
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
  s.tech.done.push('i2', 'i3');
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
    assert.ok(text.includes(`Fragment ${k + 1} von 5`));
  }
  assert.equal(s.quest.frags.length, 5);
  assert.equal(act.techStatus(s, 'd6'), 'locked');
  enterSystem(s, g, g.gate);
  s.event = { kind: 'gate', star: g.gate, a: 0 };
  chooseEvent(s, g, buildEvent(s, g), 0);
  assert.equal(s.quest.won, null);
  s.tech.done.push('d1', 'd2', 'd3', 'd4', 'd5', 'd6');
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
  assert.deepEqual(back.officers.map((o) => o.name), s.officers.map((o) => o.name));
  assert.equal(back.paused, true);
  run(back, 5);
  assert.throws(() => deserialize('{"foo":1}'));
  assert.throws(() => deserialize('kein json'));
  const odd = deserialize(JSON.stringify({ seed: 5, v: 1, res: { metal: 'x' }, ship: { tier: 99, slots: [{ m: 'gibtsnicht' }] }, officers: [{ name: 5, portrait: { hair: 999 } }] }));
  assert.equal(odd.res.metal, 0);
  assert.equal(odd.ship.tier, HULL_TIERS.length - 1);
  assert.equal(odd.officers[0].portrait.hair, 8);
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
  const helpers = new Set(['costText', 'dronesFree', 'moduleUnlocked', 'hullInfo', 'techStatus']);
  for (const [name, f] of src) {
    if (helpers.has(name)) continue;
    const params = f.toString().match(/^function\s*\w*\(([^)]*)\)/)[1].split(',').map((x) => x.trim());
    assert.equal(params[0], 'state', name);
    assert.equal(params[1], 'g', `${name} erwartet g als zweiten Parameter`);
  }
});
