// Besatzung: Stab (Posten), Reserve, Ausrüstung der Charaktere,
// Schiffsmagazin und Kontingente fremder Völker.

import { h, icon, button, fmt, costChips, fill } from './dom.js';
import { t, tx } from '../i18n/index.js';
import { POSTS, RANKS, BACKGROUNDS, TRAITS, PORTRAIT_RANGES, MAX_CHARS, MAX_SKILL } from '../data/crew.js';
import { ITEMS, INV_SLOTS, slotKind } from '../data/items.js';
import { CIVS } from '../data/civs.js';
import { derive } from '../sim/derive.js';
import { randomPortrait } from '../sim/state.js';
import { portraitSVG, emblemSVG, clampPortrait } from './portrait.js';
import { portraits, setPortrait, fileToPortrait } from './storage.js';
import { portraitPrompt, artURL } from './art.js';
import { dismissGuests, recruitInfo, recruit, RECRUIT_COST, assignPost, dismissChar, editChar, itemInfo, craft, equip } from '../sim/actions.js';
import { modLines, modText } from './effects.js';

const RESERVE = { id: null, color: '#8496ad' };
const postOf = (o) => POSTS.find((p) => p.id === o.post) || RESERVE;
const postName = (o) => t(o.post ? `post.${o.post}` : 'post.none');

/** Bonus, den ein Charakter auf seinem Posten bringt. */
export function postBonus(post, skill) {
  if (!post.id) return '';
  const lines = [modText(post.mod, post.per * skill)];
  if (post.also) lines.push(modText(post.also, post.per * skill));
  return lines.join(', ');
}

/** Porträt eines Charakters: hochgeladenes Bild, sonst gezeichnet. */
export function portraitEl(o, cls = '') {
  const img = o.img && portraits()[o.id];
  const fileArt = o.post ? artURL(`officer.${o.post}`) : null;
  if (img || fileArt) return h(`div.portrait${cls ? '.' + cls : ''}`, h('img', { src: img || fileArt, alt: o.name }));
  return h(`div.portrait${cls ? '.' + cls : ''}`, { svg: portraitSVG(o.portrait, postOf(o).color, o.rank) });
}

const skillPips = (o) => h('span.pips', { title: t('ui.crew.skill', { n: o.skill, max: MAX_SKILL }) },
  Array.from({ length: MAX_SKILL }, (_, k) => h('i', { class: k < o.skill ? 'on' : '' })));

export function officerCard(o, onOpen, label) {
  const post = postOf(o);
  return h('article.officer', { style: { '--c': post.color }, 'data-char': o.id },
    portraitEl(o),
    h('div.officer-body',
      h('p.sub', postName(o)), h('h3', o.name), h('p.rank', t(`rank.${o.rank}`)),
      skillPips(o),
      post.id ? h('p.note', postBonus(post, o.skill)) : null,
      h('p.note.dim', `${t(`bg.${o.bg}`)}: ${modLines(BACKGROUNDS.find((b) => b.id === o.bg)?.mods).join(', ')}`),
      h('div.cost', o.traits.map((id) => { const tr = TRAITS.find((x) => x.id === id); return tr ? h('span.chip', { title: modLines(tr.mods).join(', ') }, t(`trait.${id}`)) : null; })),
      onOpen ? button(label || t('ui.crew.open'), onOpen) : null));
}

/**
 * Charaktereditor. `done(data, imageDataUrl | null | undefined)` wird beim
 * Übernehmen aufgerufen; undefined heißt: Bild unverändert.
 */
