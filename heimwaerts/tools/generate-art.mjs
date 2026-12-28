#!/usr/bin/env node
// Erzeugt Spielgrafik im einheitlichen Stil über die Gemini-Bild-API
// ("Nano Banana") und trägt sie in assets/art/manifest.json ein.
//
//   GEMINI_API_KEY=…  node tools/generate-art.mjs                 alle fehlenden Motive
//   node tools/generate-art.mjs --dry-run                         nur die Prompts zeigen (kein Schlüssel nötig)
//   node tools/generate-art.mjs --only event.gate,civ.vael        einzelne Motive
//   node tools/generate-art.mjs --force                           vorhandene Bilder neu erzeugen
//   node tools/generate-art.mjs --officers spielstand.json        Porträts für die Offiziere eines exportierten Spielstands
//
// Einstellungen über Umgebungsvariablen:
//   GEMINI_API_KEY      API-Schlüssel aus Google AI Studio (nie in eine Datei im Repository schreiben)
//   GEMINI_IMAGE_MODEL  Modellname, Standard siehe unten. Google benennt die Bildmodelle
//                       öfter um – bei "model not found" hier den aktuellen Namen eintragen.
//
// Stil-Anker: Liegt art/reference.png (oder .jpg/.webp) vor, wird das Bild bei
// jeder Anfrage mitgeschickt, damit alle Motive gleich aussehen. Siehe art/STYLEGUIDE.md.
//
// Stand: Der Ablauf ohne Netz (--dry-run) ist getestet. Der eigentliche Aufruf der
// Google-Schnittstelle konnte beim Schreiben nicht ausprobiert werden (kein Schlüssel).

import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const MODEL = process.env.GEMINI_IMAGE_MODEL || 'gemini-3.1-flash-image';
const KEY = process.env.GEMINI_API_KEY || '';
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`;
const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const dryRun = flag('--dry-run');
const force = flag('--force');
const only = value('--only')?.split(',').map((s) => s.trim()).filter(Boolean) || null;
const officersFile = value('--officers');

const readJSON = async (path, fallback) => {
  try { return JSON.parse(await readFile(path, 'utf8')); } catch (e) { if (fallback !== undefined) return fallback; throw new Error(`${path}: ${e.message}`); }
};
const exists = (path) => access(path).then(() => true, () => false);
const slug = (text) => text.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'bild';

async function findReference() {
  for (const ext of ['png', 'jpg', 'jpeg', 'webp']) {
    const path = join(ROOT, 'art', `reference.${ext}`);
    if (await exists(path)) return { path, mime: MIME[ext], data: (await readFile(path)).toString('base64') };
  }
  return null;
}

async function generate(prompt, aspect, reference) {
  const parts = [{ text: reference ? `${prompt} Match the rendering style, palette, lighting and brushwork of the attached reference image exactly, but do not copy its subject.` : prompt }];
  if (reference) parts.push({ inlineData: { mimeType: reference.mime, data: reference.data } });
  const body = { contents: [{ role: 'user', parts }], generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: aspect } } };
  const res = await fetch(ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': KEY }, body: JSON.stringify(body) });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* unten behandelt */ }
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${json?.error?.message || text.slice(0, 300)}`);
  const found = (json?.candidates?.[0]?.content?.parts || []).map((p) => p.inlineData || p.inline_data).find(Boolean);
  if (!found?.data) throw new Error(`Antwort enthält kein Bild (${json?.candidates?.[0]?.finishReason || json?.promptFeedback?.blockReason || 'unbekannter Grund'})`);
  const mime = found.mimeType || found.mime_type || 'image/png';
  return { ext: EXT[mime] || 'png', bytes: Buffer.from(found.data, 'base64') };
}

async function buildJobs(style) {
  if (officersFile) {
    // Der Prompt kommt aus derselben Funktion, die auch der Editor im Spiel benutzt.
    const { portraitPrompt, loadArt } = await import('../src/ui/art.js');
    void loadArt; // der Stil wird unten direkt gesetzt, ohne fetch
    const save = await readJSON(officersFile);
    // Version 2 speichert alle Charaktere unter `chars`, Version 1 die sechs Offiziere unter `officers`
    const officers = save.save?.chars || save.chars || save.save?.officers || save.officers;
    if (!Array.isArray(officers)) throw new Error('In der Datei wurden keine Offiziere gefunden. Bitte einen im Spiel exportierten Spielstand angeben.');
    return officers.map((o) => ({ key: `${o.post || 'reserve'}-${slug(o.name)}`, dir: 'assets/portraits', aspect: '4:5', prompt: portraitPrompt(o), manifest: false }));
  }
  const subjects = await readJSON(join(ROOT, 'art/subjects.json'));
  return Object.entries(subjects).filter(([k]) => !k.startsWith('_')).map(([key, s]) => {
    const block = style[s.type];
    if (!block) throw new Error(`${key}: Stilbaustein "${s.type}" fehlt in art/style.json`);
    return { key, dir: 'assets/art', aspect: s.aspect || '16:9', prompt: `${style.prefix} ${block} Subject: ${s.subject}`, manifest: true };
  });
}

async function main() {
  const style = await readJSON(join(ROOT, 'art/style.json'));
  const manifestPath = join(ROOT, 'assets/art/manifest.json');
  const manifest = await readJSON(manifestPath, {});
  let jobs = await buildJobs(style);
  if (only) {
    const unknown = only.filter((k) => !jobs.some((j) => j.key === k));
    if (unknown.length) throw new Error(`Unbekannte Schlüssel: ${unknown.join(', ')}`);
    jobs = jobs.filter((j) => only.includes(j.key));
  }
  const reference = await findReference();
  console.log(`Modell: ${MODEL} · Stil-Anker: ${reference ? reference.path : 'keiner (art/reference.png anlegen, siehe STYLEGUIDE.md)'}`);

  let made = 0, skipped = 0, failed = 0;
  for (const job of jobs) {
    const have = job.manifest && manifest[job.key] && await exists(join(ROOT, job.dir, manifest[job.key]));
    if (have && !force) { skipped++; continue; }
    if (dryRun) { console.log(`\n[${job.key}] ${job.aspect}\n${job.prompt}`); continue; }
    if (!KEY) throw new Error('GEMINI_API_KEY ist nicht gesetzt. Zum Ansehen der Prompts: --dry-run');
    try {
      process.stdout.write(`${job.key} … `);
      const img = await generate(job.prompt, job.aspect, reference);
      const file = `${job.key.replace(/[^\w.-]/g, '_')}.${img.ext}`;
      await mkdir(join(ROOT, job.dir), { recursive: true });
      await writeFile(join(ROOT, job.dir, file), img.bytes);
      if (job.manifest) {
        manifest[job.key] = file;
        await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
      }
      made++;
      console.log(`ok (${job.dir}/${file}, ${Math.round(img.bytes.length / 1024)} KB)`);
      await new Promise((r) => setTimeout(r, 1500));
    } catch (e) {
      failed++;
      console.log(`FEHLER: ${e.message}`);
    }
  }
  if (!dryRun) console.log(`\nFertig: ${made} erzeugt, ${skipped} schon vorhanden, ${failed} fehlgeschlagen.`);
  if (officersFile && made) console.log('Die Porträts liegen in assets/portraits/. Im Spiel: Besatzung → Bearbeiten → „Eigenes Bild“.');
  if (failed) process.exitCode = 1;
}

main().catch((e) => { console.error(`Abbruch: ${e.message}`); process.exitCode = 1; });
