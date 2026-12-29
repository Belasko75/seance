import * as cfg from './config.js';
import { createTmdb, image } from './tmdb.js';
import {
  esc, duration, included, desireOf, ratingOf, bothKeen, sortTitles, average, tonight, draw, rankOf, mixRanks, moved, keyOf, mixDeck,
} from './logic.js';
import { THEMES, themeOf, parseWish } from './themes.js';

const $ = (s) => document.querySelector(s);
const app = $('#app'), sheet = $('#sheet'), body = $('#sheet-body'), toastEl = $('#toast');
const WISH = ['', 'Bof', 'Pourquoi pas', 'Très envie'];
const ICON = {
  list: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="6" height="16" rx="1.5"/><path d="M13 6h8M13 12h8M13 18h5"/></svg>',
  dice: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="12" r="6.5"/><circle cx="15" cy="12" r="6.5"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v16M4 12h16"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.5l5.5 5.5L20 6.5"/></svg>',
  gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/></svg>',
  top: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 20V5h6v15M3 20v-9h6M15 20v-6h6v6M2 20h20"/></svg>',
  up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
  grip: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14M5 12h14M5 16h14"/></svg>',
  undo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5L4 9l4 4M4 9h10a5.5 5.5 0 010 11h-3"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};

let store, tmdb = null, demo = null, state = null;
let platforms = null, allPlatforms = false;
const ui = {
  tab: 'list', show: '', sort: 'desire', by: '', seenSort: 'seen',
  night: { type: '', max: 0, genre: '', mine: true }, pick: null,
  off: new Set(), // titres décochés pour le tirage
  rankWho: 'me', rankType: 'movie', editing: false, ranking: null, // ranking : ordre pas encore enregistré
  deck: { src: '', cards: [], page: 0, end: false, loading: false, error: '' }, last: null, full: false,
  addMode: 'search', wish: '', found: [], taste: { people: [], themes: [], type: '' }, ideas: null, shown: 8, ideasError: '',
  query: '', results: null, searchError: '', gate: 'signin', sheet: null, confirm: false,
};

// ---------- Petits outils ----------
const ids = () => state.members.map((m) => m.id);
const other = () => state.members.find((m) => m.id !== state.uid);
const color = (id) => (ids().indexOf(id) === 1 ? 'b' : 'a');
const nameOf = (id) => state.members.find((m) => m.id === id)?.name;
const byId = (id) => state.titles.find((t) => t.id === id);
const subs = () => state.household.subs;
const pressed = (on) => `aria-pressed="${!!on}"`;
const names = (ps = []) => ps.map((p) => p.n).join(', ');
const opts = (list, current) => list.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(current) ? ' selected' : ''}>${esc(l)}</option>`).join('');

let toastTimer;
function toast(msg) {
  toastEl.textContent = msg;
  // Une <dialog> modale passe devant tout le reste : le message doit être dedans.
  (sheet.open ? sheet : document.body).append(toastEl);
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 3200);
}
// Remplace le contenu sans perdre le focus ni ce qui est en train d'être tapé.
function paint(el, html) {
  const f = el.contains(document.activeElement) ? document.activeElement : null;
  const id = f?.id, typed = f?.matches('input:not([type=checkbox])') ? f.value : null;
  const left = el.querySelector('.strip')?.scrollLeft;
  el.innerHTML = html;
  if (left) { const s = el.querySelector('.strip'); if (s) s.scrollLeft = left; }
  const again = id && document.getElementById(id);
  if (again) { if (typed !== null) again.value = typed; again.focus({ preventScroll: true }); }
}

function facts(t) {
  return [
    t.media_type === 'tv' ? 'Série' : 'Film', t.year,
    t.media_type === 'tv' && t.seasons ? `${t.seasons} saison${t.seasons > 1 ? 's' : ''}` : '',
    duration(t.runtime) + (t.media_type === 'tv' && t.runtime ? '/épisode' : ''),
  ].filter(Boolean).map(esc).join(' · ');
}
function poster(t, size = 'w185') {
  const src = image(t.poster_path, size);
  const n = t.tmdb_id * 37, x = -30 + (n % 50), y = -20 + (n % 17);
  return `<div class="poster" aria-hidden="true"><i style="left:${x}%;top:${y}%"></i><i style="left:${x + 18 + (n % 26)}%;top:${y + 6}%"></i><b>${esc(t.title)}</b>${src ? `<img src="${esc(src)}" alt="" loading="lazy">` : ''}</div>`;
}
// Les deux envies : plus elles sont fortes, plus les disques sont grands et se recouvrent.
function duo(t) {
  const d = [ids()[0], ids()[1]].map((i) => (i ? desireOf(t, i) : 0));
  const gap = [13, 12, 9, 6][Math.min(...d)];
  const disc = (v, cx, c) => `<circle cx="${cx}" cy="16" r="${[8, 5, 9.5, 14][v]}" class="${v ? c : 'none'}"/>`;
  const label = state.members.map((m, i) => `${m.name} : ${WISH[d[i]] || 'pas encore d’avis'}`).join(', ');
  return `<svg class="duo" width="60" height="32" viewBox="0 0 60 32" role="img" aria-label="${esc(label)}">${disc(d[0], 30 - gap, 'a')}${disc(d[1], 30 + gap, 'b')}</svg>`;
}
const scores = (t) => `<span class="scores">${state.members.map((m) => {
  const r = ratingOf(t, m.id);
  return `<span class="${r ? color(m.id) : 'none'}" aria-label="${esc(m.name)} : ${r ? r + ' sur 10' : 'pas de note'}">${r || '–'}</span>`;
}).join('')}</span>`;
const where = (t) => {
  const inc = included(t, subs());
  if (inc.length) return `<p class="on">${esc(names(inc.slice(0, 2)))}</p>`;
  const p = t.providers || {};
  if (p.sub?.length) return `<p>${esc(names(p.sub.slice(0, 2)))}</p>`;
  return `<p>${p.rent?.length || p.buy?.length ? 'Location ou achat' : 'Aucune plateforme'}</p>`;
};
const addedBy = (t) => (nameOf(t.added_by)
  ? `<span class="who ${color(t.added_by)}"></span>${t.added_by === state.uid ? 'Ajouté par toi' : `Ajouté par ${esc(nameOf(t.added_by))}`}` : '');
const rowHtml = (t, end) => `<li><button class="row" id="row-${esc(t.id)}" data-act="open" data-id="${esc(t.id)}">
  ${poster(t)}<div><h2>${esc(t.title)}</h2><p>${facts(t)}</p>${where(t)}<p>${addedBy(t)}</p></div>${end}</button></li>`;

// ---------- Écrans ----------
function viewList() {
  const todo = state.titles.filter((t) => t.status === 'todo');
  const waiting = todo.filter((t) => !desireOf(t, state.uid));
  if (ui.show === 'vote' && !waiting.length) ui.show = '';
  let items = ui.show === 'vote' ? waiting : todo.filter((t) => !ui.show || t.media_type === ui.show);
  if (ui.by) items = items.filter((t) => t.added_by === ui.by);
  items = sortTitles(items, ui.sort, ids());
  const chip = (v, l) => `<button class="chip" id="show-${v}" data-act="show" data-v="${v}" ${pressed(ui.show === v)}>${l}</button>`;
  if (!todo.length) return empty('Rien à voir pour l’instant', 'Ajoute un premier film ou une série : vous le verrez tous les deux.', true);
  const both = items.filter((t) => bothKeen(t, ids()));
  const rest = items.filter((t) => !bothKeen(t, ids()));
  const list = (xs) => `<ul class="list">${xs.map((t) => rowHtml(t, duo(t))).join('')}</ul>`;
  return `<div class="chips">${chip('', 'Tout')}${chip('movie', 'Films')}${chip('tv', 'Séries')}${waiting.length ? chip('vote', `À toi de voter (${waiting.length})`) : ''}</div>
    <div class="sorts">
      <select id="sort" aria-label="Trier">${opts([['desire', 'Envie commune'], ['recent', 'Ajout récent'], ['short', 'Plus court']], ui.sort)}</select>
      <select id="by" aria-label="Ajouté par">${opts([['', 'Ajouté par tous'], ...state.members.map((m) => [m.id, `Ajouté par ${m.name}`])], ui.by)}</select>
    </div>
    ${!items.length ? empty('Aucun titre ici', 'Change les filtres pour voir le reste de la liste.')
    : ui.sort === 'desire' && both.length && rest.length
      ? `<h2 style="margin-top:22px">Vous tentent tous les deux</h2>${list(both)}<h2 style="margin-top:22px">Le reste de la liste</h2>${list(rest)}`
      : list(items)}`;
}
const contenders = () => tonight(state.titles, ui.night, subs());
const ticked = () => contenders().filter((t) => !ui.off.has(t.id));
const empty = (title, text, add) => `<div class="empty"><h2>${title}</h2><p>${text}</p>${add ? '<button class="btn" data-act="tab" data-v="add">Ajouter un titre</button>' : ''}</div>`;

function viewNight() {
  const f = ui.night;
  const genres = [...new Set(state.titles.filter((t) => t.status === 'todo').flatMap((t) => t.genres || []))].sort((a, b) => a.localeCompare(b, 'fr'));
  if (f.genre && !genres.includes(f.genre)) f.genre = '';
  const all = contenders(), found = ticked();
  const t = ui.pick && found.find((x) => x.id === ui.pick);
  const seg = (key, list) => `<div class="chips">${list.map(([v, l]) => `<button class="chip" id="n-${key}-${v}" data-act="night" data-key="${key}" data-v="${v}" ${pressed(f[key] === v)}>${l}</button>`).join('')}</div>`;
  return `<section class="stage" aria-live="polite">${t
    ? `<div class="pick">${poster(t, 'w342')}<div><h2>${esc(t.title)}</h2><p>${facts(t)}</p><p>${esc(names(included(t, subs())) || 'Hors de vos abonnements')}</p></div></div>`
    : `<div class="discs"><i></i><i></i><p><strong>${found.length}</strong>${found.length > 1 ? 'possibles' : 'possible'}</p></div>`}</section>
    ${t ? `<div class="pair"><button class="btn alt" id="again" data-act="draw" ${found.length < 2 ? 'disabled' : ''}>Un autre</button><button class="btn" data-act="open" data-id="${esc(t.id)}">On regarde ça</button></div>`
    : `<button class="btn wide" id="draw" data-act="draw" ${found.length ? '' : 'disabled'}>Tirer au sort</button>`}
    <button class="btn alt wide" id="choose" data-act="choose" style="margin-top:10px" ${all.length ? '' : 'disabled'}>${found.length === all.length ? 'Choisir les titres en lice' : `Titres en lice : ${found.length} sur ${all.length}`}</button>
    <p class="dim small" style="margin-top:10px">${found.length ? 'Les titres qui vous tentent tous les deux ont plus de chances de sortir.' : all.length ? 'Tous les titres sont décochés. Coche ceux entre lesquels vous hésitez.' : 'Aucun titre ne correspond. Élargis les filtres ci-dessous.'}</p>
    <div class="fields">
      <div><span class="label">Quoi</span>${seg('type', [['', 'Peu importe'], ['movie', 'Film'], ['tv', 'Série']])}</div>
      <div><span class="label">Durée maximum</span>${seg('max', [[0, 'Peu importe'], [60, '1 h'], [105, '1 h 45'], [135, '2 h 15']])}</div>
      <div><label for="genre">Genre</label><select id="genre">${opts([['', 'Tous les genres'], ...genres.map((g) => [g, g])], f.genre)}</select></div>
      <label class="switch" for="mine">Seulement sur nos abonnements ou gratuit<input type="checkbox" id="mine" ${f.mine ? 'checked' : ''}></label>
      ${f.mine && !subs().length ? '<p class="small">Vous n’avez pas encore indiqué vos abonnements. <button class="link" data-act="settings">Les choisir</button></p>' : ''}
    </div>`;
}

function viewSeen() {
  const seen = sortTitles(state.titles.filter((t) => t.status === 'seen'), ui.seenSort, ids());
  if (!seen.length) return empty('Rien de vu pour l’instant', 'Quand vous aurez regardé un titre, marque-le comme vu pour que chacun mette sa note.');
  return `<select id="seen-sort" aria-label="Trier">${opts([['seen', 'Vus récemment'], ['rating', 'Mieux notés']], ui.seenSort)}</select>
    <ul class="list">${seen.map((t) => rowHtml(t, scores(t))).join('')}</ul>`;
}

// ---------- Classement ----------
const me = () => state.members.find((m) => m.id === state.uid);
const seenOf = (type) => state.titles.filter((t) => t.status === 'seen' && t.media_type === type);
const orderOf = (m, type = ui.rankType) => rankOf(seenOf(type), m.id, (m.id === state.uid && ui.ranking) || m.ranking);
function viewRank() {
  const o = other(), who = o ? ui.rankWho : 'me', noun = ui.rankType === 'movie' ? 'film' : 'série';
  const list = who === 'both' ? mixRanks(state.members.map((m) => orderOf(m))) : orderOf(who === 'me' ? me() : o);
  const editing = ui.editing && who === 'me' && list.length > 1;
  const seg = (act, cur, xs) => `<div class="glass-seg">${xs.map(([v, l]) => `<button id="${act}-${v}" data-act="${act}" data-v="${v}" ${pressed(cur === v)}>${esc(l)}</button>`).join('')}</div>`;
  const unrated = who === 'me' ? seenOf(ui.rankType).filter((t) => !list.includes(t)) : [];
  const mark = (t) => {
    const r = who === 'both' ? average(t, ids()) : ratingOf(t, who === 'me' ? state.uid : o.id);
    return r ? `<span class="mark">${r.toLocaleString('fr-FR')}<small>/10</small></span>` : '';
  };
  const card = (t, i) => `<li style="z-index:${5 - i}"><button class="card" id="rk-${esc(t.id)}" data-act="open" data-id="${esc(t.id)}"><span class="wash">${poster(t, 'w342')}</span><span class="num">${i + 1}</span>${poster(t, i ? 'w185' : 'w342')}<span class="txt"><strong>${esc(t.title)}</strong><span>${facts(t)}</span></span>${mark(t)}</button></li>`;
  const line = (t, i) => `<li><button class="line" id="rk-${esc(t.id)}" data-act="open" data-id="${esc(t.id)}"><span class="num">${i + 1}</span>${poster(t)}<span class="txt"><strong>${esc(t.title)}</strong><span>${facts(t)}</span></span>${mark(t)}</button></li>`;
  const edit = (t, i) => `<li data-rank="${esc(t.id)}"><span class="num">${i + 1}</span>${poster(t)}<span class="txt"><strong>${esc(t.title)}</strong></span>
    <button class="step" id="up-${esc(t.id)}" data-act="step" data-id="${esc(t.id)}" data-by="-1" aria-label="Monter ${esc(t.title)}" ${i ? '' : 'disabled'}>${ICON.up}</button><button class="step" id="dn-${esc(t.id)}" data-act="step" data-id="${esc(t.id)}" data-by="1" aria-label="Descendre ${esc(t.title)}" ${i < list.length - 1 ? '' : 'disabled'}>${ICON.down}</button><span class="grip" aria-hidden="true">${ICON.grip}</span></li>`;
  return `${o ? seg('rankWho', who, [['me', 'Moi'], ['other', o.name], ['both', 'Nous deux']]) : ''}
    <div class="bar">${seg('rankType', ui.rankType, [['movie', 'Films'], ['tv', 'Séries']])}${who === 'me' && list.length > 1 && state.canRank ? `<button class="glass pill" id="edit" data-act="edit">${editing ? 'Terminé' : 'Modifier'}</button>` : ''}</div>
    ${state.canRank ? '' : '<p class="note">Pour réordonner ton classement, il faut d’abord lancer la petite mise à jour de la base Supabase.</p>'}
    ${!list.length ? empty('Pas encore de classement', who === 'other' ? `${esc(o.name)} n’a pas encore noté de ${noun}.` : `Marque un titre comme vu et mets ta note : il se place tout seul ici.`)
    : editing ? `<p class="dim small">Glisse un titre avec la poignée, ou utilise les flèches. Les cinq premiers forment ton top 5.</p><ol class="edit" id="rank">${list.map(edit).join('')}</ol><button class="link" id="reset" data-act="resetRank">Revenir à l’ordre de mes notes</button>`
      : `<ol class="pile">${list.slice(0, 5).map(card).join('')}</ol>${list.length > 5 ? `<h2>La suite</h2><ol class="lines">${list.slice(5).map((t, i) => line(t, i + 5)).join('')}</ol>` : ''}
        ${who === 'both' ? '<p class="dim small">Calculé avec la moyenne de vos deux classements.</p>' : ''}`}
    ${unrated.length && !editing ? `<h2>À noter</h2><p class="dim small">Mets ta note pour les faire entrer dans ton classement.</p><ul class="list">${unrated.map((t) => rowHtml(t, '')).join('')}</ul>` : ''}`;
}
// Enregistre après une courte pause : plusieurs flèches d'affilée ne font qu'un envoi.
let rankTimer;
function setOrder(list) {
  const elsewhere = ui.rankType === 'movie' ? 'tv' : 'movie';
  const kept = new Set(state.titles.filter((t) => t.media_type === elsewhere).map((t) => t.id));
  ui.ranking = [...((ui.ranking || me().ranking).filter((id) => kept.has(id))), ...list.map((t) => t.id)];
  clearTimeout(rankTimer);
  rankTimer = setTimeout(flushRank, 600);
}
async function flushRank() {
  clearTimeout(rankTimer);
  const sent = ui.ranking;
  if (!sent) return;
  try {
    await store.rank(sent);
    me().ranking = sent;
    if (ui.ranking === sent) ui.ranking = null;
  } catch (err) {
    if (ui.ranking === sent) { ui.ranking = null; toast(err.message); render(); }
  }
}
const calm = matchMedia('(prefers-reduced-motion: reduce)');
function glide(change) {
  const top = () => new Map([...document.querySelectorAll('#rank li')].map((li) => [li.dataset.rank, li.getBoundingClientRect().top]));
  const before = top();
  change();
  if (calm.matches) return;
  for (const [id, y] of top()) {
    const d = before.get(id) - y;
    if (d) document.querySelector(`#rank li[data-rank="${CSS.escape(id)}"]`).animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
}
// Glisser-déposer au doigt : la ligne suit, les autres s'écartent.
let drag = null;
document.addEventListener('pointerdown', (e) => {
  const grip = e.target.closest('.grip');
  if (!grip || drag || e.button) return;
  e.preventDefault();
  const rows = [...document.querySelectorAll('#rank li')], li = grip.closest('li'), from = rows.indexOf(li);
  const mid = rows.map((r) => { const b = r.getBoundingClientRect(); return b.top + scrollY + b.height / 2; });
  drag = { id: e.pointerId, rows, li, from, to: from, mid, h: li.offsetHeight, y: e.clientY, start: e.clientY + scrollY };
  grip.setPointerCapture(e.pointerId);
  li.classList.add('held');
  $('#rank').classList.add('dragging');
  drag.frame = requestAnimationFrame(dragStep);
});
function dragStep() {
  if (!drag) return;
  const edge = 110, { y, rows, mid, from, li, h } = drag;
  if (y < edge) scrollBy(0, (y - edge) / 7); else if (y > innerHeight - edge) scrollBy(0, (y - innerHeight + edge) / 7);
  const last = rows.length - 1;
  const dy = Math.max(mid[0] - mid[from], Math.min(mid[last] - mid[from], y + scrollY - drag.start)), c = mid[from] + dy;
  let to = from;
  while (to < last && c > mid[to + 1] - h / 2) to++;
  while (to > 0 && c < mid[to - 1] + h / 2) to--;
  drag.to = to;
  rows.forEach((r, i) => { if (r !== li) r.style.transform = i > from && i <= to ? `translateY(${-h}px)` : i < from && i >= to ? `translateY(${h}px)` : ''; });
  li.style.transform = `translateY(${dy}px)`;
  drag.frame = requestAnimationFrame(dragStep);
}
document.addEventListener('pointermove', (e) => { if (drag && e.pointerId === drag.id) drag.y = e.clientY; });
function drop(e, keep) {
  if (!drag || e.pointerId !== drag.id) return;
  cancelAnimationFrame(drag.frame);
  if (keep) dragStep();
  const { from, to, frame } = drag;
  cancelAnimationFrame(drag.frame || frame);
  // On repart de l'ordre affiché : la liste a pu être rechargée pendant le geste.
  const order = drag.rows.map((r) => byId(r.dataset.rank)).filter(Boolean);
  drag = null;
  if (keep && to !== from) setOrder(moved(order, from, to));
  render();
}
document.addEventListener('pointerup', (e) => drop(e, true));
document.addEventListener('pointercancel', (e) => drop(e, false));

