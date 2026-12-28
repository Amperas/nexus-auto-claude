// Rahmen der Anwendung: Spielschleife, Kopfleiste, Navigation, Dialoge,
// Ereignisse, Speichern. Die einzelnen Ansichten liegen in eigenen Dateien
// und bekommen dieses `app`-Objekt gereicht.

import { h, icon, button, fmt, fmt1, dateText } from './dom.js';
import { RES, RES_ORDER } from '../data/resources.js';
import { HULL_TIERS } from '../data/modules.js';
import { POSTS } from '../data/crew.js';
import { TECH } from '../data/tech.js';
import { buildGalaxy } from '../sim/galaxy.js';
import { newGame, serialize, deserialize, randomOfficer } from '../sim/state.js';
import { step, STEP, enterSystem } from '../sim/sim.js';
import { derive } from '../sim/derive.js';
import { buildEvent, chooseEvent } from '../sim/events.js';
import { currentObjective } from '../sim/quest.js';
import { hash32 } from '../core/rng.js';
import { loadLocal, saveLocal, clearLocal, downloadText, portraits, replacePortraits } from './storage.js';
import { loadArt, artURL, sceneSVG } from './art.js';
import { createGalaxyView, buildHaze } from './galaxyView.js';
import { createSystemView } from './systemView.js';
import { createShipView } from './shipView.js';
import { createTechView } from './techView.js';
import { createCrewView, officerCard, officerEditor } from './crewView.js';
import { createContactsView } from './contactsView.js';
import { createLogView } from './logView.js';
import { CIVS } from '../data/civs.js';

const SPEEDS = [0, 0.5, 2, 6]; // Spieltage pro Sekunde
const NAV = [
  ['galaxy', 'Galaxie', 'galaxy'], ['system', 'System', 'system'], ['ship', 'Schiff', 'ship'], ['tech', 'Forschung', 'tech'],
  ['crew', 'Besatzung', 'crew'], ['contacts', 'Kontakte', 'contacts'], ['log', 'Logbuch', 'log'],
];

