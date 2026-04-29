#!/bin/sh
set -e

cd /app/backend
echo "[openlist-renamer] applying database migrations"
npx prisma migrate deploy
echo "[openlist-renamer] starting backend on port ${PORT:-3000}"
exec node dist/main.js