const viewAdd = () => `<div class="glass-seg modes"><button id="m-search" data-act="mode" data-v="search" ${pressed(ui.addMode === 'search')}>Chercher</button><button id="m-ideas" data-act="mode" data-v="ideas" ${pressed(ui.addMode === 'ideas')}>Proposer</button><button id="m-swipe" data-act="mode" data-v="swipe" ${pressed(ui.addMode === 'swipe')}>Découvrir</button></div>
  ${ui.addMode === 'swipe' ? '' : ui.addMode === 'ideas'
    ? `<label for="wish">Qu’est-ce que tu aimes ?</label><input id="wish" type="search" enterkeyhint="search" autocomplete="off" placeholder="Denzel Washington, mafia…" value="${esc(ui.wish)}">`
    : `<input id="q" type="search" enterkeyhint="search" autocomplete="off" placeholder="Titre d’un film ou d’une série" aria-label="Rechercher un titre" value="${esc(ui.query)}">`}<div id="results">${resultsHtml()}</div>`;
function resultsHtml() {
  if (!tmdb) return `<div class="empty"><h2>Il manque la clé TMDB</h2><p>Elle sert à trouver les affiches, les résumés et les plateformes. Elle est gratuite et se règle une seule fois.</p><button class="btn" data-act="settings">Ouvrir les réglages</button></div>`;
  if (ui.addMode === 'swipe') return deckHtml();
  if (ui.addMode === 'ideas') return ideasHtml();
  if (ui.searchError) return `<p class="error" style="margin-top:18px">${esc(ui.searchError)}</p>`;
  if (!ui.results) return '<p class="dim" style="margin-top:18px">Recherche…</p>';
  if (!ui.results.length) return empty('Aucun résultat', 'Vérifie l’orthographe ou essaie le titre original.');
  return `${ui.query ? '' : '<h2 style="margin-top:22px">Suggestions</h2>'}<ul class="list">${ui.results.map((r) => resultRow(r)).join('')}</ul>`;
}
const inList = (r) => state.titles.find((t) => t.tmdb_id === r.tmdb_id && t.media_type === r.media_type);
function resultRow(r, extra = '') {
    const have = inList(r);
    const key = `${r.media_type}-${r.tmdb_id}`;
    return `<li><div class="row">${poster(r)}<div><h2>${esc(r.title)}</h2><p>${facts(r)}</p>${extra}${have ? `<p>${addedBy(have)}</p>` : ''}</div>${have
      ? `<button class="chip" id="see-${key}" data-act="open" data-id="${esc(have.id)}">Voir</button>`
      : `<button class="chip" id="add-${key}" data-act="add" data-type="${r.media_type}" data-id="${r.tmdb_id}" aria-label="Ajouter ${esc(r.title)}">Ajouter</button>`}</div></li>`;
}

