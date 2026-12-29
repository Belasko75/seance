// Mode démo : mêmes fonctions que store.js et tmdb.js, sans réseau.
// Les plateformes sont des exemples, pas les disponibilités réelles.
import { rankIdeas } from './logic.js';
import { themeOf, plain } from './themes.js';

const N = 'Netflix', P = 'Amazon Prime Video', D = 'Disney Plus', C = 'Canal+', M = 'HBO Max', A = 'Apple TV+', AR = 'Arte';
const rows = [
  [1, 'movie', 'Anatomie d’une chute', 2023, 151, 'Drame,Thriller', C, 'Une romancière est soupçonnée du meurtre de son mari, retrouvé mort au pied de leur chalet. Leur fils malvoyant est le seul témoin.'],
  [2, 'movie', 'Dune : Deuxième partie', 2024, 166, 'Science-Fiction,Aventure', M, 'Paul Atréides s’unit aux Fremen et prépare sa revanche contre ceux qui ont détruit sa famille.'],
  [3, 'tv', 'Severance', 2022, 50, 'Drame,Mystère', A, 'Des employés acceptent de séparer chirurgicalement leurs souvenirs de travail de leur vie privée.', 2],
  [4, 'movie', 'Parasite', 2019, 132, 'Thriller,Comédie', N, 'Une famille au chômage s’infiltre peu à peu chez de riches employeurs.'],
  [5, 'movie', 'Le Voyage de Chihiro', 2001, 125, 'Animation,Fantastique', N, 'Dans un monde peuplé d’esprits, une fillette travaille dans des bains publics pour sauver ses parents.'],
  [6, 'tv', 'The Bear', 2022, 32, 'Comédie,Drame', D, 'Un jeune chef étoilé reprend la sandwicherie familiale à Chicago.', 4],
  [7, 'movie', 'Whiplash', 2014, 106, 'Drame,Musique', P, 'Un jeune batteur affronte un professeur prêt à tout pour le pousser à l’excellence.'],
  [8, 'movie', 'La Haine', 1995, 98, 'Drame', AR, 'Vingt-quatre heures dans la vie de trois amis de banlieue, au lendemain d’une nuit d’émeutes.'],
  [9, 'movie', 'Portrait de la jeune fille en feu', 2019, 122, 'Drame,Romance', AR, 'Une peintre doit réaliser en secret le portrait d’une jeune femme promise au mariage.'],
  [10, 'tv', 'Le Bureau des légendes', 2015, 52, 'Drame,Thriller', C, 'Le quotidien des agents clandestins de la DGSE et de ceux qui les pilotent.', 5],
  [11, 'movie', 'The Grand Budapest Hotel', 2014, 100, 'Comédie,Aventure', D, 'Le concierge d’un palace et son garçon d’étage se retrouvent mêlés au vol d’un tableau.'],
  [12, 'movie', 'Interstellar', 2014, 169, 'Science-Fiction,Drame', '', 'Des explorateurs franchissent une faille dans l’espace-temps pour trouver un nouveau foyer à l’humanité.'],
  [13, 'movie', 'À couteaux tirés', 2019, 131, 'Comédie,Mystère', P, 'Un détective enquête sur la mort d’un célèbre auteur de romans policiers et sur sa famille.'],
  [14, 'tv', 'Dark', 2017, 53, 'Science-Fiction,Mystère', N, 'La disparition d’enfants révèle les secrets de quatre familles, sur plusieurs générations.', 3],
  [15, 'movie', 'Past Lives', 2023, 106, 'Drame,Romance', C, 'Deux amis d’enfance se retrouvent à New York, vingt ans après avoir été séparés.'],
  [16, 'movie', 'Mad Max : Fury Road', 2015, 121, 'Action,Science-Fiction', M, 'Dans le désert, Max et Furiosa fuient un tyran et son armée.'],
  [17, 'tv', 'Chernobyl', 2019, 65, 'Drame', M, 'Le récit de la catastrophe nucléaire de 1986 et de ceux qui l’ont contenue.', 1],
  [18, 'movie', 'Premier Contact', 2016, 116, 'Science-Fiction,Drame', P, 'Une linguiste tente de communiquer avec des visiteurs venus d’ailleurs.'],
  [19, 'movie', 'Training Day', 2001, 122, 'Crime,Thriller', N, 'Un jeune policier passe sa première journée aux stupéfiants avec un inspecteur aux méthodes très douteuses.'],
  [20, 'movie', 'American Gangster', 2007, 157, 'Crime,Drame', P, 'À Harlem, dans les années 70, un trafiquant bâtit un empire pendant qu’un policier intègre remonte sa piste.'],
  [21, 'movie', 'Inside Man', 2006, 129, 'Crime,Thriller', N, 'Un négociateur fait face à un braqueur qui semble avoir tout prévu.'],
  [22, 'movie', 'Man on Fire', 2004, 146, 'Action,Thriller', D, 'Un garde du corps se lance à la poursuite de ceux qui ont enlevé la fillette qu’il protégeait.'],
  [23, 'movie', 'Les Infiltrés', 2006, 151, 'Crime,Thriller', M, 'À Boston, un policier infiltré dans la mafia et une taupe dans la police cherchent à se démasquer.'],
  [24, 'movie', 'Le Parrain', 1972, 175, 'Crime,Drame', C, 'Le patriarche d’une grande famille mafieuse de New York prépare sa succession.'],
  [25, 'movie', 'Les Affranchis', 1990, 145, 'Crime,Drame', M, 'L’ascension et la chute d’un jeune homme fasciné par les gangsters de son quartier.'],
];
const DW = 'Denzel Washington', LD = 'Leonardo DiCaprio', MS = 'Martin Scorsese', CN = 'Christopher Nolan', DV = 'Denis Villeneuve';
const people = [DW, LD, MS, CN, DV].map((name, i) => ({ id: i + 1, name, known: '' }));
// n° -> [personnes, thèmes, note]
const tags = {
  1: [[], ['trial'], 7.6], 2: [[DV], ['war'], 8.1], 7: [[], [], 8.4], 12: [[CN], ['space'], 8.4], 13: [[], ['police', 'comedy'], 7.8],
  14: [[], ['time'], 8.4], 16: [[], ['future', 'action'], 7.6], 17: [[], ['true'], 8.6], 18: [[DV], ['space'], 7.6], 10: [[], ['spy'], 8.2],
  19: [[DW], ['mafia', 'police'], 7.7], 20: [[DW], ['mafia', 'true'], 7.6], 21: [[DW], ['heist'], 7.4], 22: [[DW], ['revenge', 'action'], 7.4],
  23: [[LD, MS], ['mafia', 'police'], 8.2], 24: [[], ['mafia'], 8.7], 25: [[MS], ['mafia', 'true'], 8.5],
};
const catalog = rows.map(([tmdb_id, media_type, title, year, runtime, g, p, overview, seasons = null]) => ({
  tmdb_id, media_type, title, year, runtime, seasons, overview, genres: g.split(','), poster_path: null,
  providers: {
    link: null, free: p === AR ? [{ n: p }] : [], sub: p && p !== AR ? [{ n: p }] : [],
    rent: media_type === 'movie' ? [{ n: A.replace('+', '') }] : [], buy: [],
  },
}));
// [n° catalogue, ajouté par, envie moi, envie Alex, vu, note moi, note Alex]
const start = [
  [1, 'b', 3, 3], [3, 'a', 3, 3], [5, 'a', 3, 2], [13, 'b', 2, 3], [11, 'b', 0, 3], [7, 'a', 3, 0],
  [2, 'a', 3, 1], [8, 'b', 0, 3], [12, 'a', 2, 2],
  [4, 'a', 3, 3, 1, 9, 8], [6, 'b', 2, 3, 1, 6, 9], [18, 'a', 3, 2, 1, 8, 0],
  [24, 'b', 3, 3, 1, 10, 9], [25, 'a', 3, 3, 1, 9, 10], [16, 'b', 2, 3, 1, 7, 9], [15, 'a', 3, 2, 1, 6, 7],
  [9, 'a', 3, 2, 1, 0, 8], [17, 'a', 3, 3, 1, 9, 9], [14, 'b', 2, 3, 1, 8, 7],
];
const day = (n) => new Date(Date.now() - n * 864e5).toISOString();

