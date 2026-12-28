// Prozedurale Offiziersporträts als SVG. Sie dienen als Platzhalter im
// einheitlichen Stil, bis eigene (z. B. KI-generierte) Bilder hochgeladen
// werden. Alle Parameter sind Indizes in feste Paletten.

import { PORTRAIT_RANGES, RANKS } from '../data/crew.js';

const SKIN = ['#f6d7c3', '#eec1a2', '#dba882', '#c68d65', '#a9714b', '#87563a', '#6b4230', '#4e3022'];
const HAIR = ['#1c1a1d', '#3a2a20', '#5b3a22', '#8a5a2b', '#b8862f', '#d9c28a', '#9a9aa0', '#a8382e'];
const EYES = ['#5b3a22', '#2f5d7a', '#3f7a4f', '#7a7a7a', '#8a6a2b', '#2a2a35'];

export const PORTRAIT_LABELS = {
  skin: 'Hautton', face: 'Gesichtsform', hair: 'Frisur', hairColor: 'Haarfarbe', eyes: 'Augenfarbe',
  brows: 'Brauen', mouth: 'Mund', beard: 'Bart', extra: 'Merkmal', age: 'Alter',
};

// Englische Beschreibungen für den Bildgenerator-Prompt
const DESC = {
  skin: ['very fair skin', 'fair skin', 'light tan skin', 'tan skin', 'medium brown skin', 'brown skin', 'dark brown skin', 'deep dark skin'],
  face: ['oval face', 'broad angular jaw', 'narrow face with pointed chin'],
  hair: ['shaved head', 'buzz cut', 'short side-parted hair', 'swept-back hair', 'hair tied in a tight bun', 'chin-length bob', 'short tight curls', 'undercut with a longer top strip', 'hair pulled back in a long braid'],
  hairColor: ['black', 'dark brown', 'brown', 'light brown', 'dark blond', 'blond', 'grey', 'red'],
  eyes: ['brown eyes', 'blue eyes', 'green eyes', 'grey eyes', 'amber eyes', 'very dark eyes'],
  beard: ['clean-shaven', 'stubble', 'moustache', 'full trimmed beard', 'goatee'],
  extra: ['', 'an old scar across the left brow', 'a cybernetic implant plate at the right temple', 'thin rectangular glasses', 'a slim comms headset'],
  age: ['in their early thirties', 'in their mid forties', 'in their late fifties'],
};

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v) => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)));
  return `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
}

export function clampPortrait(p) {
  const out = {};
  for (const [k, n] of Object.entries(PORTRAIT_RANGES)) out[k] = Math.max(0, Math.min(n - 1, (p && p[k]) | 0));
  return out;
}

let uid = 0;

export function portraitSVG(params, color = '#f2a93b', rank = RANKS[1]) {
  const p = clampPortrait(params);
  const id = `pt${++uid}`;
  const skin = SKIN[p.skin], dark = shade(skin, -0.22), line = shade(skin, -0.5);
  const hair = p.age === 2 && p.hairColor < 6 ? shade(HAIR[p.hairColor], 0.35) : HAIR[p.hairColor];
  const hairDark = shade(HAIR[p.hairColor], -0.3);
  const jaw = [35, 40, 30][p.face], chin = [184, 180, 188][p.face];
  const head = `M79 118C79 70 92 58 120 58C148 58 161 70 161 118L${120 + jaw} 158C${114 + jaw} ${chin - 4} 134 ${chin} 120 ${chin}C106 ${chin} ${126 - jaw} ${chin - 4} ${120 - jaw} 158Z`;
  const pips = Math.min(4, Math.max(1, RANKS.indexOf(rank) + 1 - (RANKS.indexOf(rank) > 3 ? 2 : 0)));
  const o = [];

  o.push(`<defs>
    <linearGradient id="${id}b" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="#22344a"/><stop offset="1" stop-color="#0a121d"/></linearGradient>
    <radialGradient id="${id}g" cx="0.3" cy="0.2" r="0.9"><stop offset="0" stop-color="${color}" stop-opacity="0.35"/><stop offset="0.6" stop-color="${color}" stop-opacity="0"/></radialGradient>
    <clipPath id="${id}h"><path d="${head}"/></clipPath>
  </defs>`);
  o.push(`<rect width="240" height="300" fill="url(#${id}b)"/><rect width="240" height="300" fill="url(#${id}g)"/>`);
  o.push(`<g stroke="#ffffff" stroke-opacity="0.06">${[40, 80, 120, 160, 200, 240, 280].map((y) => `<path d="M0 ${y}H240"/>`).join('')}</g>`);
  o.push(`<path d="M14 26V14h12M214 14h12v12M226 274v12h-12M26 286H14v-12" fill="none" stroke="${color}" stroke-opacity="0.7" stroke-width="2"/>`);

  // Haar hinter dem Kopf
  if (p.hair === 4) o.push(`<circle cx="120" cy="46" r="15" fill="${hairDark}"/>`);
  if (p.hair === 5) o.push(`<path d="M68 120C62 56 100 40 122 42C152 42 178 60 172 120L174 186C168 200 152 198 150 190L152 120H88L90 190C88 198 72 200 66 186Z" fill="${hairDark}"/>`);
  if (p.hair === 6) o.push(`<circle cx="120" cy="98" r="57" fill="${hairDark}"/>`);
  if (p.hair === 8) o.push(`<path d="M158 96C176 110 182 150 178 190C176 214 170 232 166 236L158 232C162 220 166 200 166 180C166 150 160 124 152 110Z" fill="${hairDark}"/>`);

  // Uniform
  o.push(`<path d="M24 300C24 250 58 228 96 219H144C182 228 216 250 216 300Z" fill="#18222f"/>`);
  o.push(`<path d="M24 300C24 250 58 228 96 219L104 300Z" fill="#202e3f"/>`);
  o.push(`<path d="M38 252L84 228L90 240L44 264Z" fill="${color}"/><path d="M202 252L156 228L150 240L196 264Z" fill="${color}"/>`);
  for (let i = 0; i < pips; i++) o.push(`<rect x="${130 + i * 9}" y="266" width="6" height="12" rx="1" fill="${color}"/>`);
  o.push(`<path d="M68 268h34v4H68z" fill="#0d151f"/>`);

  // Hals, Kragen
  o.push(`<path d="M103 166H137V226H103Z" fill="${dark}"/>`);
  o.push(`<path d="M94 210L120 236L146 210L152 222L120 254L88 222Z" fill="#26364a" stroke="${color}" stroke-width="1.5"/>`);

  // Kopf
  o.push(`<ellipse cx="78" cy="124" rx="6.5" ry="11" fill="${dark}"/><ellipse cx="162" cy="124" rx="6.5" ry="11" fill="${dark}"/>`);
  o.push(`<path d="${head}" fill="${skin}"/>`);
  o.push(`<g clip-path="url(#${id}h)"><ellipse cx="172" cy="124" rx="36" ry="78" fill="#000" opacity="0.14"/><ellipse cx="120" cy="196" rx="50" ry="26" fill="#000" opacity="0.12"/><ellipse cx="96" cy="92" rx="26" ry="20" fill="#fff" opacity="0.07"/>`);
  if (p.beard === 1) o.push(`<path d="M78 134C84 160 100 150 120 150C140 150 156 160 162 134V200H78Z" fill="${hairDark}" opacity="0.25"/>`);
  if (p.beard === 3) o.push(`<path d="M76 124C80 146 92 156 106 153Q120 149 134 153C148 156 160 146 164 124V200H76Z" fill="${hair}"/>`);
  o.push('</g>');

  // Gesicht
  for (const cx of [102, 138]) {
    o.push(`<ellipse cx="${cx}" cy="123" rx="8.5" ry="4.8" fill="#f1ede4"/><circle cx="${cx}" cy="123" r="4.3" fill="${p.extra === 2 && cx === 138 ? '#5fd4e6' : EYES[p.eyes]}"/><circle cx="${cx}" cy="123" r="1.9" fill="#0c0c10"/><circle cx="${cx - 1.4}" cy="121.6" r="0.9" fill="#fff"/>`);
    o.push(`<path d="M${cx - 9.5} 121.5Q${cx} 114.5 ${cx + 9.5} 121.5" fill="none" stroke="${line}" stroke-width="1.8"/>`);
  }
  const browW = [3.2, 3, 4.8][p.brows];
  o.push(p.brows === 1
    ? `<path d="M92 111Q102 103 112 110M128 110Q138 103 148 111" fill="none" stroke="${hairDark}" stroke-width="${browW}" stroke-linecap="round"/>`
    : `<path d="M92 ${p.brows === 2 ? 108 : 110}L112 ${p.brows === 2 ? 112 : 109}M128 ${p.brows === 2 ? 112 : 109}L148 ${p.brows === 2 ? 108 : 110}" fill="none" stroke="${hairDark}" stroke-width="${browW}" stroke-linecap="round"/>`);
  o.push(`<path d="M118 126C116 138 112 144 114 148C117 151 123 151 126 148" fill="none" stroke="${line}" stroke-width="1.7" stroke-linecap="round" opacity="0.8"/>`);
  o.push(`<path d="${['M108 163Q120 166 132 163', 'M107 161Q120 170 133 161', 'M109 164H131'][p.mouth]}" fill="none" stroke="${shade(skin, -0.55)}" stroke-width="2.4" stroke-linecap="round"/>`);
  if (p.age > 0) o.push(`<path d="M99 146Q95 154 99 163M141 146Q145 154 141 163" fill="none" stroke="${line}" stroke-width="1.2" opacity="${p.age * 0.28}"/>`);
  if (p.age > 1) o.push(`<path d="M94 131Q102 134 110 131M130 131Q138 134 146 131M104 96H136" fill="none" stroke="${line}" stroke-width="1.1" opacity="0.4"/>`);
  if (p.beard === 2 || p.beard === 4) o.push(`<path d="M103 157Q120 147 137 157Q120 160 103 157Z" fill="${hair}"/>`);
  if (p.beard === 4) o.push(`<path d="M109 168Q120 164 131 168L128 ${chin + 2}Q120 ${chin + 6} 112 ${chin + 2}Z" fill="${hair}"/>`);

  // Frisur vorn
  const front = {
    1: `<path d="M79 114C77 66 98 54 120 54C142 54 163 66 161 114C155 92 146 80 120 78C94 80 85 92 79 114Z" fill="${hair}" opacity="0.88"/>`,
    2: `<path d="M77 116C72 62 100 46 124 48C150 48 168 66 163 116C158 100 154 90 148 84C132 90 108 88 92 80C84 90 80 102 77 116Z" fill="${hair}"/>`,
    3: `<path d="M78 114C70 56 100 38 126 40C154 42 168 64 162 114C158 96 152 86 144 80C128 71 104 72 90 82C84 92 80 102 78 114Z" fill="${hair}"/><path d="M96 66C108 56 132 54 146 64" fill="none" stroke="${hairDark}" stroke-width="2" opacity="0.6"/>`,
    4: `<path d="M77 116C72 62 100 48 120 48C140 48 168 62 163 116C158 98 150 84 120 80C90 84 82 98 77 116Z" fill="${hair}"/>`,
    5: `<path d="M77 122C70 62 100 46 122 48C150 48 170 64 163 122C160 102 152 88 140 82C124 92 100 90 90 84C82 94 80 106 77 122Z" fill="${hair}"/>`,
    6: `<g fill="${hair}">${[[84, 92], [92, 74], [106, 62], [122, 58], [138, 63], [150, 76], [157, 93]].map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="14"/>`).join('')}</g>`,
    7: `<path d="M79 112C78 70 96 58 120 58C144 58 162 70 161 112C156 94 148 84 120 82C92 84 84 94 79 112Z" fill="${hair}" opacity="0.35"/><path d="M100 86C96 48 110 38 121 38C132 38 146 48 141 86C130 78 110 78 100 86Z" fill="${hair}"/>`,
    8: `<path d="M77 116C72 62 100 46 122 48C150 48 168 66 163 116C158 100 152 88 144 82C128 90 106 90 92 82C84 92 80 102 77 116Z" fill="${hair}"/>`,
  }[p.hair];
  if (front) o.push(front);

  // Merkmale
  if (p.extra === 1) o.push(`<path d="M94 98L105 138" stroke="${shade(skin, 0.35)}" stroke-width="2.2" stroke-linecap="round" opacity="0.85"/>`);
  if (p.extra === 2) o.push(`<path d="M147 96L162 101V125L151 129Z" fill="#3b4656" stroke="#5fd4e6" stroke-width="1.2"/><circle cx="155" cy="112" r="2.2" fill="#5fd4e6"/>`);
  if (p.extra === 3) o.push(`<g fill="rgba(95,212,230,0.12)" stroke="#cfd8e3" stroke-width="1.8"><rect x="90" y="115" width="24" height="16" rx="3"/><rect x="126" y="115" width="24" height="16" rx="3"/><path d="M114 121H126M90 120L80 117M150 120L160 117" fill="none"/></g>`);
  if (p.extra === 4) o.push(`<path d="M76 118C74 60 166 60 164 118" fill="none" stroke="#2b3848" stroke-width="5"/><rect x="69" y="112" width="12" height="24" rx="4" fill="#2b3848"/><path d="M75 136C76 160 92 168 104 166" fill="none" stroke="#2b3848" stroke-width="2.4"/><circle cx="105" cy="166" r="3" fill="${color}"/>`);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 300" role="img" aria-label="Porträt">${o.join('')}</svg>`;
}