function ideasHtml() {
  const g = ui.taste, any = g.people.length + g.themes.length;
  const has = (p) => g.people.some((x) => x.id === p.id);
  const options = ui.wish.trim() ? [
    ...parseWish(ui.wish).themes.filter((t) => !g.themes.includes(t.id)).map((t) => `<button class="chip" id="o-${t.id}" data-act="like" data-theme-id="${t.id}">+ ${t.label}</button>`),
    ...ui.found.filter((p) => !has(p)).map((p) => `<button class="chip" id="o-${p.id}" data-act="like" data-person="${p.id}" data-name="${esc(p.name)}">+ ${esc(p.name)}${p.known ? ` <span class="dim">(${esc(p.known)})</span>` : ''}</button>`),
  ] : [];
  const mine = [
    ...g.people.map((p) => `<button class="chip" id="t-${p.id}" aria-pressed="true" data-act="unlike" data-person="${p.id}" aria-label="Enlever ${esc(p.name)}">${esc(p.name)} ×</button>`),
    ...g.themes.map((id) => `<button class="chip" id="t-${id}" aria-pressed="true" data-act="unlike" data-theme-id="${id}" aria-label="Enlever ${themeOf(id).label}">${themeOf(id).label} ×</button>`),
  ];
  const more = THEMES.filter((t) => !g.themes.includes(t.id));
  const type = [['', 'Tout'], ['movie', 'Films'], ['tv', 'Séries']];
  const why = (c) => (c.like ? `Parce que vous aimez ${c.like}` : [...c.people, ...c.strong, ...c.weak].join(' + '));
  const plat = (c) => (c.providers ? where(c) : '');
  const list = ui.ideas?.filter((c) => !inList(c) || c.justAdded) || [];
  return `${options.length ? `<div class="chips options">${options.join('')}</div>` : ui.wish.trim().length > 2 && !ui.searching ? '<p class="dim small options">Rien trouvé à ce nom. Essaie un acteur, un réalisateur ou un thème.</p>' : ''}
    ${mine.length ? `<div class="chips options">${mine.join('')}</div>` : ''}
    <p class="label" style="margin-top:18px">Thèmes</p><div class="chips strip">${more.map((t) => `<button class="chip" id="th-${t.id}" data-act="like" data-theme-id="${t.id}">${t.label}</button>`).join('')}</div>
    <div class="seg mode" style="margin-top:18px">${type.map(([v, l]) => `<button id="it-${v}" data-act="ideaType" data-v="${v}" ${pressed(g.type === v)}>${l}</button>`).join('')}</div>
    <h2 style="margin-top:22px">${any ? 'Pour toi' : 'D’après vos titres préférés'}</h2>
    ${ui.ideasError ? `<p class="error" style="margin-top:12px">${esc(ui.ideasError)}</p>`
    : !ui.ideas ? '<p class="dim" style="margin-top:12px">Recherche d’idées…</p>'
      : !list.length ? empty('Pas d’idée pour l’instant', any ? 'Enlève un critère ou change de type.' : 'Indique un acteur ou un thème que tu aimes.')
        : `<ul class="list">${list.slice(0, ui.shown).map((c) => resultRow(c, `${plat(c)}<p class="why">${esc(why(c))}</p>${c.overview ? `<p class="clamp">${esc(c.overview)}</p>` : ''}`)).join('')}</ul>
          ${list.length > ui.shown ? '<button class="btn alt wide" id="more-ideas" data-act="moreIdeas">Voir plus d’idées</button>' : ''}`}`;
}

