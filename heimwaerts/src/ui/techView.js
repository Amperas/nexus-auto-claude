// Forschungsansicht: Technologiebaum, Zweige als Zeilen, Stufen als Spalten.

import { h, icon, bar, fmt, fmt1 } from './dom.js';
import { TECH, BRANCHES, techCost, TIER_COST } from '../data/tech.js';
import { MODULES, HULL_TIERS } from '../data/modules.js';
import { techStatus, setResearch } from '../sim/actions.js';
import { derive } from '../sim/derive.js';

function unlocks(id) {
  const out = Object.values(MODULES).filter((m) => m.tech === id).map((m) => `Modul: ${m.name}`);
  const hull = HULL_TIERS.find((t) => t.tech === id);
  if (hull) out.push(`Hülle: ${hull.name}`);
  return out;
}

export function createTechView(app) {
  const head = h('div.tech-head');
  const tree = h('div.tech-tree');
  const el = h('section.view.tech', head, h('div.tech-scroll', tree));

  function node(id) {
    const { state } = app;
    const t = TECH[id], st = techStatus(state, id), cost = techCost(id);
    const missing = t.req.filter((r) => !state.tech.done.includes(r)).map((r) => TECH[r].name);
    if (t.frags && state.quest.frags.length < t.frags) missing.push(`${t.frags} Leitfeuer-Fragmente (${state.quest.frags.length} vorhanden)`);
    return h('button.tech', { type: 'button', class: st, disabled: st === 'done' || st === 'locked', onclick: () => app.act(setResearch, id) },
      h('span.tech-name', st === 'done' ? icon('check', 14) : st === 'locked' ? icon('lock', 14) : null, t.name),
      h('span.tech-desc', t.desc),
      unlocks(id).map((u) => h('span.tag', u)),
      st === 'locked' ? h('span.tech-req', `Benötigt: ${missing.join(', ')}`) : null,
      st === 'done' ? null : h('span.tech-cost', `${fmt(cost)} Forschung`),
      st === 'active' || (state.tech.prog[id] && st !== 'done')
        ? app.live(bar(0, 1, 'cyan'), (b) => { b.firstChild.style.width = `${Math.min(100, ((app.state.tech.prog[id] || 0) / cost) * 100)}%`; }) : null);
  }

  function render() {
    const { state } = app;
    if (!state) return;
    const d = derive(state);
    const active = state.tech.active;
    head.replaceChildren(
      h('div', h('h2', 'Forschung'),
        h('p.note', active ? ['Aktuelles Projekt: ', h('b', TECH[active].name)] : h('span.warn', 'Kein Projekt aktiv. Wähle eine Technologie, sonst verfällt die Laborzeit.'))),
      h('div.gauges',
        h('div.gauge', h('span', 'Leistung'), h('b', `${fmt1(d.research)} / Tag`)),
        active ? app.live(h('div.gauge', h('span', 'Fertig in'), h('b', '')), (g) => {
          const s = app.state, id = s.tech.active;
          g.lastChild.textContent = id && d.research > 0 ? `${Math.ceil((techCost(id) - (s.tech.prog[id] || 0)) / d.research)} Tagen` : '–';
        }) : null,
        h('div.gauge', h('span', 'Erforscht'), h('b', `${state.tech.done.length} / ${Object.keys(TECH).length}`)),
        state.tech.bank > 0 ? h('div.gauge', { title: 'Wird dem nächsten Projekt gutgeschrieben' }, h('span', 'Gutschrift'), h('b', fmt(state.tech.bank))) : null));

    const tiers = TIER_COST.length - 1;
    const kids = [h('div.tech-corner'), ...Array.from({ length: tiers }, (_, i) => h('div.tech-tier', `Stufe ${i + 1}`, h('span', `${fmt(TIER_COST[i + 1])}`)))];
    for (const br of BRANCHES) {
      kids.push(h('div.tech-branch', { style: { '--c': br.color } }, br.name));
      for (let tier = 1; tier <= tiers; tier++) {
        kids.push(h('div.tech-cell', { style: { '--c': br.color } },
          Object.keys(TECH).filter((id) => TECH[id].branch === br.id && TECH[id].tier === tier).map(node)));
      }
    }
    const scroll = tree.parentElement, left = scroll.scrollLeft, top = scroll.scrollTop;
    tree.style.setProperty('--tiers', tiers);
    tree.replaceChildren(...kids);
    scroll.scrollLeft = left; scroll.scrollTop = top;
  }

  return { el, render, show: () => {}, reset: () => {} };
}
