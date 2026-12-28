// Galaxie-Erzeugung: 10.000 Sterne in vier Spiralarmen, vollständig aus dem
// Seed abgeleitet. Sternsysteme (Planeten, Vorkommen, Anomalien) entstehen
// erst beim Zugriff und werden nicht gespeichert.

import { mulberry32, hash32, pick, rint, rrange, gauss, weighted } from '../core/rng.js';
import { CIVS } from '../data/civs.js';

export const GALAXY_RADIUS = 6000; // Lichtjahre
export const BASE_RANGE = 260;
const CELL = 250;
const TAU = Math.PI * 2;

export const STAR_CLASSES = [
  { k: 'M', name: 'Roter Zwerg', color: '#ff8a5c', w: 36, planets: [1, 5], size: 0.8 },
  { k: 'K', name: 'Oranger Zwerg', color: '#ffb574', w: 20, planets: [2, 7], size: 0.9 },
  { k: 'G', name: 'Gelber Zwerg', color: '#ffe9a8', w: 15, planets: [3, 8], size: 1.0 },
  { k: 'F', name: 'Gelbweißer Stern', color: '#fff6e0', w: 10, planets: [2, 7], size: 1.1 },
  { k: 'A', name: 'Weißer Stern', color: '#dbe7ff', w: 7, planets: [1, 6], size: 1.25 },
  { k: 'B', name: 'Blauer Riese', color: '#a9c4ff', w: 4, planets: [0, 4], size: 1.5 },
  { k: 'N', name: 'Neutronenstern', color: '#c9a6ff', w: 2, planets: [0, 3], size: 0.7 },
  { k: 'X', name: 'Schwarzes Loch', color: '#8f6bff', w: 1, planets: [0, 2], size: 1.3 },
];

// dep: Ressource → [Wahrscheinlichkeit, min, max]
export const PLANET_TYPES = {
  lava: { name: 'Lavawelt', size: 0.5, colors: ['#ff8a3c', '#7a1f0a'], dep: { ore: [0.9, 600, 2600], crystal: [0.25, 100, 500] } },
  rock: { name: 'Gesteinsplanet', size: 0.5, colors: ['#b59a82', '#4c3b30'], dep: { ore: [0.75, 400, 1800], crystal: [0.35, 150, 700] } },
  barren: { name: 'Ödwelt', size: 0.4, colors: ['#9a9a9a', '#3a3a3f'], dep: { ore: [0.5, 200, 900] } },
  desert: { name: 'Wüstenwelt', size: 0.55, colors: ['#e3b877', '#7a4d22'], dep: { crystal: [0.65, 300, 1400], ore: [0.4, 200, 900] } },
  terran: { name: 'Gartenwelt', size: 0.6, colors: ['#6fbf8f', '#1f5a72'], dep: { supplies: [0.9, 500, 2500], gas: [0.3, 200, 600] } },
  ocean: { name: 'Ozeanwelt', size: 0.6, colors: ['#5aa9e6', '#143a6b'], dep: { gas: [0.8, 500, 2000], supplies: [0.6, 300, 1500] } },
  ice: { name: 'Eiswelt', size: 0.5, colors: ['#d7ecff', '#5f86a8'], dep: { gas: [0.7, 400, 1600], crystal: [0.4, 200, 900] } },
  gas: { name: 'Gasriese', size: 1.0, colors: ['#e2b98a', '#7a5a8a'], dep: { gas: [1, 1500, 6000] } },
  belt: { name: 'Asteroidengürtel', size: 0.3, colors: ['#a59b8c', '#4a443c'], dep: { ore: [0.9, 500, 2200], crystal: [0.5, 200, 1000] } },
};

const ZONES = [
  [['lava', 4], ['rock', 4], ['barren', 3], ['desert', 2]],
  [['rock', 3], ['desert', 3], ['terran', 1.2], ['ocean', 1.5], ['belt', 2], ['barren', 2]],
  [['gas', 5], ['ice', 4], ['belt', 2], ['barren', 1]],
];