export function createApp(root) {
  const app = { state: null, g: null, view: 'galaxy', views: {}, lives: [], blocking: 0 };
  let rates = {}, rateSnap = null, lastSavedDay = -1, eventOpen = false, dirty = false;

  // ---------- Gerüst ----------
  const resbar = h('div.resbar');
  const clock = h('div.clock');
  const pauseBtn = h('button.btn.pause', { type: 'button', onclick: () => togglePause() });
  const speedBtns = [1, 2, 3].map((n) => h('button.btn.speed', { type: 'button', title: `Geschwindigkeit ${n} (Taste ${n})`, onclick: () => setSpeed(n) }, '▸'.repeat(n)));
  const brand = h('div.brand', h('b', 'HEIMWÄRTS'), h('span'));
  const topbar = h('header.topbar', brand, clock,
    h('div.timectl', pauseBtn, h('div.speeds', speedBtns)),
    h('button.btn.sq', { type: 'button', title: 'Menü: Speichern, Laden, Hilfe', onclick: () => openMenu() }, icon('menu', 20)));
  const rail = h('nav.rail', { 'aria-label': 'Ansichten' }, NAV.map(([id, label, ic]) =>
    h('button', { type: 'button', 'data-view': id, onclick: () => app.setView(id) }, icon(ic, 22), h('span', label), h('i.badge-dot'))));
  const main = h('main.main');
  const objective = h('button.objective', { type: 'button', title: 'Zum Logbuch', onclick: () => app.setView('log') });
  const toasts = h('div.toasts', { 'aria-live': 'polite' });
  const modalRoot = h('div.modal-root');
  const shell = h('div.shell', { hidden: true }, topbar, resbar, rail, main, objective);
  const title = h('div.title');
  root.append(title, shell, toasts, modalRoot);

  app.views = {
    galaxy: createGalaxyView(app), system: createSystemView(app), ship: createShipView(app), tech: createTechView(app),
    crew: createCrewView(app), contacts: createContactsView(app), log: createLogView(app),
  };
  for (const [id, v] of Object.entries(app.views)) { v.el.hidden = id !== app.view; main.append(v.el); }

  // ---------- Dienste für die Ansichten ----------
  app.live = (el, fn) => { app.lives.push([el, fn]); fn(el); return el; };

  app.toast = (text, kind = 'info') => {
    const t = h('div.toast', { class: `k-${kind}` }, text);
    toasts.append(t);
    while (toasts.children.length > 3) toasts.firstChild.remove();
    setTimeout(() => t.remove(), 4800);
  };

  /** Führt eine Aktion aus sim/actions.js aus; meldet Fehler als Hinweis. */
  app.act = (fn, ...args) => {
    const res = fn(app.state, app.g, ...args);
    if (!res.ok && res.msg) app.toast(res.msg, 'bad');
    drainFx();
    return res.ok;
  };

  app.refresh = () => {
    const v = app.views[app.view];
    if (app.state && v) v.render();
    renderChrome();
  };

  app.setView = (id) => {
    if (!app.views[id]) return;
    app.view = id;
    for (const [k, v] of Object.entries(app.views)) v.el.hidden = k !== id;
    rail.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.view === id));
    app.views[id].show();
    app.refresh();
  };

  app.showStar = (i) => { app.setView('galaxy'); app.views.galaxy.focus(i); };

  app.modal = (heading, build, opts = {}) => {
    app.blocking++;
    const close = () => { if (!wrap.isConnected) return; wrap.remove(); app.blocking--; if (opts.onclose) opts.onclose(); };
    const body = h('div.modal-body');
    const wrap = h('div.modal-wrap', { onclick: (e) => { if (e.target === wrap && !opts.locked) close(); } },
      h('div.modal', { class: opts.wide ? 'wide' : '', role: 'dialog', 'aria-modal': 'true', 'aria-label': heading },
        h('div.modal-head', h('h2', heading), opts.locked ? null : h('button.btn.sq', { type: 'button', title: 'Schließen', onclick: close }, '✕')), body));
    wrap.closeModal = opts.locked ? null : close;
    body.append(...[build(close, body)].flat(3).filter(Boolean));
    modalRoot.append(wrap);
    const first = body.querySelector('button, input, select, textarea');
    if (first) first.focus({ preventScroll: true });
    return close;
  };

  app.save = (quiet = true) => {
    if (!app.state) return false;
    const ok = saveLocal(serialize(app.state));
    lastSavedDay = app.state.day;
    if (!quiet) app.toast(ok ? 'Spielstand gespeichert.' : 'Speichern im Browser nicht möglich. Nutze den Export im Menü.', ok ? 'good' : 'bad');
    return ok;
  };

  // ---------- Zeit ----------
  function togglePause(force) {
    if (!app.state) return;
    app.state.paused = force === undefined ? !app.state.paused : force;
    renderChrome();
  }
  function setSpeed(n) {
    if (!app.state) return;
    app.state.speed = n;
    app.state.paused = false;
    renderChrome();
  }

  // ---------- Kopfleiste ----------
  function renderChrome() {
    const s = app.state;
    if (!s) return;
    const d = derive(s);
    brand.lastChild.textContent = `${s.ship.name} · ${HULL_TIERS[s.ship.tier].name}`;
    pauseBtn.replaceChildren(icon(s.paused ? 'play' : 'pause', 18), h('span', s.paused ? 'Pausiert' : 'Pause'));
    pauseBtn.classList.toggle('paused', s.paused);
    pauseBtn.title = s.paused ? 'Zeit läuft nicht. Fortsetzen (Leertaste)' : 'Anhalten (Leertaste)';
    speedBtns.forEach((b, i) => b.classList.toggle('on', !s.paused && s.speed === i + 1));

    resbar.replaceChildren(
      ...RES_ORDER.map((k) => app.live(h('div.res', { title: `${RES[k].name}: ${RES[k].desc}` }, h('i.dot', { style: { background: RES[k].color } }), h('span.res-name', RES[k].name), h('b'), h('small')), (el) => {
        const v = app.state.res[k];
        el.children[2].textContent = fmt(v);
        const r = rates[k] || 0;
        el.children[3].textContent = Math.abs(r) >= 0.05 ? `${r > 0 ? '+' : '−'}${fmt1(Math.abs(r))}` : '';
        el.children[3].className = r < 0 ? 'neg' : 'pos';
        el.classList.toggle('full', v >= app.state.cap - 0.5);
      })),
      h('span.res-sep'),
      app.live(h('div.res.stat', { title: 'Zustand der Hülle' }, h('span.res-name.show', 'Hülle'), h('b')), (el) => { el.lastChild.textContent = `${Math.round(app.state.ship.hull)} %`; el.classList.toggle('bad', app.state.ship.hull < 35); }),
      h('div.res.stat', { class: d.demand > d.supply ? 'bad' : '', title: 'Energie: Verbrauch / Erzeugung' }, h('span.res-name.show', 'Energie'), h('b', `${d.demand}/${d.supply}`)),
      app.live(h('div.res.stat', { title: 'Moral der Besatzung' }, h('span.res-name.show', 'Moral'), h('b')), (el) => { el.lastChild.textContent = String(Math.round(app.state.crew.morale)); el.classList.toggle('bad', app.state.crew.morale < 35); }),
      h('div.res.stat', { class: s.tech.active ? '' : 'bad', title: s.tech.active ? `Forschung: ${TECH[s.tech.active].name}` : 'Kein Forschungsprojekt aktiv' }, h('span.res-name.show', 'Forschung'), h('b', s.tech.active ? `${fmt1(d.research)}/T` : 'ruht')));

    const badge = {
      ship: s.ship.slots.some((x) => x.st === 'damaged') && !s.jobs.some((j) => j.type === 'repair'),
      tech: !s.tech.active && d.research > 0,
      system: !s.ship.travel && !s.survey && s.mining.length === 0 && d.drones > 0 && s.systems[s.ship.star] && s.systems[s.ship.star].s > 0,
    };
    rail.querySelectorAll('button').forEach((b) => b.classList.toggle('alert', !!badge[b.dataset.view]));

    const o = currentObjective(s);
    objective.replaceChildren(h('span.obj-label', 'Ziel'), h('b', o ? o.text : 'Alle Missionsziele erreicht. Die Galaxie gehört dir.'), o && o.hint ? h('span.obj-hint', o.hint) : null);
  }

  function tickClock() {
    const s = app.state;
    clock.replaceChildren(h('b', `Tag ${fmt(Math.floor(s.day) + 1)}`), h('span', dateText(s.day)));
    const day = Math.floor(s.day);
    if (!rateSnap || day < rateSnap.day) rateSnap = { day, res: { ...s.res } };
    else if (day >= rateSnap.day + 2) {
      for (const k of RES_ORDER) rates[k] = (s.res[k] - rateSnap.res[k]) / (day - rateSnap.day);
      rateSnap = { day, res: { ...s.res } };
    }
  }

  // ---------- Signale aus der Simulation ----------
  function drainFx() {
    const s = app.state;
    if (!s || !s._fx || !s._fx.length) { if (s && s.event && !eventOpen) showEvent(); return; }
    const list = s._fx;
    s._fx = [];
    for (const f of list) {
      if (f.type === 'dirty' || f.type === 'arrive') dirty = true;
      if (f.type === 'log' && ['good', 'bad', 'quest', 'tech'].includes(f.kind)) app.toast(f.text, f.kind);
    }
    if (dirty) { dirty = false; app.refresh(); }
    if (s.event && !eventOpen) showEvent();
  }

  function showEvent() {
    const s = app.state;
    const built = buildEvent(s, app.g);
    if (!built) { s.event = null; return; }
    eventOpen = true;
    const artKey = built.art || 'event.intro';
    const url = artURL(artKey);
    const civ = artKey.startsWith('civ.') ? CIVS.find((c) => `civ.${c.id}` === artKey) : null;
    app.modal(built.title, (close, body) => {
      const text = h('div.event-text', built.text.split('\n\n').map((p) => h('p', p)));
      const choices = h('div.choices', built.choices.map((c, i) => h('button.btn.choice', { type: 'button', onclick: () => {
        const result = chooseEvent(s, app.g, built, i);
        if (!result) { close(); return; }
        text.replaceChildren(h('p', result));
        choices.replaceChildren(button('Weiter', close, { cls: 'primary' }));
        choices.firstChild.focus();
      } }, h('b', c.label), c.hint ? h('span', c.hint) : null)));
      return [url ? h('div.event-art', h('img', { src: url, alt: '' })) : h('div.event-art', { svg: sceneSVG(artKey, civ ? civ.color : '#f2a93b') }), text, choices];
    }, { locked: true, onclose: () => { eventOpen = false; app.save(); drainFx(); app.refresh(); } });
  }

  // ---------- Spiel starten ----------
  function startGame(state) {
    app.g = buildGalaxy(state.seed);
    app.state = state;
    state._fx = [];
    if (state.ship.star < 0) enterSystem(state, app.g, app.g.start);
    rates = {}; rateSnap = null; lastSavedDay = state.day;
    title.hidden = true;
    shell.hidden = false;
    for (const v of Object.values(app.views)) v.reset();
    app.setView(state.day < 1 ? 'ship' : 'galaxy');
    tickClock();
    drainFx();
  }

  function loadFrom(text) {
    let data = JSON.parse(text);
    if (data && data.save) {
      if (data.portraits) replacePortraits(data.portraits);
      data = data.save;
    }
    const state = deserialize(data);
    modalRoot.replaceChildren();
    app.blocking = 0; eventOpen = false;
    startGame(state);
    app.save();
  }

  function exportText() {
    return JSON.stringify({ game: 'heimwaerts', exported: new Date().toISOString(), save: JSON.parse(serialize(app.state)), portraits: portraits() });
  }

  // ---------- Neues Spiel ----------
  function openCreator(lockedOpen) {
    let seedText = '';
    let officers = POSTS.map((p, i) => randomOfficer(hash32((Math.random() * 2 ** 31) | 0, i), p.id));
    let shipName = 'VSS Meridian';
    app.modal('Neue Mission', (close, body) => {
      const roster = () => {
        body.replaceChildren(
          h('p.note', 'Ein Trägerschiff der Flotte, 412 Menschen an Bord, verschollen in einer fremden Galaxie. Gib dem Schiff einen Namen und stelle deinen Stab zusammen. Alles lässt sich später ändern.'),
          h('div.fields',
            h('label.field', { for: 'ship-name' }, h('span', 'Name des Schiffs'), h('input', { id: 'ship-name', type: 'text', maxLength: 40, value: shipName, oninput: (e) => { shipName = e.target.value; } })),
            h('label.field', { for: 'galaxy-seed' }, h('span', 'Galaxie (optional)'), h('input', { id: 'galaxy-seed', type: 'text', maxLength: 40, value: seedText, placeholder: 'leer = zufällig', oninput: (e) => { seedText = e.target.value; } }),
              h('small', 'Gleicher Text ergibt dieselbe Galaxie, etwa um sie mit Mitspielern zu teilen.'))),
          h('div.sec-row', h('h3.sec', 'Führungsstab'),
            button('Alle neu würfeln', () => { officers = POSTS.map((p, i) => randomOfficer(hash32((Math.random() * 2 ** 31) | 0, i), p.id)); roster(); }, { icon: 'dice' })),
          h('div.officers', officers.map((o, i) => officerCard(o, () => {
            body.replaceChildren(officerEditor(app, o, (edited, image) => {
              if (image !== undefined) replacePortraits({ ...portraits(), [edited.id]: image || '' });
              officers[i] = edited; roster();
            }, roster));
          }))),
          h('div.btn-row.end', lockedOpen ? null : button('Abbrechen', close),
            button('Mission beginnen', () => {
              const seed = seedText.trim() ? hash32([...seedText.trim()].reduce((a, c) => (Math.imul(a, 31) + c.codePointAt(0)) | 0, 7), 1) : (Math.random() * 2 ** 31) | 0;
              modalRoot.replaceChildren();
              app.blocking = 0; eventOpen = false;
              startGame(newGame({ seed, shipName: shipName.trim().slice(0, 40) || 'VSS Meridian', officers }));
              app.save();
            }, { cls: 'primary' })));
      };
      roster();
      return [];
    }, { wide: true });
  }

  // ---------- Menü ----------
  function openMenu() {
    app.modal('Menü', (close) => {
      const importBox = h('textarea', { id: 'import-text', rows: 4, placeholder: 'Exportierten Spielstand hier einfügen' });
      const file = h('input', { type: 'file', id: 'import-file', accept: '.json,application/json', hidden: true, onchange: async (e) => {
        try { loadFrom(await e.target.files[0].text()); app.toast('Spielstand geladen.', 'good'); } catch (err) { app.toast(`Import fehlgeschlagen: ${err.message}`, 'bad'); }
      } });
      const confirmNew = h('div.btn-row');
      const askNew = () => confirmNew.replaceChildren(h('span.warn', 'Der aktuelle Spielstand wird überschrieben.'),
        button('Ja, neu beginnen', () => { close(); openCreator(false); }, { cls: 'danger' }), button('Doch nicht', () => resetNew()));
      const resetNew = () => confirmNew.replaceChildren(button('Neue Mission beginnen', askNew));
      resetNew();
      return [
        h('h3.sec', 'Spielstand'),
        h('p.note', 'Das Spiel speichert automatisch in diesem Browser (alle 20 Sekunden und nach jedem Ereignis). Für ein anderes Gerät oder als Sicherung: exportieren und dort importieren.'),
        h('div.btn-row',
          button('Jetzt speichern', () => app.save(false), { cls: 'primary' }),
          button('Als Datei exportieren', async () => {
            const ok = await downloadText(`heimwaerts-tag-${Math.floor(app.state.day) + 1}.json`, exportText());
            if (!ok) app.toast('Der Download wurde nicht ausgeführt. Nutze „In Zwischenablage".', 'bad');
          }),
          button('In Zwischenablage', async () => {
            try { await navigator.clipboard.writeText(exportText()); app.toast('Spielstand kopiert.', 'good'); }
            catch { importBox.value = exportText(); importBox.select(); app.toast('Kopieren nicht erlaubt. Der Text steht jetzt im Feld unten.', 'bad'); }
          })),
        h('h3.sec', 'Importieren'),
        h('div.btn-row', button('Datei wählen', () => file.click()), file),
        h('label.field', { for: 'import-text' }, h('span', 'oder Text einfügen'), importBox),
        h('div.btn-row', button('Eingefügten Spielstand laden', () => {
          try { loadFrom(importBox.value); app.toast('Spielstand geladen.', 'good'); } catch (err) { app.toast(`Import fehlgeschlagen: ${err.message}`, 'bad'); }
        })),
        h('h3.sec', 'Neu beginnen'), confirmNew,
        h('h3.sec', 'Steuerung'),
        h('dl.kv.keys',
          h('dt', 'Leertaste'), h('dd', 'Pause an / aus'),
          h('dt', '1 · 2 · 3'), h('dd', 'Geschwindigkeit'),
          h('dt', 'Karte'), h('dd', 'Ziehen verschiebt, Mausrad oder zwei Finger zoomen, Tippen wählt einen Stern'),
          h('dt', 'Esc'), h('dd', 'Dialog schließen')),
        h('p.note.dim', `Galaxie-Seed: ${app.state.seed} · Spielstand-Version ${app.state.v}`),
      ];
    });
  }

  // ---------- Titel ----------
  let titleHaze = null, titleCanvas = null, titleT = 0, titleG = null;
  function showTitle() {
    shell.hidden = true;
    title.hidden = false;
    titleCanvas = h('canvas.title-bg', { 'aria-hidden': 'true' });
    const saved = loadLocal();
    let info = null;
    try { if (saved) { const s = JSON.parse(saved); info = `${String(s.ship.name).slice(0, 40)} · Tag ${Math.floor(s.day) + 1}`; } } catch { info = null; }
    title.replaceChildren(titleCanvas, h('div.title-box',
      h('p.title-kicker', 'Trägerschiff · 412 Seelen · eine fremde Galaxie'),
      h('h1', 'HEIMWÄRTS'),
      h('p.title-lead', 'Ein defektes Mutterschiff, zehntausend unbekannte Sterne und ein altes Signal, das nach einer Wegbeschreibung klingt. Baue das Schiff aus, erforsche, verhandle, und finde den Weg zurück.'),
      h('div.btn-row',
        info ? button(`Fortsetzen: ${info}`, () => { try { loadFrom(saved); } catch (err) { app.toast(`Der Spielstand ist beschädigt: ${err.message}`, 'bad'); } }, { cls: 'primary' }) : null,
        button('Neue Mission', () => openCreator(false), { cls: info ? '' : 'primary' }),
        button('Spielstand importieren', () => { const f = title.querySelector('#title-file'); f.click(); })),
      h('input', { type: 'file', id: 'title-file', accept: '.json,application/json', hidden: true, onchange: async (e) => {
        try { loadFrom(await e.target.files[0].text()); } catch (err) { app.toast(`Import fehlgeschlagen: ${err.message}`, 'bad'); }
      } })));
    setTimeout(() => { if (!app.state && !titleHaze) { titleG = buildGalaxy(20387); titleHaze = buildHaze(titleG, 720); } }, 30);
  }

  function titleFrame(dt) {
    if (!titleHaze || !titleCanvas || !titleCanvas.isConnected) return;
    const r = titleCanvas.getBoundingClientRect();
    if (!r.width) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (titleCanvas.width !== Math.round(r.width * dpr)) { titleCanvas.width = Math.round(r.width * dpr); titleCanvas.height = Math.round(r.height * dpr); }
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduce) titleT += dt;
    const c = titleCanvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#05080e'; c.fillRect(0, 0, r.width, r.height);
    const size = Math.max(r.width, r.height) * 1.25;
    c.save();
    c.translate(r.width * 0.62, r.height * 0.52);
    c.scale(1, 0.62);
    c.rotate(titleT * 0.012);
    c.drawImage(titleHaze, -size / 2, -size / 2, size, size);
    const k = size / (2 * titleG.R);
    c.fillStyle = '#fff';
    for (let i = 0; i < titleG.count; i++) {
      c.globalAlpha = 0.35 + ((i * 37) % 60) / 100;
      const w = i % 9 === 0 ? 1.9 : 1.1;
      c.fillRect(titleG.x[i] * k, titleG.y[i] * k, w, w / 0.62);
    }
    c.restore();
  }

  // ---------- Schleife ----------
  let last = performance.now(), acc = 0, uiAcc = 0, saveAcc = 0;
  function frame(now) {
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    const s = app.state;
    if (s) {
      if (!s.paused && !s.event && app.blocking === 0) {
        acc += dt * SPEEDS[s.speed];
        let n = 0;
        while (acc >= STEP && n++ < 300) {
          step(s, app.g, STEP);
          acc -= STEP;
          if (s.event) { acc = 0; break; }
        }
        if (n >= 300) acc = 0;
      }
      drainFx();
      const v = app.views[app.view];
      if (v.frame) v.frame(dt);
      uiAcc += dt;
      if (uiAcc > 0.2) {
        uiAcc = 0;
        tickClock();
        app.lives = app.lives.filter(([el]) => el.isConnected);
        for (const [el, fn] of app.lives) fn(el);
      }
      saveAcc += dt;
      if (saveAcc > 20) { saveAcc = 0; if (s.day !== lastSavedDay) app.save(); }
    } else titleFrame(dt);
    requestAnimationFrame(frame);
  }

  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { const top = modalRoot.lastElementChild; if (top && top.closeModal) top.closeModal(); return; }
    if (!app.state || app.blocking || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.code === 'Space') { e.preventDefault(); togglePause(); }
    if (['1', '2', '3'].includes(e.key)) setSpeed(+e.key);
  });
  addEventListener('visibilitychange', () => { if (document.hidden && app.state) app.save(); });
  addEventListener('pagehide', () => { if (app.state) app.save(); });

  app.boot = (hot = {}) => {
    loadArt().then(() => { if (app.state) app.refresh(); });
    const saved = (hot && typeof hot.save === 'string' && hot.save) || null;
    if (saved) { try { loadFrom(saved); } catch { showTitle(); } } else showTitle();
    requestAnimationFrame(frame);
  };
  app.snapshot = () => (app.state ? { save: serialize(app.state) } : {});
  app.clearSave = clearLocal;
  return app;
}
