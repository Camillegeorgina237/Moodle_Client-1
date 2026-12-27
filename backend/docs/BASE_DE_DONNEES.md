# Base de données du client Moodle

Ce document décrit comment le backend stocke les données locales. Il accompagne les
patchs 07 à 11 du membre C (audit backend TypeScript, points D1 à D11).

## Organisation des fichiers

Tout est dans `DATABASE_DIR` (`./data` par défaut) :

| Fichier ou dossier | Contenu |
|---|---|
| `master.db` | Registre des profils (email, identifiant, nom, rôle, chemin de la base) |
| `<email>_<hash>.db` | Une base par profil : cours, devoirs, copies, notes, participants… |
| `<email>_<hash>.db-wal`, `.db-shm` | Journal WAL de la base (normal, ne pas supprimer serveur lancé) |
| `media/<email>_<hash>/` | Fichiers du profil : sujets téléchargés, copies (`submissions/`), images de cours, fichiers d'activités |
| `.pending-delete.json` | Fichiers de profils supprimés encore verrouillés (Windows), effacés au prochain démarrage |

`<hash>` = 8 premiers caractères du SHA-256 de l'email en minuscules. Il évite que
`a.b@x.fr` et `a_b@x.fr` partagent une base ou un dossier de médias.

## Chiffrement (D1, D3)

- **Bases SQLite** : chiffrées page par page par libSQL (AES-256). Sans la clé, le
  fichier est illisible (`file is not a database`).
- **Médias** : chaque fichier est chiffré en AES-256-GCM (en-tête `MCMEDIA1`, id de
  clé, IV, contenu, tag). Un fichier modifié est refusé à la lecture.
- **Clés** : toutes dérivées du trousseau `ENCRYPTION_KEYS` (`src/config/keys.ts`) :

| Usage | Sous-clé |
|---|---|
| `master.db` | `getSubKey("db:master")` |
| Base d'un profil | `getSubKey("db:<email en minuscules>")` |
| Médias d'un profil | `getSubKey("media:<email en minuscules>")` |

Aucune clé n'est écrite sur le disque. **Perdre `ENCRYPTION_KEYS` = perdre toutes les
données locales.** Les profils peuvent alors être recréés depuis Moodle (sauf les
brouillons pas encore synchronisés).

**Rotation** : ajouter une clé (`ENCRYPTION_KEYS=v1:…,v2:…`), passer `ACTIVE_KEY_ID=v2`,
redémarrer. Au démarrage, chaque base et chaque fichier est rechiffré avec `v2`. Retirer
`v1` seulement après ce démarrage, **et** quand plus aucune sauvegarde faite avec `v1`
n'est gardée : une sauvegarde reste chiffrée avec la clé active au moment où elle a été
faite, elle n'est relisible que si cette clé est encore dans `ENCRYPTION_KEYS`.

**Limite** : la clé est dans le `.env`, sur la même machine. Le chiffrement protège une
copie du dossier `data/` (clé USB, sauvegarde, dossier partagé), pas une machine
entièrement compromise.

**Conséquence** : `npm run db:studio` et l'outil `sqlite3` ne peuvent plus ouvrir les
vraies bases. Pour les explorer, passer par l'API ou un script qui utilise
`openSqlite()` et `dbKeyFor()` (`src/db/sqliteFile.ts`).

## Démarrage du serveur

Dans l'ordre (`src/server.ts`) :

1. Suppressions en attente (`.pending-delete.json`).
2. `master.db` : chiffrée si elle est encore en clair, rechiffrée si la clé a changé,
   puis migrée. Un échec arrête le serveur. Avant de chiffrer une base encore **en
   clair** (installation antérieure), une copie est gardée à côté
   (`master.db.avant-chiffrement`, idem pour chaque profil) : c'est le seul retour
   arrière possible, `npm run db:backup` ne sachant pas lire une base en clair. Cette
   copie n'est pas chiffrée : la supprimer une fois l'application vérifiée.
3. Chaque base de profil : même traitement. **Un profil en échec est bloqué** : login
   et API répondent `503` (`PROFILE_DB_UNAVAILABLE`), le détail est dans les journaux.
   Les autres profils fonctionnent normalement (D7).
4. Mots de passe locaux (patch 04), puis médias : anciens dossiers déplacés, fichiers
   chiffrés.

Les migrations sont appliquées **dans le processus** (`src/db/migrator.ts`), plus par
`npx prisma migrate deploy`. La table `_prisma_migrations` est la même que celle du CLI :
une base déjà migrée par le CLI est reconnue. Chaque migration s'exécute dans une
transaction, avec contrôle des clés étrangères avant validation.

