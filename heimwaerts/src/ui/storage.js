// Speicherorte im Browser.
//
// - Spielstand: localStorage (pro Browser und Domain). Auf der eigenen
//   Domain ist das dauerhaft; zusätzlich gibt es Export/Import als Datei.
// - Porträtbilder: eigener Schlüssel, damit der Spielstand klein bleibt.
//
// Für späteres Speichern auf dem Server (Konten, mehrere Geräte) genügt es,
// diese Datei zu ersetzen; der Rest des Spiels kennt nur diese Funktionen.

const SAVE_KEY = 'heimwaerts.save.v1';
const PORTRAIT_KEY = 'heimwaerts.portraits.v1';
const LANG_KEY = 'hearthward.lang';
const IMG_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

export function loadLocal() {
  try { return localStorage.getItem(SAVE_KEY); } catch { return null; }
}

export function saveLocal(str) {
  try { localStorage.setItem(SAVE_KEY, str); return true; } catch { return false; }
}

export function clearLocal() {
  try { localStorage.removeItem(SAVE_KEY); } catch { /* nichts zu tun */ }
}

/** Gewählte Sprache (bleibt über Spielstände hinweg erhalten). */
export function loadLang() {
  try { return localStorage.getItem(LANG_KEY) || ''; } catch { return ''; }
}

export function saveLang(id) {
  try { localStorage.setItem(LANG_KEY, id); } catch { /* dann gilt die Browsersprache */ }
}

let portraitCache = null;

export function portraits() {
  if (portraitCache) return portraitCache;
  portraitCache = {};
  try {
    const raw = JSON.parse(localStorage.getItem(PORTRAIT_KEY) || '{}');
    for (const [k, v] of Object.entries(raw)) if (typeof v === 'string' && IMG_RE.test(v)) portraitCache[k] = v;
  } catch { /* leer weiter */ }
  return portraitCache;
}

export function setPortrait(id, dataUrl) {
  const all = portraits();
  if (dataUrl && IMG_RE.test(dataUrl)) all[id] = dataUrl;
  else delete all[id];
  try { localStorage.setItem(PORTRAIT_KEY, JSON.stringify(all)); return true; } catch { return false; }
}

export function replacePortraits(obj) {
  portraitCache = {};
  for (const [k, v] of Object.entries(obj || {})) if (typeof v === 'string' && IMG_RE.test(v)) portraitCache[String(k).replace(/[^\w-]/g, '')] = v;
  try { localStorage.setItem(PORTRAIT_KEY, JSON.stringify(portraitCache)); } catch { /* bleibt im Speicher */ }
}

/** Verkleinert ein hochgeladenes Bild auf Porträtformat (384 × 480, JPEG). */
export async function fileToPortrait(file) {
  if (!file || !/^image\//.test(file.type)) throw Object.assign(new Error('err.imageType'), { key: 'err.imageType' });
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(Object.assign(new Error('err.imageRead'), { key: 'err.imageRead' }));
      el.src = url;
    });
    const W = 384, H = 480;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const scale = Math.max(W / img.width, H / img.height);
    const w = img.width * scale, hh = img.height * scale;
    canvas.getContext('2d').drawImage(img, (W - w) / 2, (H - hh) * 0.3, w, hh);
    return canvas.toDataURL('image/jpeg', 0.86);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Bietet eine Textdatei zum Herunterladen an. Liefert false, wenn das nicht geht. */
export async function downloadText(filename, text) {
  const host = typeof window !== 'undefined' && window.claude && typeof window.claude.use === 'function' ? window.claude : null;
  if (host) {
    try {
      const dl = await Promise.race([host.use('downloads'), new Promise((r) => setTimeout(() => r(null), 4000))]);
      if (!dl) return false;
      await dl.save({ filename, data: text });
      return true;
    } catch { return false; }
  }
  try {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return true;
  } catch { return false; }
}
