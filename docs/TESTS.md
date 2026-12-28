# Tests automatiques

Les tests vérifient le backend et le frontend **sans Moodle, sans internet et sans toucher à vos données**.

```bash
cd backend  && npm install && npm run db:generate && npm test
cd frontend && npm install && npm test
```

`npm run test:watch` relance les tests à chaque modification. Pour un seul fichier :
`npx vitest run tests/api/devoirs.test.ts`.

## Backend (`backend/tests/`)

| Dossier | Ce qui est vérifié |
|---|---|
| `api/` | L'API comme le frontend l'appelle : connexion, blocage après trop d'essais, rôles, CORS, cours, devoirs, notes, calendrier |
| `sync/` | Règles de conflit, envoi des notes et du calendrier, réception des notes |
| `services/`, `config/`, `utils/` | Calcul du rôle Moodle, appels à Moodle, mots de passe et token chiffrés |
| `contrat/` | Chaque adresse de `frontend/src/config/endpoints.js` existe dans le backend |
| `db/`, `fichiers/`, `auth/` | Base chiffrée, migrations, médias, suppression de profil, sauvegarde |
| `securite/` | Attaques : faux jetons, accès aux données d'un autre profil, injections, noms de fichiers piégés, limites d'essais, configuration dangereuse |

Les bases sont de vraies bases chiffrées, créées dans un dossier temporaire. Moodle est simulé avec `mockMoodle()`.

## Frontend (`frontend/tests/`)

| Dossier | Ce qui est vérifié |
|---|---|
| `ecrans/` | Choix du profil, connexion, création de profil, session expirée, hors ligne |
| `router/` | Pages protégées et droits par rôle |
| `services/` | Devoirs, notes, cours, calendrier, progression de la synchro |
| `securite/` | Déconnexion, token jamais dans une adresse |
| `utils/` | Client d'API, fichiers, langue, thème, traductions FR/EN complètes |

Le navigateur est simulé par jsdom et le backend par `mockApi()`.

## Failles connues (`it.fails`)

Dans `securite/`, un test marqué `it.fails` décrit une protection **qui manque encore**. Il est compté comme réussi
tant que la faille existe. Quand elle est corrigée, il devient rouge : remplacez alors `it.fails` par `it`.

## Ajouter un test

- Nouvelle route : un fichier dans `backend/tests/api/`, avec `createTestProfile()` et `apiAs(profil, "get", "/chemin")`.
- Nouvel écran : un fichier dans `frontend/tests/ecrans/`, avec `mockApi({ "GET /chemin": reponse })` et `renderApp(<Ecran />)`.

Pas encore couvert : les écrans Cours, Évaluations, Médiathèque et Tableau de bord, et l'envoi des cours, des modules
et des fichiers à Moodle. Les tests ne remplacent pas un essai avec un vrai Moodle.
