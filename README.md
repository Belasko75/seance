# Séance

La liste de films et de séries à voir, à deux. App web à installer sur l'écran d'accueil de l'iPhone (iOS 17.5 ou plus récent).

Tant que `config.js` est vide, l'app s'ouvre en démo avec des données d'exemple.

## Mise en service

### 1. La base partagée (Supabase, gratuit)
1. Crée un projet sur https://supabase.com, région Europe.
2. **SQL Editor** : colle tout le contenu de `supabase/schema.sql`, puis **Run**. Une seule fois.
3. **Authentication > Sign In / Providers > Email** : désactive **Confirm email**.
4. **Project Settings > API Keys** : copie l'URL du projet et la clé **publishable** (ou `anon`) dans `config.js`.
   Ne mets jamais la clé `secret` / `service_role` : elle contourne toutes les protections.

### 2. Les films et les plateformes (TMDB, gratuit)
Crée un compte sur https://www.themoviedb.org, puis demande une clé dans **Paramètres > API**.
Elle se colle dans les réglages de l'app, pas dans le code. Seuls les deux membres peuvent la lire.

### 3. La mise en ligne
Le dossier est un site statique, sans compilation. Il doit être servi en HTTPS :
- **GitHub Pages** : dépôt public, puis Settings > Pages > branche `main`, dossier `/`.
- ou **Netlify / Cloudflare Pages** : dépose le dossier.

### 4. Sur les deux iPhone
1. Ouvre l'adresse dans Safari, puis **Partager > Sur l'écran d'accueil**.
2. La première personne crée son compte et laisse le code vide : la liste est créée et un code s'affiche.
3. La seconde crée son compte et saisit ce code.
4. Dans Réglages : colle la clé TMDB et choisis vos abonnements.
5. Une fois les deux comptes créés, désactive **Allow new users to sign up** dans Supabase (Authentication).

## Bon à savoir
- Supabase met en pause les projets gratuits après environ une semaine sans activité. Rien n'est perdu : on relance le projet depuis son tableau de bord.
- Les disponibilités viennent de JustWatch via TMDB et sont revérifiées tous les 3 jours.
- Mot de passe oublié : pas d'écran prévu, il se change depuis le tableau de bord Supabase.

## Fichiers
| Fichier | Rôle |
|---|---|
| `app.js` | écrans et actions |
| `logic.js` | tri, filtres, tirage (testés par `node --test tests/*.mjs`) |
| `tmdb.js` | recherche, affiches, plateformes et idées |
| `themes.js` | thèmes en français pour les idées |
| `store.js` | données partagées et synchronisation |
| `demo.js` | données d'exemple |
| `supabase/schema.sql` | tables et règles de sécurité (nouvelle installation) |
| `supabase/migration-classement.sql` | ajoute le classement à une base créée avant cette fonction |

`vendor/supabase.js` (MIT) est une copie locale d'une bibliothèque libre.