export function createDemo() {
  const state = {
    uid: 'a',
    members: [{ id: 'a', name: 'Camille', ranking: [] }, { id: 'b', name: 'Alex', ranking: [] }],
    canRank: true,
    household: { invite_code: 'DEMO', tmdb_key: '', subs: [N, C, P] },
    titles: start.map(([n, by, da, dbb, seen, ra, rb], i) => ({
      ...catalog[n - 1], id: 't' + n, added_by: by, created_at: day(i * 3 + 1), providers_at: day(0),
      status: seen ? 'seen' : 'todo', watched_at: seen ? day(i) : null,
      votes: { a: { desire: da, rating: ra }, b: { desire: dbb, rating: rb } },
    })),
  };
  const find = (id) => state.titles.find((t) => t.id === id);
  const store = {
    demo: true,
    session: async () => true,
    load: async () => structuredClone(state),
    add: async (t) => {
      state.titles.push({ ...t, id: 't' + t.tmdb_id, added_by: 'a', created_at: day(0), status: 'todo', votes: { a: { desire: 3 } } });
    },
    update: async (id, patch) => { Object.assign(find(id), patch); },
    remove: async (id) => { state.titles = state.titles.filter((t) => t.id !== id); },
    vote: async (id, patch) => { const v = find(id).votes; v.a = { ...v.a, ...patch }; },
    settings: async (patch) => { Object.assign(state.household, patch); },
    rename: async (name) => { state.members[0].name = name; },
    rank: async (ranking) => { state.members[0].ranking = ranking; },
    watch() {},
  };
  const tmdb = {
    search: async (q) => catalog.filter((t) => plain(t.title).includes(plain(q))),
    suggestions: async () => catalog.filter((t) => !find('t' + t.tmdb_id)),
    details: async (_type, id) => structuredClone(catalog[id - 1]),
    people: async (q) => people.filter((p) => plain(p.name).includes(q)),
    ideas: async ({ people: who, themes, type }) => rankIdeas(catalog.filter((t) => tags[t.tmdb_id] && (!type || t.media_type === type)).map((t) => {
      const [p, th, score] = tags[t.tmdb_id];
      return {
        ...t, score, votes_n: 5000, weak: [], like: who.length + themes.length ? null : 'Parasite',
        people: p.filter((n) => who.some((w) => w.name === n)), strong: th.filter((x) => themes.includes(x)).map((x) => themeOf(x).label),
      };
    }), { people: who, themes }),
    discover: async ({ src, page }) => {
      if (page > 1) return [];
      const of = (ns, why) => ns.map((n) => ({ ...catalog[n - 1], why }));
      const all = { list: of([19, 23, 20], 'Dans l’esprit de Les Affranchis'), trend: of([22, 10], 'Tendance de la semaine'), fresh: of([21], 'Nouveau film') };
      return src ? [all[src]] : Object.values(all);
    },
    platforms: async () => [N, P, D, C, M, A, 'Paramount Plus', 'Crunchyroll'],
  };
  return { store, tmdb };
}
