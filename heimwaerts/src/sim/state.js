// Spielstand: Aufbau eines neuen Spiels, Speichern und Laden.
//
// Der Spielstand ist reines JSON. Die Galaxie steckt nur als Seed darin.
// Porträtbilder liegen NICHT im Spielstand (siehe ui/storage.js).

import { mulberry32, hash32, pick, rint } from '../core/rng.js';
import { START_RES, BASE_CAP } from '../data/resources.js';
import { HULL_TIERS, START_SLOTS, MODULES } from '../data/modules.js';
import { POSTS, BACKGROUNDS, TRAITS, FIRST_NAMES, LAST_NAMES, RANKS, PORTRAIT_RANGES } from '../data/crew.js';
import { CIVS } from '../data/civs.js';
import { TECH } from '../data/tech.js';

export const SAVE_VERSION = 1;

export function randomPortrait(r) {
  const p = {};
  for (const [k, n] of Object.entries(PORTRAIT_RANGES)) p[k] = Math.floor(r() * n);
  if (r() < 0.55) p.beard = 0;
  if (r() < 0.6) p.extra = 0;
  return p;
}

export function randomOfficer(seed, postId) {
  const r = mulberry32(hash32(seed, 99));
  const post = POSTS.find((p) => p.id === postId) || POSTS[0];
  const t1 = pick(r, TRAITS).id;
  let t2 = pick(r, TRAITS).id;
  while (t2 === t1) t2 = pick(r, TRAITS).id;
  return {
    id: `${postId}-${(seed >>> 0).toString(36)}`,
    post: post.id,
    name: `${pick(r, FIRST_NAMES)} ${pick(r, LAST_NAMES)}`,
    rank: postId === 'co' ? RANKS[4] : RANKS[rint(r, 1, 3)],
    bg: pick(r, BACKGROUNDS).id,
    traits: [t1, t2],
    skill: 1,
    xp: 0,
    portrait: randomPortrait(r),
    img: false,
  };
}

export function newGame({ seed = (Math.random() * 2 ** 31) | 0, shipName = 'VSS Meridian', officers = null } = {}) {
  const slots = [];
  for (let i = 0; i < HULL_TIERS[0].slots; i++) {
    const s = START_SLOTS[i];
    slots.push(s ? { m: s[0], lv: 1, st: s[1], on: true } : { m: null, lv: 0, st: 'empty', on: true });
  }
  const state = {
    v: SAVE_VERSION,
    seed,
    day: 0,
    speed: 1,
    paused: true,
    rc: 0,
    res: { ...START_RES },
    cap: BASE_CAP,
    ship: { name: shipName, tier: 0, hull: 58, star: -1, travel: null, slots },
    crew: { count: 412, morale: 55 },
    officers: officers || POSTS.map((p, i) => randomOfficer(hash32(seed, 500 + i), p.id)),
    guests: [],
    mining: [],
    survey: null,
    invest: null,
    jobs: [],
    policy: { metalReserve: 160 },
    systems: {},
    tech: { done: [], active: null, prog: {}, bank: 0 },
    civs: CIVS.map(() => ({ met: false, rel: 0, known: false, gift: -999, hail: -999 })),
    quest: { frags: [], known: [0], done: {}, won: null },
    stats: { jumps: 0, visited: 0, fights: 0 },
    log: [],
    event: { kind: 'intro' },
    savedAt: 0,
  };
  return state;
}

export function serialize(state) {
  const copy = { ...state, savedAt: Date.now() };
  delete copy._fx;
  return JSON.stringify(copy);
}

const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);