function viewGate() {
  const art = `<svg class="duo" width="104" height="64" viewBox="0 0 104 64" aria-hidden="true"><circle class="a" cx="32" cy="32" r="32"/><circle class="b" cx="72" cy="32" r="32"/></svg>`;
  if (ui.gate === 'house') {
    return `<div class="gate">${art}<h1>Votre liste</h1><p class="dim">La première personne crée la liste, la seconde la rejoint avec le code.</p>
      <form id="house"><div><label for="who">Ton prénom</label><input id="who" required maxlength="30" autocomplete="given-name"></div>
      <div><label for="code">Code d’invitation (si tu rejoins)</label><input id="code" autocapitalize="characters" autocomplete="off" spellcheck="false"></div>
      <p class="error" role="alert"></p><button class="btn" id="go">Continuer</button><button type="button" class="link" data-act="signout">Changer de compte</button></form></div>`;
  }
  const up = ui.gate === 'signup';
  return `<div class="gate">${art}<h1>Séance</h1><p class="dim">Les films et séries que vous voulez voir, à deux.</p>
    <form id="auth"><div><label for="email">E-mail</label><input id="email" type="email" required autocomplete="username"></div>
    <div><label for="password">Mot de passe</label><input id="password" type="password" required minlength="8" autocomplete="${up ? 'new-password' : 'current-password'}"></div>
    <p class="error" role="alert"></p><button class="btn" id="go">${up ? 'Créer mon compte' : 'Se connecter'}</button>
    <button type="button" class="link" data-act="gate" data-v="${up ? 'signin' : 'signup'}">${up ? 'J’ai déjà un compte' : 'Créer un compte'}</button></form></div>`;
}

const TABS = [['list', 'À voir', 'list'], ['night', 'Ce soir', 'dice'], ['add', 'Ajouter', 'plus'], ['seen', 'Vus', 'check'], ['rank', 'Top 5', 'top']];
let shownDeck = '';
function render() {
  if (drag || swipe) return; // ne pas redessiner sous le doigt
  if (!state) return paint(app, viewGate());
  // Pendant la recherche, seule la liste de résultats change : le clavier reste ouvert.
  if (ui.tab === 'add' && $('#results') && app.dataset.tab === 'add') {
    // Rien de neuf : on ne touche pas aux cartes, pour éviter tout clignotement.
    const html = resultsHtml();
    if (ui.addMode !== 'swipe' || html !== shownDeck) paint($('#results'), html);
    shownDeck = ui.addMode === 'swipe' ? html : '';
  }
  else {
    const head = { list: 'À voir', night: 'On regarde quoi ce soir ?', add: 'Ajouter', seen: 'Vus', rank: 'Classement' }[ui.tab];
    const view = { list: viewList, night: viewNight, add: viewAdd, seen: viewSeen, rank: viewRank }[ui.tab]();
    paint(app, `<header><h1>${head}</h1><button class="icon glass" id="gear" data-act="settings" aria-label="Réglages">${ICON.gear}</button></header>
      ${store.demo ? '<p class="note">Démo : personnes, notes et plateformes d’exemple. Rien n’est enregistré.</p>' : ''}
      ${state.offline ? '<p class="note">Hors ligne : voici la dernière version connue de la liste.</p>' : ''}
      ${!other() && ui.tab === 'list' ? `<div class="note">Invite la deuxième personne avec ce code : <span class="code">${esc(state.household.invite_code)}</span></div>` : ''}
      <main>${view}</main>
      <nav aria-label="Navigation"><div>${TABS.map(([v, l, i]) => `<button id="tab-${v}" data-act="tab" data-v="${v}" ${ui.tab === v ? 'aria-current="page"' : ''}>${ICON[i]}${l}</button>`).join('')}</div></nav>`);
    app.dataset.tab = ui.tab;
  }
  if (sheet.open) renderSheet();
}

