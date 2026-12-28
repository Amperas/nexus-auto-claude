// Kontakte: bekannte Völker, Verhältnis, Diplomatie und Handel.

import { h, fill, button, costChips } from './dom.js';
import { t, tx } from '../i18n/index.js';
import { CIVS, relTier, GIFT_SIZE, GUEST_MIN_REL } from '../data/civs.js';
import { starName } from '../sim/galaxy.js';
import { tradeInfo, trade, tradeYield, hail, giftInfo, gift, guestInfo, takeAboard } from '../sim/actions.js';
import { canPay } from '../sim/sim.js';
import { emblemSVG } from './portrait.js';
import { artURL } from './art.js';
import { modLines } from './effects.js';

export function createContactsView(app) {
  const el = h('section.view.scroll');

  function civCard(def, ci) {
    const { state, g } = app;
    const c = state.civs[ci];
    const home = g.civs[ci].home;
    if (!c.met) {
      return h('article.civ.unknown', h('div.portrait.emblem', { svg: emblemSVG('?', '#52627a') }),
        h('div.civ-body', h('p.sub', t('ui.civ.unknown')), h('h3', c.known ? t('ui.civ.source', { name: starName(g, home) }) : '???'),
          h('p.note.dim', t(c.known ? 'ui.civ.knownHint' : 'ui.civ.noTrace')),
          c.known ? button(t('ui.civ.showOnMap'), () => app.showStar(home)) : null));
    }
    const tier = relTier(c.rel);
    const tr = tradeInfo(state, g, ci), gi = giftInfo(state, g, ci), gu = guestInfo(state, g, ci);
    const aboard = state.guests.includes(ci);
    const art = artURL(`civ.${def.id}`);
    const name = t(`civ.${def.id}`);
    return h('article.civ', { style: { '--c': def.color } },
      art ? h('div.portrait', h('img', { src: art, alt: name })) : h('div.portrait.emblem', { svg: emblemSVG(def.id, def.color) }),
      h('div.civ-body',
        h('p.sub', t(`civ.${def.id}.kind`)), h('h3', name), h('p.note', t(`civ.${def.id}.desc`)),
        h('div.rel', h('div.rel-track', h('i', { style: { left: `${(c.rel + 100) / 2}%`, background: tier.color } })),
          h('span.tag', { style: { color: tier.color, 'border-color': tier.color } }, `${t(`rel.${tier.id}`)} (${c.rel > 0 ? '+' : ''}${Math.round(c.rel)})`)),
        h('div.btn-row',
          button(t('ui.civ.hail'), () => app.act(hail, ci), { title: t('ui.civ.hailHint') }),
          button(t('ui.civ.showHome'), () => app.showStar(home))),

        h('h4', t('ui.civ.gift')),
        gi.ok ? h('div.btn-row', ['metal', 'parts', 'fuel', 'supplies', 'crystal'].map((r) =>
          button(`${GIFT_SIZE} ${t(`res.${r}`)}`, () => app.act(gift, ci, r), { disabled: (state.res[r] || 0) < GIFT_SIZE })))
          : h('p.note.dim', tx(gi.reason)),

        def.guest ? [h('h4', t('ui.civ.guest')),
          h('p.note', t('ui.civ.guestLine', { name: t(`civ.${def.id}.guest`), n: def.guest.size, fx: modLines(def.guest.mods).join(', ') })),
          aboard ? h('span.tag', t('ui.civ.aboard')) : gu.ok ? button(t('ui.civ.takeAboard'), () => app.act(takeAboard, ci), { cls: 'primary' })
            : h('p.note.dim', c.rel < GUEST_MIN_REL ? t('err.guestRel', { n: GUEST_MIN_REL }) : tx(gu.reason))] : null,

        def.trade.length ? [h('h4', t('ui.civ.trade')),
          tr.ok ? h('div.trades', def.trade.map((offer, oi) => h('div.trade',
            costChips(offer.give, state), h('span.arrow', '→'), costChips(tradeYield(state, offer)),
            button(t('ui.civ.swap'), () => app.act(trade, ci, oi), { disabled: !canPay(state, offer.give) }))))
            : h('p.note.dim', tx(tr.reason))] : h('p.note.dim', t('ui.civ.noTrade'))));
  }

  function render() {
    const { state } = app;
    if (!state) return;
    const met = state.civs.filter((c) => c.met).length;
    const top = el.scrollTop;
    fill(el,
      h('div.page-head', h('div', h('h2', t('ui.nav.contacts')), h('p.note', t('ui.civ.intro', { n: met, all: CIVS.length })))),
      h('div.civs', CIVS.map(civCard).sort((a, b) => a.classList.contains('unknown') - b.classList.contains('unknown'))));
    el.scrollTop = top;
  }

  return { el, render, show: () => {}, reset: () => {} };
}
