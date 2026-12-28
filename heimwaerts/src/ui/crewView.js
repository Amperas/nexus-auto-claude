// Besatzung: Offiziere (mit Charaktereditor), Mannschaft, Kontingente.

import { h, icon, button, fmt, bar } from './dom.js';
import { POSTS, RANKS, BACKGROUNDS, TRAITS, PORTRAIT_RANGES } from '../data/crew.js';
import { CIVS } from '../data/civs.js';
import { derive } from '../sim/derive.js';
import { randomPortrait, randomOfficer } from '../sim/state.js';
import { portraitSVG, emblemSVG, PORTRAIT_LABELS, clampPortrait } from './portrait.js';
import { portraits, setPortrait, fileToPortrait } from './storage.js';
import { portraitPrompt, artURL } from './art.js';
import { dismissGuests } from '../sim/actions.js';

const postOf = (o) => POSTS.find((p) => p.id === o.post) || POSTS[0];

/** Porträt eines Offiziers: hochgeladenes Bild, sonst gezeichnet. */
export function portraitEl(o, cls = '') {
  const img = o.img && portraits()[o.id];
  const fileArt = artURL(`officer.${o.post}`);
  if (img || fileArt) return h(`div.portrait${cls ? '.' + cls : ''}`, h('img', { src: img || fileArt, alt: `Porträt von ${o.name}` }));
  return h(`div.portrait${cls ? '.' + cls : ''}`, { svg: portraitSVG(o.portrait, postOf(o).color, o.rank) });
}

export function officerCard(o, onEdit) {
  const post = postOf(o);
  const bg = BACKGROUNDS.find((b) => b.id === o.bg);
  return h('article.officer', { style: { '--c': post.color } },
    portraitEl(o),
    h('div.officer-body',
      h('p.sub', post.name), h('h3', o.name), h('p.rank', o.rank),
      h('span.pips', { title: `Erfahrungsstufe ${o.skill} von 5` }, Array.from({ length: 5 }, (_, k) => h('i', { class: k < o.skill ? 'on' : '' }))),
      h('p.note', post.bonus),
      h('p.note.dim', bg ? `${bg.name}: ${bg.text}` : ''),
      h('div.cost', o.traits.map((t) => { const tr = TRAITS.find((x) => x.id === t); return tr ? h('span.chip', { title: tr.text }, tr.name) : null; })),
      onEdit ? button('Bearbeiten', onEdit) : null));
}

/**
 * Charaktereditor. `done(officer, imageDataUrl | null | undefined)` wird beim
 * Übernehmen aufgerufen; undefined heißt: Bild unverändert.
 */
export function officerEditor(app, original, done, cancel) {
  const o = JSON.parse(JSON.stringify(original));
  o.portrait = clampPortrait(o.portrait);
  let image = o.img ? portraits()[o.id] || null : null;
  let imageChanged = false;
  const preview = h('div.portrait.large');
  const drawPreview = () => {
    if (image) preview.replaceChildren(h('img', { src: image, alt: 'Porträt' }));
    else { preview.replaceChildren(); preview.innerHTML = portraitSVG(o.portrait, postOf(o).color, o.rank); }
  };
  const select = (id, label, options, value, onchange) => h('label.field', { for: id }, h('span', label),
    h('select', { id, onchange: (e) => { onchange(e.target.value); drawPreview(); } }, options.map(([v, t]) => h('option', { value: v, selected: v === value }, t))));

  const steppers = h('div.steppers', Object.keys(PORTRAIT_RANGES).map((k) => {
    const out = h('b', String(o.portrait[k] + 1));
    const move = (delta) => { o.portrait[k] = (o.portrait[k] + delta + PORTRAIT_RANGES[k]) % PORTRAIT_RANGES[k]; out.textContent = String(o.portrait[k] + 1); image = null; imageChanged = true; drawPreview(); };
    return h('div.stepper.labelled', h('span', PORTRAIT_LABELS[k]),
      h('button.btn.sq', { type: 'button', title: `${PORTRAIT_LABELS[k]}: vorherige Variante`, onclick: () => move(-1) }, icon('minus', 16)), out,
      h('button.btn.sq', { type: 'button', title: `${PORTRAIT_LABELS[k]}: nächste Variante`, onclick: () => move(1) }, icon('plus', 16)));
  }));

  const traitBox = h('div.traits', TRAITS.map((t) => h('label.check', { title: t.text },
    h('input', { type: 'checkbox', id: `trait-${t.id}`, checked: o.traits.includes(t.id), onchange: (e) => {
      if (e.target.checked) { o.traits.push(t.id); if (o.traits.length > 2) { const drop = o.traits.shift(); const el = traitBox.querySelector(`#trait-${drop}`); if (el) el.checked = false; } }
      else o.traits = o.traits.filter((x) => x !== t.id);
    } }), h('span', t.name), h('small', t.text))));

  const file = h('input', { type: 'file', id: 'portrait-file', accept: 'image/png,image/jpeg,image/webp', hidden: true, onchange: async (e) => {
    try { image = await fileToPortrait(e.target.files[0]); imageChanged = true; drawPreview(); } catch (err) { app.toast(err.message, 'bad'); }
    e.target.value = '';
  } });
  const promptBox = h('textarea.prompt', { id: 'portrait-prompt', readOnly: true, rows: 5, hidden: true });

  drawPreview();
  return h('div.editor',
    h('div.editor-left', preview,
      h('div.btn-row',
        button('Zufall', () => { o.portrait = randomPortrait(Math.random); image = null; imageChanged = true; steppers.querySelectorAll('.stepper b').forEach((b, i) => { b.textContent = String(o.portrait[Object.keys(PORTRAIT_RANGES)[i]] + 1); }); drawPreview(); }, { icon: 'dice' }),
        button('Eigenes Bild', () => file.click()),
        image ? button('Bild entfernen', () => { image = null; imageChanged = true; drawPreview(); }) : null),
      file,
      button('Prompt für KI-Bild anzeigen', async () => {
        promptBox.hidden = false; promptBox.value = portraitPrompt(o);
        try { await navigator.clipboard.writeText(promptBox.value); app.toast('Prompt in die Zwischenablage kopiert.', 'good'); } catch { promptBox.select(); }
      }),
      promptBox,
      h('p.note.dim', 'Der Prompt beschreibt diese Figur im einheitlichen Stil des Spiels. Das erzeugte Bild lädst du über „Eigenes Bild" hoch.')),
    h('div.editor-right',
      h('label.field', { for: 'officer-name' }, h('span', 'Name'), h('input', { id: 'officer-name', type: 'text', maxLength: 40, value: o.name, oninput: (e) => { o.name = e.target.value; } })),
      select('officer-rank', 'Dienstgrad', RANKS.map((r) => [r, r]), o.rank, (v) => { o.rank = v; }),
      select('officer-bg', 'Werdegang', BACKGROUNDS.map((b) => [b.id, b.name]), o.bg, (v) => { o.bg = v; }),
      h('p.sub', 'Eigenschaften (zwei)'), traitBox,
      h('p.sub', 'Aussehen'), steppers,
      h('div.btn-row.end', cancel ? button('Abbrechen', cancel) : null,
        button('Übernehmen', () => {
          o.name = o.name.trim().slice(0, 40) || original.name;
          o.img = !!image;
          done(o, imageChanged ? image : undefined);
        }, { cls: 'primary' }))));
}

