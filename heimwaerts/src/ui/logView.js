// Logbuch: Missionsziele und Chronik. Einträge werden erst hier übersetzt,
// erscheinen also immer in der gewählten Sprache.

import { h, fill, icon, dateText } from './dom.js';
import { t, tx, has } from '../i18n/index.js';
import { OBJECTIVES, currentObjective } from '../sim/quest.js';

export function createLogView(app) {
  const el = h('section.view.scroll');

  function render() {
    const { state } = app;
    if (!state) return;
    const cur = currentObjective(state);
    const top = el.scrollTop;
    fill(el,
      h('div.page-head', h('div', h('h2', t('ui.nav.log')), h('p.note', t('ui.log.frags', { n: state.quest.frags.length })))),
      h('div.log-cols',
        h('div', h('h3.sec', t('ui.log.objectives')),
          h('ol.objectives', OBJECTIVES.map((o) => {
            const done = state.quest.done[o.id];
            return h('li', { class: done ? 'done' : o === cur ? 'current' : '' },
              h('span.obj-mark', done ? icon('check', 16) : null),
              h('div', h('b', t(`obj.${o.id}`)), !done && o === cur && has(`obj.${o.id}.hint`) ? h('p.note', t(`obj.${o.id}.hint`)) : null, done ? h('p.sub', t('ui.day', { n: done })) : null));
          }))),
        h('div', h('h3.sec', t('ui.log.chronicle')),
          state.log.length ? h('ul.log', state.log.map((e) => h('li', { class: `k-${e.k}` },
            h('time', `${t('ui.day', { n: e.d + 1 })} · ${dateText(e.d)}`), h('p', tx(e)))))
            : h('p.note.dim', t('ui.log.empty')))));
    el.scrollTop = top;
  }

  return { el, render, show: () => {}, reset: () => {} };
}
