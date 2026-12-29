// Thèmes proposés en français, traduits en mots-clés et genres TMDB.
// kw : mots-clés TMDB (en anglais) ; m / t : genres film / série ; w : mots reconnus dans la recherche.
export const THEMES = [
  { id: 'mafia', label: 'Mafia et gangsters', w: 'mafia mafieux gangster gangsters gang parrain cartel', kw: ['mafia', 'gangster', 'organized crime', 'drug dealer', 'gang', 'corrupt cop', 'police corruption'], m: [80], t: [80] },
  { id: 'heist', label: 'Braquage', w: 'braquage braquages casse cambriolage voleur voleurs', kw: ['heist', 'bank robbery', 'robbery'], m: [80], t: [80] },
  { id: 'police', label: 'Enquête policière', w: 'enquete enquetes policier policiers police detective polar', kw: ['detective', 'police', 'murder investigation', 'serial killer', 'whodunit'], m: [80, 9648], t: [80, 9648] },
  { id: 'spy', label: 'Espionnage', w: 'espion espions espionnage espionne cia dgse', kw: ['spy', 'espionage', 'secret agent', 'cia'], m: [], t: [] },
  { id: 'revenge', label: 'Vengeance', w: 'vengeance venger justicier', kw: ['revenge', 'vigilante'], m: [], t: [] },
  { id: 'true', label: 'Histoire vraie', w: 'vraie vrai reel biopic biographie', kw: ['based on true story', 'biography', 'based on real events'], m: [], t: [] },
  { id: 'trial', label: 'Procès', w: 'proces tribunal avocat avocats justice', kw: ['courtroom', 'lawyer', 'trial'], m: [], t: [] },
  { id: 'prison', label: 'Prison', w: 'prison evasion prisonnier', kw: ['prison', 'prison escape'], m: [], t: [] },
  { id: 'war', label: 'Guerre', w: 'guerre guerres militaire soldat soldats', kw: ['war', 'world war ii', 'soldier'], m: [10752], t: [10768] },
  { id: 'sport', label: 'Sport', w: 'sport sports boxe football basket', kw: ['sports', 'boxing', 'american football (soccer)', 'basketball'], m: [], t: [] },
  { id: 'twist', label: 'Retournement final', w: 'twist retournement psychologique', kw: ['plot twist', 'psychological thriller'], m: [], t: [] },
  { id: 'space', label: 'Espace', w: 'espace spatial astronaute alien extraterrestre', kw: ['space', 'astronaut', 'space travel', 'alien'], m: [], t: [] },
  { id: 'time', label: 'Voyage dans le temps', w: 'temps temporel boucle', kw: ['time travel', 'time loop'], m: [], t: [] },
  { id: 'future', label: 'Dystopie', w: 'dystopie apocalypse futur zombie zombies', kw: ['dystopia', 'post-apocalyptic future', 'zombie'], m: [], t: [] },
  { id: 'hero', label: 'Super-héros', w: 'heros superheros marvel dc', kw: ['superhero'], m: [], t: [] },
  { id: 'action', label: 'Action', w: 'action bagarre combat', kw: [], m: [28], t: [10759] },
  { id: 'comedy', label: 'Comédie', w: 'comedie comedies drole humour rire', kw: [], m: [35], t: [35] },
  { id: 'romance', label: 'Histoire d’amour', w: 'amour romance romantique romantiques', kw: ['romance', 'love'], m: [10749], t: [] },
  { id: 'horror', label: 'Horreur', w: 'horreur peur epouvante', kw: ['horror'], m: [27], t: [] },
  { id: 'anim', label: 'Animation', w: 'animation anime dessin manga', kw: [], m: [16], t: [16] },
  { id: 'western', label: 'Western', w: 'western westerns cowboy cowboys', kw: [], m: [37], t: [37] },
];
export const themeOf = (id) => THEMES.find((t) => t.id === id);
export const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/’/g, "'").toLowerCase();

const FILLER = new Set(`j'aime j'adore aime adore bien beaucoup je on nous veux voudrais voir un une des les le la l' de du d' et ou avec
  film films serie series sur dans comme genre style acteur actrice realisateur realisatrice type histoire histoires plutot aussi`.split(/\s+/));

// « J'aime bien Denzel Washington et les films mafia » -> thème mafia + « denzel washington »
export function parseWish(text) {
  const words = plain(text).replace(/[,.;:!?+/=]/g, ' ').split(/\s+/).filter(Boolean);
  const hit = (t, w) => w.length > 2 && t.w.split(' ').some((x) => x === w || (w.length > 3 && x.startsWith(w)));
  const themes = THEMES.filter((t) => words.some((w) => hit(t, w)));
  const name = words.filter((w) => !FILLER.has(w) && !themes.some((t) => hit(t, w))).join(' ');
  return { themes, name };
}
