// Kontakte: bekannte Völker, Verhältnis, Diplomatie und Handel.

import { h, button, costChips } from './dom.js';
import { CIVS, relTier, GIFT_SIZE, GUEST_MIN_REL } from '../data/civs.js';
import { RES } from '../data/resources.js';
import { starName } from '../sim/galaxy.js';
import { tradeInfo, trade, hail, giftInfo, gift, guestInfo, takeAboard } from '../sim/actions.js';
import { canPay } from '../sim/sim.js';
import { emblemSVG } from './portrait.js';
import { artURL } from './art.js';

export function createContactsView(app) {
  const el = h('section.view.scroll');

  function civCard(def, ci) {
    const { state, g } = app;
    const c = state.civs[ci];
    const home = g.civs[ci].home;
    if (!c.met) {
      return h('article.civ.unknown', h('div.portrait.emblem', { svg: emblemSVG('?', '#52627a') }),
        h('div.civ-body', h('p.sub', 'Unbekannte Zivilisation'), h('h3', c.known ? `Signalquelle: ${starName(g, home)}` : '???'),
          h('p.note.dim', c.known ? 'Die Lage ihrer Heimatwelt ist bekannt. Flieg hin, um Kontakt aufzunehmen.' : 'Noch keine Spur.'),
          c.known ? button('Auf der Karte zeigen', () => app.showStar(home)) : null));
    }
    const tier = relTier(c.rel);
    const tr = tradeInfo(state, g, ci), gi = giftInfo(state, g, ci), gu = guestInfo(state, g, ci);
    const aboard = state.guests.includes(ci);
    const art = artURL(`civ.${def.id}`);
    return h('article.civ', { style: { '--c': def.color } },
      art ? h('div.portrait', h('img', { src: art, alt: def.name })) : h('div.portrait.emblem', { svg: emblemSVG(def.id, def.color) }),
      h('div.civ-body',
        h('p.sub', def.kind), h('h3', def.name), h('p.note', def.desc),
        h('div.rel', h('div.rel-track', h('i', { style: { left: `${(c.rel + 100) / 2}%`, background: tier.color } })),
          h('span.tag', { style: { color: tier.color, 'border-color': tier.color } }, `${tier.name} (${c.rel > 0 ? '+' : ''}${Math.round(c.rel)})`)),
        h('div.btn-row',
          button('Botschaft senden', () => app.act(hail, ci), { title: 'Kostet nichts, verbessert das Verhältnis leicht. Alle 30 Tage.' }),
          button('Heimatwelt zeigen', () => app.showStar(home))),

        h('h4', 'Geschenk übergeben'),
        gi.ok ? h('div.btn-row', ['metal', 'parts', 'fuel', 'supplies', 'crystal'].map((r) =>
          button(`${GIFT_SIZE} ${RES[r].name}`, () => app.act(gift, ci, r), { disabled: (state.res[r] || 0) < GIFT_SIZE })))
          : h('p.note.dim', gi.reason),

        def.guest ? [h('h4', 'Kontingent an Bord nehmen'),
          h('p.note', `${def.guest.name}: ${def.guest.size} Köpfe. ${def.guest.text}.`),
          aboard ? h('span.tag', 'An Bord') : gu.ok ? button('An Bord nehmen', () => app.act(takeAboard, ci), { cls: 'primary' })
            : h('p.note.dim', c.rel < GUEST_MIN_REL ? `Erst bei freundlichem Verhältnis (ab +${GUEST_MIN_REL}).` : gu.reason)] : null,

        def.trade.length ? [h('h4', 'Handel'),
          tr.ok ? h('div.trades', def.trade.map((offer, oi) => h('div.trade',
            costChips(offer.give, state), h('span.arrow', '→'), costChips(offer.get),
            button('Tauschen', () => app.act(trade, ci, oi), { disabled: !canPay(state, offer.give) }))))
            : h('p.note.dim', tr.reason)] : h('p.note.dim', 'Dieses Volk treibt keinen Handel.')));
  }

  function render() {
    const { state } = app;
    if (!state) return;
    const met = state.civs.filter((c) => c.met).length;
    const top = el.scrollTop;
    el.replaceChildren(
      h('div.page-head', h('div', h('h2', 'Kontakte'),
        h('p.note', `${met} von ${CIVS.length} Zivilisationen bekannt. Geschenke und Handel verbessern das Verhältnis. Freundliche Völker schicken Kontingente an Bord, Verbündete versorgen das Schiff in ihrem Gebiet, Feindselige stellen Patrouillen.`))),
      h('div.civs', CIVS.map(civCard).sort((a, b) => a.classList.contains('unknown') - b.classList.contains('unknown'))));
    el.scrollTop = top;
  }

  return { el, render, show: () => {}, reset: () => {} };
}
