// Fonctions pures : aucune dépendance au réseau ni au DOM (testées dans tests/).

// Les offres « avec pub » sont le même abonnement pour nous.
export const cleanProvider = (name) =>
  name.replace(/\s+(standard|basic|essentiel)?\s*(with ads|avec (la )?pub(licité)?s?)$/i, '').trim();

const list = (arr = []) => {
  const seen = new Map();
  for (const p of arr) {
    const n = cleanProvider(p.provider_name);
    if (!seen.has(n)) seen.set(n, { n, l: p.logo_path || null });
  }
  return [...seen.values()];
};

// Réponse TMDB « watch/providers » -> ce qu'on stocke.
export function parseProviders(results, region) {
  const r = results?.[region];
  if (!r) return { link: null, sub: [], free: [], rent: [], buy: [] };
  const sub = list([...(r.flatrate || []), ...(r.ads || []).filter((p) => cleanProvider(p.provider_name) !== p.provider_name)]);
  const names = new Set(sub.map((p) => p.n));
  const free = list([...(r.free || []), ...(r.ads || [])]).filter((p) => !names.has(p.n));
  return { link: r.link || null, sub, free, rent: list(r.rent), buy: list(r.buy) };
}

// Titre regardable sans payer de supplément, avec les abonnements du foyer ?
export function included(title, subs) {
  const p = title.providers || {};
  const mine = new Set(subs);
  return [...(p.sub || []).filter((x) => mine.has(x.n)), ...(p.free || [])];
}

export const desireOf = (t, uid) => t.votes?.[uid]?.desire || 0;
export const ratingOf = (t, uid) => t.votes?.[uid]?.rating || 0;

// Envie commune : le moins motivé des deux compte d'abord, puis la somme.
export function compareDesire(ids) {
  return (a, b) => {
    const s = (t) => { const d = ids.map((i) => desireOf(t, i)); return [Math.min(...d), d.reduce((x, y) => x + y, 0)]; };
    const [am, as] = s(a), [bm, bs] = s(b);
    return bm - am || bs - as || (a.created_at < b.created_at ? 1 : -1);
  };
}

export const bothKeen = (t, ids) => ids.length > 1 && ids.every((i) => desireOf(t, i) >= 2);

export function sortTitles(titles, mode, ids) {
  const by = {
    desire: compareDesire(ids),
    recent: (a, b) => (a.created_at < b.created_at ? 1 : -1),
    short: (a, b) => (a.runtime || 9999) - (b.runtime || 9999),
    seen: (a, b) => ((a.watched_at || '') < (b.watched_at || '') ? 1 : -1),
    rating: (a, b) => average(b, ids) - average(a, ids),
  };
  return [...titles].sort(by[mode]);
}

export function average(t, ids) {
  const r = ids.map((i) => ratingOf(t, i)).filter(Boolean);
  return r.length ? r.reduce((a, b) => a + b, 0) / r.length : 0;
}

export function tonight(titles, f, subs) {
  return titles.filter((t) => t.status === 'todo'
    && (!f.type || t.media_type === f.type)
    && (!f.genre || (t.genres || []).includes(f.genre))
    // Durée inconnue : on écarte seulement si une limite est demandée.
    && (!f.max || (t.runtime && t.runtime <= f.max))
    && (!f.mine || included(t, subs).length > 0));
}

// Tirage pondéré : plus vous en avez envie tous les deux, plus ça sort.
export function draw(candidates, ids, lastId, random = Math.random) {
  const pool = candidates.length > 1 ? candidates.filter((t) => t.id !== lastId) : candidates;
  if (!pool.length) return null;
  const w = pool.map((t) => ids.reduce((s, i) => s + [1.5, 0.25, 2, 4][desireOf(t, i)], 0));
  let x = random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) if ((x -= w[i]) < 0) return pool[i];
  return pool[pool.length - 1];
}

// Idées de titres. Chaque candidat porte ses raisons : people (noms), strong (thème
// confirmé par mot-clé), weak (thème plausible d'après le genre).
export function rankIdeas(candidates, { people = [], themes = [] } = {}) {
  // Note pondérée : un 9/10 donné par 12 personnes ne passe pas devant un classique.
  const quality = (c) => ((c.votes_n || 0) * (c.score || 0) + 500 * 6.5) / ((c.votes_n || 0) + 500);
  const fit = (c) => 10 * c.people.length + 6 * c.strong.length + 3 * c.weak.length + quality(c);
  return candidates
    .filter((c) => (!people.length || c.people.length) && (!themes.length || c.strong.length + c.weak.length))
    .sort((a, b) => fit(b) - fit(a));
}

export function duration(min) {
  if (!min) return '';
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h} h${m ? ' ' + String(m).padStart(2, '0') : ''}` : `${m} min`;
}

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ---------- Classement ----------
// Ordre d'une personne : son ordre manuel, où les titres pas encore placés s'insèrent selon la note.
// Les titres ni notés ni placés n'y figurent pas.
export function rankOf(titles, uid, ranking = []) {
  const byId = new Map(titles.map((t) => [t.id, t]));
  const order = ranking.map((id) => byId.get(id)).filter(Boolean);
  const placed = new Set(ranking);
  const fresh = titles.filter((t) => !placed.has(t.id) && ratingOf(t, uid))
    .sort((a, b) => ratingOf(b, uid) - ratingOf(a, uid) || ((a.watched_at || '') < (b.watched_at || '') ? 1 : -1));
  for (const t of fresh) {
    const i = order.findIndex((o) => ratingOf(o, uid) < ratingOf(t, uid));
    order.splice(i < 0 ? order.length : i, 0, t);
  }
  return order;
}
// Classement à deux : moyenne des places. Un titre classé par une seule personne garde sa place.
export function mixRanks(orders) {
  const seen = new Map();
  for (const order of orders) order.forEach((t, i) => seen.set(t, [...(seen.get(t) || []), i]));
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  return [...seen].sort(([ta, a], [tb, b]) => mean(a) - mean(b) || b.length - a.length
    || average(tb, Object.keys(tb.votes || {})) - average(ta, Object.keys(ta.votes || {}))).map(([t]) => t);
}
export function moved(list, from, to) {
  const next = [...list];
  next.splice(Math.max(0, Math.min(list.length - 1, to)), 0, ...next.splice(from, 1));
  return next;
}

// ---------- Découvrir ----------
export const keyOf = (t) => `${t.media_type}-${t.tmdb_id}`;
// Alterne les sources (votre liste, tendances, nouveautés) sans doublon ni titre déjà connu.
export function mixDeck(groups, known) {
  const out = [], seen = new Set(known);
  for (let i = 0; groups.some((g) => i < g.length); i++) {
    for (const g of groups) {
      const c = g[i];
      if (c && !seen.has(keyOf(c))) { seen.add(keyOf(c)); out.push(c); }
    }
  }
  return out;
}
