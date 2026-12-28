// Beschreibt Wirkungen in der aktiven Sprache: Boni von Technologien,
// Charakteren, Ausrüstung, Gästen (mods) und die Wirkung von Modulen (fx).

import { t, num, num1 } from '../i18n/index.js';
import { TECH, MOD_FLAT } from '../data/tech.js';
import { MODULES, HULL_TIERS, BAYS, GRADES } from '../data/modules.js';
import { SHIPS } from '../data/ships.js';
import { ITEMS } from '../data/items.js';
import { ROMAN } from '../core/i18n.js';
import { pct } from './dom.js';

const sign = (v) => (v > 0 ? '+' : '−');

/** Ein Bonus als Text, z. B. „Sprungreichweite +12 %". */
export function modText(key, v) {
  const val = MOD_FLAT.has(key) ? `${sign(v)}${Math.abs(Math.round(v * 10) / 10)}` : `${sign(v)}${pct(Math.abs(v))}`;
  return t(`fx.${key}`, { v: val });
}

export const modLines = (mods, f = 1) => Object.entries(mods || {}).filter(([, v]) => v).map(([k, v]) => modText(k, v * f));

const FX_PCT = new Set(['build', 'artifact', 'survey', 'range', 'xp', 'upkeep', 'salvage', 'probeRange']);

/** Wirkung eines Moduls auf Stufe `lv`. */
export function fxLines(def, lv = 1) {
  const lines = Object.entries(def.fx || {}).map(([k, v]) => {
    const total = k === 'range' ? v : v * lv;
    const val = FX_PCT.has(k) ? `${sign(total)}${pct(Math.abs(total))}` : Number.isInteger(total) ? num(total) : num1(total);
    return t(`fxm.${k}`, { v: val });
  });
  lines.push(t(def.energy > 0 ? 'ui.energyOut' : 'ui.energyIn', { n: Math.abs(def.energy * lv) }));
  if (def.crew) lines.push(t('ui.crewNeed', { n: def.crew * lv }));
  return lines;
}

export const techTitle = (id) => {
  const x = TECH[id];
  return x.stages > 1 ? t('tech.fmt', { name: t(`tech.${x.line}`), n: ROMAN[x.stage - 1] }) : t(`tech.${x.line}`);
};

/** Was eine Technologie freischaltet (Module, Sektionen, Hülle, Platzstufen, Schiffe, Ausrüstung). */
export function techUnlocks(id) {
  const out = [];
  for (const [k, m] of Object.entries(MODULES)) if (m.tech === id) out.push(t('unlock.module', { name: t(`mod.${k}`) }));
  for (const [k, b] of Object.entries(BAYS)) if (b.tech === id) out.push(t('unlock.bay', { name: t(`bay.${k}`) }));
  HULL_TIERS.forEach((h, i) => { if (h.tech === id) out.push(t('unlock.hull', { name: t(`hull.${i}`), slots: h.slots })); });
  GRADES.forEach((g, i) => { if (g && g.tech === id) out.push(t('unlock.grade', { gr: ROMAN[i - 1], lv: g.maxLv })); });
  for (const [k, s] of Object.entries(SHIPS)) if (s.tech === id) out.push(t('unlock.ship', { name: t(`shipcls.${k}`) }));
  for (const [k, it] of Object.entries(ITEMS)) if (it.tech === id) out.push(t('unlock.item', { name: t(`item.${k}`) }));
  return out;
}

/** Alle Wirkungen einer Technologie als Liste. */
export const techLines = (id) => [...modLines(TECH[id].mods), ...TECH[id].flags.map((f) => t(`flag.${f}`)), ...techUnlocks(id)];
