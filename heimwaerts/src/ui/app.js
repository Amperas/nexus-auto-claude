// Rahmen der Anwendung: Spielschleife, Kopfleiste, Navigation, Dialoge,
// Ereignisse, Speichern. Die einzelnen Ansichten liegen in eigenen Dateien
// und bekommen dieses `app`-Objekt gereicht.

import { h, icon, button, fmt, fmt1, pct, dateText, fill } from './dom.js';
import { RES, RES_ORDER } from '../data/resources.js';
import { POSTS } from '../data/crew.js';
import { t, tx, has, setLang, getLang, languages, pickLang, onLangChange } from '../i18n/index.js';
import { techTitle } from './effects.js';
import { buildGalaxy } from '../sim/galaxy.js';
import { newGame, serialize, deserialize, randomOfficer, DEFAULT_SHIP } from '../sim/state.js';
import { step, STEP, enterSystem } from '../sim/sim.js';
import { derive } from '../sim/derive.js';
import { buildEvent, chooseEvent } from '../sim/events.js';
import { currentObjective } from '../sim/quest.js';
import { hash32 } from '../core/rng.js';
import { loadLocal, saveLocal, clearLocal, downloadText, portraits, replacePortraits, loadLang, saveLang } from './storage.js';
import { loadArt, artURL, sceneSVG } from './art.js';
import { createGalaxyView, buildHaze } from './galaxyView.js';
import { createSystemView } from './systemView.js';
import { createShipView } from './shipView.js';
import { createTechView } from './techView.js';
import { createCrewView, officerCard, officerEditor } from './crewView.js';
import { createContactsView } from './contactsView.js';
import { createLogView } from './logView.js';
import { CIVS } from '../data/civs.js';

// Spieltage pro Sekunde je Stufe. Zusammen mit TIER_COST (data/tech.js) bestimmt das die
// Dauer einer Kampagne: Der Testspieler (npm run balance) braucht 10.000 bis 15.000 Spieltage.
const SPEEDS = [0, 0.25, 1, 4];
const NAV = ['galaxy', 'system', 'ship', 'tech', 'crew', 'contacts', 'log'];

/** Name des Spiels. Steht nur hier und in index.html / manifest.webmanifest. */
export const GAME_TITLE = 'Hearthward';

