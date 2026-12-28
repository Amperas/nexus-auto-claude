// Galaxiekarte: 10.000 Sterne auf einem Canvas, mit Ziehen, Zoomen
// (Mausrad, Zwei-Finger-Geste) und Sternauswahl.

import { h, fill, icon, button, fmt, fmt1, bar } from './dom.js';
import { STAR_CLASSES, GALAXY_RADIUS, forNear, starName, genSystem, depositLeft, pirateActivity } from '../sim/galaxy.js';
import { jumpInfo, jump, probeInfo, launchProbe } from '../sim/actions.js';
import { t as tr, tx } from '../i18n/index.js';
import { derive } from '../sim/derive.js';
import { CIVS } from '../data/civs.js';
import { RES } from '../data/resources.js';

function glowSprite(color, size = 48) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.18, color);
  g.addColorStop(0.45, color + '55');
  g.addColorStop(1, color + '00');
  x.fillStyle = g;
  x.fillRect(0, 0, size, size);
  return c;
}

/** Zeichnet die Sterne einmal weich und klein vor: der Dunst der Galaxie. */
export function buildHaze(g, size = 640) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d');
  x.globalCompositeOperation = 'lighter';
  const blobs = STAR_CLASSES.map((sc) => glowSprite(sc.color, 32));
  const k = size / (2 * GALAXY_RADIUS);
  x.globalAlpha = 0.05;
  for (let i = 0; i < g.count; i++) {
    x.drawImage(blobs[g.cls[i]], (g.x[i] + GALAXY_RADIUS) * k - 13, (g.y[i] + GALAXY_RADIUS) * k - 13, 26, 26);
  }
  x.globalAlpha = 1;
  const core = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size * 0.2);
  core.addColorStop(0, 'rgba(255,225,170,0.5)');
  core.addColorStop(1, 'rgba(255,225,170,0)');
  x.fillStyle = core;
  x.fillRect(0, 0, size, size);
  return c;
}