export const ANOMALY_TYPES = {
  artifact: { name: 'Artefakt', days: 4 },
  derelict: { name: 'Wrack', days: 3 },
  ruins: { name: 'Ruinen', days: 5 },
  signal: { name: 'Fremdes Signal', days: 2 },
  hazard: { name: 'Unbekannter Kontakt', days: 1 },
  beacon: { name: 'Leitfeuer der Erbauer', days: 6 },
  gate: { name: 'Das Tor', days: 2 },
};

const SYL_A = ['Ka', 'Ve', 'Tor', 'An', 'Shi', 'Mer', 'Ol', 'Dra', 'Xi', 'Bel', 'Ny', 'Zha', 'Ko', 'Ar', 'Ely', 'Um', 'Tre', 'Sa', 'Vor', 'Ix', 'Ha', 'Qu', 'Rho', 'Ae', 'Os', 'Ith', 'Lu', 'Pha', 'Gor', 'Cy'];
const SYL_B = ['ran', 'lis', 'dor', 'vex', 'mi', 'tha', 'rus', 'nor', 'lo', 'bri', 'kon', 'sel', 'gar', 'tis', 'nu', 've', 'rak', 'mon', 'dis', 'ya', 'tor', 'xa', 'ren', 'ul'];
const SYL_C = ['a', 'is', 'on', 'ar', 'us', 'eth', 'ia', 'or', 'um', 'yx', 'en', 'ai', 'os', 'ir'];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

export function starName(g, i) {
  if (i === g.gate) return 'Das Auge';
  const r = mulberry32(hash32(g.seed ^ 0x51ab, i));
  if (r() < 0.22) return `${pick(r, ['HV', 'KX', 'TR', 'GL', 'NC', 'VS'])}-${1000 + Math.floor(r() * 9000)}`;
  let n = pick(r, SYL_A) + (r() < 0.6 ? pick(r, SYL_B) : '') + pick(r, SYL_C);
  if (r() < 0.1) n += ' ' + pick(r, ['Prime', 'Minor', 'Secundus', 'Tief', 'Fern']);
  return n;
}

const cellKey = (cx, cy) => (cx + 64) * 256 + (cy + 64);

/** Ruft cb(i, distanz) für jeden Stern im Umkreis rad um (px, py) auf. */
export function forNear(g, px, py, rad, cb) {
  const c0x = Math.floor((px - rad) / CELL), c1x = Math.floor((px + rad) / CELL);
  const c0y = Math.floor((py - rad) / CELL), c1y = Math.floor((py + rad) / CELL);
  const r2 = rad * rad;
  for (let cx = c0x; cx <= c1x; cx++) {
    for (let cy = c0y; cy <= c1y; cy++) {
      const cell = g.grid.get(cellKey(cx, cy));
      if (!cell) continue;
      for (const i of cell) {
        const dx = g.x[i] - px, dy = g.y[i] - py;
        const d2 = dx * dx + dy * dy;
        if (d2 <= r2) cb(i, Math.sqrt(d2));
      }
    }
  }
}

export function nearestStar(g, px, py, maxRad = 400, skip = null) {
  let best = -1, bd = Infinity;
  forNear(g, px, py, maxRad, (i, d) => {
    if (d < bd && !(skip && skip.has(i))) { bd = d; best = i; }
  });
  return best;
}

export const dist = (g, a, b) => Math.hypot(g.x[a] - g.x[b], g.y[a] - g.y[b]);

/** Alle Sterne, die von `from` mit Sprüngen der Länge `range` erreichbar sind. */
export function reachable(g, from, range) {
  const seen = new Uint8Array(g.count);
  const queue = [from];
  seen[from] = 1;
  for (let q = 0; q < queue.length; q++) {
    const a = queue[q];
    forNear(g, g.x[a], g.y[a], range, (i) => {
      if (!seen[i]) { seen[i] = 1; queue.push(i); }
    });
  }
  return seen;
}

