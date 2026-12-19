#!/bin/sh
# Unit-Tests für die Modelle ohne DOM (site/kataster.js, site/kartenfilter.js, site/pass.js).
# Läuft in einem Wegwerf-Container mit Node, kein Stack nötig:  sh tests/unit.sh
# Danach das Image entfernen, wenn man es nicht mehr braucht:  docker image rm node:22-alpine
set -e
cd "$(dirname "$0")/.."
DIR=$(pwd -W 2>/dev/null || pwd)
MSYS_NO_PATHCONV=1 docker run --rm -v "$DIR/site:/app/site:ro" -v "$DIR/tests/unit:/app/tests/unit:ro" -w /app \
  node:22-alpine node --test 'tests/unit/*.test.mjs'
