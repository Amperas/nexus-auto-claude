// Kleine DOM-Helfer. Texte aus dem Spielstand werden immer als Textknoten
// gesetzt, nie als HTML.

import { RES } from '../data/resources.js';

/** h('div.klasse#id', {onclick, title, ...}, ...kinder) */
export function h(sel, props, ...kids) {
  const [tagid, ...cls] = sel.split('.');
  const [tag, id] = tagid.split('#');
  const el = document.createElement(tag || 'div');
  if (id) el.id = id;
  if (cls.length) el.className = cls.join(' ');
  if (props != null && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) {
    kids.unshift(props);
    props = null;
  }
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className += (el.className ? ' ' : '') + v;
    else if (k === 'style') for (const [sk, sv] of Object.entries(v)) el.style.setProperty(sk, sv);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'svg') el.innerHTML = v; // nur für im Code erzeugtes SVG
    else if (k in el) el[k] = v;
    else el.setAttribute(k, v);
  }
  const add = (kid) => {
    if (kid == null || kid === false) return;
    if (Array.isArray(kid)) kid.forEach(add);
    else el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  };
  kids.forEach(add);
  return el;
}

export const fmt = (n) => Math.floor(n).toLocaleString('de-DE');
export const fmt1 = (n) => (Math.round(n * 10) / 10).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const pct = (n) => `${Math.round(n * 100)} %`;

const START_DATE = Date.UTC(2387, 2, 14);
export function dateText(day) {
  const d = new Date(START_DATE + Math.floor(day) * 86400000);
  return `${String(d.getUTCDate()).padStart(2, '0')}.${String(d.getUTCMonth() + 1).padStart(2, '0')}.${d.getUTCFullYear()}`;
}

