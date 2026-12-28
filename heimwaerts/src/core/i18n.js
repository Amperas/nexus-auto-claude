// Mehrsprachigkeit. Kein Text steht im Code oder in den Datentabellen;
// alles läuft über Schlüssel, die hier in die aktive Sprache übersetzt werden.
//
//   t('ui.pause')                         einfacher Text
//   t('log.jump', { ly: 120, days: 2.5 }) Platzhalter {ly}, {days}
//   "{n|Tag|Tage}"                        Einzahl/Mehrzahl nach dem Wert von n
//
// Werte von Platzhaltern dürfen sein:
//   Zahl              wird in der Schreibweise der Sprache formatiert
//   '@schluessel'     wird selbst übersetzt (z. B. '@res.metal')
//   [schluessel, p]   wird mit eigenen Platzhaltern übersetzt
//   { $cost: {...} }  Liste "40 Legierungen, 3 Bauteile"
//   { $list: [...] }  Aufzählung beliebiger Werte, mit Komma getrennt
//
// Dadurch lassen sich Logbuch-Einträge als Schlüssel + Werte speichern und
// erscheinen nach einem Sprachwechsel in der neuen Sprache.
//
// Eine neue Sprache: Ordner src/i18n/<kürzel>/ anlegen (Kopie von en/),
// in src/i18n/index.js eintragen. Der Test „Sprachen“ meldet fehlende Texte.

const packs = {};
const meta = {};
let lang = 'de';
const FALLBACK = 'de';
const listeners = new Set();

export function registerLocale(id, info, dict) {
  meta[id] = { id, ...info };
  packs[id] = { ...(packs[id] || {}), ...dict };
}

export const languages = () => Object.values(meta);
export const getLang = () => lang;
export const hasLang = (id) => !!packs[id];
export const dictionary = (id) => packs[id] || {};

export function setLang(id) {
  if (!packs[id] || id === lang) return false;
  lang = id;
  for (const fn of listeners) fn(lang);
  return true;
}

export function onLangChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Beste verfügbare Sprache für eine Liste von Wünschen (z. B. navigator.languages). */
export function pickLang(wanted) {
  for (const w of wanted || []) {
    const short = String(w || '').toLowerCase().split('-')[0];
    if (packs[short]) return short;
  }
  return FALLBACK;
}

const locale = () => (meta[lang] && meta[lang].locale) || 'de-DE';

/** Ganze Zahl in der Schreibweise der Sprache. */
export const num = (n) => Math.floor(Number(n) || 0).toLocaleString(locale());
/** Zahl mit genau einer Nachkommastelle. */
export const num1 = (n) => (Math.round((Number(n) || 0) * 10) / 10).toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** Zahl mit höchstens einer Nachkommastelle (für Platzhalter). */
const auto = (n) => (Math.round(n * 10) / 10).toLocaleString(locale(), { maximumFractionDigits: 1 });

export const has = (key) => (packs[lang] && key in packs[lang]) || (packs[FALLBACK] && key in packs[FALLBACK]);

function value(v) {
  if (v == null) return '';
  if (typeof v === 'number') return auto(v);
  if (typeof v === 'string') return v.startsWith('@') ? t(v.slice(1)) : v;
  if (Array.isArray(v)) return t(v[0], v[1]);
  if (typeof v === 'object') {
    if (v.$cost) {
      const parts = Object.entries(v.$cost).filter(([, n]) => n > 0).map(([k, n]) => `${num(n)} ${t(`res.${k}`)}`);
      return parts.length ? parts.join(', ') : t('misc.nothing');
    }
    if (v.$list) return v.$list.map(value).join(', ');
  }
  return String(v);
}

export function t(key, params) {
  let s = packs[lang] && packs[lang][key];
  if (s == null) s = packs[FALLBACK] && packs[FALLBACK][key];
  if (s == null) return key;
  if (typeof s === 'function') return s(params || {}, value);
  if (!params || s.indexOf('{') < 0) return s;
  return s.replace(/\{(\w+)(?:\|([^{}|]*)\|([^{}]*))?\}/g, (m, name, one, other) => {
    if (!(name in params)) return m;
    if (other !== undefined) return Number(params[name]) === 1 ? one : other;
    return value(params[name]);
  });
}

/**
 * Übersetzt einen Eintrag, wie ihn die Simulation liefert:
 * [schluessel, werte] · '@schluessel' · { m, p } (Logbuch) · { raw } (alter Text).
 */
export function tx(e) {
  if (e == null || e === '') return '';
  if (typeof e === 'string') return e.startsWith('@') ? t(e.slice(1)) : e;
  if (Array.isArray(e)) return t(e[0], e[1]);
  if (e.m) return t(e.m, e.p);
  return String(e.raw || e.t || '');
}

export const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