/** Liest einen Spielstand und repariert, was fehlt oder unplausibel ist. */
export function deserialize(str) {
  const s = typeof str === 'string' ? JSON.parse(str) : str;
  if (!s || typeof s !== 'object' || !Number.isFinite(s.seed)) throw new Error('Kein gültiger Spielstand.');
  if (num(s.v) > SAVE_VERSION) throw new Error('Dieser Spielstand stammt aus einer neueren Version.');
  const fresh = newGame({ seed: s.seed });
  const out = { ...fresh, ...s, v: SAVE_VERSION };
  out.day = Math.max(0, num(s.day));
  out.speed = Math.min(3, Math.max(1, num(s.speed, 1) | 0));
  out.paused = true;
  out.res = { ...fresh.res };
  for (const k of Object.keys(fresh.res)) out.res[k] = Math.max(0, num(s.res && s.res[k]));
  out.ship = { ...fresh.ship, ...(s.ship || {}) };
  out.ship.name = String(out.ship.name || 'VSS Meridian').slice(0, 40);
  out.ship.tier = Math.min(HULL_TIERS.length - 1, Math.max(0, num(out.ship.tier) | 0));
  out.ship.hull = Math.min(100, Math.max(1, num(out.ship.hull, 50)));
  out.ship.slots = (Array.isArray(out.ship.slots) ? out.ship.slots : fresh.ship.slots)
    .slice(0, HULL_TIERS[out.ship.tier].slots)
    .map((sl) => (sl && MODULES[sl.m]
      ? { m: sl.m, lv: Math.min(MODULES[sl.m].max, Math.max(0, num(sl.lv, 1) | 0)), st: ['ok', 'damaged', 'building'].includes(sl.st) ? sl.st : 'ok', on: sl.on !== false }
      : { m: null, lv: 0, st: 'empty', on: true }));
  while (out.ship.slots.length < HULL_TIERS[out.ship.tier].slots) out.ship.slots.push({ m: null, lv: 0, st: 'empty', on: true });
  out.crew = { count: Math.max(1, num(s.crew && s.crew.count, 412)), morale: Math.min(100, Math.max(0, num(s.crew && s.crew.morale, 55))) };
  out.officers = (Array.isArray(s.officers) ? s.officers : fresh.officers).slice(0, POSTS.length).map((o, i) => {
    const base = fresh.officers[i];
    const portrait = {};
    for (const [k, n] of Object.entries(PORTRAIT_RANGES)) portrait[k] = Math.min(n - 1, Math.max(0, num(o.portrait && o.portrait[k]) | 0));
    return {
      id: String(o.id || base.id).replace(/[^\w-]/g, '').slice(0, 40) || base.id,
      post: POSTS.some((p) => p.id === o.post) ? o.post : base.post,
      name: String(o.name || base.name).slice(0, 40),
      rank: RANKS.includes(o.rank) ? o.rank : base.rank,
      bg: BACKGROUNDS.some((b) => b.id === o.bg) ? o.bg : base.bg,
      traits: (Array.isArray(o.traits) ? o.traits : base.traits).filter((t) => TRAITS.some((x) => x.id === t)).slice(0, 2),
      skill: Math.min(5, Math.max(1, num(o.skill, 1) | 0)),
      xp: Math.max(0, num(o.xp)),
      portrait,
      img: !!o.img,
    };
  });
  out.tech = { done: [], active: null, prog: {}, bank: 0, ...(s.tech || {}) };
  out.tech.done = (out.tech.done || []).filter((id) => TECH[id]);
  if (!TECH[out.tech.active]) out.tech.active = null;
  out.civs = CIVS.map((_, i) => ({ met: false, rel: 0, known: false, gift: -999, hail: -999, ...((s.civs && s.civs[i]) || {}) }));
  out.guests = [...new Set(Array.isArray(s.guests) ? s.guests : [])].filter((ci) => CIVS[ci] && CIVS[ci].guest);
  out.quest = { ...fresh.quest, ...(s.quest || {}) };
  out.stats = { ...fresh.stats, ...(s.stats || {}) };
  out.policy = { ...fresh.policy, ...(s.policy || {}) };
  out.systems = s.systems && typeof s.systems === 'object' ? s.systems : {};
  out.mining = Array.isArray(s.mining) ? s.mining : [];
  out.jobs = Array.isArray(s.jobs) ? s.jobs : [];
  out.log = (Array.isArray(s.log) ? s.log : []).slice(0, 250).map((e) => ({ d: num(e.d), t: String(e.t || ''), k: String(e.k || 'info') }));
  out.event = s.event && typeof s.event === 'object' ? s.event : null;
  out._fx = [];
  return out;
}
