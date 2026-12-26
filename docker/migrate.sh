#!/bin/sh
# Brings the database to the current version. Runs on every start and does nothing when it is up to date.
set -eu
export DATABASE_URL="postgresql://postgres:$(cat /run/pension/postgres_password)@db:5432/pension"
exec node node_modules/prisma/build/index.js migrate deploy
