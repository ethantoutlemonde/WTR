#!/bin/sh
set -e

echo "[entrypoint] Applying database migrations..."
./node_modules/.bin/prisma migrate deploy

if [ "${SEED_ON_START:-true}" = "true" ]; then
  echo "[entrypoint] Loading fixtures..."
  node dist/prisma/seed.js
fi

exec node dist/src/index.js
