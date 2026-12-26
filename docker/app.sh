#!/bin/sh
# Reads the keys that secrets.sh copied into /run/app, then starts the app.
set -eu
key() { cat "/run/app/$1"; }
export JWT_SECRET="${JWT_SECRET:-$(key jwt_secret)}"
export ENCRYPTION_KEY="${ENCRYPTION_KEY:-$(key encryption_key)}"
export DATABASE_URL="${DATABASE_URL:-postgresql://pension_app:$(key app_db_password)@db:5432/pension}"
exec node server.js