export function createApp(root) {
  const app = { state: null, g: null, view: 'galaxy', views: {}, lives: [], blocking: 0 };
  let rates = {}, rateSnap = null, lastSavedDay = -1, eventOpen = false, dirty = false;

  // ---------- Gerüst ----------
  const resbar = h('div.resbar');
  const clock = h('div.clock');
  const menuBtn = h('button.btn.sq', { type: 'button', onclick: () => openMenu() }, icon('menu', 20));
  const pauseBtn = h('button.btn.pause', { type: 'button', onclick: () => togglePause() });
  const speedBtns = [1, 2, 3].map((n) => h('button.btn.speed', { type: 'button', onclick: () => setSpeed(n) }, '▸'.repeat(n)));
  const brand = h('div.brand', h('b', GAME_TITLE.toUpperCase()), h('span'));
  const topbar = h('header.topbar', brand, clock,
    h('div.timectl', pauseBtn, h('div.speeds', speedBtns)),
    menuBtn);
  const rail = h('nav.rail', NAV.map((id) =>
    h('button', { type: 'button', 'data-view': id, onclick: () => app.setView(id) }, icon(id, 22), h('span'), h('i.badge-dot'))));
  const main = h('main.main');
  const objective = h('button.objective', { type: 'button', onclick: () => app.setView('log') });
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

  /** Feste Beschriftungen des Rahmens; wird bei jedem Sprachwechsel neu gesetzt. */
  function labelChrome() {
    document.documentElement.lang = getLang();
    document.title = GAME_TITLE;
    speedBtns.forEach((b, i) => { b.title = t('ui.speedHint', { n: i + 1 }); });
    menuBtn.title = t('ui.menu.hint');
    rail.setAttribute('aria-label', t('ui.views'));
    rail.querySelectorAll('button').forEach((b) => { b.children[1].textContent = t(`ui.nav.${b.dataset.view}`); });
    objective.title = t('ui.toLog');
  }

  /** Sprachwahl als Knopfreihe (Titel und Menü). */
  function langSwitch() {
    return h('div.lang', { role: 'group', 'aria-label': t('ui.language') }, languages().map((l) =>
      h('button.btn', { type: 'button', class: l.id === getLang() ? 'on' : '', 'data-lang': l.id, 'aria-pressed': String(l.id === getLang()), onclick: () => { if (setLang(l.id)) saveLang(l.id); } }, l.name)));
  }

  // ---------- Dienste für die Ansichten ----------
  app.live = (el, fn) => { app.lives.push([el, fn]); fn(el); return el; };

  app.toast = (text, kind = 'info') => {
    const el = h('div.toast', { class: `k-${kind}` }, text);
    toasts.append(el);
    while (toasts.children.length > 3) toasts.firstChild.remove();
    setTimeout(() => el.remove(), 4800);
  };

  /** Führt eine Aktion aus sim/actions.js aus; meldet Fehler als Hinweis. */
  app.act = (fn, ...args) => {
    const res = fn(app.state, app.g, ...args);
    if (!res.ok && res.msg) app.toast(tx(res.msg), 'bad');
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
        h('div.modal-head', h('h2', heading), opts.locked ? null : h('button.btn.sq', { type: 'button', title: t('ui.close'), onclick: close }, '✕')), body));
    wrap.closeModal = opts.locked ? null : close;
    body.append(...[build(close, body)].flat(3).filter(Boolean));
    modalRoot.append(wrap);
    const first = body.querySelector('button, input, select, textarea');
    if (first) first.focus({ preventScroll: true });
    return close;
  };

  /** Rückfrage vor Schritten, die sich nicht zurücknehmen lassen. */
  app.confirm = (text, yes) => app.modal(t('ui.confirm'), (close) => [h('p.note', text),
    h('div.btn-row.end', button(t('ui.cancel'), close), button(t('ui.yes'), () => { close(); yes(); }, { cls: 'danger' }))]);

  app.save = (quiet = true) => {
    if (!app.state) return false;
    const ok = saveLocal(serialize(app.state));
    lastSavedDay = app.state.day;
    if (!quiet) app.toast(t(ok ? 'ui.menu.saved' : 'ui.menu.saveFailed'), ok ? 'good' : 'bad');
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
    brand.lastChild.textContent = `${s.ship.name} · ${t(`hull.${s.ship.tier}`)}`;
    pauseBtn.replaceChildren(icon(s.paused ? 'play' : 'pause', 18), h('span', t(s.paused ? 'ui.paused' : 'ui.pause')));
    pauseBtn.classList.toggle('paused', s.paused);
    pauseBtn.title = t(s.paused ? 'ui.pausedHint' : 'ui.pauseHint');
    speedBtns.forEach((b, i) => b.classList.toggle('on', !s.paused && s.speed === i + 1));

    resbar.replaceChildren(...[
      ...RES_ORDER.map((k) => app.live(h('div.res', { title: `${t(`res.${k}`)}: ${t(`res.${k}.desc`)}`, 'data-res': k }, h('i.dot', { style: { background: RES[k].color } }), h('span.res-name', t(`res.${k}`)), h('b'), h('small')), (el) => {
        const v = app.state.res[k];
        el.children[2].textContent = fmt(v);
        const r = rates[k] || 0;
        el.children[3].textContent = Math.abs(r) >= 0.05 ? `${r > 0 ? '+' : '−'}${fmt1(Math.abs(r))}` : '';
        el.children[3].className = r < 0 ? 'neg' : 'pos';
        el.classList.toggle('full', v >= app.state.cap - 0.5);
      })),
      h('span.res-sep'),
      app.live(h('div.res.stat', { title: t('ui.top.hullHint') }, h('span.res-name.show', t('ui.ship.hull')), h('b')), (el) => { el.lastChild.textContent = pct(app.state.ship.hull / 100); el.classList.toggle('bad', app.state.ship.hull < 35); }),
      h('div.res.stat', { class: d.demand > d.supply ? 'bad' : '', title: t('ui.ship.energyHint') }, h('span.res-name.show', t('ui.ship.energy')), h('b', `${d.demand}/${d.supply}`)),
      app.live(h('div.res.stat', { title: t('ui.top.moraleHint') }, h('span.res-name.show', t('ui.crew.morale')), h('b')), (el) => { el.lastChild.textContent = String(Math.round(app.state.crew.morale)); el.classList.toggle('bad', app.state.crew.morale < 35); }),
      h('div.res.stat', { class: s.tech.active ? '' : 'bad', title: s.tech.active ? `${t('ui.nav.tech')}: ${techTitle(s.tech.active)}` : t('ui.tech.none') }, h('span.res-name.show', t('ui.nav.tech')), h('b', s.tech.active ? t('ui.top.perDay', { n: fmt1(d.research) }) : t('ui.top.idle'))),
      s.probes.length ? h('div.res.stat', { title: t('ui.map.probes') }, h('span.res-name.show', t('ui.map.probes')), h('b', `${s.probes.length}/${d.probeCap}`)) : null].filter(Boolean));

    const badge = {
      ship: s.ship.slots.some((x) => x.st === 'damaged') && !s.jobs.some((j) => j.type === 'repair'),
      tech: !s.tech.active && d.research > 0,
      crew: POSTS.some((p) => !s.chars.some((c) => c.post === p.id)) && s.chars.some((c) => !c.post),
      system: !s.ship.travel && !s.survey && s.mining.length === 0 && d.drones > 0 && s.systems[s.ship.star] && s.systems[s.ship.star].s > 0,
    };
    rail.querySelectorAll('button').forEach((b) => b.classList.toggle('alert', !!badge[b.dataset.view]));

    const o = currentObjective(s);
    fill(objective, h('span.obj-label', t('ui.goal')), h('b', o ? t(`obj.${o.id}`) : t('ui.allDone')), o && has(`obj.${o.id}.hint`) ? h('span.obj-hint', t(`obj.${o.id}.hint`)) : null);
  }

  function tickClock() {
    const s = app.state;
    clock.replaceChildren(h('b', t('ui.day', { n: fmt(Math.floor(s.day) + 1) })), h('span', dateText(s.day)));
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
      if (f.type === 'log' && ['good', 'bad', 'quest', 'tech'].includes(f.kind)) app.toast(tx(f), f.kind);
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
    app.modal(tx(built.title), (close) => {
      const text = h('div.event-text', tx(built.text).split('\n\n').map((p) => h('p', p)));
      const choices = h('div.choices', built.choices.map((c, i) => h('button.btn.choice', { type: 'button', onclick: () => {
        const result = chooseEvent(s, app.g, built, i);
        if (!result) { close(); return; }
        text.replaceChildren(...tx(result).split('\n\n').map((p) => h('p', p)));
        choices.replaceChildren(button(t('ui.continue'), close, { cls: 'primary' }));
        choices.firstChild.focus();
      } }, h('b', tx(c.label)), c.hint ? h('span', tx(c.hint)) : null)));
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
    return JSON.stringify({ game: 'hearthward', exported: new Date().toISOString(), save: JSON.parse(serialize(app.state)), portraits: portraits() });
  }

  // ---------- Neues Spiel ----------
  const rollStaff = () => POSTS.map((p, i) => randomOfficer(hash32((Math.random() * 2 ** 31) | 0, i), p.id));
  const errText = (err) => (err && err.key ? t(err.key) : String((err && err.message) || err));

  function openCreator(lockedOpen) {
    let seedText = '';
    let officers = rollStaff();
    let shipName = DEFAULT_SHIP;
    app.modal(t('ui.new.title'), (close, body) => {
      const roster = () => {
        fill(body,
          h('p.note', t('ui.new.intro')),
          h('div.fields',
            h('label.field', { for: 'ship-name' }, h('span', t('ui.new.shipName')), h('input', { id: 'ship-name', type: 'text', maxLength: 40, value: shipName, oninput: (e) => { shipName = e.target.value; } })),
            h('label.field', { for: 'galaxy-seed' }, h('span', t('ui.new.seed')), h('input', { id: 'galaxy-seed', type: 'text', maxLength: 40, value: seedText, placeholder: t('ui.new.seedEmpty'), oninput: (e) => { seedText = e.target.value; } }),
              h('small', t('ui.new.seedHint')))),
          h('div.sec-row', h('h3.sec', t('ui.new.staff')),
            button(t('ui.new.reroll'), () => { officers = rollStaff(); roster(); }, { icon: 'dice' })),
          h('div.officers', officers.map((o, i) => officerCard(o, () => {
            body.replaceChildren(officerEditor(app, o, (edited, image) => {
              if (image !== undefined) replacePortraits({ ...portraits(), [edited.id]: image || '' });
              officers[i] = edited; roster();
            }, roster));
          }, t('ui.crew.edit')))),
          h('div.btn-row.end', lockedOpen ? null : button(t('ui.cancel'), close),
            button(t('ui.new.start'), () => {
              const seed = seedText.trim() ? hash32([...seedText.trim()].reduce((a, c) => (Math.imul(a, 31) + c.codePointAt(0)) | 0, 7), 1) : (Math.random() * 2 ** 31) | 0;
              modalRoot.replaceChildren();
              app.blocking = 0; eventOpen = false;
              startGame(newGame({ seed, shipName: shipName.trim().slice(0, 40) || DEFAULT_SHIP, officers }));
              app.save();
            }, { cls: 'primary' })));
      };
      roster();
      return [];
    }, { wide: true });
  }

  // ---------- Menü ----------
  function openMenu() {
    app.modal(t('ui.menu.title'), (close) => {
      const importBox = h('textarea', { id: 'import-text', rows: 4, placeholder: t('ui.menu.pasteHere') });
      const file = h('input', { type: 'file', id: 'import-file', accept: '.json,application/json', hidden: true, onchange: async (e) => {
        try { loadFrom(await e.target.files[0].text()); app.toast(t('ui.menu.loaded'), 'good'); } catch (err) { app.toast(t('ui.menu.importFailed', { msg: errText(err) }), 'bad'); }
      } });
      const confirmNew = h('div.btn-row');
      const askNew = () => confirmNew.replaceChildren(h('span.warn', t('ui.menu.overwrite')),
        button(t('ui.menu.yesNew'), () => { close(); openCreator(false); }, { cls: 'danger' }), button(t('ui.menu.noNew'), () => resetNew()));
      const resetNew = () => confirmNew.replaceChildren(button(t('ui.menu.newGame'), askNew));
      resetNew();
      return [
        h('h3.sec', t('ui.language')), langSwitch(),
        h('h3.sec', t('ui.menu.save')),
        h('p.note', t('ui.menu.saveNote')),
        h('div.btn-row',
          button(t('ui.menu.saveNow'), () => app.save(false), { cls: 'primary' }),
          button(t('ui.menu.export'), async () => {
            const ok = await downloadText(`hearthward-day-${Math.floor(app.state.day) + 1}.json`, exportText());
            if (!ok) app.toast(t('ui.menu.downloadFailed'), 'bad');
          }),
          button(t('ui.menu.copy'), async () => {
            try { await navigator.clipboard.writeText(exportText()); app.toast(t('ui.menu.copied'), 'good'); }
            catch { importBox.value = exportText(); importBox.select(); app.toast(t('ui.menu.copyFailed'), 'bad'); }
          })),
        h('h3.sec', t('ui.menu.import')),
        h('div.btn-row', button(t('ui.menu.chooseFile'), () => file.click()), file),
        h('label.field', { for: 'import-text' }, h('span', t('ui.menu.orPaste')), importBox),
        h('div.btn-row', button(t('ui.menu.loadPasted'), () => {
          try { loadFrom(importBox.value); app.toast(t('ui.menu.loaded'), 'good'); } catch (err) { app.toast(t('ui.menu.importFailed', { msg: errText(err) }), 'bad'); }
        })),
        h('h3.sec', t('ui.menu.restart')), confirmNew,
        h('h3.sec', t('ui.menu.controls')),
        h('dl.kv.keys',
          h('dt', t('ui.menu.keySpace')), h('dd', t('ui.menu.keySpaceDo')),
          h('dt', '1 · 2 · 3'), h('dd', t('ui.menu.keySpeed')),
          h('dt', t('ui.menu.keyMap')), h('dd', t('ui.menu.keyMapDo')),
          h('dt', 'Esc'), h('dd', t('ui.menu.keyEsc'))),
        h('p.note.dim', t('ui.menu.meta', { seed: app.state.seed, v: app.state.v, title: GAME_TITLE })),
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
    try { if (saved) { const s = JSON.parse(saved); info = `${String(s.ship.name).slice(0, 40)} · ${t('ui.day', { n: Math.floor(s.day) + 1 })}`; } } catch { info = null; }
    title.replaceChildren(titleCanvas, h('div.title-box',
      h('p.title-kicker', t('ui.title.kicker')),
      h('h1', GAME_TITLE.toUpperCase()),
      h('p.title-lead', t('ui.title.lead')),
      h('div.btn-row',
        info ? button(t('ui.title.continue', { info }), () => { try { loadFrom(saved); } catch (err) { app.toast(t('ui.title.broken', { msg: errText(err) }), 'bad'); } }, { cls: 'primary' }) : null,
        button(t('ui.new.title'), () => openCreator(false), { cls: info ? '' : 'primary' }),
        button(t('ui.title.import'), () => { const f = title.querySelector('#title-file'); f.click(); })),
      langSwitch(),
      h('input', { type: 'file', id: 'title-file', accept: '.json,application/json', hidden: true, onchange: async (e) => {
        try { loadFrom(await e.target.files[0].text()); } catch (err) { app.toast(t('ui.menu.importFailed', { msg: errText(err) }), 'bad'); }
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

  // Sprachwechsel: Rahmen, offene Ansicht und Titel neu beschriften. Offene Dialoge schließen sich,
  // außer Ereignissen (die werden in der neuen Sprache neu aufgebaut).
  onLangChange(() => {
    labelChrome();
    for (const w of [...modalRoot.children]) if (w.closeModal) w.closeModal();
    if (app.state) {
      if (eventOpen) { modalRoot.replaceChildren(); app.blocking = 0; eventOpen = false; showEvent(); }
      app.refresh();
    } else showTitle();
  });

  app.setLang = (id) => { if (setLang(id)) saveLang(id); };

  app.boot = (hot = {}) => {
    setLang(pickLang([loadLang(), ...(navigator.languages || [navigator.language])]));
    labelChrome();
    loadArt().then(() => { if (app.state) app.refresh(); });
    const saved = (hot && typeof hot.save === 'string' && hot.save) || null;
    if (saved) { try { loadFrom(saved); } catch { showTitle(); } } else showTitle();
    requestAnimationFrame(frame);
  };
  app.snapshot = () => (app.state ? { save: serialize(app.state) } : {});
  app.clearSave = clearLocal;
  return app;
}
