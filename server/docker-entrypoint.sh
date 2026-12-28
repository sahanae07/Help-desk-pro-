#!/bin/sh
set -e

# Ensure persistent SQLite directory and uploads directory exist
mkdir -p "$(dirname "${DATABASE_URL#file:}")" "${UPLOADS_DIR:-/data/uploads}"

echo "[HelpDesk Pro] Syncing Prisma schema with SQLite database..."
npx prisma db push --skip-generate

if [ "${SEED_DEMO_DATA}" = "true" ]; then
  echo "[HelpDesk Pro] SEED_DEMO_DATA=true -> running idempotent demo seed..."
  node prisma/seed.js
else
  echo "[HelpDesk Pro] Running default categories & optional admin bootstrap..."
  node prisma/bootstrapAdmin.js
fi

echo "[HelpDesk Pro] Starting server on ${HOST:-0.0.0.0}:${PORT:-4000}..."
exec node src/index.js
