# PasseTemps — le dépôt

Marketplace d'hébergements au Sénégal (passetemps.sn). Tout s'écrit en français :
écrans, commentaires, commits.

| Dossier | Contenu | En ligne |
|---|---|---|
| `Ma-Villa/` | le site, React 19 et Vite. **Lire `Ma-Villa/CLAUDE.md` avant d'y toucher** | Render, derrière Cloudflare |
| `backend/` | l'API, Laravel 13 et PostgreSQL | Railway |
| `mobile/` | l'application Expo, figée en avril 2026 mais encore distribuée : elle appelle la même API | — |
| `docs/` | notes internes, hors du dépôt public | — |

## Publier

- `main` part en ligne tout seul, site et API, chacun à son rythme : l'un peut avoir
  plusieurs minutes d'avance sur l'autre. Un changement d'API garde donc l'ancien format.
- Travailler sur une branche, attendre la CI verte, puis `main`. « Après publication »
  vérifie que les deux servent bien le nouveau commit.
- Le dépôt est **public** : aucun secret, aucun numéro ni nom de particulier, aucune
  description de faille dans un commit. Nommer les fichiers un à un, jamais `git add -A`.

## Vérifier

| Quoi | Commande |
|---|---|
| API (SQLite) | `cd backend && composer test` |
| API (PostgreSQL, comme en production) | `docker compose up -d`, puis `cd backend && composer test:pg` |
| API, analyse statique | `cd backend && composer analyse` |
| Site | `cd Ma-Villa && npx tsc -b && npx eslint src && npm test` |
| Site au navigateur | `cd Ma-Villa && npx vite build && npm run e2e` (installation : tête de `playwright.config.mjs`) |
| Image de production | le workflow « Image », à chaque changement de `backend/Dockerfile` ou de ses réglages |

## Ce qui coûte cher quand on l'oublie

- Aucun montant ne vient du navigateur. Les règles d'argent sont dans `backend/app/Services/`. Avant d'y toucher,
  charger le skill `argent-passetemps`.
- SQLite pardonne ce que PostgreSQL refuse : une requête entourée d'un `try/catch` dans une
  migration bloque tout le déploiement.
- Un prix, un numéro de téléphone ou des dates prises se calculent des deux côtés : les cas
  partagés sont dans `backend/tests/cas/`, lus par les deux suites.
- Un réglage cité par un texte juridique (`Ma-Villa/src/pages/legal/contenu.ts`) ne change pas
  sans relire ce texte.
