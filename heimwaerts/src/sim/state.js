// Spielstand: Aufbau eines neuen Spiels, Speichern und Laden.
//
// Der Spielstand ist reines JSON. Die Galaxie steckt nur als Seed darin.
// Porträtbilder liegen NICHT im Spielstand (siehe ui/storage.js).
// Texte stehen nie im Spielstand, nur Schlüssel (siehe core/i18n.js).

import { mulberry32, hash32, pick, rint } from '../core/rng.js';
import { START_RES, BASE_CAP } from '../data/resources.js';
import { HULL_TIERS, START_SLOTS, MODULES, BAYS, GRADES, emptySlot } from '../data/modules.js';
import { POSTS, BACKGROUNDS, TRAITS, FIRST_NAMES, LAST_NAMES, RANKS, RANKS_V1, PORTRAIT_RANGES, MAX_CHARS, MAX_SKILL } from '../data/crew.js';
import { CIVS } from '../data/civs.js';
import { TECH, TECH_V1 } from '../data/tech.js';
import { ITEMS, INV_SLOTS, slotKind } from '../data/items.js';
import { SHIPS } from '../data/ships.js';

export const SAVE_VERSION = 2;
export const DEFAULT_SHIP = 'VSS Meridian';

export function randomPortrait(r) {
  const p = {};
  for (const [k, n] of Object.entries(PORTRAIT_RANGES)) p[k] = Math.floor(r() * n);
  if (r() < 0.55) p.beard = 0;
  if (r() < 0.6) p.extra = 0;
  return p;
}

const emptyInv = () => Object.fromEntries(INV_SLOTS.map((s) => [s, null]));

/** Erzeugt einen Charakter. `postId` null = Reserve (ohne Posten). */
export function randomOfficer(seed, postId = null) {
  const r = mulberry32(hash32(seed, 99));
  const t1 = pick(r, TRAITS).id;
  let t2 = pick(r, TRAITS).id;
  while (t2 === t1) t2 = pick(r, TRAITS).id;
  return {
    id: `${postId || 'c'}-${(seed >>> 0).toString(36)}`,
    post: POSTS.some((p) => p.id === postId) ? postId : null,
    name: `${pick(r, FIRST_NAMES)} ${pick(r, LAST_NAMES)}`,
    rank: postId === 'co' ? 4 : postId ? rint(r, 1, 3) : rint(r, 0, 2),
    bg: pick(r, BACKGROUNDS).id,
    traits: [t1, t2],
    skill: 1,
    xp: 0,
    portrait: randomPortrait(r),
    img: false,
    inv: emptyInv(),
    // Aufenthaltsort für die spätere 3D-Begehung (siehe src/world/scene.js)
    pos: { area: 'ship', room: 0, x: 0, y: 0, z: 0 },
  };
}

export function newGame({ seed = (Math.random() * 2 ** 31) | 0, shipName = DEFAULT_SHIP, officers = null } = {}) {
  const slots = [];
  for (let i = 0; i < HULL_TIERS[0].slots; i++) {
    const s = START_SLOTS[i];
    slots.push(s ? { m: s[0], lv: 1, st: s[1], on: true, ty: MODULES[s[0]].bay === 'core' ? 'core' : 'gen', gr: 1 } : emptySlot());
  }
  return {
    v: SAVE_VERSION,
    seed,
    day: 0,
    speed: 1,
    paused: true,
    rc: 0,
    cc: 0,
    res: { ...START_RES },
    cap: BASE_CAP,
    ship: { name: shipName, tier: 0, hull: 58, star: -1, travel: null, slots },
    crew: { count: 412, morale: 55 },
    chars: officers || POSTS.map((p, i) => randomOfficer(hash32(seed, 500 + i), p.id)),
    locker: { envsuit: 2, scanner: 1, sidearm: 2, toolkit: 1 },
    guests: [],
    docked: [],
    yard: null,
    probes: [],
    mining: [],
    survey: null,
    invest: null,
    jobs: [],
    policy: { metalReserve: 160 },
    systems: {},
    tech: { done: [], active: null, prog: {}, bank: 0 },
    civs: CIVS.map(() => ({ met: false, rel: 0, known: false, gift: -999, hail: -999 })),
    quest: { frags: [], known: [0], done: {}, won: null, ashen: 0 },
    threat: { last: -999, recruit: -999 },
    stats: { jumps: 0, visited: 0, fights: 0, wins: 0, probes: 0 },
    log: [],
    event: { kind: 'intro' },
    savedAt: 0,
  };
}

