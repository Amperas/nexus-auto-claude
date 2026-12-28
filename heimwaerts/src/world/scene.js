// Vorbereitung für die spätere 3D-Begehung (Schiff von innen, Planeten-
// oberflächen). Dieses Modul rendert NICHTS. Es beschreibt nur, was ein
// künftiger Renderer (z. B. WebGL/WebGPU) braucht, und zwar deterministisch
// aus dem Spielstand und der Galaxie:
//
//   describeShipInterior(state)        Decks, Räume (ein Raum je Modulplatz),
//                                      Gänge, Türen, Startpunkt
//   describeSurface(g, star, planet)   Kennwerte und Geländeparameter eines
//                                      Himmelskörpers, Landeplätze, Fundorte
//   heightAt(surface, x, y)            Geländehöhe an einem Punkt (Wertrauschen)
//   homeRoom(state, char)              Raum, in dem ein Charakter Dienst tut
//
// Einheiten: Meter. Achsen: x = Schiffslängsachse bzw. Ost, y = quer bzw.
// Nord, z = Höhe. Charaktere tragen ihre Position in `char.pos`
// ({ area: 'ship' | 'surface', room, x, y, z }).

import { MODULES } from '../data/modules.js';
import { POSTS } from '../data/crew.js';
import { mulberry32, hash32 } from '../core/rng.js';
import { genSystem, PLANET_TYPES } from '../sim/galaxy.js';

export const DECK_HEIGHT = 4;
export const ROOMS_PER_DECK = 8;
export const CORRIDOR_WIDTH = 4;

// Grundmaße eines Raums je Kategorie (Breite längs, Tiefe quer, Höhe)
const ROOM_SIZE = {
  command: [14, 12, 4], supply: [16, 12, 4], industry: [20, 16, 8], science: [14, 12, 4],
  medical: [14, 12, 4], flight: [28, 20, 8], tactical: [16, 12, 6], empty: [12, 10, 4],
};

/** Räume des Trägers: ein Raum pro Modulplatz, beidseitig an einem Mittelgang, mehrere Decks. */
export function describeShipInterior(state) {
  const rooms = [];
  const decks = Math.ceil(state.ship.slots.length / ROOMS_PER_DECK);
  const cursor = {};
  state.ship.slots.forEach((slot, i) => {
    const deck = Math.floor(i / ROOMS_PER_DECK);
    const side = i % 2 === 0 ? -1 : 1;
    const def = slot.m ? MODULES[slot.m] : null;
    const [w, d, h] = ROOM_SIZE[def ? def.cat : 'empty'];
    const key = `${deck}:${side}`;
    const x = cursor[key] || 0;
    cursor[key] = x + w + 2;
    rooms.push({
      id: i, slot: i, module: slot.m, kind: def ? def.cat : 'empty', bay: slot.ty, grade: slot.gr, level: slot.lv,
      usable: slot.st === 'ok', deck,
      x, y: side * (CORRIDOR_WIDTH / 2 + d / 2), z: -deck * DECK_HEIGHT * 2,
      w, d, h,
      door: { x: x + w / 2, y: side * (CORRIDOR_WIDTH / 2), z: -deck * DECK_HEIGHT * 2 },
    });
  });
  const length = Math.max(40, ...Object.values(cursor));
  const corridors = [];
  for (let k = 0; k < decks; k++) corridors.push({ deck: k, x: 0, y: 0, z: -k * DECK_HEIGHT * 2, w: length, d: CORRIDOR_WIDTH, h: DECK_HEIGHT });
  const lifts = [0, length / 2, length].map((x, n) => ({ id: n, x, y: 0, decks }));
  const docks = (state.docked || []).map((sh, n) => ({ ship: sh.id, cls: sh.cls, x: 20 + n * 60, y: (n % 2 ? 1 : -1) * 60, z: 0 }));
  return { name: state.ship.name, decks, length, rooms, corridors, lifts, docks, spawn: { area: 'ship', room: 0, x: 4, y: 0, z: 0 } };
}

/** Raum, in dem ein Charakter auf seinem Posten zu finden ist (sonst: Quartiere oder Brücke). */
export function homeRoom(state, char) {
  const prefer = { co: 'bridge', xo: 'bridge', eng: 'reactor', sci: 'lab', tac: 'weapons', med: 'medbay', cag: 'fighters', ops: 'hangar', env: 'embassy', cyb: 'robotics' };
  const want = POSTS.some((p) => p.id === char.post) ? prefer[char.post] : 'quarters';
  let i = state.ship.slots.findIndex((s) => s.m === want && s.st === 'ok');
  if (i < 0) i = state.ship.slots.findIndex((s) => s.m === 'quarters');
  return Math.max(0, i);
}

