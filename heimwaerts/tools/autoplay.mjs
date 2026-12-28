// Automatischer Testspieler für die Spielbalance. Spielt ohne Oberfläche mit
// einer einfachen, festen Strategie und schreibt alle 500 Tage eine Zeile.
// Er ersetzt kein echtes Probespielen, zeigt aber, ob die Wirtschaft trägt
// und wie lange Forschung und Ausbau ungefähr dauern.
//
//   npm run balance                 (Seed 1, 12000 Tage)
//   node tools/autoplay.mjs 7 20000 (Seed 7, 20000 Tage)

import { buildGalaxy, genSystem, depositLeft, forNear, dist } from '../src/sim/galaxy.js';
import { newGame } from '../src/sim/state.js';
import { step, STEP, enterSystem, canPay } from '../src/sim/sim.js';
import { derive } from '../src/sim/derive.js';
import { buildEvent, chooseEvent, ASHEN_VANGUARD, ASHEN_FLAGSHIP } from '../src/sim/events.js';
import * as A from '../src/sim/actions.js';
import { MODULES, costAt, fitsBay, slotMaxLv, BAY_ORDER } from '../src/data/modules.js';
import { TECH, techCost } from '../src/data/tech.js';
import { SHIPS } from '../src/data/ships.js';

const seed = Number(process.argv[2] || 1);
const DAYS = Number(process.argv[3] || 12000);
const g = buildGalaxy(seed);
const s = newGame({ seed });
s._fx = [];
enterSystem(s, g, g.start);
s.paused = false;

// Reihenfolge, in der freie Plätze bebaut werden (wiederholt sich)
const WISH = ['lab', 'hangar', 'weapons', 'storage', 'lab', 'weapons', 'shields', 'assembler', 'lab', 'refinery', 'probebay', 'fighters', 'robotics',
  'lab', 'medbay', 'dock', 'shipyard', 'pdc', 'xenolab', 'observatory', 'lab', 'torpedo', 'bombers', 'cyberlab', 'academy', 'railgun', 'hydro', 'recdeck', 'storage', 'fighters', 'weapons', 'reactor', 'quarters', 'dock', 'torpedo', 'railgun', 'bombers', 'shields'];
let wish = 0;
const count = { fights: 0, lost: 0, events: {} };
let gateWait = 0;
const visits = {}; // Besuche je Stern, damit der Weg zum Tor nicht im Kreis läuft
const skip = new Set(); // Auffälligkeiten, die zu gut bewacht sind

function answerEvent() {
  const built = buildEvent(s, g);
  if (!built) { s.event = null; return; }
  const kind = s.event.kind;
  count.events[kind] = (count.events[kind] || 0) + 1;
  const d = derive(s);
  let pick = 0;
  // Gefechte nur annehmen, wenn der Angriff reicht; sonst Tribut zahlen bzw. ausweichen
  const str = s.event.str || 0;
  if (kind === 'pirates' || kind === 'ashenHunter' || kind === 'patrol') pick = d.attack * 0.9 >= str ? 0 : 1;
  if (kind === 'hazard' && d.attack * 0.9 < str) { pick = 1; skip.add(`${s.ship.star}:${s.event.a}`); }
  // Das Tor erst angreifen, wenn die Flotte der Aschenflotte gewachsen ist
  if (kind === 'gate' && built.choices.length > 1 && s.quest.ashen >= 1 && s.quest.ashen < 3 && s.tech.done.includes('wormhole1')) {
    if (d.attack * 0.85 < (s.quest.ashen === 1 ? ASHEN_VANGUARD : ASHEN_FLAGSHIP) || s.ship.hull < 80) { pick = built.choices.length - 1; gateWait = s.day + 150; }
  }
  chooseEvent(s, g, built, Math.min(pick, built.choices.length - 1));
}

