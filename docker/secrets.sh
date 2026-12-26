#!/bin/sh
# Makes the passwords and keys of this installation once and keeps them in a Docker volume.
set -eu
umask 022
cd /run/pension
for name in postgres_password app_db_password jwt_secret encryption_key; do
  [ -s "$name" ] || { head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n' > "$name.tmp" && mv "$name.tmp" "$name"; }
done
# The app gets its own copy of only what it needs. The database superuser password stays out of its reach.
for name in app_db_password jwt_secret encryption_key; do
  cp "$name" "/run/app/$name.tmp" && mv "/run/app/$name.tmp" "/run/app/$name"
done
