#!/bin/sh
# Nightly-able backup of the hosted PostgreSQL database. Usage: ./backup.sh [dir]
set -eu
DIR="${1:-./backups}"; mkdir -p "$DIR"
cd "$(dirname "$0")"
docker compose exec -T db pg_dump -U deskos -Fc deskos > "$DIR/deskos-$(date +%Y%m%d-%H%M%S).dump"
ls -1t "$DIR"/deskos-*.dump | tail -n +15 | xargs -r rm --   # keep the 14 most recent
