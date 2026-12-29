// Accès aux données partagées (Supabase).
const CACHE = 'seance-cache';
const messages = [
  [/unknown_code/, "Ce code d'invitation n'existe pas."],
  [/household_full/, 'Cette liste a déjà ses deux membres.'],
  [/already_member/, 'Ce compte a déjà une liste.'],
  [/invalid login/i, 'E-mail ou mot de passe incorrect.'],
  [/already registered|already exists/i, 'Un compte existe déjà avec cet e-mail. Connecte-toi.'],
  [/not confirmed/i, "L'e-mail n'est pas confirmé. Désactive « Confirm email » dans Supabase (voir le README)."],
  [/signups? not allowed|signup.*disabled/i, 'Les inscriptions sont fermées sur ce projet.'],
  [/password/i, 'Mot de passe trop faible : au moins 8 caractères.'],
  [/duplicate key/i, 'Ce titre est déjà dans la liste.'],
  [/fetch|network|load failed/i, 'Pas de connexion. Réessaie dans un instant.'],
];
const check = ({ data, error }) => {
  if (!error) return data;
  const m = messages.find(([re]) => re.test(error.message));
  throw new Error(m ? m[1] : `Erreur : ${error.message}`);
};
const loadScript = (src) => new Promise((ok, ko) => {
  const s = document.createElement('script');
  s.src = src; s.onload = ok; s.onerror = () => ko(new Error('Chargement impossible.'));
  document.head.append(s);
});

export async function createStore(url, key) {
  await loadScript('vendor/supabase.js');
  const db = window.supabase.createClient(url, key);
  let uid = null, household = null;

  return {
    demo: false,
    async session() {
      const { data } = await db.auth.getSession();
      uid = data.session?.user.id || null;
      return !!uid;
    },
    async signIn(email, password) {
      uid = check(await db.auth.signInWithPassword({ email, password })).user.id;
    },
    async signUp(email, password) {
      const d = check(await db.auth.signUp({ email, password }));
      if (!d.session) throw new Error("Compte créé, mais l'e-mail doit être confirmé. Désactive « Confirm email » dans Supabase (voir le README).");
      uid = d.user.id;
    },
    async signOut() {
      localStorage.removeItem(CACHE);
      await db.removeAllChannels();
      await db.auth.signOut({ scope: 'local' });
      uid = household = null;
    },
    create: async (name) => check(await db.rpc('create_household', { member_name: name })),
    join: async (code, name) => check(await db.rpc('join_household', { code, member_name: name })),

    // null = connecté mais pas encore de liste.
    async load() {
      try {
        const [h, members, titles, votes] = (await Promise.all([
          db.from('households').select('*').maybeSingle(),
          db.from('members').select('*').order('joined_at'),
          db.from('titles').select('*'),
          db.from('votes').select('*'),
        ])).map(check);
        if (!h) return null;
        household = h.id;
        const byTitle = {};
        for (const v of votes) (byTitle[v.title_id] ||= {})[v.user_id] = v;
        const state = {
          uid, household: h,
          members: members.map((m) => ({ id: m.user_id, name: m.name, ranking: m.ranking || [] })),
          // Faux tant que supabase/migration-classement.sql n'a pas été lancé.
          canRank: members.every((m) => 'ranking' in m),
          titles: titles.map((t) => ({ ...t, votes: byTitle[t.id] || {} })),
        };
        try { localStorage.setItem(CACHE, JSON.stringify(state)); } catch { /* cache facultatif */ }
        return state;
      } catch (err) {
        const saved = JSON.parse(localStorage.getItem(CACHE) || 'null');
        if (saved?.uid === uid) return { ...saved, offline: true };
        throw err;
      }
    },
    async add(t) {
      const row = check(await db.from('titles').insert({ ...t, household_id: household, added_by: uid }).select('id').single());
      check(await db.from('votes').insert({ title_id: row.id, user_id: uid, desire: 3 }));
    },
    update: async (id, patch) => check(await db.from('titles').update(patch).eq('id', id)),
    remove: async (id) => check(await db.from('titles').delete().eq('id', id)),
    vote: async (id, patch) => check(await db.from('votes').upsert({ title_id: id, user_id: uid, ...patch })),
    settings: async (patch) => check(await db.from('households').update(patch).eq('id', household)),
    rename: async (name) => check(await db.from('members').update({ name }).eq('user_id', uid)),
    rank: async (ranking) => check(await db.from('members').update({ ranking }).eq('user_id', uid)),
    watch(onChange) {
      const ch = db.channel('foyer');
      for (const table of ['households', 'members', 'titles', 'votes']) {
        ch.on('postgres_changes', { event: '*', schema: 'public', table }, onChange);
      }
      ch.subscribe();
    },
  };
}
