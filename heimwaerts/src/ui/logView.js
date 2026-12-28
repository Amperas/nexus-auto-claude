// Logbuch: Missionsziele und Chronik.

import { h, icon, dateText } from './dom.js';
import { OBJECTIVES, currentObjective } from '../sim/quest.js';

export function createLogView(app) {
  const el = h('section.view.scroll');

  function render() {
    const { state } = app;
    if (!state) return;
    const cur = currentObjective(state);
    const top = el.scrollTop;
    el.replaceChildren(
      h('div.page-head', h('div', h('h2', 'Logbuch'), h('p.note', `Leitfeuer-Fragmente an Bord: ${state.quest.frags.length} von 5.`))),
      h('div.log-cols',
        h('div', h('h3.sec', 'Missionsziele'),
          h('ol.objectives', OBJECTIVES.map((o) => {
            const done = state.quest.done[o.id];
            return h('li', { class: done ? 'done' : o === cur ? 'current' : '' },
              h('span.obj-mark', done ? icon('check', 16) : null),
              h('div', h('b', o.text), !done && o === cur && o.hint ? h('p.note', o.hint) : null, done ? h('p.sub', `Tag ${done}`) : null));
          }))),
        h('div', h('h3.sec', 'Chronik'),
          state.log.length ? h('ul.log', state.log.map((e) => h('li', { class: `k-${e.k}` },
            h('time', `Tag ${e.d + 1} · ${dateText(e.d)}`), h('p', e.t))))
            : h('p.note.dim', 'Noch keine Einträge.'))));
    el.scrollTop = top;
  }

  return { el, render, show: () => {}, reset: () => {} };
}
