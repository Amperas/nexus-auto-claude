// Systemansicht: Umlaufbahnen des aktuellen Systems, Vorkommen, Drohnen,
// Anomalien.

import { h, icon, button, fmt, fmt1, bar } from './dom.js';
import { genSystem, depositLeft, PLANET_TYPES, ANOMALY_TYPES, starName } from '../sim/galaxy.js';
import { assignDrone, autoAssign, dronesFree, investigate, rescan } from '../sim/actions.js';
import { derive, miningMul } from '../sim/derive.js';
import { RES, DRONE_RATE } from '../data/resources.js';
import { CIVS } from '../data/civs.js';

export function createSystemView(app) {
  const canvas = h('canvas.map', { 'aria-label': 'Sternsystem' });
  const side = h('aside.side');
  const el = h('section.view.split', h('div.map-wrap', canvas), side);
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, sel = -1, t = 0, hit = [];

  function resize() {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  }
  new ResizeObserver(resize).observe(canvas);

  canvas.addEventListener('click', (e) => {
    let best = -1, bd = 30;
    hit.forEach(([x, y, r], i) => { const d = Math.hypot(e.offsetX - x, e.offsetY - y) - r; if (d < bd) { bd = d; best = i; } });
    sel = best;
    render();
    if (best >= 0) {
      const card = side.querySelector(`[data-planet="${best}"]`);
      if (card) card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  });

  function planetBall(x, y, r, type, seed) {
    const [c1, c2] = PLANET_TYPES[type].colors;
    const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.1, x, y, r);
    g.addColorStop(0, c1); g.addColorStop(1, c2);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    if (type === 'gas') {
      ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip();
      ctx.globalAlpha = 0.22; ctx.fillStyle = '#fff';
      for (let i = 0; i < 4; i++) ctx.fillRect(x - r, y - r + ((i * 0.5 + (seed % 5) * 0.07) * r), r * 2, r * 0.14);
      ctx.restore();
    }
    ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip();
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath(); ctx.arc(x + r * 0.55, y + r * 0.35, r * 1.05, 0, 7); ctx.fill();
    ctx.restore();
  }

  function draw(dt) {
    const { state, g } = app;
    if (!state || !W) return;
    t += dt;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#05080e'; ctx.fillRect(0, 0, W, H);
    // Hintergrundsterne
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 120; i++) {
      const a = Math.sin(i * 127.1) * 43758.5, b = Math.sin(i * 311.7) * 12543.1;
      ctx.globalAlpha = 0.15 + ((i * 7) % 10) / 22;
      ctx.fillRect((a - Math.floor(a)) * W, (b - Math.floor(b)) * H, 1.2, 1.2);
    }
    ctx.globalAlpha = 1;
    hit = [];
    const cx = W / 2, cy = H / 2;
    if (state.ship.travel) {
      ctx.fillStyle = '#8496ad'; ctx.font = '600 16px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('IM TRANSIT', cx, cy); ctx.textAlign = 'left';
      return;
    }
    const sys = genSystem(g, state.ship.star);
    const ss = state.systems[state.ship.star] || { s: 0, a: [], m: {} };
    const n = sys.planets.length;
    const maxR = Math.min(W * 0.47, H * 0.82);
    const tilt = Math.min(0.62, (H * 0.46) / maxR);
    const starR = Math.max(14, Math.min(34, maxR * 0.09)) * sys.cls.size;

    // Stern
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, starR * 5);
    glow.addColorStop(0, '#fff'); glow.addColorStop(0.12, sys.cls.color); glow.addColorStop(0.35, sys.cls.color + '40'); glow.addColorStop(1, sys.cls.color + '00');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, starR * 5, 0, 7); ctx.fill();
    if (sys.cls.k === 'X') { ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(cx, cy, starR * 0.8, 0, 7); ctx.fill(); }

    sys.planets.forEach((pl, i) => {
      const orbit = starR * 2.2 + ((maxR - starR * 2.2) * (i + 1)) / (n + 0.4);
      ctx.strokeStyle = i === sel ? 'rgba(242,169,59,0.6)' : 'rgba(132,150,173,0.22)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(cx, cy, orbit, orbit * tilt, 0, 0, 7);
      if (pl.type === 'belt') { ctx.setLineDash([2, 5]); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(165,155,140,0.45)'; }
      ctx.stroke(); ctx.setLineDash([]);
      const a = pl.angle + state.day * pl.speed * 0.08;
      const x = cx + Math.cos(a) * orbit, y = cy + Math.sin(a) * orbit * tilt;
      const r = Math.max(5, pl.size * Math.min(22, maxR * 0.06));
      if (ss.s > 0) {
        if (pl.type !== 'belt') planetBall(x, y, r, pl.type, i + sys.id);
        else { ctx.fillStyle = '#a59b8c'; for (let k = 0; k < 5; k++) ctx.fillRect(x + Math.cos(k * 2.4) * r, y + Math.sin(k * 2.4) * r * 0.6, 2.5, 2.5); }
      } else { ctx.fillStyle = 'rgba(132,150,173,0.5)'; ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill(); }
      hit.push([x, y, r]);
      const drones = state.mining.filter((m) => m.p === i).reduce((s, m) => s + m.n, 0);
      for (let k = 0; k < drones; k++) {
        const da = t * 1.6 + (k * 6.28) / drones;
        ctx.fillStyle = '#f2a93b'; ctx.fillRect(x + Math.cos(da) * (r + 7) - 1.5, y + Math.sin(da) * (r + 7) * 0.7 - 1.5, 3, 3);
      }
      if (ss.s > 0 && sys.anomalies.some((an, ai) => an.planet === i && !ss.a.includes(ai))) {
        ctx.strokeStyle = '#f2a93b'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(x, y - r - 14); ctx.lineTo(x + 5, y - r - 8); ctx.lineTo(x, y - r - 2); ctx.lineTo(x - 5, y - r - 8); ctx.closePath(); ctx.stroke();
      }
      if (i === sel) { ctx.strokeStyle = '#f2a93b'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, r + 5, 0, 7); ctx.stroke(); }
    });

    if (state.survey) {
      const a = (t * 1.2) % 6.283;
      const sweep = ctx.createConicGradient(a, cx, cy);
      sweep.addColorStop(0, 'rgba(95,212,230,0.28)'); sweep.addColorStop(0.12, 'rgba(95,212,230,0)'); sweep.addColorStop(1, 'rgba(95,212,230,0)');
      ctx.save(); ctx.scale(1, 1); ctx.fillStyle = sweep;
      ctx.beginPath(); ctx.ellipse(cx, cy, maxR, maxR * tilt, 0, 0, 7); ctx.fill(); ctx.restore();
    }
  }

  function depositRow(sys, ss, p, res, hidden, d) {
    const { state } = app;
    const total = (sys.planets[p].dep[res] || 0) + (ss.s >= 2 ? sys.planets[p].hidden[res] || 0 : 0);
    const a = state.mining.find((m) => m.p === p && m.r === res);
    const n = a ? a.n : 0;
    const locked = res === 'exotic' && !d.flags.exoticMining;
    return h('div.dep',
      h('i.dot', { style: { background: RES[res].color } }),
      h('div.dep-main',
        h('div.dep-name', RES[res].name, hidden ? h('span.tag', 'verborgen') : null,
          n ? h('span.rate', `+${fmt1(n * DRONE_RATE * miningMul(d, res) * d.eff)} / Tag`) : null),
        app.live(bar(0, 1), (el) => { el.firstChild.style.width = `${(depositLeft(sys, ss, p, res) / total) * 100}%`; }),
        app.live(h('div.dep-left'), (el) => { el.textContent = `${fmt(depositLeft(sys, ss, p, res))} von ${fmt(total)}`; })),
      locked ? h('span.tag.warn', { title: 'Benötigt die Technologie „Exotenfallen"' }, icon('lock', 14))
        : h('div.stepper',
          h('button.btn.sq', { type: 'button', title: 'Drohne abziehen', disabled: n === 0, onclick: () => app.act(assignDrone, p, res, -1) }, icon('minus', 16)),
          h('b', String(n)),
          h('button.btn.sq', { type: 'button', title: 'Drohne zuweisen', onclick: () => app.act(assignDrone, p, res, 1) }, icon('plus', 16))));
  }

  function render() {
    const { state, g } = app;
    if (!state) return;
    if (state.ship.travel) {
      side.replaceChildren(h('h2', 'System'), h('div.card', h('p.sub', 'Im Transit nach'), h('h3', starName(g, state.ship.travel.to)),
        h('p.note', 'Während des Sprungs gibt es nichts zu erkunden. Abbau und Untersuchungen ruhen.')));
      return;
    }
    const id = state.ship.star;
    const sys = genSystem(g, id);
    const ss = state.systems[id];
    const d = derive(state);
    const ci = sys.civ;
    const kids = [
      h('h2', 'System'),
      h('div.card',
        h('div.card-head', h('i.stardot', { style: { background: sys.cls.color, 'box-shadow': `0 0 12px ${sys.cls.color}` } }),
          h('div', h('h3', sys.name), h('p.sub', `${sys.cls.name} · ${sys.planets.length} Himmelskörper`))),
        ci >= 0 && state.civs[ci].met ? h('p.note', { style: { color: CIVS[ci].color } }, `Hoheitsgebiet: ${CIVS[ci].name}${sys.home >= 0 ? ' (Heimatwelt)' : ''}`) : null,
        state.survey ? [h('p.note', 'ARGOS erkundet das System …'), app.live(bar(0, 1, 'cyan'), (el) => { el.firstChild.style.width = `${state.survey ? (1 - state.survey.left / state.survey.total) * 100 : 100}%`; })] : null,
        !state.survey && ss.s === 1 && d.flags.deepScan ? button('Tiefenscan starten', () => app.act(rescan), { icon: 'sensors' }) : null),
    ];

    if (ss.s > 0) {
      const open = sys.anomalies.map((an, a) => ({ an, a })).filter(({ a }) => !ss.a.includes(a) || true);
      if (open.length) {
        kids.push(h('h3.sec', 'Auffälligkeiten'));
        for (const { an, a } of open) {
          const done = ss.a.includes(a), running = state.invest && state.invest.a === a;
          kids.push(h('div.card.row', { class: done ? 'done' : 'hot' },
            icon(an.type, 26),
            h('div.grow', h('b', ANOMALY_TYPES[an.type].name),
              h('p.sub', an.planet >= 0 && sys.planets[an.planet] ? `bei ${sys.planets[an.planet].name}` : 'im freien Raum'),
              running ? app.live(bar(0, 1, 'amber'), (el) => { el.firstChild.style.width = `${state.invest ? (1 - state.invest.left / state.invest.total) * 100 : 100}%`; }) : null),
            done ? h('span.tag', 'untersucht') : running ? h('span.tag.warn', 'läuft') : button('Untersuchen', () => app.act(investigate, a), { cls: 'primary' })));
        }
      }
      const free = dronesFree(state);
      kids.push(h('div.sec-row', h('h3.sec', 'Vorkommen'),
        h('span.tag', { class: free ? 'warn' : '' }, `${free} von ${d.drones} Drohnen frei`),
        button('Automatisch verteilen', () => app.act(autoAssign), { disabled: free <= 0 })));
      sys.planets.forEach((pl, p) => {
        const res = Object.keys(pl.dep).map((r) => [r, false]).concat(ss.s >= 2 ? Object.keys(pl.hidden).filter((r) => !pl.dep[r]).map((r) => [r, true]) : []);
        kids.push(h('div.card.planet', { class: p === sel ? 'sel' : '', dataset: undefined, 'data-planet': String(p), onclick: (e) => { if (!e.target.closest('button')) { sel = p; side.querySelectorAll('.planet').forEach((c) => c.classList.toggle('sel', c.dataset.planet === String(p))); } } },
          h('div.card-head', h('i.pdot', { style: { background: `linear-gradient(135deg, ${PLANET_TYPES[pl.type].colors[0]}, ${PLANET_TYPES[pl.type].colors[1]})` } }),
            h('div', h('b', pl.name), h('p.sub', PLANET_TYPES[pl.type].name))),
          res.length ? res.map(([r, hid]) => depositRow(sys, ss, p, r, hid, d)) : h('p.note.dim', 'Keine verwertbaren Vorkommen.')));
      });
      if (ss.s === 1 && !d.flags.deepScan) kids.push(h('p.note.dim', 'Mit der Technologie „Tiefenscan" findet eine erneute Erkundung auch verborgene Vorkommen.'));
    } else kids.push(h('p.note.dim', 'Sobald die Erkundung abgeschlossen ist, erscheinen hier Planeten, Vorkommen und Auffälligkeiten. Lass die Zeit laufen.'));

    const top = side.scrollTop;
    side.replaceChildren(...kids.flat().filter(Boolean));
    side.scrollTop = top;
  }

  return { el, render, frame: draw, show: resize, reset: () => { sel = -1; } };
}
