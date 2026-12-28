// Deterministischer Zufall. Alles in der Galaxie leitet sich aus dem Seed ab,
// deshalb muss ein Spielstand nur den Seed speichern, nicht 10.000 Sterne.

export function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash32(a, b = 0) {
  let h = ((a | 0) ^ 0x9e3779b9) + Math.imul(b | 0, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return (h ^ (h >>> 16)) >>> 0;
}

export const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
export const rint = (r, a, b) => a + Math.floor(r() * (b - a + 1));
export const rrange = (r, a, b) => a + r() * (b - a);

export function gauss(r) {
  let u = 0;
  while (u === 0) u = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
}

export function weighted(r, items, weightOf) {
  let total = 0;
  for (const it of items) total += weightOf(it);
  let t = r() * total;
  for (const it of items) {
    t -= weightOf(it);
    if (t <= 0) return it;
  }
  return items[items.length - 1];
}