export function serialize(state) {
  const copy = { ...state, savedAt: Date.now() };
  delete copy._fx;
  return JSON.stringify(copy);
}

const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const fail = (key) => Object.assign(new Error(key), { key });

function readChar(o, base) {
  const portrait = {};
  for (const [k, n] of Object.entries(PORTRAIT_RANGES)) portrait[k] = clamp(num(o.portrait && o.portrait[k]) | 0, 0, n - 1);
  const inv = emptyInv();
  for (const s of INV_SLOTS) {
    const it = o.inv && o.inv[s];
    if (it && ITEMS[it] && ITEMS[it].slot === slotKind(s)) inv[s] = it;
  }
  const rank = typeof o.rank === 'string' ? RANKS_V1.indexOf(o.rank) : num(o.rank, base.rank) | 0;
  const pos = o.pos && typeof o.pos === 'object' ? o.pos : {};
  return {
    id: String(o.id || base.id).replace(/[^\w-]/g, '').slice(0, 40) || base.id,
    post: POSTS.some((p) => p.id === o.post) ? o.post : null,
    name: String(o.name || base.name).slice(0, 40),
    rank: clamp(rank < 0 ? base.rank : rank, 0, RANKS - 1),
    bg: BACKGROUNDS.some((b) => b.id === o.bg) ? o.bg : base.bg,
    traits: (Array.isArray(o.traits) ? o.traits : base.traits).filter((t) => TRAITS.some((x) => x.id === t)).slice(0, 2),
    skill: clamp(num(o.skill, 1) | 0, 1, MAX_SKILL),
    xp: Math.max(0, num(o.xp)),
    portrait,
    img: !!o.img,
    inv,
    pos: { area: ['ship', 'surface'].includes(pos.area) ? pos.area : 'ship', room: num(pos.room) | 0, x: num(pos.x), y: num(pos.y), z: num(pos.z) },
  };
}