export function buildGalaxy(seed, count = 10000) {
  const R = GALAXY_RADIUS;
  const r = mulberry32(hash32(seed, 1));
  const x = new Float32Array(count), y = new Float32Array(count), cls = new Uint8Array(count);
  const grid = new Map();
  const g = { seed, count, x, y, cls, grid, R, sysCache: new Map() };

  const MIN = 14;
  let n = 0, guard = 0;
  while (n < count) {
    let px, py;
    const u = r();
    const relaxed = ++guard > count * 40; // Notausgang, falls es zu eng wird
    if (u < 0.16) {
      const rad = Math.abs(gauss(r)) * R * 0.11 + 30, a = r() * TAU;
      px = Math.cos(a) * rad; py = Math.sin(a) * rad;
    } else if (u < 0.3 || relaxed) {
      const rad = R * Math.sqrt(r()) * 0.98, a = r() * TAU;
      px = Math.cos(a) * rad; py = Math.sin(a) * rad;
    } else {
      const arm = Math.floor(r() * 4);
      const t = 0.1 + 0.9 * Math.pow(r(), 0.75);
      const a = (arm * TAU) / 4 + t * 4.4 + gauss(r) * (0.22 - 0.1 * t);
      px = Math.cos(a) * t * R + gauss(r) * 40;
      py = Math.sin(a) * t * R + gauss(r) * 40;
    }
    if (px * px + py * py > R * R) continue;
    let ok = true;
    if (!relaxed) {
      x[n] = px; y[n] = py; // vorläufig, für forNear ohne Belang
      forNear(g, px, py, MIN, () => { ok = false; });
    }
    if (!ok) continue;
    x[n] = px; y[n] = py;
    cls[n] = STAR_CLASSES.indexOf(weighted(r, STAR_CLASSES, (c) => c.w));
    const key = cellKey(Math.floor(px / CELL), Math.floor(py / CELL));
    let cell = grid.get(key);
    if (!cell) grid.set(key, (cell = []));
    cell.push(n);
    n++;
  }

  // Tor: der Stern im Zentrum, immer ein Schwarzes Loch
  g.gate = nearestStar(g, 0, 0, 800);
  cls[g.gate] = 7;

  // Startsystem: äußerer Arm, mit genug Nachbarn in Sprungreichweite
  g.start = 0;
  for (let tries = 0; tries < 4000; tries++) {
    const i = Math.floor(r() * count);
    const rad = Math.hypot(x[i], y[i]);
    if (rad < R * 0.62 || rad > R * 0.8) continue;
    let nb = 0;
    forNear(g, x[i], y[i], BASE_RANGE, () => nb++);
    if (nb >= 9) { g.start = i; break; }
  }
  cls[g.start] = 1;
  const sx = x[g.start], sy = y[g.start];
  const used = new Set([g.start, g.gate]);

  // Leitfeuer: fünf Stationen auf dem Weg vom Start zum Zentrum. Das erste
  // liegt garantiert in Reichweite des unverbesserten Antriebs.
  const reach0 = reachable(g, g.start, BASE_RANGE);
  const len = Math.hypot(sx, sy), ux = -sx / len, uy = -sy / len;
  g.beacons = [];
  {
    const tx = sx + ux * 700, ty = sy + uy * 700;
    let best = -1, bd = Infinity;
    for (let i = 0; i < count; i++) {
      if (!reach0[i] || used.has(i)) continue;
      const ds = Math.hypot(x[i] - sx, y[i] - sy);
      if (ds < 450 || ds > 950) continue;
      const d = Math.hypot(x[i] - tx, y[i] - ty);
      if (d < bd) { bd = d; best = i; }
    }
    if (best < 0) best = nearestStar(g, tx, ty, 1200, used);
    g.beacons.push(best); used.add(best);
  }
  for (const f of [0.3, 0.5, 0.7, 0.86]) {
    const off = (r() - 0.5) * 1400 * (1 - f);
    const b = nearestStar(g, sx + ux * len * f - uy * off, sy + uy * len * f + ux * off, 900, used);
    g.beacons.push(b); used.add(b);
  }

  // Zivilisationen: weit verteilt; die erste (Händler) liegt nah am Start
  g.civs = [];
  g.civOf = new Int8Array(count).fill(-1);
  const homes = [];
  CIVS.forEach((def, ci) => {
    let home = -1;
    for (let tries = 0; tries < 6000 && home < 0; tries++) {
      const i = Math.floor(r() * count);
      if (used.has(i)) continue;
      const rad = Math.hypot(x[i], y[i]), ds = Math.hypot(x[i] - sx, y[i] - sy);
      if (ci === 0) {
        if (!reach0[i] || ds < 500 || ds > 1100) continue;
      } else if (rad < R * 0.15 || rad > R * 0.92 || ds < 900) continue;
      if (homes.some((h) => Math.hypot(x[i] - x[h], y[i] - y[h]) < (tries < 3000 ? 1900 : 1100))) continue;
      home = i;
    }
    if (home < 0) home = nearestStar(g, x[g.beacons[1 + (ci % 4)]] + 300, y[g.beacons[1 + (ci % 4)]] + 300, 900, used);
    homes.push(home); used.add(home);
    const radius = Math.round(rrange(r, 380, 640));
    g.civs.push({ id: def.id, home, radius });
    forNear(g, x[home], y[home], radius, (i) => {
      if (g.civOf[i] < 0 && i !== g.start && i !== g.gate) g.civOf[i] = ci;
    });
  });

  return g;
}