export function officerEditor(app, original, done, cancel) {
  const o = JSON.parse(JSON.stringify(original));
  o.portrait = clampPortrait(o.portrait);
  let image = o.img ? portraits()[o.id] || null : null;
  let imageChanged = false;
  const preview = h('div.portrait.large');
  const drawPreview = () => {
    if (image) preview.replaceChildren(h('img', { src: image, alt: o.name }));
    else { preview.replaceChildren(); preview.innerHTML = portraitSVG(o.portrait, postOf(o).color, o.rank); }
  };
  const select = (id, label, options, value, onchange) => h('label.field', { for: id }, h('span', label),
    h('select', { id, onchange: (e) => { onchange(e.target.value); drawPreview(); } }, options.map(([v, text]) => h('option', { value: v, selected: String(v) === String(value) }, text))));

  const keys = Object.keys(PORTRAIT_RANGES);
  const steppers = h('div.steppers', keys.map((k) => {
    const out = h('b', String(o.portrait[k] + 1));
    const move = (delta) => { o.portrait[k] = (o.portrait[k] + delta + PORTRAIT_RANGES[k]) % PORTRAIT_RANGES[k]; out.textContent = String(o.portrait[k] + 1); image = null; imageChanged = true; drawPreview(); };
    const label = t(`ui.look.${k}`);
    return h('div.stepper.labelled', h('span', label),
      h('button.btn.sq', { type: 'button', title: `${label} −`, onclick: () => move(-1) }, icon('minus', 16)), out,
      h('button.btn.sq', { type: 'button', title: `${label} +`, onclick: () => move(1) }, icon('plus', 16)));
  }));

  const traitBox = h('div.traits', TRAITS.map((tr) => h('label.check',
    h('input', { type: 'checkbox', id: `trait-${tr.id}`, checked: o.traits.includes(tr.id), onchange: (e) => {
      if (e.target.checked) { o.traits.push(tr.id); if (o.traits.length > 2) { const drop = o.traits.shift(); const el = traitBox.querySelector(`#trait-${drop}`); if (el) el.checked = false; } }
      else o.traits = o.traits.filter((x) => x !== tr.id);
    } }), h('span', t(`trait.${tr.id}`)), h('small', modLines(tr.mods).join(', ')))));

  const file = h('input', { type: 'file', id: 'portrait-file', accept: 'image/png,image/jpeg,image/webp', hidden: true, onchange: async (e) => {
    try { image = await fileToPortrait(e.target.files[0]); imageChanged = true; drawPreview(); } catch (err) { app.toast(err.key ? t(err.key) : err.message, 'bad'); }
    e.target.value = '';
  } });
  const promptBox = h('textarea.prompt', { id: 'portrait-prompt', readOnly: true, rows: 5, hidden: true });

  drawPreview();
  return h('div.editor',
    h('div.editor-left', preview,
      h('div.btn-row',
        button(t('ui.edit.random'), () => { o.portrait = randomPortrait(Math.random); image = null; imageChanged = true; steppers.querySelectorAll('.stepper b').forEach((b, i) => { b.textContent = String(o.portrait[keys[i]] + 1); }); drawPreview(); }, { icon: 'dice' }),
        button(t('ui.edit.ownImage'), () => file.click()),
        image ? button(t('ui.edit.removeImage'), () => { image = null; imageChanged = true; drawPreview(); }) : null),
      file,
      button(t('ui.edit.prompt'), async () => {
        promptBox.hidden = false; promptBox.value = portraitPrompt(o);
        try { await navigator.clipboard.writeText(promptBox.value); app.toast(t('ui.edit.promptCopied'), 'good'); } catch { promptBox.select(); }
      }),
      promptBox,
      h('p.note.dim', t('ui.edit.promptHint'))),
    h('div.editor-right',
      h('label.field', { for: 'officer-name' }, h('span', t('ui.edit.name')), h('input', { id: 'officer-name', type: 'text', maxLength: 40, value: o.name, oninput: (e) => { o.name = e.target.value; } })),
      select('officer-rank', t('ui.edit.rank'), Array.from({ length: RANKS }, (_, r) => [r, t(`rank.${r}`)]), o.rank, (v) => { o.rank = +v; }),
      select('officer-bg', t('ui.edit.bg'), BACKGROUNDS.map((b) => [b.id, `${t(`bg.${b.id}`)} (${modLines(b.mods).join(', ')})`]), o.bg, (v) => { o.bg = v; }),
      h('p.sub', t('ui.edit.traits')), traitBox,
      h('p.sub', t('ui.edit.look')), steppers,
      h('div.btn-row.end', cancel ? button(t('ui.cancel'), cancel) : null,
        button(t('ui.apply'), () => {
          o.name = o.name.trim().slice(0, 40) || original.name;
          if (o.traits.length !== 2) o.traits = original.traits;
          o.img = !!image;
          done(o, imageChanged ? image : undefined);
        }, { cls: 'primary' }))));
}

