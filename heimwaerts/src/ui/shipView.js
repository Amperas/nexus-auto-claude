// Schiffsansicht: Decksplan mit Modulplätzen (Sektionen, Ausbaustufen),
// Bauen, Ausbauen, Reparieren, Hüllenerweiterung, Dock und Werft.

import { h, icon, button, fmt, fmt1, bar, costChips, pct } from './dom.js';
import { t, tx } from '../i18n/index.js';
import { ROMAN } from '../core/i18n.js';
import { MODULES, HULL_TIERS, CATEGORIES, BAYS, BAY_ORDER, BAY_BONUS, GRADES, costAt, repairCost, slotMaxLv, fitsBay } from '../data/modules.js';
import { SHIPS } from '../data/ships.js';
import { derive } from '../sim/derive.js';
import { build, upgrade, upgradeInfo, repair, dismantle, toggle, expandHull, hullInfo, moduleUnlocked, setMetalReserve,
  bayInfo, convertBay, gradeInfo, upgradeSlot, shipInfo, buildShip, releaseShip } from '../sim/actions.js';
import { canPay } from '../sim/sim.js';
import { fxLines, techTitle, modLines } from './effects.js';

export { fxLines };

export function createShipView(app) {
  const deck = h('div.deck-scroll');
  const side = h('aside.side');
  const stats = h('div.gauges');
  const jobsBox = h('div.jobs');
  const dockBox = h('div.dock');
  const el = h('section.view.split', h('div.ship-main', stats, deck, jobsBox, dockBox), side);
  let sel = 0;

  function gauge(label, value, cls = '', title = '') {
    return h('div.gauge', { class: cls, title }, h('span', label), h('b', value));
  }

  const jobBar = (i) => app.live(bar(0, 1, 'amber'), (b) => { const j = app.state.jobs.find((x) => x.slot === i); b.firstChild.style.width = `${j ? (1 - j.left / j.total) * 100 : 100}%`; });

  function tile(slot, i) {
    const { state } = app;
    const def = slot.m && MODULES[slot.m];
    const job = state.jobs.find((j) => j.slot === i);
    const cls = ['slot', i === sel ? 'sel' : '', def ? '' : 'empty', slot.st === 'damaged' ? 'damaged' : '', slot.st === 'building' ? 'building' : '',
      def && def.toggle && slot.on === false ? 'off' : '', def && def.fixed ? 'fixed' : '',
      def && def.bay === slot.ty && slot.ty !== 'core' ? 'bonus' : ''].filter(Boolean).join(' ');
    const cap = def ? slotMaxLv(slot, def) : 0;
    return h('button', { type: 'button', class: cls, style: { '--bay': BAYS[slot.ty].color }, 'data-slot': String(i), 'data-bay': slot.ty,
      onclick: () => { sel = i; render(); }, 'aria-label': `${t('ui.ship.slotN', { n: i + 1 })}: ${def ? t(`mod.${slot.m}`) : t('ui.ship.free')}, ${t(`bay.${slot.ty}`)}` },
      h('span.slot-bay', { title: t(`bay.${slot.ty}`) }, ROMAN[(slot.gr || 1) - 1]),
      def ? [icon(slot.m, 26), h('span.slot-name', t(`mod.${slot.m}`)),
        h('span.pips', Array.from({ length: def.max }, (_, k) => h('i', { class: k < slot.lv ? 'on' : k >= cap ? 'cap' : '' }))),
        slot.st === 'damaged' ? h('span.badge.bad', t('ui.ship.damaged')) : null,
        slot.st === 'building' ? h('span.badge', t('ui.ship.building')) : null,
        def.toggle && slot.on === false && slot.st === 'ok' ? h('span.badge', t('ui.ship.off')) : null,
        job ? jobBar(i) : null]
        : [icon('plus', 20), h('span.slot-name', t('ui.ship.free')), job ? jobBar(i) : null]);
  }

  /** Karte „Sektion und Ausbaustufe" eines Platzes. */
  function slotCard(i) {
    const { state, g } = app;
    const slot = state.ship.slots[i];
    if (slot.ty === 'core') return h('p.note.dim', t('bay.core.desc'));
    const job = state.jobs.find((j) => j.slot === i && (j.type === 'bay' || j.type === 'grade'));
    const gi = gradeInfo(state, g, i);
    const next = GRADES[(slot.gr || 1) + 1];
    return h('div.card.slotcard', { style: { '--bay': BAYS[slot.ty].color } },
      h('div.sec-row', h('b', t(`bay.${slot.ty}`)), h('span.tag', t('ui.ship.grade', { gr: ROMAN[(slot.gr || 1) - 1], lv: GRADES[slot.gr || 1].maxLv }))),
      h('p.note.dim', t(`bay.${slot.ty}.desc`), slot.ty !== 'gen' ? ` ${t('ui.ship.bayBonus', { v: pct(BAY_BONUS + derive(state).m.bayBonus) })}` : ''),
      job ? [h('p.sub', t(job.type === 'bay' ? 'ui.ship.converting' : 'ui.ship.reinforcing')), jobBar(i)] : [
        h('h4', t('ui.ship.convert')),
        h('div.bays', BAY_ORDER.filter((ty) => ty !== slot.ty).map((ty) => {
          const info = bayInfo(state, g, i, ty);
          return h('button.btn.bay', { type: 'button', style: { '--bay': BAYS[ty].color }, disabled: !info.ok, 'data-bay': ty, title: info.ok ? t(`bay.${ty}.desc`) : tx(info.reason), onclick: () => app.act(convertBay, i, ty) },
            h('span', t(`bay.${ty}`)), h('small', info.ok ? t('ui.days', { n: info.days }) : icon('lock', 12)));
        })),
        next ? [h('h4', t('ui.ship.reinforce')),
          h('p.note', t('ui.ship.reinforceHint', { gr: ROMAN[slot.gr || 1], lv: next.maxLv })),
          h('div.sec-row', costChips(next.cost, state), button(t('ui.ship.reinforceBtn', { n: next.days }), () => app.act(upgradeSlot, i), { disabled: !gi.ok })),
          gi.ok ? null : h('p.note.dim', tx(gi.reason))] : h('p.note.dim', t('err.maxGrade')),
      ]);
  }

  function detail(i) {
    const { state, g } = app;
    const slot = state.ship.slots[i];
    if (!slot) return [h('p.note.dim', t('ui.ship.pick'))];
    const def = slot.m && MODULES[slot.m];
    const job = state.jobs.find((j) => j.slot === i);
    const d = derive(state);
    if (!def) {
      const out = [h('h2', t('ui.ship.slotFree', { n: i + 1 })), slotCard(i)];
      if (job) return out;
      out.push(h('p.note', t('ui.ship.buildHint')));
      for (const cat of CATEGORIES) {
        const keys = Object.keys(MODULES).filter((k) => MODULES[k].cat === cat && !MODULES[k].fixed);
        if (!keys.length) continue;
        out.push(h('h3.sec', t(`cat.${cat}`)));
        for (const k of keys.sort((a, b) => (fitsBay(MODULES[b], slot) && moduleUnlocked(state, b)) - (fitsBay(MODULES[a], slot) && moduleUnlocked(state, a)))) {
          const m = MODULES[k], cost = costAt(m, 1, d.costMul), unlocked = moduleUnlocked(state, k), fits = fitsBay(m, slot);
          const count = state.ship.slots.filter((s) => s.m === k).length;
          out.push(h('div.card.buildable', { class: unlocked && fits ? '' : 'locked', 'data-mod': k },
            h('div.card-head', icon(k, 26), h('div', h('b', t(`mod.${k}`), count ? h('span.tag', `×${count}`) : null), h('p.sub', fxLines(m).join(' · ')))),
            h('p.note', t(`mod.${k}.desc`)),
            m.bay !== 'gen' && m.bay !== 'core' ? h('p.note.dim', t(m.need ? 'ui.ship.needsBay' : m.bay === slot.ty ? 'ui.ship.bonusHere' : 'ui.ship.bonusIn', { bay: t(`bay.${m.bay}`), v: pct(BAY_BONUS + d.m.bayBonus) })) : null,
            !unlocked ? h('p.note.warn', icon('lock', 14), ' ', t('err.needTech', { name: techTitle(m.tech) }))
              : !fits ? h('p.note.warn', icon('lock', 14), ' ', t('ui.ship.wrongBay', { bay: t(`bay.${m.bay}`) }))
                : h('div.sec-row', costChips(cost, state), button(t('ui.ship.buildBtn', { n: m.days }), () => app.act(build, i, k), { cls: 'primary', disabled: !canPay(state, cost) }))));
        }
      }
      return out;
    }
    const cap = slotMaxLv(slot, def);
    const out = [
      h('div.card-head.big', icon(slot.m, 40), h('div', h('h2', t(`mod.${slot.m}`)), h('p.sub', `${t(`cat.${def.cat}`)} · ${t('ui.ship.level', { lv: slot.lv, max: def.max })}`))),
      h('p.note', t(`mod.${slot.m}.desc`)),
      h('ul.fx', fxLines(def, Math.max(1, slot.lv)).map((line) => h('li', line))),
      def.bay === slot.ty && slot.ty !== 'core' ? h('p.note', { style: { color: BAYS[slot.ty].color } }, t('ui.ship.bonusActive', { bay: t(`bay.${slot.ty}`), v: pct(BAY_BONUS + d.m.bayBonus) })) : null,
    ];
    if (job && job.type !== 'bay' && job.type !== 'grade') out.push(h('div.card', h('p.sub', t(`ui.ship.job.${job.type}`)), jobBar(i),
      app.live(h('p.note'), (p) => { const j = app.state.jobs.find((x) => x.slot === i); const dd = derive(app.state); p.textContent = j ? t(app.state.jobs.indexOf(j) >= dd.buildSlots ? 'ui.ship.jobWaiting' : 'ui.ship.jobLeft', { n: fmt1(j.left / dd.buildSpeed) }) : ''; })));
    if (slot.st === 'damaged' && !job) {
      const cost = repairCost(def, slot.lv);
      out.push(h('div.card.hot', h('b', t('ui.ship.damagedLong')), costChips(cost, state),
        button(t('ui.ship.repairBtn', { n: fmt1(def.days * 0.5) }), () => app.act(repair, i), { cls: 'primary', disabled: !canPay(state, cost) })));
    }
    if (slot.st === 'ok' && !job) {
      const info = upgradeInfo(state, g, i);
      if (slot.lv >= def.max) out.push(h('p.note.dim', t('err.maxLevel')));
      else {
        out.push(h('div.card', h('b', t('ui.ship.upgradeTo', { lv: slot.lv + 1 })), h('p.sub', fxLines(def, slot.lv + 1).join(' · ')), info.cost ? costChips(info.cost, state) : null,
          button(t('ui.ship.upgradeBtn', { n: fmt1(def.days * (1 + 0.5 * slot.lv)) }), () => app.act(upgrade, i), { cls: 'primary', disabled: !info.ok }),
          info.ok ? null : h('p.note.warn', slot.lv >= cap ? t('ui.ship.gradeLimit', { lv: cap }) : tx(info.reason))));
      }
      if (def.toggle) out.push(button(t(slot.on === false ? 'ui.ship.switchOn' : 'ui.ship.switchOff'), () => app.act(toggle, i)));
      if (slot.m === 'assembler') {
        out.push(h('div.card', h('b', t('ui.ship.reserve')), h('p.note', t('ui.ship.reserveHint')),
          h('div.stepper', h('button.btn.sq', { type: 'button', title: '−', onclick: () => app.act(setMetalReserve, state.policy.metalReserve - 20) }, icon('minus', 16)),
            h('b', fmt(state.policy.metalReserve)),
            h('button.btn.sq', { type: 'button', title: '+', onclick: () => app.act(setMetalReserve, state.policy.metalReserve + 20) }, icon('plus', 16)))));
      }
    }
    out.push(slotCard(i));
    if (!def.fixed && !job) out.push(button(t('ui.ship.dismantle'), () => app.confirm(t('ui.ship.dismantleAsk', { name: t(`mod.${slot.m}`) }), () => { app.act(dismantle, i); }), { cls: 'danger' }));
    return out;
  }

  function jobName(j) {
    const { state } = app;
    const slot = state.ship.slots[j.slot];
    if (j.type === 'hull') return t('ui.ship.hullJob');
    if (j.type === 'bay') return t('ui.ship.jobBay', { n: j.slot + 1, bay: t(`bay.${j.ty}`) });
    if (j.type === 'grade') return t('ui.ship.jobGrade', { n: j.slot + 1, gr: ROMAN[j.gr - 1] });
    return `${t(`ui.ship.job.${j.type}`)}: ${slot && slot.m ? t(`mod.${slot.m}`) : ''}`;
  }

  function renderDock(d) {
    const { state, g } = app;
    const kids = [h('div.sec-row', h('h3.sec', t('ui.dock.title')), h('span.tag', t('ui.dock.berths', { used: state.docked.length + (state.yard ? 1 : 0), all: d.docks })))];
    if (d.docks <= 0 && !state.docked.length) kids.push(h('p.note.dim', t('ui.dock.none')));
    for (const sh of state.docked) {
      const c = SHIPS[sh.cls];
      kids.push(h('div.shiprow', { style: { '--c': c.color }, 'data-ship': sh.id },
        icon(c.kind === 'mil' ? 'weapons' : c.kind === 'civ' ? 'contacts' : 'shuttles', 24),
        h('div.grow', h('b', sh.name), h('small', ` ${t(`shipcls.${sh.cls}`)}`),
          h('p.note.dim', [c.attack ? t('ui.dock.atk', { n: c.attack }) : '', c.defense ? t('ui.dock.def', { n: c.defense }) : '', ...modLines(c.mods), c.crew ? t('ui.crewNeed', { n: c.crew }) : ''].filter(Boolean).join(' · ')),
          app.live(bar(0, 1, sh.hp < 50 ? 'amber' : 'cyan'), (b) => { const x = app.state.docked.find((q) => q.id === sh.id); b.firstChild.style.width = `${x ? x.hp : 0}%`; })),
        button(t('ui.dock.release'), () => app.confirm(t(c.cost ? 'ui.dock.releaseAskOwn' : 'ui.dock.releaseAsk', { name: sh.name }), () => { app.act(releaseShip, sh.id); }))));
    }
    if (state.yard) {
      kids.push(h('div.job', h('b', t('ui.dock.building', { cls: t(`shipcls.${state.yard.cls}`) })),
        app.live(bar(0, 1, 'amber'), (b) => { const y = app.state.yard; b.firstChild.style.width = `${y ? (1 - y.left / y.total) * 100 : 100}%`; }),
        app.live(h('span'), (sp) => { const y = app.state.yard; sp.textContent = y ? t('ui.days', { n: fmt1(y.left / Math.max(0.1, derive(app.state).yardSpeed)) }) : ''; })));
    }
    if (d.yard > 0) {
      kids.push(h('h4', t('ui.dock.yard', { lv: d.yard })));
      kids.push(h('div.yard', Object.entries(SHIPS).filter(([, c]) => c.cost).map(([k, c]) => {
        const info = shipInfo(state, g, k);
        return h('div.card.shipcard', { class: info.ok ? '' : 'locked', style: { '--c': c.color }, 'data-shipcls': k },
          h('b', t(`shipcls.${k}`)), h('p.note', t(`shipcls.${k}.desc`)),
          h('p.note.dim', [c.attack ? t('ui.dock.atk', { n: c.attack }) : '', c.defense ? t('ui.dock.def', { n: c.defense }) : '', ...modLines(c.mods), t('ui.crewNeed', { n: c.crew })].filter(Boolean).join(' · ')),
          costChips(c.cost, state),
          button(t('ui.dock.buildBtn', { n: c.days }), () => app.act(buildShip, k), { cls: 'primary', disabled: !info.ok }),
          info.ok ? null : h('p.note.dim', tx(info.reason)));
      })));
    } else kids.push(h('p.note.dim', t('ui.dock.noYard')));
    dockBox.replaceChildren(...kids.flat().filter(Boolean));
  }

  function render() {
    const { state } = app;
    if (!state) return;
    const d = derive(state);
    const n = state.ship.slots.length;
    if (sel >= n) sel = 0;
    stats.replaceChildren(...[
      app.live(gauge(t('ui.ship.hull'), ''), (gg) => { gg.lastChild.textContent = pct(app.state.ship.hull / 100); gg.classList.toggle('bad', app.state.ship.hull < 35); }),
      gauge(t('ui.ship.energy'), `${d.demand} / ${d.supply}`, d.demand > d.supply ? 'bad' : '', t('ui.ship.energyHint')),
      gauge(t('ui.ship.crew'), `${fmt(d.crewNeed)} / ${fmt(d.workforce)}`, d.crewNeed > d.workforce ? 'bad' : '', t('ui.ship.crewHint')),
      gauge(t('ui.crew.berths'), `${fmt(d.aboard)} / ${fmt(d.berths)}`, '', t('ui.ship.berthsHint')),
      gauge(t('ui.ship.eff'), pct(d.eff), d.eff < 0.8 ? 'bad' : '', t('ui.ship.effHint')),
      gauge(t('ui.ship.attack'), fmt(d.attack), '', t('ui.ship.attackHint', { wing: d.wing, escort: d.escortAtk })),
      gauge(t('ui.ship.defense'), fmt(d.defense)),
      gauge(t('ui.ship.cap'), fmt(d.cap), '', t('ui.ship.capHint')),
      d.robots ? gauge(t('ui.ship.robots'), fmt(d.robots)) : null,
      gauge(t('ui.ship.slots'), `${state.ship.slots.filter((s) => s.m).length} / ${n}`)].filter(Boolean));

    const rows = n <= 14 ? 2 : n <= 20 ? 3 : n <= 38 ? 4 : n <= 64 ? 5 : 6;
    const left = deck.scrollLeft;
    deck.replaceChildren(h('div.hull', { class: `tier${state.ship.tier}` },
      h('div.hull-label', h('b', state.ship.name), h('span', `${t(`hull.${state.ship.tier}`)} · ${t('ui.ship.slotCount', { n })}`)),
      h('div.hull-body', { style: { '--cols': String(Math.ceil(n / rows)) } }, h('div.engines', h('i'), h('i'), h('i')),
        h('div.slots', { style: { 'grid-template-rows': `repeat(${rows}, 1fr)` } }, state.ship.slots.map(tile)),
        h('div.bow'))),
      h('div.legend.bays', ['core', ...BAY_ORDER].map((ty) => h('span', h('i.baydot', { style: { background: BAYS[ty].color } }), t(`bay.${ty}`)))));
    deck.scrollLeft = left;

    jobsBox.replaceChildren(h('h3.sec', t('ui.ship.jobs', { run: Math.min(state.jobs.length, d.buildSlots), all: d.buildSlots })),
      ...(state.jobs.length ? state.jobs.map((j, k) => h('div.job', { class: k >= d.buildSlots ? 'wait' : '' }, h('b', jobName(j)),
        app.live(bar(0, 1, 'amber'), (b) => { b.firstChild.style.width = `${(1 - j.left / j.total) * 100}%`; }),
        app.live(h('span'), (sp) => { sp.textContent = k >= d.buildSlots ? t('ui.ship.waiting') : t('ui.days', { n: fmt1(Math.max(0, j.left) / d.buildSpeed) }); })))
        : [h('p.note.dim', t('ui.ship.noJobs'))]));

    renderDock(d);

    const info = hullInfo(state);
    const hullJob = state.jobs.find((j) => j.type === 'hull');
    const hullCard = info.next ? h('div.card', { 'data-hull': String(info.tier) },
      h('h3.sec', t('ui.ship.hullJob')), h('b', t(`hull.${info.tier}`)), h('p.sub', t('ui.ship.hullNext', { slots: info.next.slots, days: info.next.days })),
      hullJob ? app.live(bar(0, 1, 'amber'), (b) => { const j = app.state.jobs.find((x) => x.type === 'hull'); b.firstChild.style.width = `${j ? (1 - j.left / j.total) * 100 : 100}%`; })
        : [costChips(info.next.cost, state), button(t('ui.ship.hullBtn'), () => app.act(expandHull), { cls: 'primary', disabled: !info.ok }), info.ok ? null : h('p.note.warn', tx(info.reason))])
      : h('p.note.dim', t('err.maxHull'));

    const top = side.scrollTop;
    side.replaceChildren(...detail(sel).flat(3).filter(Boolean), hullCard);
    side.scrollTop = top;
  }

  return { el, render, show: () => {}, reset: () => { sel = 0; } };
}
