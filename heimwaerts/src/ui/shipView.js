// Schiffsansicht: Decksplan mit Modulplätzen, Bauen, Ausbauen, Reparieren,
// Hüllenerweiterung.

import { h, icon, button, fmt, fmt1, bar, costChips, pct } from './dom.js';
import { MODULES, HULL_TIERS, CATEGORIES, costAt, repairCost } from '../data/modules.js';
import { TECH } from '../data/tech.js';
import { derive } from '../sim/derive.js';
import { build, upgrade, repair, dismantle, toggle, expandHull, hullInfo, moduleUnlocked, setMetalReserve } from '../sim/actions.js';
import { canPay } from '../sim/sim.js';

const FX_TEXT = {
  research: (v) => `Forschung +${v} / Tag`, supplies: (v) => `Versorgung +${v} / Tag`, drones: (v) => `${v} Bergbaudrohnen`,
  refine: (v) => `verarbeitet ${v} Rohstoff / Tag`, assemble: (v) => `${v} Bauteile / Tag`, build: (v) => `Bauvorhaben +${Math.round(v * 100)} %`,
  cap: (v) => `Lager +${fmt(v)}`, crewCap: (v) => `${v} Quartierplätze`, robots: (v) => `${v} Arbeitsroboter`,
  attack: (v) => `Angriff +${v}`, defense: (v) => `Verteidigung +${v}`, survey: (v) => `Erkundung +${Math.round(v * 100)} %`,
  morale: (v) => `Moral +${v}`, artifact: (v) => `Artefakte +${Math.round(v * 100)} %`, fuelBurn: (v) => `verbrennt ${fmt1(v)} Deuterium / Tag`,
  range: (v) => `Reichweite +${Math.round(v * 100)} % je weiterer Stufe`, jobs: (v) => `${v} zusätzliches Bauvorhaben gleichzeitig`, heal: () => '',
};

export function fxLines(def, lv = 1) {
  const lines = Object.entries(def.fx || {}).map(([k, v]) => (FX_TEXT[k] ? FX_TEXT[k](k === 'range' ? v : Math.round(v * lv * 100) / 100) : '')).filter(Boolean);
  lines.push(def.energy > 0 ? `Energie +${def.energy * lv}` : `Energie −${-def.energy * lv}`);
  if (def.crew) lines.push(`${def.crew * lv} Besatzung`);
  return lines;
}

