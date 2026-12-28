// Browser-Test: spielt die ersten Schritte wirklich durch (Desktop und
// Handy) und prüft den Spielstand, nicht nur das Bild.
//
//   npm run test:e2e                 (braucht Playwright: npm i -D playwright)
//   SHOTS=/pfad npm run test:e2e     speichert zusätzlich Bildschirmfotos
//   BASE_URL=https://… npm run test:e2e   prüft einen laufenden Server (Container, Nexus)
//
// Ohne BASE_URL startet der Test einen eigenen kleinen Server, der dieselbe
// Content-Security-Policy sendet wie deploy/nginx.conf. So fällt sofort auf,
// wenn neuer Code etwas tut, was der echte Server verbieten würde.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const SHOTS = process.env.SHOTS || '';
const CSP = /add_header Content-Security-Policy "([^"]+)"/.exec(readFileSync(join(ROOT, 'deploy/nginx.conf'), 'utf8'))?.[1];
assert.ok(CSP, 'Content-Security-Policy in deploy/nginx.conf nicht gefunden');

let server = null;
let URL_ = process.env.BASE_URL || '';
if (URL_) {
  if (!URL_.endsWith('/')) URL_ += '/';
} else {
  server = http.createServer(async (req, res) => {
    try {
      let path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
      if (path.endsWith('/')) path += 'index.html';
      const data = await readFile(join(ROOT, path));
      res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream', 'content-security-policy': CSP, 'x-content-type-options': 'nosniff' }).end(data);
    } catch { res.writeHead(404).end('not found'); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  URL_ = `http://127.0.0.1:${server.address().port}/`;
}

const browser = await chromium.launch();
const problems = [];

async function play(name, viewport, mobile) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: SHOTS && mobile ? 2 : 1, hasTouch: mobile, isMobile: mobile });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`${name}: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
  page.on('requestfailed', (r) => problems.push(`${name}: Anfrage fehlgeschlagen – ${r.url()}`));
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`${name}: ${r.status()} – ${r.url()}`); });
  page.on('request', (r) => { if (!r.url().startsWith(URL_) && !/^(data|blob):/.test(r.url())) problems.push(`${name}: Anfrage an fremden Server – ${r.url()}`); });
  const shot = async (id) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}-${id}.png`) }); };
  const st = (fn) => page.evaluate(fn);
  const until = (fn, what) => page.waitForFunction(fn, null, { timeout: 30000 }).catch(() => { throw new Error(`${name}: Zeitüberschreitung – ${what}`); });
  const nav = (v) => page.locator(`.rail button[data-view=${v}]`).click();
  const fits = async (where) => {
    const over = await st(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(over <= 1, `${name}: ${where} ist ${over}px breiter als der Bildschirm`);
    const box = await page.locator('.topbar .btn.sq').boundingBox();
    assert.ok(box && box.x + box.width <= viewport.width + 1, `${name}: Menüknopf außerhalb des Bildschirms (${where})`);
  };

  await page.goto(URL_);
  await page.getByRole('button', { name: 'Neue Mission' }).click();
  await shot('1-stab');
  await page.getByRole('button', { name: 'Bearbeiten' }).first().click();
  await page.locator('#officer-name').fill('Mara Brandt');
  await shot('2-editor');
  await page.getByRole('button', { name: 'Übernehmen' }).click();
  await page.locator('#ship-name').fill('VSS Testfall');
  await page.getByRole('button', { name: 'Mission beginnen' }).click();
  await shot('3-intro');
  await page.getByRole('button', { name: 'An die Arbeit' }).click();
  assert.equal(await st(() => window.heimwaerts.state.officers[0].name), 'Mara Brandt');
  assert.equal(await st(() => window.heimwaerts.state.ship.name), 'VSS Testfall');
  assert.equal(await st(() => window.heimwaerts.state.paused), true, 'Spiel beginnt pausiert');
  await fits('Schiff, pausiert');
  await shot('4-schiff');

  // Sprungantrieb reparieren
  await page.locator('.slot.damaged').first().click();
  await page.getByRole('button', { name: /^Reparieren/ }).click();
  assert.equal(await st(() => window.heimwaerts.state.jobs.length), 1, 'Reparatur eingereiht');
  // Leeren Platz bebauen
  await page.locator('.slot.empty').first().click();
  await page.locator('.buildable', { hasText: 'Frachtraum' }).getByRole('button', { name: /^Bauen/ }).click();
  assert.equal(await st(() => window.heimwaerts.state.jobs.length), 2, 'Bau eingereiht');

  // Forschung wählen, Zeit laufen lassen
  await nav('tech');
  await page.locator('.tech.open').first().click();
  assert.ok(await st(() => window.heimwaerts.state.tech.active), 'Forschungsprojekt aktiv');
  await shot('5-forschung');
  await page.locator('.speeds .btn').nth(2).click();
  assert.equal(await st(() => window.heimwaerts.state.paused), false);
  await until(() => window.heimwaerts.state.systems[window.heimwaerts.state.ship.star].s > 0, 'Erkundung');
  await nav('system');
  await page.getByRole('button', { name: 'Automatisch verteilen' }).click();
  assert.ok(await st(() => window.heimwaerts.state.mining.length > 0), 'Drohnen zugewiesen');
  await shot('6-system');
  await until(() => window.heimwaerts.state.ship.slots[1].st === 'ok', 'Reparatur des Antriebs');

  // Pause per Leertaste hält die Zeit wirklich an
  await page.locator('.pause').click();
  const d1 = await st(() => window.heimwaerts.state.day);
  await page.waitForTimeout(600);
  assert.equal(await st(() => window.heimwaerts.state.day), d1, 'Pause hält die Zeit an');
  await fits('System, pausiert');

  // Sprung über die Karte
  await nav('galaxy');
  await page.waitForTimeout(300);
  const box = await page.locator('canvas.map').first().boundingBox();
  let found = false;
  for (let k = 0; k < 40 && !found; k++) {
    const a = k * 2.4, r = 30 + k * 3.5;
    await page.mouse.click(box.x + box.width / 2 + Math.cos(a) * r, box.y + box.height / 2 + Math.sin(a) * r * 0.8);
    const btn = page.getByRole('button', { name: 'Sprung einleiten' });
    found = (await btn.count()) > 0 && await btn.isEnabled();
  }
  assert.ok(found, `${name}: kein Stern in Reichweite anwählbar`);
  await shot('7-galaxie');
  await page.getByRole('button', { name: 'Sprung einleiten' }).click();
  assert.ok(await st(() => !!window.heimwaerts.state.ship.travel), 'Schiff im Transit');
  await page.locator('.speeds .btn').nth(2).click();
  await until(() => window.heimwaerts.state.stats.jumps === 1 || !!window.heimwaerts.state.event, 'Ankunft');

  // Erstkontakt als Ereignis, dann Diplomatie
  await st(async () => {
    const { enterSystem } = await import('./src/sim/sim.js');
    const a = window.heimwaerts, s = a.state;
    if (s.event) return;
    enterSystem(s, a.g, a.g.civs[1].home);
    s.event = { kind: 'firstContact', civ: 1 };
    s.res.supplies = 400;
  });
  await page.locator('.choice').first().waitFor();
  await shot('8-ereignis');
  for (let k = 0; k < 4 && await page.locator('.modal').count(); k++) {
    if (await page.locator('.choice').count()) await page.locator('.choice').first().click();
    else await page.getByRole('button', { name: 'Weiter' }).click();
    await page.waitForTimeout(150);
  }
  const metAny = await st(() => window.heimwaerts.state.civs.some((c) => c.met));
  if (metAny && await st(() => window.heimwaerts.state.civs[1].met)) {
    await nav('contacts');
    const rel0 = await st(() => window.heimwaerts.state.civs[1].rel);
    await page.locator('.civ:not(.unknown)').getByRole('button', { name: '50 Versorgung' }).click();
    assert.ok(await st(() => window.heimwaerts.state.civs[1].rel) > rel0, 'Geschenk verbessert das Verhältnis');
    await st(() => { window.heimwaerts.state.civs[1].rel = 40; window.heimwaerts.refresh(); });
    await page.getByRole('button', { name: 'An Bord nehmen' }).click();
    assert.deepEqual(await st(() => window.heimwaerts.state.guests), [1], 'Kontingent an Bord');
    await shot('9-kontakte');
    await nav('crew');
    await shot('10-besatzung');
  }
  await nav('log');
  await shot('11-logbuch');
  await fits('Logbuch');

  // Speichern, neu laden, fortsetzen
  await page.locator('.topbar .btn.sq').click();
  await page.getByRole('button', { name: 'Jetzt speichern' }).click();
  await shot('12-menue');
  const day = await st(() => window.heimwaerts.state.day);
  await page.reload();
  await page.getByRole('button', { name: /^Fortsetzen/ }).click();
  assert.ok(Math.abs(await st(() => window.heimwaerts.state.day) - day) < 0.01, 'Spielstand nach Neuladen wieder da');
  assert.equal(await st(() => window.heimwaerts.state.ship.name), 'VSS Testfall');
  await ctx.close();
  console.log(`ok – ${name}`);
}

try {
  await play('desktop', { width: 1440, height: 900 }, false);
  await play('handy', { width: 390, height: 844 }, true);
  assert.deepEqual(problems, [], 'Fehler in der Browser-Konsole');
  console.log('Browser-Test bestanden.');
} catch (e) {
  console.error('FEHLGESCHLAGEN:', e.message, problems.length ? `\nKonsole:\n${problems.join('\n')}` : '');
  process.exitCode = 1;
} finally {
  await browser.close();
  server?.close();
}