const P = (d, extra = '') => `<path d="${d}" ${extra}/>`;
const ICONS = {
  galaxy: P('M12 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0') + P('M12 5a7 7 0 0 1 7 7M12 19a7 7 0 0 1-7-7M4 8a9 9 0 0 1 6-5M20 16a9 9 0 0 1-6 5'),
  system: P('M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0') + P('M3 12a9 4.5 0 1 0 18 0a9 4.5 0 1 0-18 0') + P('M19 8.5m-1.4 0a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0-2.8 0', 'fill="currentColor"'),
  ship: P('M2 13l3-4h10l5 2 2 2-2 2-5 2H5z') + P('M8 9V6h4v3M9 13h5'),
  tech: P('M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.5 15h9'),
  crew: P('M12 8m-3.5 0a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0') + P('M4.5 21a7.5 7.5 0 0 1 15 0'),
  contacts: P('M12 3l8 9-8 9-8-9z') + P('M12 9v6M9 12h6'),
  log: P('M5 4h14v16H5zM8 8h8M8 12h8M8 16h5'),
  menu: P('M4 7h16M4 12h16M4 17h16'),
  pause: P('M8 5v14M16 5v14', 'stroke-width="3"'),
  play: P('M7 5l12 7-12 7z', 'fill="currentColor"'),
  target: P('M12 12m-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0') + P('M12 2v5M12 17v5M2 12h5M17 12h5'),
  plus: P('M12 5v14M5 12h14'),
  minus: P('M5 12h14'),
  dice: P('M5 5h14v14H5z') + P('M9 9h.01M15 9h.01M12 12h.01M9 15h.01M15 15h.01', 'stroke-width="2.6"'),
  alert: P('M12 3l10 18H2zM12 10v5M12 18h.01'),
  check: P('M4 12l5 5 11-11'),
  lock: P('M6 11h12v9H6zM9 11V7a3 3 0 0 1 6 0v4'),
  // Module
  bridge: P('M6 6h12v12H6zM9 9h6v6H9zM3 9h3M3 15h3M18 9h3M18 15h3M9 3v3M15 3v3M9 18v3M15 18v3'),
  drive: P('M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0') + P('M8 12h8M13 9l3 3-3 3'),
  reactor: P('M12 12m-1.6 0a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0', 'fill="currentColor"') + P('M3 12a9 3.6 0 1 0 18 0a9 3.6 0 1 0-18 0') + P('M3 12a9 3.6 0 1 0 18 0a9 3.6 0 1 0-18 0', 'transform="rotate(60 12 12)"') + P('M3 12a9 3.6 0 1 0 18 0a9 3.6 0 1 0-18 0', 'transform="rotate(120 12 12)"'),
  quarters: P('M3 18v-8M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5M6.5 12m-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0'),
  hydro: P('M12 21V10M12 14c-5 0-7-3-7-7 4 0 7 2 7 7zM12 11c0-4 2-6 6-6 0 4-2 6-6 6z'),
  medbay: P('M9 4h6v5h5v6h-5v5H9v-5H4V9h5z'),
  storage: P('M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8'),
  hangar: P('M12 9l6 3-6 3-6-3zM6 12l-3-2M18 12l3-2M12 15v4M9 19h6M12 9V6'),
  refinery: P('M5 21V9l4-3v15M9 21V11h5v10M14 21V5h5v16M3 21h18'),
  assembler: P('M5 16l7 4 7-4V8l-7-4-7 4zM5 8l7 4 7-4M12 12v8') + P('M9 3h6', 'stroke-width="2.4"'),
  robotics: P('M6 9h12v9H6zM12 9V5M12 5m-1.4 0a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0-2.8 0M9.5 13h.01M14.5 13h.01M3 12v4M21 12v4', 'stroke-width="1.8"'),
  lab: P('M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.5 15h9'),
  sensors: P('M4 18a12 12 0 0 1 16 0M7.5 14.5a7 7 0 0 1 9 0M12 11v10M12 8m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0'),
  xenolab: P('M12 3l3 15H9zM7 21h10M2 12c3-4 6-5 10-5s7 1 10 5'),
  weapons: P('M12 12m-7 0a7 7 0 1 0 14 0a7 7 0 1 0-14 0') + P('M12 2v6M12 16v6M2 12h6M16 12h6'),
  fighters: P('M12 3l2 8 7 5v2l-7-2-.5 3 2 1.5V22l-3.5-1L8.5 22v-1.5l2-1.5-.5-3-7 2v-2l7-5z'),
  shields: P('M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z'),
  // Anomalien
  artifact: P('M12 2l5 8-5 12-5-12zM7 10h10'),
  derelict: P('M3 15l5-6h6l-2 3 5-1 4 3-6 3H6zM15 5l2 2M19 4v3'),
  ruins: P('M4 20V9l3-2v13M10 20V5l4 2v13M17 20v-8l3 1v7M2 20h20'),
  signal: P('M12 20v-8M12 9m-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M8 13a5.5 5.5 0 0 1 0-8M16 5a5.5 5.5 0 0 1 0 8M5 16a10 10 0 0 1 0-14M19 2a10 10 0 0 1 0 14'),
  hazard: P('M12 3l10 18H2zM12 10v5M12 18h.01'),
  beacon: P('M12 2l3 18H9zM6 22h12M3 8l4 1M21 8l-4 1M4 14l4-1M20 14l-4-1'),
  gate: P('M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0') + P('M12 12m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0'),
};

export function iconSVG(name, size = 20) {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.target}</svg>`;
}

export const icon = (name, size = 20, cls = '') => h(`span.ico${cls ? '.' + cls : ''}`, { svg: iconSVG(name, size) });

/** Kosten als farbige Marken; rot, was nicht bezahlbar ist. */
export function costChips(cost, state) {
  return h('span.cost', Object.entries(cost || {}).map(([k, v]) =>
    h('span.chip', { class: state && (state.res[k] || 0) < v ? 'lack' : '', title: RES[k].name },
      h('i.dot', { style: { background: RES[k].color } }), `${fmt(v)} ${RES[k].name}`)));
}

export function bar(value, max, cls = '') {
  const f = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return h(`div.bar${cls ? '.' + cls : ''}`, h('i', { style: { width: `${f * 100}%` } }));
}

export function button(label, onclick, opts = {}) {
  return h(`button.btn${opts.cls ? '.' + opts.cls : ''}`, { type: 'button', onclick, disabled: !!opts.disabled, title: opts.title || '' },
    opts.icon ? icon(opts.icon, 16) : null, label);
}
