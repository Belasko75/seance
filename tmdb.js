import { parseProviders, cleanProvider, rankIdeas } from './logic.js';
import { themeOf } from './themes.js';

const API = 'https://api.themoviedb.org/3';
export const image = (path, size = 'w342') => (path ? `https://image.tmdb.org/t/p/${size}${path}` : null);

const year = (d) => (d ? Number(d.slice(0, 4)) || null : null);
const brief = (r, type) => ({
  tmdb_id: r.id,
  media_type: type || r.media_type,
  title: r.title || r.name,
  year: year(r.release_date || r.first_air_date),
  poster_path: r.poster_path || null,
  overview: r.overview || '',
});
// Talk-shows, journaux et téléréalité encombrent les filmographies.
const NOISE = [10767, 10763, 10764];
const keywordIds = new Map();

export function createTmdb(key, region) {
  // Accepte la « clé d'API » courte (v3) comme le long « jeton d'accès » (v4).
  const v4 = key.length > 60;
  async function get(path, params = {}, signal) {
    const url = new URL(API + path);
    url.search = new URLSearchParams({ language: 'fr-FR', ...params, ...(v4 ? {} : { api_key: key }) });
    const res = await fetch(url, { signal, headers: v4 ? { Authorization: `Bearer ${key}` } : {} });
    if (res.status === 401) throw new Error('La clé TMDB est refusée. Vérifie-la dans les réglages.');
    if (!res.ok) throw new Error('TMDB ne répond pas. Réessaie dans un instant.');
    return res.json();
  }
  const multi = (d) => d.results.filter((r) => r.media_type === 'movie' || r.media_type === 'tv').map((r) => brief(r));

  return {
    search: async (query, signal) => multi(await get('/search/multi', { query, include_adult: 'false' }, signal)),
    suggestions: async () => multi(await get('/trending/all/week')),
    async details(type, id) {
      const d = await get(`/${type}/${id}`, { append_to_response: 'watch/providers' });
      return {
        ...brief(d, type),
        runtime: (type === 'movie' ? d.runtime : d.episode_run_time?.[0] || d.last_episode_to_air?.runtime) || null,
        seasons: type === 'tv' ? d.number_of_seasons || null : null,
        genres: (d.genres || []).map((g) => g.name),
        providers: parseProviders(d['watch/providers']?.results, region),
      };
    },
    async people(query, signal) {
      const d = await get('/search/person', { query, include_adult: 'false' }, signal);
      return d.results.slice(0, 4).map((p) => ({
        id: p.id, name: p.name, known: (p.known_for || []).map((k) => k.title || k.name).filter(Boolean).slice(0, 2).join(', '),
      }));
    },
    // people : [{id, name}], themes : ids de themes.js, likes : titres que vous avez aimés.
    async ideas({ people, themes, type, likes = [] }) {
      const types = type ? [type] : ['movie', 'tv'];
      const found = new Map();
      const put = (r, mt) => {
        const k = `${mt}-${r.id}`;
        if (!found.has(k)) {
          found.set(k, { ...brief(r, mt), gids: r.genre_ids || [], score: r.vote_average, votes_n: r.vote_count, people: [], strong: [], weak: [], like: null });
        }
        return found.get(k);
      };
      const mark = (list, v) => { if (!list.includes(v)) list.push(v); };

      if (!people.length && !themes.length) {
        await Promise.all(likes.filter((l) => types.includes(l.media_type)).slice(0, 6).map(async (l) => {
          const d = await get(`/${l.media_type}/${l.tmdb_id}/recommendations`);
          for (const r of d.results) put(r, l.media_type).like ||= l.title;
        }));
        return rankIdeas([...found.values()].filter((c) => c.votes_n >= 100));
      }

      await Promise.all(people.map(async (p) => {
        const d = await get(`/person/${p.id}/combined_credits`);
        const played = d.cast.filter((r) => !/^(self|himself|herself|lui-même|elle-même)\b/i.test(r.character || ''));
        const made = d.crew.filter((r) => r.job === 'Director' || r.job === 'Creator');
        for (const r of [...played, ...made]) {
          if (types.includes(r.media_type) && !(r.genre_ids || []).some((g) => NOISE.includes(g))) mark(put(r, r.media_type).people, p.name);
        }
      }));

      await Promise.all(themes.map(themeOf).flatMap((th) => types.map(async (mt) => {
        const genres = mt === 'movie' ? th.m : th.t;
        const kws = (await Promise.all(th.kw.map(async (w) => {
          if (!keywordIds.has(w)) {
            const d = await get('/search/keyword', { query: w });
            keywordIds.set(w, d.results.find((x) => x.name.toLowerCase() === w)?.id || null);
          }
          return keywordIds.get(w);
        }))).filter(Boolean);
        const base = kws.length ? { with_keywords: kws.join('|') } : genres.length ? { with_genres: genres.join('|') } : null;
        if (base) {
          const q = { ...base, include_adult: 'false', sort_by: 'vote_count.desc' };
          // Avec une personne, on cherche directement ses titres sur ce thème ; TMDB ne le permet que pour les films.
          const asks = people.length && mt === 'movie'
            ? people.map((p) => ({ ...q, with_people: p.id }))
            : [1, 2, 3].map((page) => ({ ...q, page }));
          for (const d of await Promise.all(asks.map((a) => get(`/discover/${mt}`, a)))) {
            for (const r of d.results) {
              if (!people.length || found.has(`${mt}-${r.id}`)) mark(put(r, mt).strong, th.label);
            }
          }
        }
        for (const c of found.values()) {
          if (c.media_type === mt && !c.strong.includes(th.label) && c.gids.some((g) => genres.includes(g))) mark(c.weak, th.label);
        }
      })));
      return rankIdeas([...found.values()].filter((c) => c.votes_n >= 40), { people, themes });
    },
    // Cartes à trier : un tableau par source. likes : titres de votre bibliothèque.
    async discover({ src, likes, page }) {
      const iso = (days) => new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
      const pick = (rs, why, mt) => rs.filter((r) => ['movie', 'tv'].includes(mt || r.media_type) && r.poster_path && !(r.genre_ids || []).some((g) => NOISE.includes(g)))
        .map((r) => ({ ...brief(r, mt), why }));
      const sources = {
        // 5 titres de la bibliothèque par page, en alternant leurs recommandations.
        async list() {
          const base = likes.slice((page - 1) * 5, page * 5);
          const all = await Promise.all(base.map(async (l) => pick((await get(`/${l.media_type}/${l.tmdb_id}/recommendations`)).results, `Dans l’esprit de ${l.title}`, l.media_type)));
          return Array.from({ length: 20 }, (_, i) => all.map((g) => g[i])).flat().filter(Boolean);
        },
        trend: async () => pick((await get('/trending/all/week', { page })).results, 'Tendance de la semaine'),
        async fresh() {
          const q = { page, sort_by: 'popularity.desc', include_adult: 'false' };
          const [m, t] = await Promise.all([
            get('/discover/movie', { ...q, region, with_release_type: '2|3|4', 'release_date.gte': iso(75), 'release_date.lte': iso(0) }),
            get('/discover/tv', { ...q, 'first_air_date.gte': iso(120), 'first_air_date.lte': iso(0) }),
          ]);
          const [ms, ts] = [pick(m.results, 'Nouveau film', 'movie'), pick(t.results, 'Nouvelle série', 'tv')];
          return ms.flatMap((x, i) => [x, ts[i]]).concat(ts.slice(ms.length)).filter(Boolean);
        },
      };
      return Promise.all((src ? [src] : ['list', 'trend', 'fresh']).map((s) => sources[s]()));
    },
    async platforms() {
      const all = await Promise.all(['movie', 'tv'].map((t) => get(`/watch/providers/${t}`, { watch_region: region })));
      const rank = new Map();
      for (const p of all.flatMap((d) => d.results)) {
        const n = cleanProvider(p.provider_name);
        const r = p.display_priorities?.[region] ?? p.display_priority ?? 999;
        if (!rank.has(n) || rank.get(n) > r) rank.set(n, r);
      }
      return [...rank].sort((a, b) => a[1] - b[1]).map(([n]) => n);
    },
  };
}