function manage() {
  const d = derive(s);
  // Forschung: günstigstes offenes Projekt
  if (!s.tech.active) {
    const open = Object.keys(TECH).filter((id) => A.techStatus(s, id) === 'open').sort((a, b) => techCost(a) - techCost(b));
    if (open.length) A.setResearch(s, g, open[0]);
  }
  // Reparaturen zuerst
  s.ship.slots.forEach((sl, i) => { if (sl.m && sl.st === 'damaged' && !s.jobs.some((j) => j.slot === i)) A.repair(s, g, i); });
  // Für die nächste Hülle sparen, sobald sie erforscht ist (außer die Lager laufen über)
  const hull = A.hullInfo(s);
  const saving = hull.next && s.tech.done.includes(hull.next.tech) && !hull.ok && !s.jobs.some((j) => j.type === 'hull')
    && Object.entries(hull.next.cost).every(([k, v]) => v <= d.cap) && s.res.metal < d.cap * 0.97;
  if (hull.ok) A.expandHull(s, g);
  if (!saving && s.jobs.length < d.buildSlots + 1) {
    const free = (i) => !s.jobs.some((j) => j.slot === i);
    const emptyIdx = s.ship.slots.findIndex((sl, i) => !sl.m && free(i));
    let want = null;
    if (d.demand > d.supply * 0.85) want = 'reactor';
    else if (d.crewNeed > d.workforce * 0.92) want = A.moduleUnlocked(s, 'robotics') ? 'robotics' : 'quarters';
    else if (d.aboard > d.berths * 0.9) want = 'quarters';
    if (emptyIdx >= 0) {
      const key = want || WISH[wish % WISH.length];
      const def = MODULES[key];
      const slot = s.ship.slots[emptyIdx];
      if (def.need && slot.ty !== def.bay && A.bayInfo(s, g, emptyIdx, def.bay).ok) A.convertBay(s, g, emptyIdx, def.bay);
      else if (A.moduleUnlocked(s, key) && fitsBay(def, slot) && canPay(s, costAt(def, 1, d.costMul))) { if (A.build(s, g, emptyIdx, key).ok && !want) wish++; }
      else if (!want && (!A.moduleUnlocked(s, key) || !fitsBay(def, slot))) wish++;
    } else {
      // Kein Platz frei: Hülle erweitern, sonst ausbauen (Engpass zuerst, dann das billigste)
      if (A.hullInfo(s).ok) A.expandHull(s, g);
      const ups = s.ship.slots.map((sl, i) => ({ i, sl, info: sl.m && free(i) ? A.upgradeInfo(s, g, i) : null })).filter((x) => x.info && x.info.ok);
      const pref = ups.filter((x) => (want ? x.sl.m === want : true)).sort((a, b) => (a.info.cost.metal || 0) - (b.info.cost.metal || 0));
      if (pref.length) A.upgrade(s, g, pref[0].i);
      else {
        // Stufe durch den Platz begrenzt: Platz verstärken
        const lim = s.ship.slots.findIndex((sl, i) => sl.m && free(i) && sl.lv >= slotMaxLv(sl, MODULES[sl.m]) && sl.lv < MODULES[sl.m].max && A.gradeInfo(s, g, i).ok);
        if (lim >= 0) A.upgradeSlot(s, g, lim);
        else {
          // Passende Sektion für Module, die auf einem Universalplatz stehen
          const conv = s.ship.slots.findIndex((sl, i) => sl.m && free(i) && sl.ty === 'gen' && BAY_ORDER.includes(MODULES[sl.m].bay) && MODULES[sl.m].bay !== 'gen' && A.bayInfo(s, g, i, MODULES[sl.m].bay).ok);
          if (conv >= 0) A.convertBay(s, g, conv, MODULES[s.ship.slots[conv].m].bay);
        }
      }
    }
  }
  // Werft: Geleitschiffe, solange Dockplätze frei sind
  if (d.yard > 0 && !s.yard && d.docksFree > 0) for (const cls of ['destroyer', 'frigate', 'corvette']) if (A.shipInfo(s, g, cls).ok) { A.buildShip(s, g, cls); break; }
  if (s.ship.travel) return;
  const ss = s.systems[s.ship.star];
  if (!ss || ss.s < 1) return;
  const sys = genSystem(g, s.ship.star);
  if (d.flags.deepScan && ss.s === 1 && !s.survey) A.rescan(s, g);
  if (!s.invest) { const a = sys.anomalies.findIndex((an, i) => !ss.a.includes(i) && !skip.has(`${s.ship.star}:${i}`) && !(an.type === 'gate' && s.day < gateWait)); if (a >= 0) A.investigate(s, g, a); }
  A.autoAssign(s, g);
  // Weiterziehen, wenn hier nichts mehr zu holen ist
  const left = { ore: 0, crystal: 0, gas: 0 };
  sys.planets.forEach((pl, p) => { for (const r of Object.keys({ ...pl.dep, ...(ss.s >= 2 ? pl.hidden : {}) })) left[r] = (left[r] || 0) + depositLeft(sys, ss, p, r); });
  // Erz und Kristalle tragen den Ausbau: fehlt eines davon, lohnt das System nicht mehr
  const ready = d.attack * 0.85 >= (s.quest.ashen >= 2 ? ASHEN_FLAGSHIP : ASHEN_VANGUARD) && s.ship.hull >= 80;
  const home = s.quest.frags.length >= 5 && s.tech.done.includes('wormhole1') && ready && s.day >= gateWait;
  // Ziel: das Tor, sobald die Flotte bereit ist; sonst das nächste bekannte Leitfeuer; sonst der nächste unbesuchte Stern
  const goal = home ? g.gate : (s.quest.known.map((b) => g.beacons[b]).find((b, k) => !s.quest.frags.includes(s.quest.known[k])) ?? -1);
  const idle = home ? s.ship.star !== g.gate : s.mining.length === 0 || left.ore < 60 || left.crystal < 30 || (s.res.fuel < 200 && left.gas < 30);
  if (idle && !s.invest && !s.survey && d.range > 0) {
    let best = -1, bs = Infinity;
    forNear(g, g.x[s.ship.star], g.y[s.ship.star], d.range, (i) => {
      if (i === s.ship.star) return;
      const seen = s.systems[i] && s.systems[i].v;
      const score = (goal >= 0 ? dist(g, i, goal) : dist(g, i, s.ship.star)) + (seen && !home ? 4000 : 0) + (home ? (visits[i] || 0) * 300 : 0);
      if (score < bs && A.jumpInfo(s, g, i).ok) { bs = score; best = i; }
    });
    if (best >= 0 && A.jump(s, g, best).ok) visits[best] = (visits[best] || 0) + 1;
  }
}