export function createGalaxyView(app) {
  const canvas = h('canvas.map', { tabIndex: 0, 'aria-label': 'Galaxy' });
  const side = h('aside.side');
  const hud = h('div.map-hud',
    h('button.btn.sq', { type: 'button', title: '+', onclick: () => zoomBy(1.6) }, icon('plus', 18)),
    h('button.btn.sq', { type: 'button', title: '−', onclick: () => zoomBy(1 / 1.6) }, icon('minus', 18)),
    h('button.btn.sq', { type: 'button', title: '◎', onclick: () => centerOnShip(true) }, icon('target', 18)));
  const el = h('section.view.split', h('div.map-wrap', canvas, hud), side);
  const ctx = canvas.getContext('2d');
  const sprites = STAR_CLASSES.map((sc) => glowSprite(sc.color));
  const cam = { x: 0, y: 0, z: 0.2 };
  let W = 0, H = 0, dpr = 1, sel = -1, hover = -1, haze = null, hazeFor = null, t = 0;

  const sx = (wx) => (wx - cam.x) * cam.z + W / 2;
  const sy = (wy) => (wy - cam.y) * cam.z + H / 2;
  const minZoom = () => Math.min(W, H) / (2.3 * GALAXY_RADIUS);

  function shipPos() {
    const { state, g } = app;
    const trv = state.ship.travel;
    if (!trv) return [g.x[state.ship.star], g.y[state.ship.star]];
    const f = Math.min(1, trv.t / trv.dur);
    return [g.x[trv.from] + (g.x[trv.to] - g.x[trv.from]) * f, g.y[trv.from] + (g.y[trv.to] - g.y[trv.from]) * f];
  }

  function centerOnShip(zoomIn) {
    if (!app.state) return;
    [cam.x, cam.y] = shipPos();
    if (zoomIn) cam.z = Math.max(minZoom(), Math.min(W, H) / 1100);
  }

  function zoomBy(f, px = W / 2, py = H / 2) {
    const wx = (px - W / 2) / cam.z + cam.x, wy = (py - H / 2) / cam.z + cam.y;
    cam.z = Math.max(minZoom(), Math.min(6, cam.z * f));
    cam.x = wx - (px - W / 2) / cam.z;
    cam.y = wy - (py - H / 2) / cam.z;
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const first = W === 0;
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    if (first) centerOnShip(true);
  }
  new ResizeObserver(resize).observe(canvas);

  function pickAt(px, py) {
    const { g } = app;
    const wx = (px - W / 2) / cam.z + cam.x, wy = (py - H / 2) / cam.z + cam.y;
    let best = -1, bd = Infinity;
    forNear(g, wx, wy, 18 / cam.z, (i, d) => { if (d < bd) { bd = d; best = i; } });
    return best;
  }

  // Zeiger: Ziehen, Tippen, Zwei-Finger-Zoom
  const pointers = new Map();
  let moved = 0, pinch = 0;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, [e.offsetX, e.offsetY]);
    moved = 0;
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); }
  });
  canvas.addEventListener('pointermove', (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) { hover = pickAt(e.offsetX, e.offsetY); return; }
    pointers.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (pointers.size === 1) {
      cam.x -= (e.offsetX - prev[0]) / cam.z;
      cam.y -= (e.offsetY - prev[1]) / cam.z;
      moved += Math.abs(e.offsetX - prev[0]) + Math.abs(e.offsetY - prev[1]);
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch > 0) zoomBy(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      pinch = d; moved = 99;
    }
  });
  const up = (e) => {
    if (pointers.has(e.pointerId) && pointers.size === 1 && moved < 8) {
      sel = pickAt(e.offsetX, e.offsetY);
      renderSide();
    }
    pointers.delete(e.pointerId);
    pinch = 0;
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', (e) => { pointers.delete(e.pointerId); pinch = 0; });
  canvas.addEventListener('pointerleave', () => { hover = -1; });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.18 : 1 / 1.18, e.offsetX, e.offsetY); }, { passive: false });

  function marker(x, y, color, shape, label) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 1.6;
    ctx.beginPath();
    if (shape === 'diamond') { ctx.moveTo(0, -9); ctx.lineTo(7, 0); ctx.lineTo(0, 9); ctx.lineTo(-7, 0); ctx.closePath(); }
    else if (shape === 'square') ctx.rect(-6, -6, 12, 12);
    else ctx.arc(0, 0, 8, 0, 7);
    ctx.stroke();
    if (label && cam.z > 0.09) { ctx.font = '600 11px "Barlow Condensed", sans-serif'; ctx.fillText(label.toUpperCase(), 12, 4); }
    ctx.restore();
  }

  function draw(dt) {
    const { state, g } = app;
    if (!state || !W) return;
    if (hazeFor !== g) { haze = buildHaze(g); hazeFor = g; }
    t += dt;
    const z = cam.z;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#05080e';
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = Math.max(0.25, Math.min(1, 0.35 / z));
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(haze, sx(-GALAXY_RADIUS), sy(-GALAXY_RADIUS), 2 * GALAXY_RADIUS * z, 2 * GALAXY_RADIUS * z);
    ctx.globalAlpha = 1;

    // Hoheitsgebiete bekannter Völker
    g.civs.forEach((c, i) => {
      if (!state.civs[i].met) return;
      ctx.beginPath();
      ctx.arc(sx(g.x[c.home]), sy(g.y[c.home]), c.radius * z, 0, 7);
      ctx.fillStyle = CIVS[i].color + '14'; ctx.fill();
      ctx.strokeStyle = CIVS[i].color + '66'; ctx.lineWidth = 1; ctx.setLineDash([6, 6]); ctx.stroke(); ctx.setLineDash([]);
    });

    // Sprungreichweite
    const [px, py] = shipPos();
    const d = derive(state);
    if (d.range > 0 && !state.ship.travel) {
      ctx.beginPath(); ctx.arc(sx(px), sy(py), d.range * z, 0, 7);
      ctx.fillStyle = 'rgba(242,169,59,0.05)'; ctx.fill();
      ctx.strokeStyle = 'rgba(242,169,59,0.55)'; ctx.lineWidth = 1.2; ctx.stroke();
    }
    // Sondenreichweite
    if (!state.ship.travel) {
      ctx.beginPath(); ctx.arc(sx(px), sy(py), d.probeRange * z, 0, 7);
      ctx.strokeStyle = 'rgba(159,180,255,0.45)'; ctx.lineWidth = 1; ctx.setLineDash([2, 6]); ctx.stroke(); ctx.setLineDash([]);
    }

    // Sterne
    const base = Math.max(2.4, Math.min(20, 2.2 + z * 13));
    const { x, y, cls } = g;
    for (let i = 0; i < g.count; i++) {
      const X = (x[i] - cam.x) * z + W / 2;
      if (X < -24 || X > W + 24) continue;
      const Y = (y[i] - cam.y) * z + H / 2;
      if (Y < -24 || Y > H + 24) continue;
      const s = base * STAR_CLASSES[cls[i]].size;
      ctx.drawImage(sprites[cls[i]], X - s, Y - s, s * 2, s * 2);
    }

    // Besuchte Systeme
    ctx.lineWidth = 1.2;
    for (const [id, ss] of Object.entries(state.systems)) {
      const X = sx(x[id]), Y = sy(y[id]);
      if (X < -20 || X > W + 20 || Y < -20 || Y > H + 20) continue;
      const open = ss.s > 0 && genSystem(g, +id).anomalies.length > ss.a.length;
      ctx.strokeStyle = open ? 'rgba(242,169,59,0.9)' : ss.v ? 'rgba(95,212,230,0.7)' : 'rgba(159,180,255,0.8)';
      if (!ss.v) ctx.setLineDash([3, 3]); // nur von einer Sonde erkundet
      ctx.beginPath(); ctx.arc(X, Y, base + 3, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    }

    // Sonden im Flug
    for (const p of state.probes) {
      const f = Math.min(1, p.t / p.dur);
      const ax = sx(x[p.from]), ay = sy(y[p.from]), bx = sx(x[p.to]), by = sy(y[p.to]);
      const X = ax + (bx - ax) * f, Y = ay + (by - ay) * f;
      ctx.strokeStyle = 'rgba(159,180,255,0.35)'; ctx.lineWidth = 1; ctx.setLineDash([2, 5]);
      ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]);
      const l = Math.hypot(bx - ax, by - ay) || 1;
      ctx.strokeStyle = '#9fb4ff'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X - ((bx - ax) / l) * 12, Y - ((by - ay) / l) * 12); ctx.stroke();
      ctx.fillStyle = '#dfe7ff';
      ctx.beginPath(); ctx.arc(X, Y, 3, 0, 7); ctx.fill();
      ctx.strokeStyle = `rgba(159,180,255,${0.6 - ((t * 0.8) % 1) * 0.6})`;
      ctx.beginPath(); ctx.arc(X, Y, 4 + ((t * 0.8) % 1) * 8, 0, 7); ctx.stroke();
    }

    // Namen bei starker Vergrößerung
    if (z > 0.75) {
      ctx.font = '12px "Barlow", sans-serif'; ctx.fillStyle = 'rgba(223,231,241,0.75)';
      let n = 0;
      forNear(g, cam.x, cam.y, Math.hypot(W, H) / (2 * z), (i) => {
        if (n++ < 140) ctx.fillText(starName(g, i), sx(x[i]) + base + 5, sy(y[i]) + 4);
      });
    }

    // Markierungen
    state.quest.known.forEach((bi) => {
      const b = g.beacons[bi];
      const done = state.quest.frags.includes(bi);
      marker(sx(x[b]), sy(y[b]), done ? 'rgba(242,169,59,0.4)' : '#f2a93b', 'diamond', done ? '' : bi === 0 && !state.quest.frags.length ? tr('ui.map.faintSignal') : tr('ui.map.beacon', { n: bi + 1 }));
    });
    if (state.quest.frags.length >= 5) marker(sx(x[g.gate]), sy(y[g.gate]), '#ff6fa8', 'circle', tr('anom.gate'));
    g.civs.forEach((c, i) => {
      if (state.civs[i].known || state.civs[i].met) marker(sx(x[c.home]), sy(y[c.home]), CIVS[i].color, 'square', tr(`civ.${CIVS[i].id}`));
    });

    // Auswahl und Kurs
    const target = state.ship.travel ? state.ship.travel.to : sel;
    if (target >= 0) {
      ctx.strokeStyle = state.ship.travel ? '#f2a93b' : 'rgba(223,231,241,0.6)';
      ctx.lineWidth = 1.4; ctx.setLineDash([5, 5]); ctx.lineDashOffset = -t * 20;
      ctx.beginPath(); ctx.moveTo(sx(px), sy(py)); ctx.lineTo(sx(x[target]), sy(y[target])); ctx.stroke();
      ctx.setLineDash([]);
    }
    for (const [i, color] of [[hover, 'rgba(223,231,241,0.5)'], [sel, '#dfe7f1']]) {
      if (i < 0) continue;
      ctx.strokeStyle = color; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(sx(x[i]), sy(y[i]), base + 7, 0, 7); ctx.stroke();
    }
    if (hover >= 0 && hover !== sel) {
      ctx.font = '600 13px "Barlow", sans-serif'; ctx.fillStyle = '#dfe7f1';
      ctx.fillText(starName(g, hover), sx(x[hover]) + base + 11, sy(y[hover]) - 8);
    }

    // Schiff
    const X = sx(px), Y = sy(py), pulse = 10 + ((t * 14) % 14);
    ctx.strokeStyle = `rgba(242,169,59,${1 - (pulse - 10) / 14})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(X, Y, pulse, 0, 7); ctx.stroke();
    ctx.fillStyle = '#f2a93b';
    ctx.beginPath(); ctx.moveTo(X, Y - 8); ctx.lineTo(X + 6, Y + 6); ctx.lineTo(X, Y + 2); ctx.lineTo(X - 6, Y + 6); ctx.closePath(); ctx.fill();
  }

  function starCard(i) {
    const { state, g } = app;
    const sc = STAR_CLASSES[g.cls[i]];
    const ss = state.systems[i];
    const here = i === state.ship.star && !state.ship.travel;
    const info = jumpInfo(state, g, i);
    const ci = g.civOf[i];
    const rows = [];
    if (ss && ss.s > 0) {
      const sys = genSystem(g, i);
      const left = {};
      sys.planets.forEach((pl, p) => {
        for (const res of Object.keys({ ...pl.dep, ...(ss.s >= 2 ? pl.hidden : {}) })) left[res] = (left[res] || 0) + depositLeft(sys, ss, p, res);
      });
      rows.push(h('p.note', tr(ss.s >= 2 ? 'ui.map.surveyedDeep' : ss.v ? 'ui.map.surveyed' : 'ui.map.probed', { n: sys.planets.length })));
      const chips = Object.entries(left).filter(([, v]) => v > 0);
      if (chips.length) rows.push(h('div.cost', chips.map(([k, v]) => h('span.chip', h('i.dot', { style: { background: RES[k].color } }), `${fmt(v)} ${tr(`res.${k}`)}`))));
      sys.anomalies.forEach((an, a) => rows.push(h('p.note', { class: ss.a.includes(a) ? 'dim' : 'warn' }, `${tr(`anom.${an.type}`)}: ${tr(ss.a.includes(a) ? 'ui.sys.investigated' : 'ui.map.open')}`)));
    } else {
      rows.push(h('p.note.dim', tr(ss ? 'ui.map.visitedOnly' : 'ui.map.unknown')));
      // Fernaufklärung: was die Sensoren aus der Ferne erkennen
      const d = derive(state);
      if (info.ly <= d.range || info.ly <= d.probeRange) {
        const sys = genSystem(g, i);
        if (d.flags.longScan) rows.push(h('p.note', tr('ui.map.longScan', { n: sys.planets.length })));
        if (d.flags.anomScan) rows.push(h('p.note', { class: sys.anomalies.length ? 'warn' : 'dim' }, tr('ui.map.anomScan', { n: sys.anomalies.length })));
      }
    }
    const act = pirateActivity(g, i);
    if ((ss && ss.s > 0) || (derive(state).flags.threatScan && info.ly <= derive(state).probeRange)) {
      rows.push(h('p.note', { class: act >= 0.2 ? 'warn' : 'dim' }, tr(act >= 0.2 ? 'ui.map.threatHigh' : act >= 0.08 ? 'ui.map.threatMid' : 'ui.map.threatLow')));
    }
    if (ci >= 0 && state.civs[ci].met) rows.push(h('p.note', { style: { color: CIVS[ci].color } }, tr('ui.sys.territory', { civ: tr(`civ.${CIVS[ci].id}`) })));
    const probe = probeInfo(state, g, i);
    const flying = state.probes.find((p) => p.to === i);

    return h('div.card',
      h('div.card-head', h('i.stardot', { style: { background: sc.color, 'box-shadow': `0 0 12px ${sc.color}` } }),
        h('div', h('h3', starName(g, i)), h('p.sub', `${tr(`star.${sc.k}`)} · ${tr('ui.map.catalog', { n: String(i).padStart(5, '0') })}`))),
      rows,
      here ? h('p.note', tr('err.here')) : h('dl.kv',
        h('dt', tr('ui.map.distance')), h('dd', tr('ui.ly', { n: fmt(info.ly) })),
        h('dt', tr('res.fuel')), h('dd', { class: state.res.fuel < info.fuel ? 'bad' : '' }, fmt(info.fuel)),
        h('dt', tr('ui.map.flightTime')), h('dd', tr('ui.daysN', { n: fmt1(info.days) }))),
      here ? button(tr('ui.map.toSystem'), () => app.setView('system'), { icon: 'system' })
        : button(tr('ui.map.jump'), () => { if (app.act(jump, i)) sel = -1; }, { cls: 'primary', disabled: !info.ok, icon: 'drive' }),
      !here && !info.ok ? h('p.note.warn', tx(info.reason)) : null,
      here ? null : flying
        ? h('p.note', icon('probe', 14), ' ', app.live(h('span'), (el) => { const p = app.state.probes.find((q) => q.to === i); el.textContent = p ? tr('ui.map.probeEta', { n: fmt1(Math.max(0, p.dur - p.t)) }) : tr('ui.map.probeArrived'); }))
        : [button(tr('ui.map.probe', { n: fmt1(probe.days) }), () => app.act(launchProbe, i), { disabled: !probe.ok, icon: 'probe', title: tr('ui.map.probeHint') }),
          probe.ok ? null : h('p.note.dim', tx(probe.reason))]);
  }

  function renderSide() {
    const { state, g } = app;
    if (!state) return;
    const d = derive(state);
    const trv = state.ship.travel;
    fill(side,
      h('h2', tr('ui.map.navigation')),
      h('div.card',
        trv ? [h('p.sub', tr('ui.sys.transitTo')), h('h3', starName(g, trv.to)), app.live(bar(0, 1, 'amber'), (el) => { el.firstChild.style.width = `${Math.min(100, (state.ship.travel ? state.ship.travel.t / state.ship.travel.dur : 1) * 100)}%`; }),
          app.live(h('p.note'), (el) => { el.textContent = state.ship.travel ? tr('ui.map.eta', { n: fmt1(state.ship.travel.dur - state.ship.travel.t) }) : tr('ui.map.arrived'); })]
          : [h('p.sub', tr('ui.map.position')), h('h3', starName(g, state.ship.star))],
        h('dl.kv',
          h('dt', tr('ui.map.jumpRange')), h('dd', { class: d.range ? '' : 'bad' }, d.range ? tr('ui.ly', { n: fmt(d.range) }) : tr('ui.map.driveDown')),
          h('dt', tr('ui.map.probeRange')), h('dd', tr('ui.ly', { n: fmt(d.probeRange) })),
          h('dt', tr('ui.map.probes')), h('dd', `${state.probes.length} / ${d.probeCap}`),
          h('dt', tr('ui.map.systemsKnown')), h('dd', fmt(Object.values(state.systems).filter((s) => s.s > 0).length)))),
      sel >= 0 ? starCard(sel) : h('p.note.dim', tr('ui.map.hint')),
      h('div.legend',
        h('span', h('i.ring.cyan'), tr('ui.map.legendVisited')), h('span', h('i.ring.blue'), tr('ui.map.legendProbed')), h('span', h('i.ring.amber'), tr('ui.map.legendOpen')),
        h('span', h('i.dia'), tr('ui.map.legendBeacon')), h('span', h('i.sq'), tr('ui.map.legendHome'))));
  }

  return {
    el,
    render: renderSide,
    frame: draw,
    show: () => { resize(); if (app.state && cam.z === 0.2) centerOnShip(true); },
    reset: () => { sel = -1; hover = -1; W = 0; resize(); },
    focus: (i) => { sel = i; cam.x = app.g.x[i]; cam.y = app.g.y[i]; renderSide(); },
  };
}
