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

Les fixtures sont chargées automatiquement au démarrage (`SEED_ON_START=true`). Pour les recharger à la main :

```bash
docker compose exec backend node dist/prisma/seed.js
```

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

### Déploiement en production (VPS)

[docker-compose.prod.yml](docker-compose.prod.yml) ajoute **Caddy** en reverse proxy : HTTPS automatique (Let's Encrypt), front et back sur le même domaine (`/api/*` et `/socket.io/*` vers le backend, le reste vers le frontend). Seuls les ports 80 et 443 sont exposés ; la base et le backend ne sont pas accessibles depuis l'extérieur. Caddy transmet nativement les WebSockets et ne bufferise pas le SSE (`flush_interval -1`).

Prérequis : un serveur avec Docker, un nom de domaine dont l'enregistrement DNS A pointe vers l'IP du serveur, ports 80 et 443 ouverts.

```bash
cp .env.prod.example .env.prod   # renseigner DOMAIN, POSTGRES_PASSWORD et JWT_SECRET (openssl rand -hex 32)
docker compose -f docker-compose.prod.yml --env-file .env.prod up --build -d
```

| Variable | Rôle |
|---|---|
| `DOMAIN` | Nom de domaine public (`localhost` pour tester la prod en local, avec un certificat auto-signé) |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | Identifiants de la base (mot de passe obligatoire) |
| `JWT_SECRET` | Secret de signature des JWT (obligatoire) |
| `SEED_ON_START` | Charger les fixtures au démarrage (`true` pour que les comptes de test marchent en soutenance) |

Le lancement échoue volontairement si `DOMAIN`, `POSTGRES_PASSWORD` ou `JWT_SECRET` manquent.