/** Liest einen Spielstand (auch der ersten Version) und repariert, was fehlt oder unplausibel ist. */
export function deserialize(str) {
  let s;
  try { s = typeof str === 'string' ? JSON.parse(str) : str; } catch { throw fail('err.saveInvalid'); }
  if (!s || typeof s !== 'object' || !Number.isFinite(s.seed)) throw fail('err.saveInvalid');
  if (num(s.v) > SAVE_VERSION) throw fail('err.saveNewer');
  const old = num(s.v, 1) < 2;
  const fresh = newGame({ seed: s.seed });
  const out = { ...fresh, ...s, v: SAVE_VERSION };
  delete out.officers;
  out.day = Math.max(0, num(s.day));
  out.speed = clamp(num(s.speed, 1) | 0, 1, 3);
  out.paused = true;
  out.rc = num(s.rc) | 0;
  out.cc = num(s.cc) | 0;
  out.res = { ...fresh.res };
  for (const k of Object.keys(fresh.res)) out.res[k] = Math.max(0, num(s.res && s.res[k]));
  out.ship = { ...fresh.ship, ...(s.ship || {}) };
  out.ship.name = String(out.ship.name || DEFAULT_SHIP).slice(0, 40);
  out.ship.tier = clamp(num(out.ship.tier) | 0, 0, HULL_TIERS.length - 1);
  out.ship.hull = clamp(num(out.ship.hull, 50), 1, 100);
  out.ship.slots = (Array.isArray(out.ship.slots) ? out.ship.slots : fresh.ship.slots)
    .slice(0, HULL_TIERS[out.ship.tier].slots)
    .map((sl) => {
      const def = sl && MODULES[sl.m];
      const gr = clamp(num(sl && sl.gr, 1) | 0, 1, GRADES.length - 1);
      const core = def && def.bay === 'core';
      const ty = core ? 'core' : sl && BAYS[sl.ty] && sl.ty !== 'core' ? sl.ty : 'gen';
      if (!def) return { ...emptySlot(), ty, gr };
      return { m: sl.m, lv: clamp(num(sl.lv, 1) | 0, 0, def.max), st: ['ok', 'damaged', 'building'].includes(sl.st) ? sl.st : 'ok', on: sl.on !== false, ty, gr };
    });
  while (out.ship.slots.length < HULL_TIERS[out.ship.tier].slots) out.ship.slots.push(emptySlot());
  out.crew = { count: Math.max(1, num(s.crew && s.crew.count, 412)), morale: clamp(num(s.crew && s.crew.morale, 55), 0, 100) };

  const list = Array.isArray(s.chars) ? s.chars : Array.isArray(s.officers) ? s.officers : fresh.chars;
  const seen = new Set(), posts = new Set();
  out.chars = list.slice(0, MAX_CHARS).filter((o) => o && typeof o === 'object').map((o, i) => {
    const c = readChar(o, fresh.chars[i % fresh.chars.length]);
    while (seen.has(c.id)) c.id = `${c.id}x`.slice(0, 44);
    seen.add(c.id);
    if (c.post && posts.has(c.post)) c.post = null;
    if (c.post) posts.add(c.post);
    return c;
  });
  if (!out.chars.length) out.chars = fresh.chars;
  out.locker = {};
  for (const [k, n] of Object.entries(s.locker && typeof s.locker === 'object' ? s.locker : fresh.locker)) if (ITEMS[k] && num(n) > 0) out.locker[k] = Math.min(999, num(n) | 0);

  out.tech = { done: [], active: null, prog: {}, bank: 0, ...(s.tech || {}) };
  const map = (id) => (old && TECH_V1[id]) || id;
  out.tech.done = [...new Set((Array.isArray(out.tech.done) ? out.tech.done : []).map(map))].filter((id) => TECH[id]);
  // Stufen-Technologien setzen ihre Vorgänger voraus: Lücken aus alten Ständen schließen
  for (const id of [...out.tech.done]) for (let n = TECH[id].stage - 1; n >= 1; n--) { const p = `${TECH[id].line}${n}`; if (!out.tech.done.includes(p)) out.tech.done.push(p); }
  out.tech.active = TECH[map(out.tech.active)] && !out.tech.done.includes(map(out.tech.active)) ? map(out.tech.active) : null;
  const prog = {};
  for (const [k, v] of Object.entries(out.tech.prog && typeof out.tech.prog === 'object' ? out.tech.prog : {})) if (TECH[map(k)]) prog[map(k)] = Math.max(0, num(v));
  out.tech.prog = prog;
  out.tech.bank = Math.max(0, num(out.tech.bank));

  out.civs = CIVS.map((_, i) => ({ met: false, rel: 0, known: false, gift: -999, hail: -999, ...((s.civs && s.civs[i]) || {}) }));
  out.guests = [...new Set(Array.isArray(s.guests) ? s.guests : [])].filter((ci) => CIVS[ci] && CIVS[ci].guest);
  out.docked = (Array.isArray(s.docked) ? s.docked : []).filter((x) => x && SHIPS[x.cls]).slice(0, 40)
    .map((x, i) => ({ id: String(x.id || `s${i}`).slice(0, 20), cls: x.cls, name: String(x.name || '').slice(0, 40), hp: clamp(num(x.hp, 100), 1, 100) }));
  out.yard = s.yard && SHIPS[s.yard.cls] ? { cls: s.yard.cls, left: Math.max(0, num(s.yard.left)), total: Math.max(1, num(s.yard.total, 1)) } : null;
  out.probes = (Array.isArray(s.probes) ? s.probes : []).filter((p) => p && Number.isInteger(p.to) && p.to >= 0).slice(0, 60)
    .map((p) => ({ from: num(p.from) | 0, to: p.to, t: Math.max(0, num(p.t)), dur: Math.max(0.1, num(p.dur, 1)) }));
  out.quest = { ...fresh.quest, ...(s.quest || {}) };
  out.quest.frags = [...new Set(Array.isArray(out.quest.frags) ? out.quest.frags : [])].filter((i) => i >= 0 && i < 5);
  out.threat = { ...fresh.threat, ...(s.threat || {}) };
  out.stats = { ...fresh.stats, ...(s.stats || {}) };
  out.policy = { ...fresh.policy, ...(s.policy || {}) };
  out.systems = s.systems && typeof s.systems === 'object' ? s.systems : {};
  if (old) for (const ss of Object.values(out.systems)) if (ss && typeof ss === 'object') ss.v = 1;
  out.mining = Array.isArray(s.mining) ? s.mining : [];
  out.jobs = (Array.isArray(s.jobs) ? s.jobs : []).filter((j) => j && typeof j === 'object');
  // Logbuch: neue Einträge tragen Schlüssel (m) und Werte (p), alte nur Text (raw)
  out.log = (Array.isArray(s.log) ? s.log : []).slice(0, 250).map((e) => (e && e.m
    ? { d: num(e.d), m: String(e.m), p: e.p && typeof e.p === 'object' ? e.p : undefined, k: String(e.k || 'info') }
    : { d: num(e && e.d), raw: String((e && (e.raw || e.t)) || ''), k: String((e && e.k) || 'info') }));
  out.event = s.event && typeof s.event === 'object' ? s.event : null;
  out._fx = [];
  return out;
}
