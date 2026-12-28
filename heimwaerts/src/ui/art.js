// Bilder. Liegt für einen Schlüssel (z. B. "event.artifact" oder
// "civ.vael") ein Bild in assets/art/, wird es gezeigt; sonst zeichnet das
// Spiel einen Platzhalter. So lässt sich die Grafik Stück für Stück durch
// generierte Bilder ersetzen, ohne Code anzufassen. Siehe art/STYLEGUIDE.md.

import { iconSVG } from './dom.js';
import { describePortrait } from './portrait.js';

let manifest = {};
let style = {
  prefix: 'Painterly science-fiction concept art, muted naval palette of deep navy and slate with warm amber accent light and cool cyan rim light, visible brushwork, soft film grain, grounded military realism, no text, no watermark.',
  portrait: 'Bust portrait, three-quarter view, shoulders visible, dark high-collared naval uniform with coloured shoulder boards, plain dark bulkhead background with a soft amber glow from the upper left, calm serious expression.',
};

export async function loadArt() {
  const get = async (url) => {
    try {
      const r = await fetch(url, { cache: 'no-cache' });
      return r.ok ? await r.json() : null;
    } catch { return null; }
  };
  const [m, s] = await Promise.all([get('assets/art/manifest.json'), get('art/style.json')]);
  if (m && typeof m === 'object') manifest = m;
  if (s && typeof s === 'object') style = { ...style, ...s };
}

export function artURL(key) {
  const file = manifest[key];
  return typeof file === 'string' && /^[\w.-]+\.(png|jpe?g|webp)$/i.test(file) ? `assets/art/${file}` : null;
}

/** Fertiger Prompt für ein Offiziersporträt im Spielstil (für Gemini u. a.). */
export function portraitPrompt(officer) {
  const colour = { co: 'amber gold', xo: 'pale gold', eng: 'orange', sci: 'cyan', tac: 'red', med: 'green', cag: 'teal', ops: 'bronze', env: 'pale gold', cyb: 'violet' }[officer.post] || 'steel grey';
  const role = { co: 'commanding officer', xo: 'executive officer', eng: 'chief engineer', sci: 'science officer', tac: 'tactical officer', med: 'chief medical officer',
    cag: 'fighter wing commander', ops: 'operations officer', env: 'diplomatic envoy', cyb: 'head of cybernetics' }[officer.post] || 'staff officer';
  return `${style.prefix} ${style.portrait} Subject: ${describePortrait(officer.portrait)}. Role: ${role} of a stranded carrier warship; shoulder boards in ${colour}. Aspect ratio 4:5.`;
}

const SCENE_ICON = { intro: 'gate', artifact: 'artifact', derelict: 'derelict', ruins: 'ruins', signal: 'signal', hazard: 'hazard', beacon: 'beacon', gate: 'gate', crew: 'crew', civ: 'contacts' };

/** Platzhalterbild für Ereignisse: Sternenfeld mit großem Sinnbild. */
export function sceneSVG(key, color = '#f2a93b') {
  const kind = key.split('.')[1] || 'intro';
  let s = 0;
  for (const ch of key) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  const next = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
  let stars = '';
  for (let i = 0; i < 90; i++) stars += `<circle cx="${(next() * 640).toFixed(0)}" cy="${(next() * 240).toFixed(0)}" r="${(0.4 + next() * 1.3).toFixed(1)}" fill="#fff" opacity="${(0.2 + next() * 0.7).toFixed(2)}"/>`;
  const glyph = iconSVG(key.startsWith('civ.') ? 'contacts' : SCENE_ICON[kind] || 'target', 120).replace('<svg', '<svg x="260" y="60"');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><radialGradient id="sc${s}" cx="0.5" cy="0.55" r="0.7"><stop offset="0" stop-color="${color}" stop-opacity="0.38"/><stop offset="1" stop-color="#070b12" stop-opacity="0"/></radialGradient></defs>
    <rect width="640" height="240" fill="#0a121d"/>${stars}<rect width="640" height="240" fill="url(#sc${s})"/>
    <g color="${color}" opacity="0.9">${glyph}</g></svg>`;
}