const line = () => {
  const d = derive(s);
  const r = (k) => Math.round(s.res[k]);
  console.log([`Tag ${String(Math.round(s.day)).padStart(5)}`, `Techs ${String(s.tech.done.length).padStart(3)}/${Object.keys(TECH).length}`, `Forschung ${d.research.toFixed(1).padStart(6)}/T`,
    `Plätze ${s.ship.slots.filter((x) => x.m).length}/${s.ship.slots.length}`, `Hülle ${Math.round(s.ship.hull)}%`, `Atk/Def ${Math.round(d.attack)}/${Math.round(d.defense)}`,
    `Sprünge ${s.stats.jumps}`, `Fragmente ${s.quest.frags.length}`, `Schiffe ${s.docked.length}`, `L ${r('metal')} B ${r('parts')} D ${r('fuel')} V ${r('supplies')}`,
    `Moral ${Math.round(s.crew.morale)}`, `Crew ${Math.round(s.crew.count)}`].join(' | '));
};

let next = 0, nextLine = 0;
while (s.day < DAYS && !s.quest.won) {
  if (s.event) answerEvent();
  if (s.day >= next) { manage(); next = s.day + 2; }
  if (s.day >= nextLine) { line(); nextLine += 500; }
  step(s, g, STEP);
  s._fx.length = 0;
}
line();
console.log(s.quest.won ? `Heimkehr an Tag ${Math.round(s.quest.won)}.` : `Nach ${DAYS} Tagen noch unterwegs.`, 'Gefechte', s.stats.fights, 'Siege', s.stats.wins, 'Ereignisse', JSON.stringify(count.events));
void SHIPS;
