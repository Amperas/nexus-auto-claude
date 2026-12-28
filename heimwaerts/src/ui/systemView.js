// Systemansicht: Umlaufbahnen des aktuellen Systems, Vorkommen, Drohnen,
// Anomalien.

import { h, icon, button, fmt, fmt1, bar } from './dom.js';
import { genSystem, depositLeft, PLANET_TYPES, starName } from '../sim/galaxy.js';
import { assignDrone, autoAssign, dronesFree, investigate, rescan } from '../sim/actions.js';
import { derive, miningMul } from '../sim/derive.js';
import { RES, DRONE_RATE } from '../data/resources.js';
import { CIVS } from '../data/civs.js';
import { SHIPS } from '../data/ships.js';
import { t as tr, tx } from '../i18n/index.js';

export function createSystemView(app) {
  const canvas = h('canvas.map', { 'aria-label': 'System' });
  const side = h('aside.side');
  const el = h('section.view.split', h('div.map-wrap', canvas), side);
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, sel = -1, clock = 0, spin = 0, hit = [];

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

  const still = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** Kleines Fluggerät mit Schweif: Drohnen, Roboter, Fähren. */
  function craft(x, y, dx, dy, color, size = 2.8) {
    const l = Math.hypot(dx, dy) || 1;
    ctx.strokeStyle = color; ctx.globalAlpha = 0.45; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - (dx / l) * 12, y - (dy / l) * 12); ctx.stroke();
    ctx.globalAlpha = 1; ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(x, y, size, 0, 7); ctx.fill();
  }

  /** Punkt auf dem Weg vom Träger zum Ziel (u = 0 … 1), leicht gebogen. */
  function path(ax, ay, bx, by, u, bend) {
    const mx = (ax + bx) / 2 - (by - ay) * bend, my = (ay + by) / 2 + (bx - ax) * bend;
    const v = 1 - u;
    return [v * v * ax + 2 * v * u * mx + u * u * bx, v * v * ay + 2 * v * u * my + u * u * by];
  }

  function carrier(x, y, state) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#c9d3e0'; ctx.strokeStyle = '#f2a93b'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-17, -4); ctx.lineTo(8, -5); ctx.lineTo(18, 0); ctx.lineTo(8, 5); ctx.lineTo(-17, 4); ctx.lineTo(-20, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#5fd4e6'; ctx.fillRect(-22, -2.5, 3, 5);
    // angedockte Schiffe liegen längsseits
    state.docked.slice(0, 8).forEach((sh, k) => {
      ctx.fillStyle = SHIPS[sh.cls].color;
      ctx.fillRect(-12 + (k >> 1) * 7, k % 2 ? 7 : -10, 5, 3);
    });
    ctx.restore();
    ctx.fillStyle = '#8496ad'; ctx.font = '500 11px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(state.ship.name, x, y + 24); ctx.textAlign = 'left';
  }

  function draw(dt) {
    const { state, g } = app;
    if (!state || !W) return;
    if (!state.paused && !state.event) clock += dt * [0, 0.6, 1.2, 2][state.speed];
    spin += dt;
    const t = clock;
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
      ctx.fillText(tr('ui.sys.transitMap'), cx, cy); ctx.textAlign = 'left';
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

    // Liegeplatz des Trägers: unten links, außerhalb der inneren Bahnen
    const sx = Math.max(34, cx - maxR * 0.8), sy = Math.min(H - 34, cy + maxR * tilt * 0.82);
    const pos = [];

    sys.planets.forEach((pl, i) => {
      const orbit = starR * 2.2 + ((maxR - starR * 2.2) * (i + 1)) / (n + 0.4);
      ctx.strokeStyle = i === sel ? 'rgba(242,169,59,0.6)' : 'rgba(132,150,173,0.22)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(cx, cy, orbit, orbit * tilt, 0, 0, 7);
      if (pl.type === 'belt') { ctx.setLineDash([2, 5]); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(165,155,140,0.45)'; }
      ctx.stroke(); ctx.setLineDash([]);
      const a = pl.angle + state.day * pl.speed * 0.08;
      const x = cx + Math.cos(a) * orbit, y = cy + Math.sin(a) * orbit * tilt;
      const r = Math.max(5, pl.size * Math.min(22, maxR * 0.06));
      pos.push([x, y, r]);
      if (ss.s > 0) {
        if (pl.type !== 'belt') planetBall(x, y, r, pl.type, i + sys.id);
        else { ctx.fillStyle = '#a59b8c'; for (let k = 0; k < 5; k++) ctx.fillRect(x + Math.cos(k * 2.4) * r, y + Math.sin(k * 2.4) * r * 0.6, 2.5, 2.5); }
      } else { ctx.fillStyle = 'rgba(132,150,173,0.5)'; ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill(); }
      hit.push([x, y, r]);
      if (ss.s > 0 && sys.anomalies.some((an, ai) => an.planet === i && !ss.a.includes(ai))) {
        ctx.strokeStyle = '#f2a93b'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(x, y - r - 14); ctx.lineTo(x + 5, y - r - 8); ctx.lineTo(x, y - r - 2); ctx.lineTo(x - 5, y - r - 8); ctx.closePath(); ctx.stroke();
      }
      if (i === sel) { ctx.strokeStyle = '#f2a93b'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, r + 5, 0, 7); ctx.stroke(); }
    });

    if (state.survey) {
      const a = (spin * 1.2) % 6.283;
      const sweep = ctx.createConicGradient(a, cx, cy);
      sweep.addColorStop(0, 'rgba(95,212,230,0.28)'); sweep.addColorStop(0.12, 'rgba(95,212,230,0)'); sweep.addColorStop(1, 'rgba(95,212,230,0)');
      ctx.fillStyle = sweep;
      ctx.beginPath(); ctx.ellipse(cx, cy, maxR, maxR * tilt, 0, 0, 7); ctx.fill();
    }

    // Bergbaudrohnen pendeln zwischen Träger und Vorkommen: hin leer (bernstein), zurück beladen (Farbe der Ressource)
    const calm = still();
    let di = 0;
    for (const m of state.mining) {
      const p = pos[m.p];
      if (!p) continue;
      for (let k = 0; k < m.n; k++, di++) {
        const bend = 0.12 * (di % 2 ? 1 : -1) * (1 + (di % 3) * 0.4);
        if (calm) { craft(p[0] + Math.cos(k * 2.1) * (p[2] + 7), p[1] + Math.sin(k * 2.1) * (p[2] + 7) * 0.7, 1, 0, RES[m.r].color); continue; }
        const ph = (t * 0.11 + di * 0.173) % 1;
        if (ph < 0.42) {
          const u = ph / 0.42, [x, y] = path(sx, sy, p[0], p[1], u, bend), [x2, y2] = path(sx, sy, p[0], p[1], u + 0.02, bend);
          craft(x, y, x2 - x, y2 - y, '#f2a93b');
        } else if (ph < 0.58) {
          const da = spin * 2.4 + k * 1.7;
          craft(p[0] + Math.cos(da) * (p[2] + 6), p[1] + Math.sin(da) * (p[2] + 6) * 0.7, -Math.sin(da), Math.cos(da) * 0.7, '#f2a93b');
        } else {
          const u = 1 - (ph - 0.58) / 0.42, [x, y] = path(sx, sy, p[0], p[1], u, -bend), [x2, y2] = path(sx, sy, p[0], p[1], u - 0.02, -bend);
          craft(x, y, x2 - x, y2 - y, RES[m.r].color, 3.4);
        }
      }
    }

    // Roboterteam: fliegt zur Auffälligkeit, arbeitet dort, kehrt zurück
    if (state.invest) {
      const an = sys.anomalies[state.invest.a];
      const p = an && an.planet >= 0 && pos[an.planet] ? pos[an.planet] : [cx + Math.cos(state.invest.a * 2.1 + 1) * maxR * 0.55, cy + Math.sin(state.invest.a * 2.1 + 1) * maxR * tilt * 0.55, 6];
      const prog = 1 - state.invest.left / state.invest.total;
      const tx = p[0], ty = p[1] - p[2] - 8;
      ctx.strokeStyle = 'rgba(95,212,230,0.25)'; ctx.setLineDash([3, 5]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(tx, ty); ctx.stroke(); ctx.setLineDash([]);
      const u = calm ? 1 : prog < 0.25 ? prog / 0.25 : prog > 0.85 ? 1 - (prog - 0.85) / 0.15 : 1;
      const back = prog > 0.85;
      for (let k = 0; k < 3; k++) {
        const uu = Math.max(0, Math.min(1, u - k * 0.035));
        const x = sx + (tx - sx) * uu, y = sy + (ty - sy) * uu;
        if (uu >= 1 && !back) { const wa = spin * 1.5 + k * 2.09; craft(tx + Math.cos(wa) * 9, ty + Math.sin(wa) * 6, -Math.sin(wa), Math.cos(wa), '#5fd4e6', 2.6); } else craft(x, y, (tx - sx) * (back ? -1 : 1), (ty - sy) * (back ? -1 : 1), '#5fd4e6', 2.6);
      }
      if (u >= 1 && !back) {
        ctx.strokeStyle = `rgba(95,212,230,${0.35 + 0.3 * Math.sin(spin * 4)})`; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(tx, ty, 13 + Math.sin(spin * 4) * 2, 0, 7); ctx.stroke();
      }
    }

    carrier(sx, sy, state);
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
        h('div.dep-name', tr(`res.${res}`), hidden ? h('span.tag', tr('ui.sys.hidden')) : null,
          n ? h('span.rate', `+${tr('ui.perDay', { n: fmt1(n * DRONE_RATE * miningMul(d, res) * d.eff) })}`) : null),
        app.live(bar(0, 1), (el) => { el.firstChild.style.width = `${(depositLeft(sys, ss, p, res) / total) * 100}%`; }),
        app.live(h('div.dep-left'), (el) => { el.textContent = tr('ui.ofTotal', { a: fmt(depositLeft(sys, ss, p, res)), b: fmt(total) }); })),
      locked ? h('span.tag.warn', { title: tr('err.needTech', { name: tr('tech.exotrap') }) }, icon('lock', 14))
        : h('div.stepper',
          h('button.btn.sq', { type: 'button', title: tr('ui.sys.droneMinus'), disabled: n === 0, onclick: () => app.act(assignDrone, p, res, -1) }, icon('minus', 16)),
          h('b', String(n)),
          h('button.btn.sq', { type: 'button', title: tr('ui.sys.dronePlus'), onclick: () => app.act(assignDrone, p, res, 1) }, icon('plus', 16))));
  }

  function render() {
    const { state, g } = app;
    if (!state) return;
    if (state.ship.travel) {
      side.replaceChildren(h('h2', tr('ui.nav.system')), h('div.card', h('p.sub', tr('ui.sys.transitTo')), h('h3', starName(g, state.ship.travel.to)),
        h('p.note', tr('ui.sys.transitNote'))));
      return;
    }
    const id = state.ship.star;
    const sys = genSystem(g, id);
    const ss = state.systems[id];
    const d = derive(state);
    const ci = sys.civ;
    const kids = [
      h('h2', tr('ui.nav.system')),
      h('div.card',
        h('div.card-head', h('i.stardot', { style: { background: sys.cls.color, 'box-shadow': `0 0 12px ${sys.cls.color}` } }),
          h('div', h('h3', sys.name), h('p.sub', `${tr(`star.${sys.cls.k}`)} · ${tr('ui.bodies', { n: sys.planets.length })}`))),
        ci >= 0 && state.civs[ci].met ? h('p.note', { style: { color: CIVS[ci].color } }, tr(sys.home >= 0 ? 'ui.sys.territoryHome' : 'ui.sys.territory', { civ: tr(`civ.${CIVS[ci].id}`) })) : null,
        state.survey ? [h('p.note', tr('ui.sys.surveying')), app.live(bar(0, 1, 'cyan'), (el) => { el.firstChild.style.width = `${state.survey ? (1 - state.survey.left / state.survey.total) * 100 : 100}%`; })] : null,
        !state.survey && ss.s === 1 && d.flags.deepScan ? button(tr('ui.sys.deepScan'), () => app.act(rescan), { icon: 'sensors' }) : null),
    ];

    if (ss.s > 0) {
      const open = sys.anomalies.map((an, a) => ({ an, a })).filter(({ a }) => !ss.a.includes(a) || true);
      if (open.length) {
        kids.push(h('h3.sec', tr('ui.sys.anomalies')));
        for (const { an, a } of open) {
          const done = ss.a.includes(a), running = state.invest && state.invest.a === a;
          kids.push(h('div.card.row', { class: done ? 'done' : 'hot' },
            icon(an.type, 26),
            h('div.grow', h('b', tr(`anom.${an.type}`)),
              h('p.sub', an.planet >= 0 && sys.planets[an.planet] ? tr('ui.sys.near', { name: sys.planets[an.planet].name }) : tr('ui.sys.deepSpace')),
              running ? h('p.note', icon('robot', 14), ' ', tr('ui.sys.robots')) : null,
              running ? app.live(bar(0, 1, 'amber'), (el) => { el.firstChild.style.width = `${state.invest ? (1 - state.invest.left / state.invest.total) * 100 : 100}%`; }) : null),
            done ? h('span.tag', tr('ui.sys.investigated')) : running ? h('span.tag.warn', tr('ui.running')) : button(tr('ui.sys.investigate'), () => app.act(investigate, a), { cls: 'primary', icon: 'robot' })));
        }
      }
      const free = dronesFree(state);
      kids.push(h('div.sec-row', h('h3.sec', tr('ui.sys.deposits')),
        h('span.tag', { class: free ? 'warn' : '' }, tr('ui.sys.dronesFree', { free, all: d.drones })),
        button(tr('ui.sys.auto'), () => app.act(autoAssign), { disabled: free <= 0 })));
      sys.planets.forEach((pl, p) => {
        const res = Object.keys(pl.dep).map((r) => [r, false]).concat(ss.s >= 2 ? Object.keys(pl.hidden).filter((r) => !pl.dep[r]).map((r) => [r, true]) : []);
        kids.push(h('div.card.planet', { class: p === sel ? 'sel' : '', 'data-planet': String(p), onclick: (e) => { if (!e.target.closest('button')) { sel = p; side.querySelectorAll('.planet').forEach((c) => c.classList.toggle('sel', c.dataset.planet === String(p))); } } },
          h('div.card-head', h('i.pdot', { style: { background: `linear-gradient(135deg, ${PLANET_TYPES[pl.type].colors[0]}, ${PLANET_TYPES[pl.type].colors[1]})` } }),
            h('div', h('b', pl.name), h('p.sub', tr(`planet.${pl.type}`)))),
          res.length ? res.map(([r, hid]) => depositRow(sys, ss, p, r, hid, d)) : h('p.note.dim', tr('ui.sys.noDeposits'))));
      });
      if (ss.s === 1 && !d.flags.deepScan) kids.push(h('p.note.dim', tr('ui.sys.deepScanHint')));
    } else kids.push(h('p.note.dim', tr('ui.sys.notSurveyed')));

    const top = side.scrollTop;
    side.replaceChildren(...kids.flat().filter(Boolean));
    side.scrollTop = top;
  }

  return { el, render, frame: draw, show: resize, reset: () => { sel = -1; } };
}