export function applyOfficer(state, edited, image) {
  const i = state.officers.findIndex((x) => x.id === edited.id);
  if (i < 0) return;
  if (image !== undefined) setPortrait(edited.id, image);
  state.officers[i] = { ...state.officers[i], ...edited };
}

export function createCrewView(app) {
  const el = h('section.view.scroll');

  function render() {
    const { state } = app;
    if (!state) return;
    const d = derive(state);
    const top = el.scrollTop;
    el.replaceChildren(
      h('div.page-head', h('div', h('h2', 'Besatzung'), h('p.note', 'Sechs Offiziere führen die Abteilungen. Sie sammeln mit der Zeit Erfahrung; ihre Boni wachsen mit jeder Stufe.')),
        h('div.gauges',
          h('div.gauge', h('span', 'Menschen'), h('b', fmt(state.crew.count))),
          h('div.gauge', { class: d.crewNeed > d.workforce ? 'bad' : '' }, h('span', 'Bedarf / Arbeitskräfte'), h('b', `${fmt(d.crewNeed)} / ${fmt(d.workforce)}`)),
          h('div.gauge', h('span', 'Quartiere'), h('b', `${fmt(d.aboard)} / ${fmt(d.berths)}`)),
          app.live(h('div.gauge', h('span', 'Moral'), h('b', '')), (g) => { g.lastChild.textContent = `${Math.round(app.state.crew.morale)} / 100`; g.classList.toggle('bad', app.state.crew.morale < 35); }))),
      h('div.officers', state.officers.map((o) => officerCard(o, () => {
        app.modal(`${postOf(o).name} bearbeiten`, (close) => officerEditor(app, o, (edited, image) => { applyOfficer(app.state, edited, image); close(); app.refresh(); app.save(); }, close), { wide: true });
      }))),
      h('h3.sec', 'Kontingente fremder Völker'),
      state.guests.length ? h('div.officers', state.guests.map((ci) => {
        const def = CIVS[ci];
        return h('article.officer', { style: { '--c': def.color } },
          h('div.portrait.emblem', { svg: emblemSVG(def.id, def.color) }),
          h('div.officer-body', h('p.sub', def.name), h('h3', def.guest.name), h('p.rank', `${def.guest.size} Köpfe an Bord`), h('p.note', def.guest.text),
            button('Von Bord schicken', () => app.act(dismissGuests, ci), { cls: 'danger' })));
      })) : h('p.note.dim', 'Noch niemand. Völker, zu denen das Verhältnis freundlich ist, entsenden in ihrem Hoheitsgebiet ein Kontingent, wenn genug Quartiere frei sind (Ansicht „Kontakte").'));
    el.scrollTop = top;
  }

  return { el, render, show: () => {}, reset: () => {} };
}