export function createShipView(app) {
  const deck = h('div.deck-scroll');
  const side = h('aside.side');
  const stats = h('div.gauges');
  const jobsBox = h('div.jobs');
  const el = h('section.view.split', h('div.ship-main', stats, deck, jobsBox), side);
  let sel = 0;

  function gauge(label, value, cls = '', title = '') {
    return h('div.gauge', { class: cls, title }, h('span', label), h('b', value));
  }

  function tile(slot, i) {
    const { state } = app;
    const def = slot.m && MODULES[slot.m];
    const job = state.jobs.find((j) => j.slot === i);
    const cls = ['slot', i === sel ? 'sel' : '', def ? '' : 'empty', slot.st === 'damaged' ? 'damaged' : '', slot.st === 'building' ? 'building' : '',
      def && def.toggle && slot.on === false ? 'off' : '', def && def.fixed ? 'fixed' : ''].filter(Boolean).join(' ');
    return h('button', { type: 'button', class: cls, onclick: () => { sel = i; render(); }, 'aria-label': def ? def.name : 'Freier Modulplatz' },
      def ? [icon(slot.m, 28), h('span.slot-name', def.name),
        h('span.pips', Array.from({ length: def.max }, (_, k) => h('i', { class: k < slot.lv ? 'on' : '' }))),
        slot.st === 'damaged' ? h('span.badge.bad', 'Defekt') : null,
        slot.st === 'building' ? h('span.badge', 'Im Bau') : null,
        def.toggle && slot.on === false && slot.st === 'ok' ? h('span.badge', 'Aus') : null,
        job ? app.live(bar(0, 1, 'amber'), (b) => { const j = app.state.jobs.find((x) => x.slot === i); b.firstChild.style.width = `${j ? (1 - j.left / j.total) * 100 : 100}%`; }) : null]
        : [icon('plus', 22), h('span.slot-name', 'Frei')]);
  }

  function detail(i) {
    const { state } = app;
    const slot = state.ship.slots[i];
    if (!slot) return h('p.note.dim', 'Wähle einen Modulplatz.');
    const def = slot.m && MODULES[slot.m];
    const job = state.jobs.find((j) => j.slot === i);
    if (!def) {
      const out = [h('h2', `Platz ${i + 1}: frei`), h('p.note', 'Wähle ein Modul. Der Bau bindet den Platz sofort und kostet die Ressourcen im Voraus.')];
      for (const cat of CATEGORIES) {
        const keys = Object.keys(MODULES).filter((k) => MODULES[k].cat === cat && !MODULES[k].fixed);
        out.push(h('h3.sec', cat));
        for (const k of keys) {
          const m = MODULES[k], cost = costAt(m, 1), unlocked = moduleUnlocked(state, k);
          out.push(h('div.card.buildable', { class: unlocked ? '' : 'locked' },
            h('div.card-head', icon(k, 26), h('div', h('b', m.name), h('p.sub', fxLines(m).join(' · ')))),
            h('p.note', m.desc),
            unlocked ? h('div.sec-row', costChips(cost, state), button(`Bauen · ${m.days} Tage`, () => app.act(build, i, k), { cls: 'primary', disabled: !canPay(state, cost) }))
              : h('p.note.warn', icon('lock', 14), ` Benötigt „${TECH[m.tech].name}"`)));
        }
      }
      return out;
    }
    const out = [
      h('div.card-head.big', icon(slot.m, 40), h('div', h('h2', def.name), h('p.sub', `${def.cat} · Stufe ${slot.lv} von ${def.max}`))),
      h('p.note', def.desc),
      h('ul.fx', fxLines(def, Math.max(1, slot.lv)).map((t) => h('li', t))),
    ];
    if (job) out.push(h('div.card', h('p.sub', { build: 'Im Bau', upgrade: 'Ausbau läuft', repair: 'Reparatur läuft' }[job.type]),
      app.live(bar(0, 1, 'amber'), (b) => { const j = app.state.jobs.find((x) => x.slot === i); b.firstChild.style.width = `${j ? (1 - j.left / j.total) * 100 : 100}%`; }),
      app.live(h('p.note'), (p) => { const j = app.state.jobs.find((x) => x.slot === i); p.textContent = j ? `noch ${fmt1(j.left / derive(app.state).buildSpeed)} Tage${app.state.jobs.indexOf(j) >= derive(app.state).buildSlots ? ' (wartet auf freie Baukapazität)' : ''}` : ''; })));
    if (slot.st === 'damaged' && !job) {
      const cost = repairCost(def, slot.lv);
      out.push(h('div.card.hot', h('b', 'Beschädigt und außer Betrieb'), costChips(cost, state),
        button(`Reparieren · ${fmt1(def.days * 0.5)} Tage`, () => app.act(repair, i), { cls: 'primary', disabled: !canPay(state, cost) })));
    }
    if (slot.st === 'ok' && !job) {
      if (slot.lv < def.max) {
        const cost = costAt(def, slot.lv + 1);
        out.push(h('div.card', h('b', `Ausbau auf Stufe ${slot.lv + 1}`), h('p.sub', fxLines(def, slot.lv + 1).join(' · ')), costChips(cost, state),
          button(`Ausbauen · ${fmt1(def.days * (1 + 0.5 * slot.lv))} Tage`, () => app.act(upgrade, i), { cls: 'primary', disabled: !canPay(state, cost) })));
      } else out.push(h('p.note.dim', 'Maximale Stufe erreicht.'));
      if (def.toggle) out.push(button(slot.on === false ? 'Produktion einschalten' : 'Produktion abschalten', () => app.act(toggle, i)));
      if (slot.m === 'assembler') {
        out.push(h('div.card', h('b', 'Legierungsreserve'), h('p.note', 'Der Assembler verbraucht nur Legierungen oberhalb dieser Menge, damit Baumaterial übrig bleibt.'),
          h('div.stepper', h('button.btn.sq', { type: 'button', title: 'Reserve senken', onclick: () => app.act(setMetalReserve, state.policy.metalReserve - 20) }, icon('minus', 16)),
            h('b', fmt(state.policy.metalReserve)),
            h('button.btn.sq', { type: 'button', title: 'Reserve erhöhen', onclick: () => app.act(setMetalReserve, state.policy.metalReserve + 20) }, icon('plus', 16)))));
      }
    }
    if (!def.fixed && !job) out.push(button('Demontieren (50 % Rückgewinnung)', () => { if (app.act(dismantle, i)) render(); }, { cls: 'danger' }));
    return out;
  }

  function render() {
    const { state } = app;
    if (!state) return;
    const d = derive(state);
    const tier = HULL_TIERS[state.ship.tier];
    if (sel >= state.ship.slots.length) sel = 0;
    stats.replaceChildren(
      app.live(gauge('Hülle', ''), (g) => { g.lastChild.textContent = `${Math.round(app.state.ship.hull)} %`; g.classList.toggle('bad', app.state.ship.hull < 35); }),
      gauge('Energie', `${d.demand} / ${d.supply}`, d.demand > d.supply ? 'bad' : '', 'Verbrauch / Erzeugung. Bei Unterdeckung arbeiten alle Module langsamer.'),
      gauge('Besatzung', `${fmt(d.crewNeed)} / ${fmt(d.workforce)}`, d.crewNeed > d.workforce ? 'bad' : '', 'Bedarf der Module / verfügbare Arbeitskräfte (Menschen, Kontingente, Roboter)'),
      gauge('Quartiere', `${fmt(d.aboard)} / ${fmt(d.berths)}`, '', 'Belegt / vorhanden. Freie Plätze braucht es für Überlebende und fremde Kontingente.'),
      gauge('Effizienz', pct(d.eff), d.eff < 0.8 ? 'bad' : '', 'Ergibt sich aus Energie, Besatzung und Moral'),
      gauge('Angriff', fmt(d.attack)), gauge('Verteidigung', fmt(d.defense)),
      gauge('Lager', fmt(d.cap), '', 'Höchstmenge je Ressource'));

    const rows = state.ship.slots.length <= 14 ? 2 : state.ship.slots.length <= 20 ? 3 : state.ship.slots.length <= 38 ? 4 : 5;
    const left = deck.scrollLeft;
    deck.replaceChildren(h('div.hull', { class: `tier${state.ship.tier}` },
      h('div.hull-label', h('b', state.ship.name), h('span', `${tier.name} · ${tier.cls} · ${state.ship.slots.length} Modulplätze`)),
      h('div.hull-body', { style: { '--cols': String(Math.ceil(state.ship.slots.length / rows)) } }, h('div.engines', h('i'), h('i'), h('i')),
        h('div.slots', { style: { 'grid-template-rows': `repeat(${rows}, 1fr)` } }, state.ship.slots.map(tile)),
        h('div.bow'))));
    deck.scrollLeft = left;

    const jobName = (j) => (j.type === 'hull' ? 'Hüllenerweiterung' : `${{ build: 'Bau', upgrade: 'Ausbau', repair: 'Reparatur' }[j.type]}: ${MODULES[state.ship.slots[j.slot].m].name}`);
    jobsBox.replaceChildren(h('h3.sec', `Bauvorhaben (${Math.min(state.jobs.length, d.buildSlots)} von ${d.buildSlots} gleichzeitig)`),
      ...(state.jobs.length ? state.jobs.map((j, k) => h('div.job', { class: k >= d.buildSlots ? 'wait' : '' }, h('b', jobName(j)),
        app.live(bar(0, 1, 'amber'), (b) => { b.firstChild.style.width = `${(1 - j.left / j.total) * 100}%`; }),
        app.live(h('span'), (sp) => { sp.textContent = k >= d.buildSlots ? 'wartet' : `${fmt1(Math.max(0, j.left) / d.buildSpeed)} Tage`; })))
        : [h('p.note.dim', 'Keine laufenden Arbeiten. Wähle einen Modulplatz, um zu bauen, auszubauen oder zu reparieren. Mehr gleichzeitige Bauvorhaben erlaubt das Roboterlabor.')]));

    const info = hullInfo(state);
    const hullJob = state.jobs.find((j) => j.type === 'hull');
    const hullCard = info.next ? h('div.card',
      h('h3.sec', 'Hüllenerweiterung'), h('b', `${info.next.name} (${info.next.cls})`), h('p.sub', `${info.next.slots} Modulplätze · ${info.next.days} Tage Bauzeit`),
      hullJob ? app.live(bar(0, 1, 'amber'), (b) => { const j = app.state.jobs.find((x) => x.type === 'hull'); b.firstChild.style.width = `${j ? (1 - j.left / j.total) * 100 : 100}%`; })
        : [costChips(info.next.cost, state), button('Ausbau beginnen', () => app.act(expandHull), { cls: 'primary', disabled: !info.ok }), info.ok ? null : h('p.note.warn', info.reason)])
      : h('p.note.dim', 'Die Hülle hat ihre größte Ausbaustufe erreicht.');

    const top = side.scrollTop;
    side.replaceChildren(...[detail(sel)].flat(2).filter(Boolean), hullCard);
    side.scrollTop = top;
  }

  return { el, render, show: () => {}, reset: () => { sel = 0; } };
}
