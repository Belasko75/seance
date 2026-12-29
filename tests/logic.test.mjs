import test from 'node:test';
import assert from 'node:assert/strict';
import { parseProviders, included, sortTitles, tonight, draw, duration, bothKeen, esc } from '../logic.js';

const t = (id, a, b, extra = {}) => ({ id, created_at: id, status: 'todo', media_type: 'movie', votes: { a: { desire: a }, b: { desire: b } }, ...extra });
const ids = ['a', 'b'];

test('les offres avec pub sont fusionnées avec l’abonnement', () => {
  const p = parseProviders({ FR: {
    link: 'x',
    flatrate: [{ provider_name: 'Netflix' }, { provider_name: 'Netflix Standard with Ads' }],
    ads: [{ provider_name: 'Amazon Prime Video with Ads' }, { provider_name: 'Arte' }],
    rent: [{ provider_name: 'Apple TV' }],
  } }, 'FR');
  assert.deepEqual(p.sub.map((x) => x.n), ['Netflix', 'Amazon Prime Video']);
  assert.deepEqual(p.free.map((x) => x.n), ['Arte']);
  assert.deepEqual(p.rent.map((x) => x.n), ['Apple TV']);
  assert.deepEqual(parseProviders({}, 'FR').sub, []);
});
test('inclus : abonnements du foyer ou gratuit, jamais la location', () => {
  assert.equal(included({ providers: { sub: [{ n: 'Netflix' }], rent: [{ n: 'Canal+' }] } }, ['Canal+']).length, 0);
  assert.equal(included({ providers: { free: [{ n: 'Arte' }] } }, []).length, 1);
});
test('l’envie commune passe avant un seul très motivé', () => {
  assert.deepEqual(sortTitles([t('1', 3, 1), t('2', 2, 2), t('3', 3, 3), t('4', 3, 0)], 'desire', ids).map((x) => x.id), ['3', '2', '1', '4']);
  assert.equal(bothKeen(t('1', 3, 0), ids), false);
  assert.equal(bothKeen(t('1', 3, 0), ['a']), false);
});
test('filtres du soir', () => {
  const list = [t('1', 3, 3, { runtime: 90, genres: ['Drame'] }), t('2', 3, 3, { runtime: 160, genres: ['Drame'] }), t('3', 3, 3), t('4', 3, 3, { status: 'seen', runtime: 80 })];
  assert.deepEqual(tonight(list, { max: 105 }, []).map((x) => x.id), ['1']);
  assert.equal(tonight(list, { genre: 'Drame' }, []).length, 2);
  assert.equal(tonight(list, { mine: true }, ['Netflix']).length, 0);
});
test('tirage : jamais deux fois de suite, et favorise l’envie commune', () => {
  const list = [t('1', 3, 3), t('2', 1, 1)];
  assert.equal(draw(list, ids, '1').id, '2');
  assert.equal(draw([list[0]], ids, '1').id, '1');
  assert.equal(draw([], ids), null);
  let n = 0;
  for (let i = 0; i < 100; i++) if (draw(list, ids, null, () => i / 100).id === '1') n++;
  assert.ok(n > 90);
});
test('affichage', () => {
  assert.deepEqual([duration(120), duration(65), duration(50), duration(null)], ['2 h', '1 h 05', '50 min', '']);
  assert.equal(esc('<a href="x">'), '&lt;a href=&quot;x&quot;&gt;');
});
test('phrase libre : thème + nom de la personne', async () => {
  const { parseWish } = await import('../themes.js');
  const p = parseWish('J’aime bien Denzel Washington et les films mafia');
  assert.deepEqual([p.themes.map((x) => x.id), p.name], [['mafia'], 'denzel washington']);
  assert.deepEqual(parseWish('Scorsese').themes, []);
});
test('idées : tous les critères d’abord, et rien hors critères', async () => {
  const { rankIdeas } = await import('../logic.js');
  const c = (title, people, strong, weak, score) => ({ title, people, strong, weak, score, votes_n: 5000 });
  const r = rankIdeas([c('Autre', [], ['mafia'], [], 9), c('Genre', ['DW'], [], ['mafia'], 7), c('Training Day', ['DW'], ['mafia'], [], 7.7), c('Hors thème', ['DW'], [], [], 9)],
    { people: [{ id: 1 }], themes: ['mafia'] });
  assert.deepEqual(r.map((x) => x.title), ['Training Day', 'Genre']);
});
test('classement : notes d’abord, puis ordre manuel, nouveaux titres insérés', async () => {
  const { rankOf, mixRanks, moved } = await import('../logic.js');
  const s = (id, a, b) => ({ id, watched_at: id, votes: { a: { rating: a }, b: { rating: b } } });
  const all = [s('1', 7, 9), s('2', 9, 5), s('3', 8, null), s('4', null, 8)];
  const names = (l) => l.map((x) => x.id).join('');
  assert.equal(names(rankOf(all, 'a')), '231');
  assert.equal(names(rankOf(all, 'a', ['1', '2', 'supprimé'])), '312');
  assert.equal(names(rankOf(all, 'a', ['4', '2'])), '3142'); // un titre placé sans note compte comme 0
  assert.equal(names(mixRanks([[all[0], all[1]], [all[0], all[2], all[1]]])), '132');
  assert.equal(moved(['a', 'b', 'c'], 0, 2).join(''), 'bca');
  assert.equal(moved(['a', 'b', 'c'], 0, -1).join(''), 'abc');
});
test('découvrir : sources alternées, sans doublon ni titre connu', async () => {
  const { mixDeck, keyOf } = await import('../logic.js');
  const m = (tmdb_id, media_type = 'movie') => ({ tmdb_id, media_type });
  const out = mixDeck([[m(1), m(2), m(3)], [m(4), m(1)], [m(1, 'tv')]], ['movie-3']);
  assert.deepEqual(out.map(keyOf), ['movie-1', 'movie-4', 'tv-1', 'movie-2']);
});