## Créer une migration

Rien ne change pour l'écriture des migrations :

```bash
# après modification de prisma/user/schema.prisma
npm run db:migrate:user -- --name ma_migration
npm run db:generate
```

Le CLI travaille sur des bases **modèles** en clair (`data/_migration_template*.db`),
jamais sur les vraies bases. Les vraies bases sont migrées au prochain démarrage du
serveur. Tester sur une **copie** d'un dossier `data/` existant avant de pousser.

⚠️ Le trigger `LocalUser_single_row` n'est pas connu de Prisma : si une migration
recrée la table `LocalUser`, recopier le trigger à la fin du fichier SQL.

## Intégrité (D4, D5, D6, D9)

- **onDelete** : `Cascade` pour ce qui appartient à un cours (sections, modules,
  devoirs, notes, événements, participants), à un devoir (copies, fichiers) ou au
  `LocalUser` (curseur et journal de synchro). `SetNull` pour les liens optionnels vers
  une section ou un module.
- **Grade** : `server_id` et `moodleUserId` obligatoires, unique sur la paire.
- **Index** sur toutes les clés étrangères et sur `sync_status`.
- **Une seule ligne `LocalUser`** par base (trigger SQL).

## Suppression d'un profil

`DELETE /api/v1/auth/me` avec `{ "clientPassword": "…" }` : supprime l'entrée de
`master.db`, la base et le dossier de médias. Rien n'est supprimé sur Moodle. Les
brouillons non synchronisés sont perdus : le frontend doit le dire avant d'appeler la
route.

- Refusée (`409`) si une synchronisation tourne ; pendant la suppression, aucune
  synchronisation ne peut démarrer pour ce profil.
- Un fichier qui résiste (verrouillé sous Windows) est réessayé en arrière-plan puis au
  démarrage (`.pending-delete.json`). Si des fichiers d'un profil supprimé restent sur
  le disque (fichier verrouillé, ou serveur arrêté au milieu de la suppression), ils
  sont effacés quand le profil est recréé : aucun profil de `master.db` ne les
  référence. La recréation n'est refusée (`409`) que si un fichier résiste encore.

## Sauvegarde et restauration (D10)

```bash
npm run db:backup                  # → ./backups/<date>/ (ou BACKUP_DIR)
```

- Fonctionne serveur lancé : chaque base est copiée sous verrou d'écriture, puis
  vérifiée (`PRAGMA quick_check`).
- Les copies restent **chiffrées** : elles ne contiennent pas les clés. Garder le
  `.env` (ou au moins `ENCRYPTION_KEYS`) à part, dans un coffre ou un gestionnaire de
  mots de passe.

Restaurer : arrêter le serveur, mettre de côté `data/`, copier `backups/<date>/data/`
à la place, redémarrer avec les **mêmes** `ENCRYPTION_KEYS` (après une rotation, la clé
qui était active le jour de la sauvegarde doit toujours être dans le trousseau).

Les médias sont copiés juste après leur base, hors du verrou : une sauvegarde faite
pendant une synchro peut avoir quelques secondes d'écart entre une base et ses fichiers.

Réglages SQLite : `journal_mode=WAL` (la synchro écrit pendant que l'API lit) et
`busy_timeout=5000` sur chaque connexion.

## Conventions pour les dates (D11)

Deux types coexistent, selon l'origine de la donnée :

| Origine | Type Prisma | Unité | Exemples |
|---|---|---|---|
| Valeur venant de Moodle | `Int` | timestamp Unix en **secondes** (format Moodle) | `dueDate`, `timeStart`, `server_timemodified`, `last_synced_at` |
| Valeur gérée par le client | `DateTime` | date ISO (Prisma) | `createdAt`, `updatedAt`, `local_updated_at`, `SyncLog.startedAt` |

Règle pour une nouvelle colonne : si elle est envoyée ou reçue de Moodle, `Int` en
secondes ; sinon `DateTime`. Ne jamais mélanger les deux pour une même colonne.
Conversion : `Math.floor(date.getTime() / 1000)` et `new Date(secondes * 1000)`.

## Tests

```bash
npm test          # vitest : bases chiffrées, migrations, médias, schéma, suppression, sauvegarde
```

Les tests créent de vraies bases chiffrées dans un dossier temporaire (`tests/setup.ts`,
`tests/helpers/db.ts`) et ne touchent jamais à `data/`. Moodle est simulé.
