# WTR — Web en Temps Réel

Projet ESGI 2026-2027 : temps réel avec WebSocket (socket.io) et SSE.

## Membres du groupe

| Prénom | NOM | Classe |
|---|---|---|
| _à compléter_ | _à compléter_ | _à compléter_ |

## Stack

- **frontend/** : Next.js 16 (App Router, TypeScript, Tailwind)
- **backend/** : Express 5 + socket.io (transport WebSocket uniquement) + SSE, TypeScript
- **Base de données** : PostgreSQL 18 via Prisma 7
- Tout est lancé par `docker compose`

## Lancer le projet

Prérequis : Docker et Docker Compose.

```bash
cp .env.example .env        # optionnel : chaque variable a une valeur par défaut qui marche en local
docker compose up --build -d
```

| Service | URL |
|---|---|
| Frontend | http://localhost:3000 |
| Backend (API, SSE, socket.io) | http://localhost:4000 |
| PostgreSQL | localhost:5432 |

Au démarrage, le backend applique les migrations puis charge les fixtures automatiquement.

Arrêter : `docker compose down` (ajouter `-v` pour supprimer aussi la base).

## Variables d'environnement

Toutes les variables sont décrites dans [.env.example](.env.example), avec une valeur qui fonctionne en local.

| Variable | Rôle | Valeur locale |
|---|---|---|
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | Identifiants et nom de la base créée au premier lancement | `wtr` / `wtr` / `wtr` |
| `POSTGRES_PORT` | Port de PostgreSQL sur la machine hôte | `5432` |
| `BACKEND_PORT` | Port du backend sur la machine hôte | `4000` |
| `JWT_SECRET` | Secret de signature des JWT | `change-me-local-dev-secret` |
| `CORS_ORIGIN` | Origine du frontend autorisée par CORS et socket.io | `http://localhost:3000` |
| `SEED_ON_START` | Charger les fixtures à chaque démarrage du backend | `true` |
| `FRONTEND_PORT` | Port du frontend sur la machine hôte | `3000` |
| `NEXT_PUBLIC_API_URL` | URL du backend vue par le navigateur (intégrée au build, relancer avec `--build` après modification) | `http://localhost:4000` |

## Fixtures et comptes de test

Les fixtures sont chargées automatiquement au démarrage (`SEED_ON_START=true`), sauf si elles sont déjà là. Pour repartir de zéro et les recharger :

```bash
docker compose exec backend node dist/prisma/seed.js --reset
```

Attention : `--reset` efface toutes les données de la base.

| Rôle | Email | Mot de passe |
|---|---|---|
| ADMIN | admin@wtr.local | admin1234 |
| USER | alice@wtr.local | user1234 |
| USER | bob@wtr.local | user1234 |

## Développement sans Docker (optionnel)

```bash
docker compose up -d db                     # seulement la base

cd backend
cp .env.example .env
npm install
npm run db:deploy && npm run db:seed
npm run dev                                 # http://localhost:4000

cd ../frontend
cp .env.example .env.local
npm install
npm run dev                                 # http://localhost:3000
```

## Site déployé

_URL à compléter._

En production, même commande (`docker compose up --build -d`) avec un `.env` adapté : un vrai `JWT_SECRET` et `POSTGRES_PASSWORD`, et les URLs publiques dans `CORS_ORIGIN` et `NEXT_PUBLIC_API_URL`.