const SURFACE = {
  lava: { gravity: [0.6, 1.4], temp: [600, 1400], air: 'toxic', rough: 0.8, sea: 0.25, liquid: 'lava' },
  rock: { gravity: [0.4, 1.3], temp: [180, 420], air: 'thin', rough: 0.7, sea: 0, liquid: null },
  barren: { gravity: [0.1, 0.7], temp: [60, 300], air: 'none', rough: 0.5, sea: 0, liquid: null },
  desert: { gravity: [0.5, 1.2], temp: [260, 380], air: 'thin', rough: 0.4, sea: 0.02, liquid: null },
  terran: { gravity: [0.7, 1.2], temp: [270, 305], air: 'breathable', rough: 0.5, sea: 0.45, liquid: 'water' },
  ocean: { gravity: [0.8, 1.3], temp: [275, 300], air: 'breathable', rough: 0.3, sea: 0.8, liquid: 'water' },
  ice: { gravity: [0.2, 0.9], temp: [40, 200], air: 'thin', rough: 0.45, sea: 0.1, liquid: 'ice' },
  gas: { gravity: [1.5, 3], temp: [80, 200], air: 'crushing', rough: 0.1, sea: 1, liquid: 'gas', noLanding: true },
  belt: { gravity: [0.01, 0.05], temp: [50, 250], air: 'none', rough: 0.95, sea: 0, liquid: null },
};

/**
 * Beschreibt die Oberfläche eines Himmelskörpers. Gleiche Eingaben liefern
 * immer dasselbe Ergebnis; nichts davon steht im Spielstand.
 */
export function describeSurface(g, star, planet) {
  const sys = genSystem(g, star);
  const pl = sys.planets[planet];
  if (!pl) return null;
  const seed = hash32(g.seed ^ 0x3d5f, star * 131 + planet);
  const r = mulberry32(seed);
  const p = SURFACE[pl.type] || SURFACE.rock;
  const lerp = ([a, b]) => a + r() * (b - a);
  const size = 4000; // Kantenlänge des begehbaren Gebiets
  const sites = [{ kind: 'landing', x: 0, y: 0 }];
  for (const res of Object.keys({ ...pl.dep, ...pl.hidden })) sites.push({ kind: 'deposit', res, hidden: !(res in pl.dep), x: (r() - 0.5) * size * 0.8, y: (r() - 0.5) * size * 0.8 });
  sys.anomalies.forEach((an, a) => { if (an.planet === planet || (an.planet == null && a % sys.planets.length === planet)) sites.push({ kind: 'anomaly', type: an.type, a, x: (r() - 0.5) * size * 0.6, y: (r() - 0.5) * size * 0.6 }); });
  return {
    seed, star, planet, name: pl.name, type: pl.type, colors: PLANET_TYPES[pl.type].colors,
    gravity: Math.round(lerp(p.gravity) * 100) / 100, temperature: Math.round(lerp(p.temp)), atmosphere: p.air,
    landable: !p.noLanding, liquid: p.liquid, size,
    terrain: { roughness: p.rough, seaLevel: p.sea, octaves: 5, scale: 600 + Math.floor(r() * 600), amplitude: 40 + Math.floor(r() * 260 * p.rough) },
    sites,
  };
}

const lattice = (seed, ix, iy) => hash32(seed ^ Math.imul(ix, 374761393), iy) / 4294967296;
const smooth = (t) => t * t * (3 - 2 * t);

/** Geländehöhe in Metern über dem Nullniveau; unter `seaLevel * amplitude` steht Flüssigkeit. */
export function heightAt(surface, x, y) {
  const t = surface.terrain;
  let amp = 1, freq = 1 / t.scale, sum = 0, norm = 0;
  for (let o = 0; o < t.octaves; o++) {
    const fx = x * freq, fy = y * freq;
    const ix = Math.floor(fx), iy = Math.floor(fy);
    const ux = smooth(fx - ix), uy = smooth(fy - iy);
    const s = surface.seed + o * 7919;
    const a = lattice(s, ix, iy), b = lattice(s, ix + 1, iy), c = lattice(s, ix, iy + 1), d = lattice(s, ix + 1, iy + 1);
    sum += (a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy) * amp;
    norm += amp;
    amp *= 0.35 + 0.3 * t.roughness;
    freq *= 2;
  }
  return (sum / norm) * t.amplitude;
}