export function createCrewView(app) {
  const el = h('section.view.scroll');
  let filter = '';

  function openEditor(o) {
    app.modal(t('ui.crew.editTitle', { name: o.name }), (close) => officerEditor(app, o, (data, image) => {
      if (image !== undefined) setPortrait(o.id, image);
      app.act(editChar, o.id, data);
      close(); app.save();
    }, close), { wide: true });
  }

  /** Personalakte: Posten, Ausrüstung, Bearbeiten, Entlassen. */
  function openChar(id) {
    app.modal(t('ui.crew.file'), (close) => {
      const body = h('div.charfile');
      const draw = () => {
        const { state } = app;
        const o = state.chars.find((c) => c.id === id);
        if (!o) { close(); return; }
        const d = derive(state);
        const post = postOf(o);
        fill(body,
          h('div.charfile-head', { style: { '--c': post.color } }, portraitEl(o),
            h('div', h('p.sub', postName(o)), h('h3', o.name), h('p.rank', t(`rank.${o.rank}`)), skillPips(o),
              h('p.note', post.id ? postBonus(post, o.skill) : t('ui.crew.reserveHint')))),
          h('label.field', { for: 'char-post' }, h('span', t('ui.crew.post')),
            h('select', { id: 'char-post', onchange: (e) => { app.act(assignPost, id, e.target.value || null); draw(); } },
              h('option', { value: '', selected: !o.post }, t('post.none')),
              POSTS.map((p) => {
                const holder = state.chars.find((c) => c.post === p.id && c.id !== id);
                return h('option', { value: p.id, selected: o.post === p.id }, holder ? t('ui.crew.postTaken', { post: t(`post.${p.id}`), name: holder.name }) : t(`post.${p.id}`));
              }))),
          h('h4', t('ui.crew.gear')),
          h('div.inv', INV_SLOTS.map((slot) => {
            const cur = o.inv[slot];
            const kind = slotKind(slot);
            const locked = (slot === 'implant2' && !d.flags.implant2) || (kind === 'implant' && d.cyber < 1);
            const options = Object.entries(state.locker).filter(([k, n]) => n > 0 && ITEMS[k] && ITEMS[k].slot === kind);
            return h('div.inv-slot', { class: cur ? 'full' : '' },
              h('span.sub', t(`islot.${slot}`)),
              h('b', cur ? t(`item.${cur}`) : '–'),
              cur ? h('span.note', modLines(ITEMS[cur].mods).join(', ')) : null,
              locked ? h('span.note.dim', icon('lock', 12), ' ', t(slot === 'implant2' && d.cyber >= 1 ? 'ui.crew.needImplant2' : 'err.needCyberlab'))
                : h('select', { id: `inv-${slot}`, 'aria-label': t(`islot.${slot}`), onchange: (e) => { const v = e.target.value; if (v === '-') app.act(equip, id, slot, null); else if (v) app.act(equip, id, slot, v); draw(); } },
                  h('option', { value: '' }, t('ui.crew.change')),
                  cur ? h('option', { value: '-' }, t('ui.crew.unequip')) : null,
                  options.map(([k, n]) => h('option', { value: k }, `${t(`item.${k}`)} ×${n} (${modLines(ITEMS[k].mods).join(', ')})`))));
          })),
          post.id ? null : h('p.note.dim', t('ui.crew.gearReserve')),
          h('div.btn-row.end',
            button(t('ui.crew.dismiss'), () => { if (app.act(dismissChar, id)) close(); }, { cls: 'danger', disabled: state.chars.length <= 1 }),
            button(t('ui.crew.edit'), () => { close(); openEditor(o); }),
            button(t('ui.close'), close, { cls: 'primary' })));
      };
      draw();
      return body;
    }, { wide: true });
  }

  function reserveRow(o) {
    return h('button.char-row', { type: 'button', 'data-char': o.id, onclick: () => openChar(o.id) },
      portraitEl(o, 'small'),
      h('span.grow', h('b', o.name), h('small', `${t(`rank.${o.rank}`)} · ${t(`bg.${o.bg}`)}`)),
      h('span.chips', o.traits.map((id) => h('span.chip', t(`trait.${id}`)))),
      h('span.lvl', { title: t('ui.crew.skill', { n: o.skill, max: MAX_SKILL }) }, String(o.skill)));
  }

  function render() {
    const { state, g } = app;
    if (!state) return;
    const d = derive(state);
    const top = el.scrollTop;
    const rec = recruitInfo(state);
    const reserve = state.chars.filter((c) => !c.post);
    const shown = filter ? reserve.filter((c) => c.name.toLowerCase().includes(filter)) : reserve;
    const craftable = Object.entries(ITEMS).filter(([, it]) => it.cost && (!it.tech || state.tech.done.includes(it.tech)));
    const locker = Object.entries(state.locker).filter(([k, n]) => n > 0 && ITEMS[k]);

    fill(el,
      h('div.page-head', h('div', h('h2', t('ui.nav.crew')), h('p.note', t('ui.crew.intro', { max: MAX_CHARS }))),
        h('div.gauges',
          h('div.gauge', h('span', t('ui.crew.humans')), h('b', fmt(state.crew.count))),
          h('div.gauge', { class: d.crewNeed > d.workforce ? 'bad' : '' }, h('span', t('ui.crew.needWork')), h('b', `${fmt(d.crewNeed)} / ${fmt(d.workforce)}`)),
          h('div.gauge', h('span', t('ui.crew.berths')), h('b', `${fmt(d.aboard)} / ${fmt(d.berths)}`)),
          h('div.gauge', h('span', t('ui.crew.staff')), h('b', `${state.chars.length} / ${d.charCap}`)),
          app.live(h('div.gauge', h('span', t('ui.crew.morale')), h('b', '')), (gg) => { gg.lastChild.textContent = `${Math.round(app.state.crew.morale)} / 100`; gg.classList.toggle('bad', app.state.crew.morale < 35); }))),

      h('h3.sec', t('ui.crew.posts')),
      h('div.officers', POSTS.map((p) => {
        const o = state.chars.find((c) => c.post === p.id);
        if (o) return officerCard(o, () => openChar(o.id));
        return h('article.officer.vacant', { style: { '--c': p.color }, 'data-post': p.id },
          h('div.portrait.emblem', icon('crew', 40)),
          h('div.officer-body', h('p.sub', t(`post.${p.id}.dept`)), h('h3', t(`post.${p.id}`)), h('p.rank', t('ui.crew.vacant')),
            h('p.note.dim', postBonus(p, 1) + ' ' + t('ui.crew.perLevel')),
            reserve.length ? h('select', { 'aria-label': t('ui.crew.fill'), onchange: (e) => { if (e.target.value) app.act(assignPost, e.target.value, p.id); } },
              h('option', { value: '' }, t('ui.crew.fill')),
              [...reserve].sort((a, b) => b.skill - a.skill).map((c) => h('option', { value: c.id }, `${c.name} (${c.skill})`))) : null));
      })),

      h('div.sec-row', h('h3.sec', t('ui.crew.reserve', { n: reserve.length })),
        button(t('ui.crew.recruit'), () => app.act(recruit), { cls: 'primary', disabled: !rec.ok, icon: 'plus' }),
        costChips(RECRUIT_COST, state)),
      rec.ok ? null : h('p.note.dim', tx(rec.reason)),
      reserve.length > 8 ? h('label.field.inline', { for: 'crew-filter' }, h('span', t('ui.crew.search')),
        h('input', { id: 'crew-filter', type: 'search', value: filter, oninput: (e) => { filter = e.target.value.trim().toLowerCase(); const list = el.querySelector('.char-list'); if (list) list.replaceChildren(...reserve.filter((c) => !filter || c.name.toLowerCase().includes(filter)).map(reserveRow)); } })) : null,
      reserve.length ? h('div.char-list', shown.map(reserveRow)) : h('p.note.dim', t('ui.crew.noReserve')),

      h('h3.sec', t('ui.crew.locker')),
      locker.length ? h('div.cost', locker.map(([k, n]) => h('span.chip', { title: modLines(ITEMS[k].mods).join(', ') }, `${t(`item.${k}`)} ×${n}`))) : h('p.note.dim', t('ui.crew.lockerEmpty')),
      h('h4', t('ui.crew.craft')),
      d.assemble > 0 ? h('div.craft', craftable.map(([k, it]) => {
        const info = itemInfo(state, g, k);
        return h('div.craft-row', { 'data-item': k },
          h('div.grow', h('b', t(`item.${k}`)), h('small', ` ${t(`islot.${it.slot}`)} · ${modLines(it.mods).join(', ')}`), costChips(it.cost, state)),
          button(t('ui.crew.make'), () => app.act(craft, k), { disabled: !info.ok, title: info.ok ? '' : tx(info.reason) }));
      })) : h('p.note.dim', t('err.needAssembler')),

      h('h3.sec', t('ui.crew.guests')),
      state.guests.length ? h('div.officers', state.guests.map((ci) => {
        const def = CIVS[ci];
        return h('article.officer', { style: { '--c': def.color } },
          h('div.portrait.emblem', { svg: emblemSVG(def.id, def.color) }),
          h('div.officer-body', h('p.sub', t(`civ.${def.id}`)), h('h3', t(`civ.${def.id}.guest`)), h('p.rank', t('ui.crew.guestSize', { n: def.guest.size })),
            h('p.note', modLines(def.guest.mods, d.guestMul || 1).join(', ')),
            button(t('ui.crew.sendOff'), () => app.act(dismissGuests, ci), { cls: 'danger' })));
      })) : h('p.note.dim', t('ui.crew.noGuests')));
    el.scrollTop = top;
  }

  return { el, render, show: () => {}, reset: () => { filter = ''; } };
}
