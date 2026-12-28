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
  const ctx = await browser.newContext({ locale: 'de-DE', viewport, deviceScaleFactor: SHOTS && mobile ? 2 : 1, hasTouch: mobile, isMobile: mobile });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`${name}: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
  page.on('requestfailed', (r) => problems.push(`${name}: Anfrage fehlgeschlagen – ${r.url()}`));
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`${name}: ${r.status()} – ${r.url()}`); });
  page.on('request', (r) => { if (!r.url().startsWith(URL_) && !/^(data|blob):/.test(r.url())) problems.push(`${name}: Anfrage an fremden Server – ${r.url()}`); });
  const shot = async (id) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}-${id}.png`) }); };
  const st = (fn) => page.evaluate(fn);
  // Ereignisse halten die Zeit an. Der Test beantwortet sie mit der ersten Wahl und spielt weiter.
  const dismiss = async () => {
    for (let k = 0; k < 12 && await page.locator('.modal').count(); k++) {
      if (await page.locator('.modal .choice').count()) await page.locator('.modal .choice').first().click();
      else if (await page.getByRole('button', { name: 'Weiter' }).count()) await page.getByRole('button', { name: 'Weiter' }).click();
      else break;
      await page.waitForTimeout(120);
    }
  };
  const until = async (fn, what) => {
    const end = Date.now() + 45000;
    while (Date.now() < end) {
      if (await st(fn)) return;
      await dismiss();
      await page.waitForTimeout(150);
    }
    throw new Error(`${name}: Zeitüberschreitung – ${what}`);
  };
  const nav = (v) => page.locator(`.rail button[data-view=${v}]`).click();
  const fits = async (where) => {
    const over = await st(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(over <= 1, `${name}: ${where} ist ${over}px breiter als der Bildschirm`);
    const box = await page.locator('.topbar .btn.sq').boundingBox();
    assert.ok(box && box.x + box.width <= viewport.width + 1, `${name}: Menüknopf außerhalb des Bildschirms (${where})`);
  };

  // Keine unübersetzten Schlüssel auf dem Bildschirm (z. B. „ui.ship.hull")
  const noKeys = async (where) => {
    const raw = await st(() => (document.body.innerText.match(/\b(ui|err|log|ev|mod|tech|res|bay|cat|post|rank|item|fx|fxm|obj|civ|hull|branch|unlock|flag|shipcls|trait|bg|islot|anom|planet|star)\.[a-z][\w.]*/gi) || []).slice(0, 5));
    assert.deepEqual(raw, [], `${name}: unübersetzte Schlüssel in „${where}"`);
  };

  await page.goto(URL_);
  // Sprachwahl auf dem Titel: Englisch und zurück
  assert.equal(await st(() => document.documentElement.lang), 'de', 'Sprache folgt dem Browser');
  await page.locator('.title [data-lang=en]').click();
  await page.getByRole('button', { name: 'New mission' }).waitFor();
  assert.equal(await st(() => document.documentElement.lang), 'en');
  await noKeys('Titel, Englisch');
  await page.locator('.title [data-lang=de]').click();
  await noKeys('Titel');
  await shot('0-titel');
  await page.getByRole('button', { name: 'Neue Mission' }).click();
  assert.equal(await page.locator('.modal .officer').count(), 10, 'zehn Posten im Stab');
  await shot('1-stab');
  await page.getByRole('button', { name: 'Bearbeiten' }).first().click();
  await page.locator('#officer-name').fill('Mara Brandt');
  await shot('2-editor');
  await page.getByRole('button', { name: 'Übernehmen' }).click();
  await page.locator('#ship-name').fill('VSS Testfall');
  await page.locator('#galaxy-seed').fill('e2e-1'); // feste Galaxie: der Test läuft jedes Mal gleich
  await page.getByRole('button', { name: 'Mission beginnen' }).click();
  await shot('3-intro');
  await page.getByRole('button', { name: 'An die Arbeit' }).click();
  assert.equal(await st(() => window.hearthward.state.chars[0].name), 'Mara Brandt');
  assert.equal(await st(() => window.hearthward.state.ship.name), 'VSS Testfall');
  assert.equal(await st(() => window.hearthward.state.paused), true, 'Spiel beginnt pausiert');
  await fits('Schiff, pausiert');
  await noKeys('Schiff');
  await shot('4-schiff');
  assert.equal(await page.locator('.slot').count(), 14, '14 Modulplätze am Start');

  // Sprungantrieb reparieren
  await page.locator('.slot.damaged').first().click();
  await page.getByRole('button', { name: /^Reparieren/ }).click();
  assert.equal(await st(() => window.hearthward.state.jobs.length), 1, 'Reparatur eingereiht');
  // Leeren Platz bebauen
  await page.locator('.slot.empty').first().click();
  await page.locator('.buildable', { hasText: 'Frachtraum' }).getByRole('button', { name: /^Bauen/ }).click();
  assert.equal(await st(() => window.hearthward.state.jobs.length), 2, 'Bau eingereiht');

  // Modulplatz zur Sektion umbauen und verstärken (Technologien für den Test freigeschaltet)
  await st(() => { const a = window.hearthward; a.state.tech.done.push('bayflight1', 'slotgrade1'); Object.assign(a.state.res, { metal: 900, parts: 600 }); a.refresh(); });
  await page.locator('.slot.empty').first().click();
  await page.locator('.btn.bay[data-bay=flight]').click();
  assert.ok(await st(() => window.hearthward.state.jobs.some((j) => j.type === 'bay' && j.ty === 'flight')), 'Umbau zur Flugdeck-Sektion eingereiht');
  await page.locator('.slot.empty').nth(1).click();
  await page.getByRole('button', { name: /^Verstärken/ }).click();
  assert.ok(await st(() => window.hearthward.state.jobs.some((j) => j.type === 'grade')), 'Verstärkung eingereiht');
  await shot('4b-sektion');

  // Forschung wählen, Zeit laufen lassen
  await nav('tech');
  assert.ok(await page.locator('.tabs .tab').count() >= 13, 'Reiter für alle Forschungszweige');
  await page.locator('.tech.open').first().click();
  assert.ok(await st(() => window.hearthward.state.tech.active), 'Forschungsprojekt aktiv');
  await noKeys('Forschung');
  await shot('5-forschung');
  for (const b of await page.locator('.tabs .tab').all()) { await b.click(); await noKeys(`Forschung, ${await b.getAttribute('data-branch')}`); }
  await page.locator('.tabs .tab[data-branch=flight]').click();
  assert.ok(await page.locator('.tech-line').count() >= 8, 'Linien mit Entwicklungsstufen');
  await shot('5b-zweig');
  await fits('Forschung');
  await page.locator('.speeds .btn').nth(2).click();
  assert.equal(await st(() => window.hearthward.state.paused), false);
  await until(() => window.hearthward.state.systems[window.hearthward.state.ship.star].s > 0, 'Erkundung');
  await nav('system');
  await page.getByRole('button', { name: 'Automatisch verteilen' }).click();
  assert.ok(await st(() => window.hearthward.state.mining.length > 0), 'Drohnen zugewiesen');
  await noKeys('System');
  // Roboterteam zu einer Auffälligkeit schicken, falls es hier eine gibt
  await page.waitForTimeout(700);
  await shot('6-system');
  if (await page.getByRole('button', { name: 'Untersuchen' }).count()) {
    await page.locator('.speeds .btn').nth(0).click();
    await page.getByRole('button', { name: 'Untersuchen' }).first().click();
    assert.ok(await st(() => !!window.hearthward.state.invest), 'Roboterteam unterwegs');
    await page.waitForTimeout(1800);
    await shot('6b-roboter');
    await page.locator('.speeds .btn').nth(2).click();
  }
  await until(() => window.hearthward.state.ship.slots[1].st === 'ok', 'Reparatur des Antriebs');
  await until(() => !window.hearthward.state.invest, 'Untersuchung durch das Roboterteam');

  // Pause per Leertaste hält die Zeit wirklich an
  await dismiss();
  await page.locator('.pause').click();
  assert.equal(await st(() => window.hearthward.state.paused), true);
  const d1 = await st(() => window.hearthward.state.day);
  await page.waitForTimeout(600);
  assert.equal(await st(() => window.hearthward.state.day), d1, 'Pause hält die Zeit an');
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
  assert.ok(found, `${name}: kein Stern in Reichweite anwählbar (${await st(() => { const s = window.hearthward.state; return JSON.stringify({ fuel: Math.round(s.res.fuel), invest: !!s.invest, day: Math.round(s.day), drive: s.ship.slots[1].st, event: s.event, modal: document.querySelectorAll('.modal').length }); })})`);
  // Sonde vorausschicken
  await page.getByRole('button', { name: /^Sonde entsenden/ }).click();
  assert.equal(await st(() => window.hearthward.state.probes.length), 1, 'Sonde unterwegs');
  await noKeys('Galaxie');
  await shot('7-galaxie');
  await page.getByRole('button', { name: 'Sprung einleiten' }).click();
  assert.ok(await st(() => !!window.hearthward.state.ship.travel), 'Schiff im Transit');
  await page.locator('.speeds .btn').nth(2).click();
  await until(() => window.hearthward.state.stats.jumps === 1, 'Ankunft');
  await dismiss();

  // Erstkontakt als Ereignis, dann Diplomatie
  await st(async () => {
    const { enterSystem } = await import('./src/sim/sim.js');
    const a = window.hearthward, s = a.state;
    s.paused = true;
    enterSystem(s, a.g, a.g.civs[1].home);
    s.event = { kind: 'firstContact', civ: 1 };
    s.res.supplies = 400;
  });
  await page.locator('.choice').first().waitFor();
  await shot('8-ereignis');
  await dismiss();
  const metAny = await st(() => window.hearthward.state.civs.some((c) => c.met));
  if (metAny && await st(() => window.hearthward.state.civs[1].met)) {
    await nav('contacts');
    const rel0 = await st(() => window.hearthward.state.civs[1].rel);
    await page.locator('.civ:not(.unknown)').getByRole('button', { name: '50 Versorgung' }).click();
    assert.ok(await st(() => window.hearthward.state.civs[1].rel) > rel0, 'Geschenk verbessert das Verhältnis');
    await st(() => { window.hearthward.state.civs[1].rel = 40; window.hearthward.refresh(); });
    await page.getByRole('button', { name: 'An Bord nehmen' }).click();
    assert.deepEqual(await st(() => window.hearthward.state.guests), [1], 'Kontingent an Bord');
    await shot('9-kontakte');
  }
  // Besatzung: befördern, Akte öffnen, ausrüsten, Posten tauschen
  await nav('crew');
  await st(() => { const a = window.hearthward; a.state.res.supplies = 400; a.state.chars = a.state.chars.filter((c) => c.post !== 'cyb'); a.refresh(); });
  const before = await st(() => window.hearthward.state.chars.length);
  await page.getByRole('button', { name: 'Aus der Mannschaft befördern' }).click();
  assert.equal(await st(() => window.hearthward.state.chars.length), before + 1, 'neuer Charakter in der Reserve');
  await page.locator('.char-row').first().click();
  await page.locator('#inv-tool').selectOption('scanner');
  assert.equal(await st(() => window.hearthward.state.chars.at(-1).inv.tool), 'scanner', 'Ausrüstung angelegt');
  await page.locator('#char-post').selectOption('cyb');
  assert.equal(await st(() => window.hearthward.state.chars.at(-1).post), 'cyb', 'Posten besetzt');
  await noKeys('Personalakte');
  await shot('10a-akte');
  await page.locator('.charfile').getByRole('button', { name: 'Schließen' }).click();
  await noKeys('Besatzung');
  await shot('10-besatzung');
  await fits('Besatzung');

  // Dock: eine Jacht legt an, die Werft legt ein Schiff auf Kiel
  await st(async () => {
    const { dockShip } = await import('./src/sim/sim.js');
    const a = window.hearthward, s = a.state;
    // Zwei zusätzliche Plätze nur für den Test: Dockklammern und Werft
    s.ship.slots.push({ m: 'dock', lv: 2, st: 'ok', on: true, ty: 'flight', gr: 1 }, { m: 'shipyard', lv: 1, st: 'ok', on: true, ty: 'ind', gr: 1 });
    s.tech.done.push('shipyard1');
    Object.assign(s.res, { metal: 900, parts: 600 });
    dockShip(s, 'yacht');
    a.refresh();
  });
  await nav('ship');
  assert.equal(await page.locator('.shiprow').count(), 1, 'Jacht liegt am Dock');
  await page.locator('.shipcard[data-shipcls=corvette]').getByRole('button', { name: /^Auf Kiel legen/ }).click();
  assert.equal(await st(() => window.hearthward.state.yard && window.hearthward.state.yard.cls), 'corvette', 'Werft baut eine Korvette');
  await noKeys('Schiff mit Dock');
  await shot('10b-dock');
  await fits('Schiff mit Dock');

  // Englisch im laufenden Spiel: alle Ansichten ohne Lücken
  await page.locator('.topbar .btn.sq').click();
  await page.locator('.modal [data-lang=en]').click();
  await page.locator('.rail button[data-view=ship] span', { hasText: 'Ship' }).waitFor();
  for (const v of ['galaxy', 'system', 'ship', 'tech', 'crew', 'contacts', 'log']) { await nav(v); await noKeys(`Englisch, ${v}`); await fits(`Englisch, ${v}`); }
  await nav('ship');
  await shot('13-english-ship');
  await nav('log');
  assert.ok(await page.locator('.log li').count() > 3, 'Chronik hat Einträge');
  await shot('14-english-log');
  await page.locator('.topbar .btn.sq').click();
  await page.locator('.modal [data-lang=de]').click();
  await page.locator('.rail button[data-view=ship] span', { hasText: 'Schiff' }).waitFor();
  await nav('log');
  await noKeys('Logbuch');
  await shot('11-logbuch');
  await fits('Logbuch');

  // Speichern, neu laden, fortsetzen
  await page.locator('.topbar .btn.sq').click();
  await page.getByRole('button', { name: 'Jetzt speichern' }).click();
  await shot('12-menue');
  const day = await st(() => window.hearthward.state.day);
  await page.reload();
  await page.getByRole('button', { name: /^Fortsetzen/ }).click();
  assert.ok(Math.abs(await st(() => window.hearthward.state.day) - day) < 0.01, 'Spielstand nach Neuladen wieder da');
  assert.equal(await st(() => window.hearthward.state.ship.name), 'VSS Testfall');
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
