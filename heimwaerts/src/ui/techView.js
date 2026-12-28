// Forschungsansicht. Über 300 Technologien passen in kein Raster mehr:
// Oben wählt man einen Zweig (oder „Verfügbar"), darunter stehen die Linien
// des Zweigs mit ihren Entwicklungsstufen.

import { h, fill, icon, bar, fmt, fmt1 } from './dom.js';
import { t } from '../i18n/index.js';
import { ROMAN } from '../core/i18n.js';
import { TECH, TECH_LINES, BRANCHES, techCost } from '../data/tech.js';
import { techStatus, setResearch } from '../sim/actions.js';
import { derive } from '../sim/derive.js';
import { techTitle, techLines } from './effects.js';

export function createTechView(app) {
  const head = h('div.tech-head');
  const tabs = h('div.tabs', { role: 'tablist' });
  const body = h('div.tech-body');
  const el = h('section.view.techview', head, tabs, h('div.tech-scroll', body));
  let branch = 'open';

  function missing(id) {
    const { state } = app, x = TECH[id];
    const out = x.req.filter((r) => !state.tech.done.includes(r)).map(techTitle);
    if (x.frags && state.quest.frags.length < x.frags) out.push(t('ui.tech.needFrags', { n: x.frags, have: state.quest.frags.length }));
    if (x.need === 'ashen' && !(state.quest.ashen >= 1)) out.push(t('ui.tech.needAshen'));
    return out;
  }

  function node(id, withName) {
    const { state } = app;
    const x = TECH[id], st = techStatus(state, id), cost = techCost(id);
    const br = BRANCHES.find((b) => b.id === x.branch);
    return h('button.tech', { type: 'button', class: st, style: { '--c': br.color }, 'data-tech': id, disabled: st === 'done' || st === 'locked', onclick: () => app.act(setResearch, id) },
      h('span.tech-stage', st === 'done' ? icon('check', 14) : st === 'locked' ? icon('lock', 14) : null, withName ? techTitle(id) : x.stages > 1 ? ROMAN[x.stage - 1] : t('ui.tech.single')),
      h('span.tech-desc', techLines(id).join(' · ')),
      st === 'locked' ? h('span.tech-req', t('ui.tech.needs', { list: missing(id).join(', ') })) : null,
      st === 'done' ? null : h('span.tech-cost', t('ui.tech.cost', { n: fmt(cost), tier: x.tier })),
      st === 'active' || (state.tech.prog[id] && st !== 'done')
        ? app.live(bar(0, 1, 'cyan'), (b) => { b.firstChild.style.width = `${Math.min(100, ((app.state.tech.prog[id] || 0) / cost) * 100)}%`; }) : null);
  }

  function lineCard(line) {
    const { state } = app;
    const done = line.nodes.filter((id) => state.tech.done.includes(id)).length;
    const br = BRANCHES.find((b) => b.id === line.branch);
    return h('div.card.tech-line', { style: { '--c': br.color } },
      h('div.sec-row', h('b', t(`tech.${line.id}`)), h('span.pips', line.nodes.map((id) => h('i', { class: state.tech.done.includes(id) ? 'on' : '' }))),
        h('span.sub', `${done} / ${line.stages}`)),
      line.nodes.map((id) => node(id, false)));
  }

  function render() {
    const { state } = app;
    if (!state) return;
    const d = derive(state);
    const active = state.tech.active;
    const all = Object.keys(TECH);
    fill(head,
      h('div', h('h2', t('ui.nav.tech')),
        h('p.note', active ? [t('ui.tech.current'), ' ', h('b', techTitle(active))] : h('span.warn', t('ui.tech.none')))),
      h('div.gauges',
        h('div.gauge', h('span', t('ui.tech.output')), h('b', t('ui.perDay', { n: fmt1(d.research) }))),
        active ? app.live(h('div.gauge', h('span', t('ui.tech.doneIn')), h('b', '')), (g) => {
          const s = app.state, id = s.tech.active;
          g.lastChild.textContent = id && d.research > 0 ? t('ui.days', { n: Math.ceil((techCost(id) - (s.tech.prog[id] || 0)) / d.research) }) : '–';
        }) : null,
        h('div.gauge', h('span', t('ui.tech.researched')), h('b', `${state.tech.done.length} / ${all.length}`)),
        state.tech.bank > 0 ? h('div.gauge', { title: t('ui.tech.bankHint') }, h('span', t('ui.tech.bank')), h('b', fmt(state.tech.bank))) : null));

    const open = all.filter((id) => ['open', 'active'].includes(techStatus(state, id))).sort((a, b) => techCost(a) - techCost(b) || a.localeCompare(b));
    const tab = (id, label, count, color) => h('button.tab', { type: 'button', role: 'tab', class: branch === id ? 'on' : '', 'aria-selected': String(branch === id), 'data-branch': id,
      style: color ? { '--c': color } : null, onclick: () => { branch = id; body.parentElement.scrollTop = 0; render(); } }, h('span', label), h('small', count));
    tabs.replaceChildren(tab('open', t('ui.tech.available'), String(open.length)),
      ...BRANCHES.map((b) => {
        const ids = all.filter((id) => TECH[id].branch === b.id);
        return tab(b.id, t(`branch.${b.id}`), `${ids.filter((id) => state.tech.done.includes(id)).length}/${ids.length}`, b.color);
      }));

    const scroll = body.parentElement, top = scroll.scrollTop;
    if (branch === 'open') {
      body.replaceChildren(h('p.note', t('ui.tech.availableHint')),
        open.length ? h('div.tech-list', open.map((id) => node(id, true))) : h('p.note.dim', t('ui.tech.nothingOpen')));
    } else {
      body.replaceChildren(h('div.tech-lines', Object.values(TECH_LINES).filter((l) => l.branch === branch).map(lineCard)));
    }
    scroll.scrollTop = top;
  }

  return { el, render, show: () => {}, reset: () => { branch = 'open'; } };
}