// ---------- Fiche et réglages ----------
const closeBtn = `<button class="close glass" id="close" data-act="close" aria-label="Fermer">${ICON.close}</button>`;
function sheetTitle(t) {
  const me = state.uid, o = other(), p = t.providers || {}, seen = t.status === 'seen';
  const line = (label, ps) => (ps?.length ? `<div><dt>${label}</dt><dd>${ps.map((x) => (subs().includes(x.n) ? `<strong>${esc(x.n)}</strong>` : esc(x.n))).join(', ')}</dd></div>` : '');
  const plats = line('Abonnement', p.sub) + line('Gratuit', p.free) + line('Location', p.rent) + line('Achat', p.buy);
  const wish = `<section class="block"><h3>Ton envie</h3><div class="seg ${color(me)}">${[1, 2, 3].map((v) => `<button id="w${v}" data-act="wish" data-v="${v}" ${pressed(desireOf(t, me) === v)}>${WISH[v]}</button>`).join('')}</div>
    ${o ? `<p class="other"><span class="who ${color(o.id)}"></span>${esc(o.name)} : ${WISH[desireOf(t, o.id)] || 'pas encore d’avis'}</p>` : ''}</section>`;
  const note = `<section class="block"><h3>Ta note sur 10</h3><div class="seg ten ${color(me)}">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => `<button id="r${v}" data-act="rate" data-v="${v}" ${pressed(ratingOf(t, me) === v)}>${v}</button>`).join('')}</div>
    ${o ? `<p class="other"><span class="who ${color(o.id)}"></span>${esc(o.name)} : ${ratingOf(t, o.id) ? `${ratingOf(t, o.id)}/10` : 'pas encore de note'}${ratingOf(t, me) && ratingOf(t, o.id) ? `, soit ${average(t, ids()).toLocaleString('fr-FR')}/10 à vous deux` : ''}</p>` : ''}</section>`;
  return `${closeBtn}<div class="head">${poster(t, 'w342')}<div><h2 id="sheet-title">${esc(t.title)}</h2><p>${facts(t)}</p><p>${esc((t.genres || []).join(', '))}</p><p>${addedBy(t)}</p></div></div>
    ${seen ? note : wish}
    <section class="block"><h3>Où le voir</h3>${plats ? `<dl class="plats">${plats}</dl>` : '<p class="dim">Aucune plateforme connue en ce moment.</p>'}
      <p class="dim small">${store.demo ? 'Plateformes d’exemple.' : `Données JustWatch, vérifiées le ${new Date(t.providers_at).toLocaleDateString('fr-FR')}.`}${/^https:\/\//.test(p.link || '') ? ` <a href="${esc(p.link)}" target="_blank" rel="noopener">Voir les offres</a>` : ''}</p></section>
    ${t.overview ? `<section class="block"><h3>Résumé</h3><p>${esc(t.overview)}</p></section>` : ''}
    <div class="block stack">${seen ? '<button class="btn alt" id="status" data-act="status" data-v="todo">Remettre dans la liste à voir</button>' : '<button class="btn" id="status" data-act="status" data-v="seen">Marquer comme vu</button>'}
      ${ui.confirm ? `<p>Retirer ce titre pour vous deux ? Les envies et les notes seront effacées.</p><div class="pair"><button class="btn alt" id="keep" data-act="keep">Garder</button><button class="btn alt danger" id="remove" data-act="remove">Retirer</button></div>` : '<button class="link danger" id="ask" data-act="ask">Retirer de la liste</button>'}</div>`;
}
function sheetSettings() {
  const o = other(), all = platforms || [];
  const shown = allPlatforms ? all : [...new Set([...all.slice(0, 14), ...subs()])];
  return `${closeBtn}<h2 id="sheet-title" style="padding:18px 40px 0 0;font-size:27px">Réglages</h2>
    <section class="block"><h3>Vos abonnements</h3><p class="dim small" style="margin-bottom:10px">Partagés entre vous deux. Ils servent à repérer ce que vous pouvez regarder sans payer plus.</p>
      ${shown.length ? `<div class="chips">${shown.map((n, i) => `<button class="chip" id="sub-${i}" data-act="sub" data-v="${esc(n)}" ${pressed(subs().includes(n))}>${esc(n)}</button>`).join('')}</div>${!allPlatforms && all.length > 14 ? '<button class="link" id="more" data-act="more">Voir toutes les plateformes</button>' : ''}` : `<p>${tmdb ? 'Chargement des plateformes…' : 'Ajoute d’abord la clé TMDB ci-dessous.'}</p>`}</section>
    ${store.demo ? '' : `<section class="block"><h3>Clé TMDB</h3><form id="key-form" class="stack"><input id="tmdb-key" type="password" autocomplete="off" aria-label="Clé TMDB" value="${esc(state.household.tmdb_key)}"><button class="btn alt" id="key-go">Enregistrer la clé</button><p class="error" role="alert"></p></form></section>`}
    <section class="block"><h3>Vous</h3><form id="name-form" class="stack"><label for="my-name" style="margin:0">Ton prénom</label><input id="my-name" required maxlength="30" value="${esc(nameOf(state.uid))}"><button class="btn alt" id="name-go">Changer le prénom</button></form>
      <p style="margin-top:14px">${o ? `<span class="who ${color(o.id)}"></span>${esc(o.name)} partage cette liste avec toi.` : `Code d’invitation : <span class="code">${esc(state.household.invite_code)}</span>`}</p></section>
    ${store.demo ? '' : '<div class="block"><button class="link" data-act="signout">Se déconnecter</button></div>'}
    <p class="dim small block">Ce produit utilise l’API TMDB, mais n’est ni approuvé ni certifié par TMDB. Disponibilités fournies par JustWatch.</p>`;
}
function sheetChoose() {
  const all = sortTitles(contenders(), 'desire', ids()), n = ticked().length;
  return `${closeBtn}<h2 id="sheet-title" style="padding:18px 40px 0 0;font-size:27px">Titres en lice</h2>
    <p class="dim small" style="margin-top:8px">Coche seulement ceux entre lesquels vous hésitez. S’il manque un titre, élargis les filtres du tirage.</p>
    <div class="pair" style="margin-top:14px"><button class="btn alt" id="all-on" data-act="tickAll" data-v="on">Tout cocher</button><button class="btn alt" id="all-off" data-act="tickAll" data-v="off">Tout décocher</button></div>
    <ul class="list ticks">${all.map((t) => `<li><label class="tick" for="k-${esc(t.id)}"><input type="checkbox" id="k-${esc(t.id)}" data-tick="${esc(t.id)}" ${ui.off.has(t.id) ? '' : 'checked'}>${poster(t)}<span><strong>${esc(t.title)}</strong><span class="dim small">${facts(t)}</span></span>${duo(t)}</label></li>`).join('')}</ul>
    <div class="dock"><button class="btn wide" id="draw-these" data-act="drawThese" ${n ? '' : 'disabled'}>${n > 1 ? `Tirer au sort parmi ${n} titres` : n ? 'Garder ce titre' : 'Coche au moins un titre'}</button></div>`;
}
function renderSheet() {
  if (ui.sheet === 'choose') return paint(body, sheetChoose());
  const t = ui.sheet !== 'settings' && byId(ui.sheet);
  if (ui.sheet !== 'settings' && !t) return sheet.close();
  paint(body, t ? sheetTitle(t) : sheetSettings());
}
function open(what) {
  ui.sheet = what; ui.confirm = false;
  renderSheet();
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}
sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); });
sheet.addEventListener('close', () => document.body.append(toastEl));

