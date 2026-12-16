#!/bin/sh
# Baut und startet Baumjäger neu und räumt alte Container/Images dieses Projekts auf.
# Das Datenvolume bleibt erhalten (sonst muss der sync-Job alles neu holen).
# Mit "--reset-data" wird auch das Datenvolume gelöscht.
set -e
cd "$(dirname "$0")"
[ -f .env ] || cp .env.example .env

if [ "$1" = "--reset-data" ]; then
  docker compose down --rmi local --remove-orphans --volumes
else
  docker compose down --rmi local --remove-orphans
fi
docker compose up -d --build
# verwaiste Images und Volumes dieses Projekts entfernen
docker image prune -f --filter "label=com.docker.compose.project=baumjaeger" >/dev/null
docker volume prune -af --filter "label=com.docker.compose.project=baumjaeger" >/dev/null 2>&1 || true
docker compose ps