/** Erzeugt (und merkt sich) den Inhalt eines Sternsystems. */
export function genSystem(g, i) {
  let sys = g.sysCache.get(i);
  if (sys) return sys;
  const r = mulberry32(hash32(g.seed, i + 1000003));
  const sc = STAR_CLASSES[g.cls[i]];
  const name = starName(g, i);
  const isStart = i === g.start;
  const count = isStart ? 5 : rint(r, sc.planets[0], sc.planets[1]);
  const planets = [];
  for (let k = 0; k < count; k++) {
    const zone = ZONES[Math.min(2, Math.floor((k / Math.max(1, count)) * 3))];
    let type = weighted(r, zone, (z) => z[1])[0];
    if (isStart) type = ['lava', 'rock', 'ocean', 'gas', 'ice'][k];
    const def = PLANET_TYPES[type];
    const dep = {}, hidden = {};
    for (const [res, [p, lo, hi]] of Object.entries(def.dep)) {
      if (isStart || r() < p) dep[res] = Math.round(rrange(r, lo, hi) / 10) * 10;
    }
    if (!isStart && r() < 0.22) {
      if (r() < 0.6) hidden.exotic = rint(r, 2, 12) * 10;
      else hidden[r() < 0.5 ? 'crystal' : 'ore'] = rint(r, 80, 300) * 10;
    }
    planets.push({
      name: `${name} ${ROMAN[k]}`, type, dep, hidden,
      size: def.size * rrange(r, 0.8, 1.2), angle: r() * TAU, speed: rrange(r, 0.6, 1.4) / Math.pow(k + 1.5, 1.5),
    });
  }

  const anomalies = [];
  const bi = g.beacons.indexOf(i);
  if (bi >= 0) anomalies.push({ type: 'beacon', idx: bi });
  if (i === g.gate) anomalies.push({ type: 'gate' });
  if (!isStart && i !== g.gate) {
    const p = g.cls[i] >= 6 ? 0.5 : 0.2;
    const roll = r();
    const n = roll < p * 0.15 ? 2 : roll < p ? 1 : 0;
    for (let k = 0; k < n; k++) {
      const type = weighted(r, [['derelict', 30], ['artifact', 22], ['ruins', 20], ['signal', 12], ['hazard', 16]], (t) => t[1])[0];
      anomalies.push({ type, planet: planets.length ? rint(r, 0, planets.length - 1) : -1 });
    }
  }
  if (isStart) anomalies.push({ type: 'derelict', planet: 1 });

  sys = { id: i, name, cls: sc, planets, anomalies, civ: g.civOf[i], home: g.civs.findIndex((c) => c.home === i) };
  if (g.sysCache.size > 400) g.sysCache.clear();
  g.sysCache.set(i, sys);
  return sys;
}

/** Restmenge eines Vorkommens; berücksichtigt bereits Abgebautes. */
export function depositLeft(sys, saved, p, res) {
  const planet = sys.planets[p];
  if (!planet) return 0;
  let total = planet.dep[res] || 0;
  if (saved && saved.s >= 2) total += planet.hidden[res] || 0;
  return Math.max(0, total - ((saved && saved.m[`${p}.${res}`]) || 0));
}