/** Beschreibung der Figur für einen Bildgenerator (englisch). */
export function describePortrait(params) {
  const p = clampPortrait(params);
  const hair = p.hair === 0 ? DESC.hair[0] : `${DESC.hairColor[p.hairColor]} ${DESC.hair[p.hair]}`;
  return [`a human officer ${DESC.age[p.age]}`, DESC.skin[p.skin], DESC.face[p.face], hair, DESC.eyes[p.eyes], DESC.beard[p.beard], DESC.extra[p.extra]]
    .filter(Boolean).join(', ');
}

/** Emblem einer Zivilisation: drehsymmetrisches Sigel aus ihrem Namen. */
export function emblemSVG(seedText, color) {
  let s = 0;
  for (const ch of seedText) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  const next = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
  const n = 3 + Math.floor(next() * 5);
  const r1 = 22 + next() * 14, r2 = 8 + next() * 10, tw = next() * 0.6;
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2, b = a + Math.PI / n + tw;
    d += `M50 50L${(50 + Math.cos(a) * r1).toFixed(1)} ${(50 + Math.sin(a) * r1).toFixed(1)}L${(50 + Math.cos(b) * r2).toFixed(1)} ${(50 + Math.sin(b) * r2).toFixed(1)}Z`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44" fill="none" stroke="${color}" stroke-opacity="0.5" stroke-width="1.5"/><circle cx="50" cy="50" r="${(r1 + 4).toFixed(1)}" fill="none" stroke="${color}" stroke-opacity="0.25" stroke-dasharray="2 5"/><path d="${d}" fill="${color}" fill-opacity="0.75" stroke="${color}" stroke-linejoin="round"/><circle cx="50" cy="50" r="4" fill="#0a121d" stroke="${color}"/></svg>`;
}