// ---------- Données ----------
let loading = 0;
async function reload() {
  const n = ++loading;
  const next = await store.load();
  if (n !== loading) return; // une lecture plus récente est en cours
  const oldKey = state?.household.tmdb_key;
  state = next;
  if (!state) { ui.gate = 'house'; return render(); }
  if (demo) tmdb = demo.tmdb;
  else if (state.household.tmdb_key !== oldKey || (!tmdb && state.household.tmdb_key)) {
    tmdb = state.household.tmdb_key ? createTmdb(state.household.tmdb_key, cfg.REGION) : null;
    platforms = null;
  }
  render();
}
async function save(work, done) {
  try { await work(); await reload(); if (done) toast(done); return true; } catch (err) { toast(err.message); return false; }
}
const mustDetail = (type, id) => { if (!tmdb) throw new Error('Il manque la clé TMDB.'); return tmdb.details(type, id); };

let ctrl, searchTimer;
async function search() {
  if (!tmdb) return;
  ctrl?.abort();
  const mine = ctrl = new AbortController();
  ui.searchError = '';
  try {
    const q = ui.query.trim();
    const found = await (q ? tmdb.search(q, mine.signal) : tmdb.suggestions());
    if (mine !== ctrl) return;
    ui.results = found;
  } catch (err) {
    if (mine !== ctrl || err.name === 'AbortError') return;
    ui.searchError = err instanceof TypeError ? 'Pas de connexion. Réessaie dans un instant.' : err.message;
  }
  if (state && ui.tab === 'add') render();
}
// ---------- Découvrir ----------
const startAdd = () => ({ ideas: findIdeas, swipe: loadDeck, search })[ui.addMode]();
const newDeck = (src) => ({ src, cards: [], page: 0, end: false, loading: false, error: '' });
// Les refus sont propres à chacun et restent sur son téléphone.
const passedKey = () => `seance-refus-${state.uid}`;
let passed = null, swipe = null, swipedAt = 0;
function loadPassed() {
  if (passed) return;
  passed = new Set();
  try { if (!store.demo) passed = new Set(JSON.parse(localStorage.getItem(passedKey())) || []); } catch { /* refus non mémorisés */ }
}
function savePassed() {
  try { if (!store.demo) localStorage.setItem(passedKey(), JSON.stringify([...passed].slice(-3000))); } catch { /* facultatif */ }
}
async function loadDeck() {
  loadPassed();
  const d = ui.deck;
  d.cards = d.cards.filter((c) => !inList(c));
  if (!tmdb || d.loading || d.end || d.cards.length > 4) return render();
  Object.assign(d, { loading: true, error: '' });
  render();
  // Vos mieux notés d'abord, puis vos envies, puis le reste de la bibliothèque.
  const heart = (t) => average(t, ids()) || ids().reduce((s, i) => s + desireOf(t, i), 0) * 1.2;
  const likes = [...state.titles].sort((a, b) => heart(b) - heart(a));
  try {
    // Beaucoup de titres déjà vus passer : on tourne quelques pages avant de renoncer.
    for (let n = 0; n < 4 && d.cards.length < 6 && !d.end; n++) {
      const groups = await tmdb.discover({ src: d.src, likes, page: ++d.page });
      if (d !== ui.deck) return;
      if (!groups.some((g) => g.length)) d.end = true;
      d.cards.push(...mixDeck(groups, [...passed, ...state.titles.map(keyOf), ...d.cards.map(keyOf)]));
    }
  } catch (err) {
    d.page--;
    d.error = err instanceof TypeError ? 'Pas de connexion. Réessaie dans un instant.' : err.message;
  }
  d.loading = false;
  if (d === ui.deck) { render(); fillCards(); }
}
// Durée et plateformes des prochaines cartes, chargées un peu en avance.
async function fillCards() {
  const d = ui.deck, next = d.cards.slice(0, 3).filter((c) => !c.providers && !c.asked);
  await Promise.all(next.map(async (c) => {
    c.asked = true;
    try { Object.assign(c, await tmdb.details(c.media_type, c.tmdb_id)); } catch { c.asked = false; }
  }));
  if (next.length && d === ui.deck && ui.tab === 'add' && ui.addMode === 'swipe') render();
}
function deckHtml() {
  const d = ui.deck, cards = d.cards.slice(0, 3);
  const chips = [['', 'Pour vous'], ['list', 'Selon votre liste'], ['trend', 'Tendances'], ['fresh', 'Nouveautés']];
  const card = (c, i) => `<article class="swipe" style="z-index:${3 - i};--i:${i}" ${i ? 'aria-hidden="true"' : `data-act="full" data-key="${keyOf(c)}"`}>${poster(c, 'w500')}
    ${i ? '' : `<span class="stamp yes">${ICON.check}</span><span class="stamp no">${ICON.close}</span>
    <div class="info${ui.full ? ' full' : ''}"><p class="glass-tag">${esc(c.why)}</p><h2>${esc(c.title)}</h2><p>${facts(c)}</p>${c.providers ? `<p>${esc(names((included(c, subs()).length ? included(c, subs()) : c.providers.sub).slice(0, 2)) || (c.providers.rent.length || c.providers.buy.length ? 'Location ou achat' : 'Pas encore sur une plateforme'))}</p>` : ''}
      ${c.overview ? `${ui.full ? `<p class="plot">${esc(c.overview)}</p>` : ''}<button class="more" id="full" data-act="full" aria-expanded="${ui.full}">${ui.full ? 'Réduire' : 'Lire le résumé'}</button>` : ''}</div>`}</article>`;
  const body = d.error && !cards.length ? `<div class="empty"><h2>Impossible de charger</h2><p>${esc(d.error)}</p><button class="btn" data-act="retryDeck">Réessayer</button></div>`
    : cards.length ? `<div class="deck">${cards.map(card).join('')}</div>`
      : d.loading || !d.end ? '<div class="deck"><p class="dim wait">Préparation des cartes…</p></div>'
        : `<div class="empty"><h2>Tu as fait le tour</h2><p>Reviens plus tard pour les prochaines sorties, ou change de sélection.</p>${passed?.size ? '<button class="btn alt" data-act="forget">Revoir les titres refusés</button>' : ''}</div>`;
  return `<div class="chips strip">${chips.map(([v, l]) => `<button class="chip" id="src-${v}" data-act="src" data-v="${v}" ${pressed(d.src === v)}>${l}</button>`).join('')}</div>${body}
    ${cards.length || ui.last ? `<div class="throw"><button class="glass big" id="no" data-act="no" aria-label="Non, passer ce titre" ${cards.length ? '' : 'disabled'}>${ICON.close}</button><button class="glass" id="undo" data-act="undo" aria-label="Annuler le dernier choix" ${ui.last ? '' : 'disabled'}>${ICON.undo}</button><button class="glass big" id="yes" data-act="yes" aria-label="Oui, ajouter à la bibliothèque" ${cards.length ? '' : 'disabled'}>${ICON.plus}</button></div>` : ''}`;
}
const tilt = (x) => `translateX(${x}px) rotate(${x / 20}deg)`;
async function throwCard(dir, from = 0) {
  const d = ui.deck, c = d.cards[0], el = $('.swipe[data-key]');
  if (!c || !el || swipe?.flying) return;
  swipe = { flying: true };
  el.classList.add(dir > 0 ? 'to-yes' : 'to-no');
  if (!calm.matches) {
    await el.animate([{ transform: tilt(from) }, { transform: tilt(dir * (innerWidth + 120)) }], { duration: 300, easing: 'cubic-bezier(.4,0,.7,.6)', fill: 'forwards' }).finished.catch(() => {});
  }
  swipe = null; swipedAt = Date.now(); ui.full = false;
  d.cards.shift();
  const last = ui.last = { c, dir };
  if (dir < 0) { passed.add(keyOf(c)); savePassed(); }
  render();
  loadDeck().then(fillCards);
  if (dir > 0) {
    last.job = (async () => {
      try {
        const full = c.providers ? c : await mustDetail(c.media_type, c.tmdb_id);
        const { tmdb_id, media_type, title, year, poster_path, overview, runtime = null, seasons = null, genres, providers } = full;
        await store.add({ tmdb_id, media_type, title, year, poster_path, overview, runtime, seasons, genres, providers, providers_at: new Date().toISOString() });
        toast(`${c.title} est dans votre liste.`);
        await reload();
      } catch (err) {
        if (ui.last === last) ui.last = null;
        // Échec : la carte revient, rien n'est perdu.
        if (d === ui.deck && !inList(c)) d.cards.unshift(c);
        toast(err.message); render();
      }
    })();
  }
}
async function undoCard() {
  const last = ui.last;
  if (!last || swipe) return;
  ui.last = null;
  if (last.dir < 0) { passed.delete(keyOf(last.c)); savePassed(); } else {
    await last.job;
    const t = inList(last.c);
    if (!t) return render();
    if (!await save(() => store.remove(t.id))) { ui.last = last; return render(); }
  }
  ui.deck.cards = [last.c, ...ui.deck.cards.filter((c) => keyOf(c) !== keyOf(last.c))];
  render();
  const el = $('.swipe[data-key]');
  if (el && !calm.matches) el.animate([{ transform: tilt(last.dir * innerWidth) }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' });
}
document.addEventListener('pointerdown', (e) => {
  const el = e.target.closest('.swipe[data-key]');
  if (!el || swipe || e.button || !e.isPrimary) return;
  swipe = { id: e.pointerId, el, x: e.clientX, y: e.clientY, t: e.timeStamp, dx: 0, on: false };
});
document.addEventListener('pointermove', (e) => {
  const s = swipe;
  if (!s || e.pointerId !== s.id) return;
  s.dx = e.clientX - s.x;
  if (!s.on) {
    if (Math.abs(s.dx) < 8 || Math.abs(s.dx) < Math.abs(e.clientY - s.y)) return;
    s.on = true;
    s.el.setPointerCapture(s.id);
  }
  s.el.style.transform = tilt(s.dx);
  s.el.style.setProperty('--yes', Math.max(0, Math.min(1, s.dx / 90)));
  s.el.style.setProperty('--no', Math.max(0, Math.min(1, -s.dx / 90)));
});
function letGo(e, keep) {
  const s = swipe;
  if (!s || e.pointerId !== s.id) return;
  swipe = null;
  if (!s.on) return render();
  swipedAt = Date.now();
  const speed = s.dx / Math.max(1, e.timeStamp - s.t); // px/ms : un geste vif suffit
  if (keep && (Math.abs(s.dx) > 95 || (Math.abs(speed) > 0.55 && Math.abs(s.dx) > 35))) return throwCard(Math.sign(s.dx), s.dx);
  s.el.style.transform = ''; s.el.style.removeProperty('--yes'); s.el.style.removeProperty('--no');
  if (!calm.matches) s.el.animate([{ transform: tilt(s.dx) }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.2,1.3,.4,1)' });
}
document.addEventListener('pointerup', (e) => letGo(e, true));
document.addEventListener('pointercancel', (e) => letGo(e, false));
document.addEventListener('keydown', (e) => {
  if (ui.tab !== 'add' || ui.addMode !== 'swipe' || sheet.open || !$('.swipe[data-key]')) return;
  if (e.key === 'ArrowLeft') throwCard(-1); else if (e.key === 'ArrowRight') throwCard(1);
});

// ---------- Idées ----------
const TASTE = 'seance-gouts';
try {
  const g = JSON.parse(localStorage.getItem(TASTE));
  if (g) ui.taste = { people: g.people || [], themes: (g.themes || []).filter(themeOf), type: g.type || '' };
} catch { /* goûts non mémorisés sur cet appareil */ }
let ideaRun = 0;
async function findIdeas() {
  if (!tmdb) return;
  const run = ++ideaRun;
  try { if (!store.demo) localStorage.setItem(TASTE, JSON.stringify(ui.taste)); } catch { /* facultatif */ }
  Object.assign(ui, { ideas: null, ideasError: '', shown: 8 });
  render();
  // Sans critère : on part de ce que vous avez le mieux noté, puis de vos envies.
  const likes = [...sortTitles(state.titles.filter((t) => average(t, ids()) >= 7), 'rating', ids()),
    ...sortTitles(state.titles.filter((t) => t.status === 'todo' && bothKeen(t, ids())), 'desire', ids())];
  try {
    const found = await tmdb.ideas({ ...ui.taste, likes });
    if (run !== ideaRun) return;
    ui.ideas = found;
    render();
    await platformsOfIdeas(run);
  } catch (err) {
    if (run !== ideaRun) return;
    ui.ideasError = err instanceof TypeError ? 'Pas de connexion. Réessaie dans un instant.' : err.message;
    render();
  }
}
// Durée et plateformes, seulement pour les idées affichées.
async function platformsOfIdeas(run) {
  const todo = ui.ideas.filter((c) => !inList(c)).slice(0, ui.shown).filter((c) => !c.providers);
  await Promise.all(todo.map(async (c) => {
    try { const { providers, runtime, seasons } = await tmdb.details(c.media_type, c.tmdb_id); Object.assign(c, { providers, runtime, seasons }); } catch { /* ligne affichée sans plateforme */ }
  }));
  if (run === ideaRun && ui.tab === 'add' && ui.addMode === 'ideas') render();
}
let wishRun = 0;
async function findPeople() {
  const run = ++wishRun, { name } = parseWish(ui.wish);
  let found = [];
  if (tmdb && name.length > 2) { try { found = await tmdb.people(name); } catch { /* les thèmes restent proposés */ } }
  if (run !== wishRun) return;
  ui.found = found; ui.searching = false;
  if (state && ui.tab === 'add') render();
}

async function loadPlatforms() {
  if (platforms || !tmdb) return;
  try { platforms = await tmdb.platforms(); } catch (err) { return toast(err.message); }
  if (sheet.open && ui.sheet === 'settings') renderSheet();
}
// Les catalogues bougent : on revérifie les plateformes tous les 3 jours.
async function refreshProviders() {
  if (!tmdb || store.demo || state?.offline) return;
  const old = state.titles.filter((t) => t.status === 'todo' && Date.now() - new Date(t.providers_at) > 3 * 864e5)
    .sort((a, b) => (a.providers_at < b.providers_at ? -1 : 1)).slice(0, 30);
  for (const t of old) {
    try {
      const d = await tmdb.details(t.media_type, t.tmdb_id);
      await store.update(t.id, {
        providers: d.providers, runtime: d.runtime, seasons: d.seasons, poster_path: d.poster_path, providers_at: new Date().toISOString(),
      });
    } catch { break; } // sans gravité : nouvel essai à la prochaine ouverture
  }
  if (old.length) await reload();
}

let watching = false;
async function enter() {
  await reload();
  if (!state) return;
  if (!watching) {
    watching = true;
    let t;
    store.watch(() => { clearTimeout(t); t = setTimeout(() => state && reload().catch(() => {}), 250); });
  }
  refreshProviders().catch(() => {});
}

// ---------- Actions ----------
const act = {
  tab({ v }) {
    ui.tab = v; ui.pick = null; ui.editing = false; app.dataset.tab = '';
    if (v === 'add') { ui.query = ui.wish = ''; ui.results = null; ui.found = []; }
    render(); scrollTo(0, 0);
    if (v === 'add') startAdd();
  },
  mode({ v }) { ui.addMode = v; app.dataset.tab = ''; render(); startAdd(); },
  src({ v }) { ui.deck = newDeck(v); ui.last = null; render(); return loadDeck(); },
  full() { if (Date.now() - swipedAt > 350) { ui.full = !ui.full; render(); } },
  no() { return throwCard(-1); },
  yes() { return throwCard(1); },
  undo() { return undoCard(); },
  retryDeck() { return loadDeck(); },
  forget() { passed.clear(); savePassed(); ui.deck = newDeck(ui.deck.src); render(); return loadDeck(); },
  like({ themeId, person, name }) {
    const g = ui.taste;
    if (themeId) g.themes.push(themeId); else g.people.push({ id: Number(person), name });
    // On vide le champ quand tout ce qu'il proposait est choisi (ou dès qu'une personne l'est, sans thème restant).
    const left = parseWish(ui.wish).themes.some((t) => !g.themes.includes(t.id)) || (!person && ui.found.length && !ui.found.some((p) => g.people.some((x) => x.id === p.id)));
    if (!left) { ui.wish = ''; ui.found = []; const w = $('#wish'); if (w) w.value = ''; }
    return findIdeas();
  },
  unlike({ themeId, person }) {
    const g = ui.taste;
    g.themes = g.themes.filter((x) => x !== themeId);
    g.people = g.people.filter((p) => String(p.id) !== person);
    return findIdeas();
  },
  ideaType({ v }) { ui.taste.type = v; return findIdeas(); },
  moreIdeas() { ui.shown += 8; render(); return platformsOfIdeas(ideaRun); },
  choose() { open('choose'); },
  tickAll({ v }) { ui.off = new Set(v === 'off' ? state.titles.map((t) => t.id) : []); ui.pick = null; render(); },
  drawThese() { sheet.close(); act.draw(); },
  show({ v }) { ui.show = v; render(); },
  night({ key, v }) { ui.night[key] = key === 'max' ? Number(v) : v; ui.pick = null; render(); },
  draw() { ui.pick = draw(ticked(), ids(), ui.pick)?.id; render(); scrollTo(0, 0); },
  open({ id }) { open(id); },
  close() { sheet.close(); },
  rankWho({ v }) { ui.rankWho = v; ui.editing = false; render(); },
  rankType({ v }) { ui.rankType = v; render(); },
  edit() { ui.editing = !ui.editing; render(); },
  step({ id, by }) {
    const list = orderOf(me()), i = list.findIndex((t) => t.id === id);
    glide(() => { setOrder(moved(list, i, i + Number(by))); render(); });
  },
  resetRank() { glide(() => { setOrder([]); render(); }); toast('Classement remis dans l’ordre de tes notes.'); },
  settings() { open('settings'); loadPlatforms(); },
  more() { allPlatforms = true; renderSheet(); },
  wish({ v }) { const id = ui.sheet; return save(() => store.vote(id, { desire: Number(v) })); },
  rate({ v }) {
    const id = ui.sheet, n = Number(v);
    // Retoucher la même note l'efface.
    return save(() => store.vote(id, { rating: ratingOf(byId(id), state.uid) === n ? null : n }));
  },
  status({ v }) {
    const id = ui.sheet;
    return save(() => store.update(id, { status: v, watched_at: v === 'seen' ? new Date().toISOString() : null }),
      v === 'seen' ? 'Marqué comme vu. Tu peux mettre ta note.' : 'Remis dans la liste à voir.');
  },
  ask() { ui.confirm = true; renderSheet(); },
  keep() { ui.confirm = false; renderSheet(); },
  remove() { const id = ui.sheet; return save(() => store.remove(id), 'Titre retiré.'); },
  sub({ v }) {
    const has = subs().includes(v);
    return save(() => store.settings({ subs: has ? subs().filter((x) => x !== v) : [...subs(), v] }));
  },
  add: ({ type, id }) => save(async () => {
    const idea = ui.ideas?.find((c) => c.media_type === type && c.tmdb_id === Number(id));
    await store.add({ ...await mustDetail(type, Number(id)), providers_at: new Date().toISOString() });
    if (idea) idea.justAdded = true; // reste à l'écran, avec « Voir »
  }, 'Ajouté à votre liste.'),
  gate({ v }) { ui.gate = v; render(); },
  async signout() { await store.signOut(); location.reload(); },
};
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled) return;
  const r = act[b.dataset.act](b.dataset);
  if (r?.then) { b.disabled = true; await r; b.disabled = false; }
});
document.addEventListener('change', (e) => {
  const { id, value, checked } = e.target;
  const tick = e.target.dataset.tick;
  if (tick) { ui.off[checked ? 'delete' : 'add'](tick); ui.pick = null; return render(); }
  if (id === 'sort') ui.sort = value;
  else if (id === 'by') ui.by = value;
  else if (id === 'seen-sort') ui.seenSort = value;
  else if (id === 'genre') { ui.night.genre = value; ui.pick = null; } else if (id === 'mine') { ui.night.mine = checked; ui.pick = null; } else return;
  render();
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'wish') {
    ui.wish = e.target.value; ui.searching = true;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(findPeople, 300);
    return;
  }
  if (e.target.id !== 'q') return;
  ui.query = e.target.value;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(search, 300);
});
document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, val = (id) => $('#' + id).value.trim(), error = f.querySelector('.error');
  const go = f.querySelector('button:not([type=button])');
  if (error) error.textContent = '';
  go.disabled = true;
  try {
    if (f.id === 'auth') {
      await store[ui.gate === 'signup' ? 'signUp' : 'signIn'](val('email'), $('#password').value);
      await enter();
    } else if (f.id === 'house') {
      await (val('code') ? store.join(val('code'), val('who')) : store.create(val('who')));
      await enter();
    } else if (f.id === 'name-form') {
      await save(() => store.rename(val('my-name')), 'Prénom changé.');
    } else if (f.id === 'key-form') {
      const key = val('tmdb-key');
      if (key) await createTmdb(key, cfg.REGION).platforms(); // refuse une clé invalide
      await save(() => store.settings({ tmdb_key: key }), 'Clé enregistrée pour vous deux.');
      loadPlatforms();
    }
  } catch (err) {
    const msg = err instanceof TypeError ? 'Pas de connexion. Réessaie dans un instant.' : err.message;
    if (error?.isConnected) error.textContent = msg; else toast(msg);
  }
  go.disabled = false;
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) flushRank();
  if (!document.hidden && state && !store.demo) reload().catch(() => {});
});

// ---------- Démarrage ----------
try {
  if (cfg.SUPABASE_URL && cfg.SUPABASE_KEY) {
    store = await (await import('./store.js')).createStore(cfg.SUPABASE_URL, cfg.SUPABASE_KEY);
  } else {
    demo = (await import('./demo.js')).createDemo();
    store = demo.store;
    ui.taste = { people: [{ id: 1, name: 'Denzel Washington' }], themes: ['mafia'], type: '' };
  }
  if (await store.session()) await enter(); else render();
} catch (err) {
  paint(app, `<div class="empty"><h2>L’app n’a pas pu s’ouvrir</h2><p>${esc(err.message)}</p><button class="btn" onclick="location.reload()">Réessayer</button></div>`);
}
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
