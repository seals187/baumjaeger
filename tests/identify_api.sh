#!/bin/sh
# API-Test «Baum erkennen» gegen den Pl@ntNet-Ersatz (kein echter Schlüssel, kein echtes Kontingent).
# Aufruf aus dem Projektordner, mit laufendem Stack (./redeploy.sh):  sh tests/identify_api.sh [bild.jpg]
# Startet identify mit docker-compose.test.yml neu und stellt am Ende den normalen Zustand wieder her.
set -u
BASE=${BASE:-http://localhost}
IMG=${1:-tests/fixtures/leaf.jpg}
DC="docker compose -f docker-compose.yml -f docker-compose.test.yml"
TMP=$(mktemp -d)
fail=0
ok()  { echo "  ok    $1"; }
bad() { echo "  FEHLER $1"; fail=1; }
expect() { # name erwarteter_status tatsächlicher_status [datei mit text] [erwarteter text]
  if [ "$2" = "$3" ] && { [ $# -lt 5 ] || grep -q "$5" "$4"; }; then ok "$1 ($3)"; else bad "$1: erwartet $2, bekommen $3"; [ $# -ge 4 ] && cat "$4"; fi
}
post() { # ausgabe organ [weitere curl-Argumente]
  out=$1; organ=$2; shift 2
  curl -s -o "$out" -w '%{http_code}' -X POST "$@" -F "images=@$IMG;type=image/jpeg" -F "organs=$organ" "$BASE/api/identify"
}
restart() { # Umgebung für identify setzen und neu starten
  env "$@" $DC up -d --no-build --force-recreate identify >/dev/null 2>&1
  for _ in 1 2 3 4 5 6 7 8 9 10; do curl -sf "$BASE/api/identify/status" >/dev/null && return; sleep 1; done
}

echo "Phase 1: Prüfungen und Antwortformat"
$DC rm -sf identify >/dev/null 2>&1; docker volume rm -f baumjaeger_identify_state_test >/dev/null
restart TEST_DAILY_LIMIT=50 TEST_RATE_LIMIT=100
expect "Status aktiv" 200 "$(curl -s -o $TMP/s -w '%{http_code}' $BASE/api/identify/status)" $TMP/s '"enabled": true'
expect "Erkennung" 200 "$(post $TMP/r leaf)" $TMP/r '"name": "Acer platanoides"'
grep -q '"extract": "Der Spitzahorn' $TMP/r && ok "Wikipedia-Text vom Server" || bad "Wikipedia-Text fehlt"
grep -q 'test-key\|api-key\|"species"' $TMP/r && bad "Schlüssel oder Rohantwort in der Antwort" || ok "kein Schlüssel, keine Rohantwort"
[ "$(grep -o '"name"' $TMP/r | wc -l)" = 3 ] && ok "genau 3 Treffer" || bad "nicht 3 Treffer"
grep -q '"gattung": "Acer"' $TMP/r && ok "Treffer mit Kataster-Gattung" || bad "Feld gattung fehlt"
expect "Erkennung mit Alias-Namen (Frucht)" 200 "$(post $TMP/r fruit)" $TMP/r '"gattung": "Styphnolobium"'
grep -q '"gattung": "Xanthocyparis"' $TMP/r && ok "Art-Alias Cupressus nootkatensis → Xanthocyparis" || bad "Art-Alias fehlt"
grep -q '"gattung": "Chitalpa"' $TMP/r && ok "Hybrid-Zeichen × entfernt" || bad "× nicht entfernt"
expect "Kein Treffer (Rinde)" 404 "$(post $TMP/r bark)" $TMP/r 'Kein Baum erkannt'
expect "Unbekanntes Organ" 400 "$(post $TMP/r stem)"
printf 'kein Bild' > $TMP/x.jpg
expect "Kein Bild" 415 "$(curl -s -o $TMP/r -w '%{http_code}' -X POST -F "images=@$TMP/x.jpg" -F organs=leaf $BASE/api/identify)" $TMP/r 'JPEG oder PNG'
head -c 2200000 /dev/urandom > $TMP/big.jpg; printf '\377\330\377' | dd of=$TMP/big.jpg conv=notrunc 2>/dev/null
expect "Bild über 2 MB" 413 "$(curl -s -o $TMP/r -w '%{http_code}' -X POST -F "images=@$TMP/big.jpg" -F organs=leaf $BASE/api/identify)"
head -c 12000000 /dev/zero > $TMP/huge.bin
expect "Anfrage über 11 MB (Caddy)" 413 "$(curl -s -o /dev/null -w '%{http_code}' -X POST -F "images=@$TMP/huge.bin" -F organs=leaf $BASE/api/identify)"
set -- ; for i in 1 2 3 4 5 6; do set -- "$@" -F "images=@$IMG;type=image/jpeg" -F organs=leaf; done
expect "Sechs Bilder" 400 "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$@" $BASE/api/identify)"
expect "Falscher Pfad" 404 "$(curl -s -o /dev/null -w '%{http_code}' $BASE/api/identify/xyz)"

echo "Phase 2: Tageslimit 2, Zähler überlebt Neustart"
$DC rm -sf identify >/dev/null 2>&1; docker volume rm -f baumjaeger_identify_state_test >/dev/null
restart TEST_DAILY_LIMIT=2 TEST_RATE_LIMIT=100
expect "Erkennung 1" 200 "$(post $TMP/r leaf)"
expect "Erkennung 2" 200 "$(post $TMP/r leaf)"
expect "Erkennung 3" 429 "$(post $TMP/r leaf)" $TMP/r 'Heute sind alle Erkennungen aufgebraucht'
restart TEST_DAILY_LIMIT=2 TEST_RATE_LIMIT=100
expect "Nach Neustart" 429 "$(post $TMP/r leaf)" $TMP/r 'aufgebraucht'
expect "Ungültige Anfrage zählt nicht" 400 "$(post $TMP/r stem)"

echo "Phase 3: Rate-Limit 2 pro IP; X-Real-IP vom Client wird überschrieben"
# Der Test kommt aus einem privaten Docker-Netz, also wie über einen vertrauenswürdigen Proxy (Pangolin):
# Caddy übernimmt dann X-Forwarded-For als Client-IP, ein selbst gesetztes X-Real-IP aber nie.
$DC rm -sf identify >/dev/null 2>&1; docker volume rm -f baumjaeger_identify_state_test >/dev/null
restart TEST_DAILY_LIMIT=50 TEST_RATE_LIMIT=2
expect "Anfrage 1" 200 "$(post $TMP/r leaf -H 'X-Real-IP: 1.1.1.1')"
expect "Anfrage 2" 200 "$(post $TMP/r leaf -H 'X-Real-IP: 2.2.2.2')"
expect "Anfrage 3 (gefälschtes X-Real-IP)" 429 "$(post $TMP/r leaf -H 'X-Real-IP: 3.3.3.3')" $TMP/r 'Zu viele'
expect "Anderer Client hinter dem Proxy" 200 "$(post $TMP/r leaf -H 'X-Forwarded-For: 4.4.4.4')"

echo "Logs"
logs=$($DC logs identify 2>&1)
echo "$logs" | grep -q 'test-key\|api-key' && bad "Schlüssel im Log" || ok "kein Schlüssel im Log"
echo "$logs" | grep -q '1\.1\.1\.1\|172\.\|192\.168' && bad "IP im Log" || ok "keine IP im Log"

echo "Aufräumen"
$DC rm -sf identify fake >/dev/null 2>&1; docker volume rm -f baumjaeger_identify_state_test >/dev/null
docker compose up -d --no-build identify >/dev/null 2>&1
rm -rf "$TMP"
[ $fail = 0 ] && echo "ALLE TESTS OK" || { echo "TESTS FEHLGESCHLAGEN"; exit 1; }
