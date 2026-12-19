# 🌳 Baumjäger

**Baumjäger** zeigt alle rund 24'000 städtischen Bäume von Bern auf einer swisstopo-Karte und macht daraus eine Entdeckungstour für Familien und Schulklassen: Bäume anklicken, Gattungen erjagen und im **Baum-Pass** sammeln („Du hast 23 von 84 Baumgattungen erjagt“).

- **Karte:** alle Stadtbäume, Filter (Laub, Nadel, Obst, seltene Gattungen), Suche nach Baum oder Strasse, Baumart aus einer Liste wählen, Infokarte mit Luftbild des Baums, Quartier und „+ In den Pass“
- **Jagd:** vier Missionen in Berner Quartieren mit je vier Zielen und einem Geheimbaum, Abzeichen, Teilen
- **Baumarten:** alle 84 Gattungen, Steckbrief mit Artfoto, Luftbild, „Blatt & Merkmale“ (Blattfoto, Erkennungsmerkmale, „Durchs Jahr“, Blüte/Frucht/Rinde/Wuchs, „Nicht verwechseln“, Bestimmungs-Quiz), „Wusstest du?“ und „Kurios im Kataster“
- **Geschichten:** Baum des Monats, Bern in Zahlen, Artikel, Arbeitsblatt für Schulklassen zum Ausdrucken
- **Pollen-Radar:** Birke, Hasel, Erle, Esche, Platane mit Dichte im Umkreis von 500 m und Blütezeit-Kalender
- **Baum-Pass:** Fortschritt, Abzeichen, eigene Beweisfotos – bleibt nur auf deinem Gerät
- Umschalter Karte / Luftbild, „Mein Standort“, Desktop und Handy

Keine Datenbank, kein Backend-Server, kein Build-Schritt: Ein Caddy liefert statische Dateien aus, ein kleiner Python-Job holt täglich die Baumdaten.

## Installation

Voraussetzung: Docker mit Compose.

```sh
git clone https://github.com/seals187/baumjaeger.git
cd baumjaeger
cp .env.example .env      # Werte anpassen, siehe unten
docker compose pull       # fertige Images von ghcr.io holen
docker compose up -d
```

Die Images `ghcr.io/seals187/baumjaeger` (Web), `baumjaeger-sync` und `baumjaeger-identify` gibt es für linux/amd64 und linux/arm64. Für einen Server genügen `docker-compose.yml` und `.env`, der Quellcode wird nicht gebraucht.

Aktualisieren: `docker compose pull && docker compose up -d`.

Danach `http://localhost` öffnen. Beim ersten Start holt der `sync`-Container die Baumdaten (etwa 1 Minute). Bis dahin zeigt die Seite einen Hinweis.

Entwicklung: aus dem Quellcode bauen (`docker-compose.dev.yml` ergänzt die `build:`-Angaben), neu starten und alte Container und Images dieses Projekts aufräumen (das Datenvolume bleibt):

```sh
sh redeploy.sh               # oder: sh redeploy.sh --reset-data
```

## Konfiguration (`.env`)

| Variable        | Bedeutung                                                                                       | Standard |
|-----------------|-------------------------------------------------------------------------------------------------|----------|
| `CONTACT_EMAIL` | Kontaktadresse im User-Agent beim Abruf der Baumdaten bei der Stadt Bern                        | leer     |
| `SITE_ADDRESS`  | `:80` für lokalen Betrieb, oder eine Domain (z. B. `baumjaeger.example.ch`) für automatisches HTTPS | `:80`    |
| `HTTP_PORT`     | Host-Port für HTTP                                                                              | `80`     |
| `HTTPS_PORT`    | Host-Port für HTTPS                                                                             | `443`    |
| `BAUMJAEGER_VERSION` | Version der Docker-Images (`0.0.1`, `latest`, `edge`)                                  | `latest` |
| `SYNC_HOUR`     | Stunde des täglichen Abrufs (Europe/Zurich)                                                     | `4`      |
| `PLANTNET_API_KEY` | Schlüssel für „Baum erkennen“ (siehe unten). Leer = Funktion aus                             | leer     |
| `PLANTNET_DAILY_LIMIT` | Höchstens so viele Erkennungen pro Tag (Reset Mitternacht UTC)                          | `450`    |

## Baum erkennen

Mit „Baum erkennen“ fotografiert man einen beliebigen Baum, auch ausserhalb Berns. Die Art bestimmt [Pl@ntNet](https://my.plantnet.org/). Dafür braucht der Server einen eigenen Schlüssel:

1. Auf [my.plantnet.org](https://my.plantnet.org/) ein Konto anlegen. Es ist kostenlos; laut Nutzungsbedingungen ist **ein Konto pro Person** erlaubt.
2. Unter „Settings“ den API-Schlüssel kopieren und in `.env` eintragen, ohne Anführungszeichen:
   ```
   PLANTNET_API_KEY=dein-schlüssel
   ```
3. `docker compose up -d` – der Knopf „Baum erkennen“ erscheint. Ohne Schlüssel bleibt er ausgeblendet, alles andere läuft normal.

Der Gratis-Plan erlaubt **500 Erkennungen pro Tag** (Reset Mitternacht UTC). Der Container `identify` zählt selbst mit und hört mit Sicherheitsabstand bei `PLANTNET_DAILY_LIMIT` (Standard 450) auf; danach heisst es „Heute sind alle Erkennungen aufgebraucht – morgen wieder.“ Der Zähler liegt im Volume `identify_state` und übersteht Neustarts. Wer mehr braucht: Pl@ntNet bietet einen kostenpflichtigen Pro-Plan und für Schulen, Forschung und gemeinnützige Projekte einen Non-profit-Plan an (Anfrage über my.plantnet.org).

Zusätzlich gilt pro Client-IP ein Limit von 10 Erkennungen in 10 Minuten. Hinter einem Reverse Proxy (z. B. Pangolin) übernimmt Caddy die echte Client-IP aus `X-Forwarded-For`, wenn der Proxy aus einem privaten Netz kommt (`trusted_proxies private_ranges`).

So läuft eine Erkennung:

- Der Browser verkleinert die Fotos auf höchstens 1280 px und zeichnet sie neu (JPEG). Dabei gehen EXIF- und GPS-Daten verloren.
- Caddy leitet `/api/identify` an `identify` weiter (höchstens 11 MB). `identify` prüft die Bilder (1–5, je ≤ 2 MB, JPEG/PNG), ruft Pl@ntNet auf und gibt nur Name, Gattung, Familie, deutsche Namen, Wahrscheinlichkeit und GBIF-Nummer zurück. Bilder werden nur im Speicher verarbeitet und nie geloggt; der Schlüssel erscheint weder im Browser noch im Log.
- Die Kurzbeschreibung aus der deutschen Wikipedia holt ebenfalls `identify` (zwischengespeichert im Volume). Der Browser verbindet sich weder mit Pl@ntNet noch mit Wikipedia.
- Für Gattungen aus dem Berner Kataster zeigt das Artporträt zuerst die eigenen Inhalte (Merkmale, „Wusstest du?“, Anzahl in Bern, nächster Baum). Andere Bäume kommen ins Album.

## Aufbau

```
docker compose
├── web   – caddy:2-alpine mit ./site und Caddyfile im Image: liefert die App und das Volume "data" (zstd/gzip, CSP, Caching)
├── sync  – python:3-alpine, nur Standardbibliothek: holt die Baumdaten beim Start
│           und täglich um 04:00, ordnet jedem Baum ein Quartier zu und
│           schreibt /data/trees.geojson und meta.json (atomar)
└── identify – python:3-alpine, nur Standardbibliothek: Vermittler zu Pl@ntNet und Wikipedia
            für „Baum erkennen“ (nur intern erreichbar, Volume identify_state)
```

```
site/
├── index.html, style.css     Gerüst und Design (Schrift Inter, lokal in fonts/)
├── app.js                    Start und Router (#/karte, #/jagd, #/baumarten/<gattung>, #/baum/<id>, …)
├── core.js                   DOM-Helfer, Texte, Inhaltsdaten; baut Kataster und Baum-Pass
├── kataster.js               Baumkataster: Gattungen, nächster Baum, Bäume im Umkreis (ohne DOM)
├── pass.js                   Baum-Pass: Erjagen, Missionen, Beweisfotos, Abzeichen (ohne DOM)
├── kartenfilter.js           Kartenfilter: MapLibre-Ausdruck und gleiche Prüfung in JS (ohne DOM)
├── map.js, views.js          Karte und die Ansichten Karte, Jagd, Pollen-Radar
├── pages.js, leaves.js       Steckbrief, Baumarten, Pass, Geschichten, Blattformen
├── photos.js                 Beweisfotos und Album (IndexedDB)
├── identify.js               Baum erkennen: Kamera, Ergebnis, Artporträt
├── theme.js                  Hell/Dunkel (vor dem ersten Zeichnen)
├── vendor/                   MapLibre GL JS 5.24.2 (lokal, kein CDN)
├── img/species/              Artfotos (WebP, max. 800 px)
├── img/leaf/                 Blattfotos der Leitart (WebP, max. 600 px)
└── data/                     names, photos, blattfotos, pollen, missions, steckbriefe, merkmale, geschichten (JSON, von Hand gepflegt)
sync/sync.py                  Abruf des Baumkatasters und der Statistischen Bezirke
tools/fetch_photos.py         einmaliges Holen der Artfotos
tools/fetch_leaves.py         einmaliges Holen der Blattfotos
tools/check_missions.py       prüft, ob alle Missionsziele im Gebiet vorkommen
identify/identify.py          Baum erkennen: Pl@ntNet-Aufruf, Zuordnung zur Kataster-Gattung, Tageslimit, Rate-Limit, Wikipedia-Text
tests/unit.sh, tests/unit/    Unit-Tests für kataster.js, pass.js, kartenfilter.js (Node)
tests/e2e.py                  End-to-End-Test (Playwright), Desktop und Handy
tests/identify_api.sh, tests/e2e_identify.py, tests/fake_plantnet.py   Tests für Baum erkennen
Dockerfile, sync/, identify/  Images baumjaeger, baumjaeger-sync, baumjaeger-identify
.github/workflows/            Images nach ghcr.io (docker.yml), GitHub-Release (release.yml)
```

Der sync-Job prüft, dass die Anzahl der Bäume mit `returnCountOnly` übereinstimmt und alle Koordinaten in Bern liegen. Schlägt der Abruf fehl, bleibt die alte `trees.geojson` bestehen. Die Gattungsbezeichnungen der Stadt werden vereinheitlicht (z. B. „Prunus Kultursorte“ → *Prunus*, „Malus-Hybriden“ → *Malus*). Begriffe stehen in [GLOSSARY.md](GLOSSARY.md).

MapLibre 5 statt 6: Version 6 ist rund 180 KB (gzip) grösser. Damit wäre das Ziel „erster Seitenaufruf unter 1 MB“ nicht erreichbar.

### Missionen und Texte pflegen

Missionen stehen in `site/data/missions.json` (Mittelpunkt, Radius in Metern, Ziele, Geheimbaum, Abzeichen). Nach einer Änderung prüfen, ob alle Ziele im Gebiet vorkommen:

```sh
docker run --rm --add-host=host.docker.internal:host-gateway -v "$PWD:/w" -w /w python:3-alpine \
  python tools/check_missions.py http://host.docker.internal/data/trees.geojson
```

Steckbrief-Texte (`steckbriefe.json`) gibt es für die 30 häufigsten Gattungen und alle Missionsziele; andere Gattungen bekommen automatische Texte aus den Daten. Baum des Monats und Artikel stehen in `geschichten.json`.

`merkmale.json` legt für jede Gattung die Leitart fest (die in Bern häufigste Art) und enthält für den Abschnitt „Blatt & Merkmale“ die Merkmale, die Zeitleiste „Durchs Jahr“ (`jahr`: Monate 1–12, `.5` = Monatsmitte), die Kacheln Blüte/Frucht/Rinde/Wuchs (`mehr`) und „Nicht verwechseln“. Das Bestimmungs-Quiz braucht keine eigenen Daten: es nimmt die Blattfotos der Gattung, ihrer Verwechslung und einer häufigen Gattung vom selben Typ.

### Test

Kataster, Baum-Pass und Kartenfilter haben kein DOM und werden ohne Browser in Node getestet (Speicher und Fotos im Arbeitsspeicher, kein Stack nötig):

```sh
sh tests/unit.sh
```

Der End-to-End-Test läuft gegen den lokalen Stack:

```sh
docker run --rm --add-host=host.docker.internal:host-gateway -v "$PWD:/w" -w /w \
  mcr.microsoft.com/playwright/python:v1.66.0-noble \
  sh -c "pip install -q --break-system-packages playwright==1.66.0 && python tests/e2e.py"
```

„Baum erkennen“ wird gegen einen Pl@ntNet-Ersatz getestet (kein Schlüssel, kein Kontingent nötig). Der API-Test prüft Grenzen, Tageslimit (auch nach Neustart), Rate-Limit und Logs und stellt danach den normalen Zustand wieder her:

```sh
sh tests/identify_api.sh
```

Der Browser-Test prüft den ganzen Ablauf, auch dass ein Testbild mit GPS-Daten ohne EXIF bei Pl@ntNet ankommt:

```sh
docker compose -f docker-compose.yml -f docker-compose.test.yml up -d --no-build identify
docker run --rm --add-host=host.docker.internal:host-gateway -v "$PWD:/w" -w /w \
  mcr.microsoft.com/playwright/python:v1.66.0-noble \
  sh -c "pip install -q --break-system-packages playwright==1.66.0 && python tests/e2e_identify.py"
docker compose -f docker-compose.yml -f docker-compose.test.yml rm -sf fake && docker compose up -d identify
```

### Artfotos neu holen

Lokal ist kein Python nötig:

```sh
docker run --rm -v "$PWD:/w" -w /w python:3-alpine sh -c "pip install -q pillow && python tools/fetch_photos.py"
```

`--force` holt alles neu, `--only Acer,Tilia` nur einzelne Gattungen. Das Artfoto soll immer den ganzen Baum zeigen (kein Blatt, keine Blüte, kein Stamm). Ungeeignete Bilder lassen sich in `OVERRIDES` im Skript durch einen festen Commons-Dateinamen ersetzen.

Blattfotos holt `tools/fetch_leaves.py`, gleich aufgerufen. Mit `--kandidaten <ordner>` legt es pro Gattung bis zu sechs Kandidaten als Kontaktbogen ab; die gewählten Dateinamen gehören in `OVERRIDES`.

### Release

Neue Version in `CHANGELOG.md` eintragen, dann taggen:

```sh
git tag v0.0.2 && git push origin v0.0.2
```

Der Workflow „Container-Images“ baut alle drei Images (amd64, arm64) und veröffentlicht sie als `:0.0.2`, `:0.0` und `:latest`. Jeder Push auf main erscheint als `:edge`. Der Workflow „Release“ erstellt das GitHub-Release mit den Notizen aus `CHANGELOG.md`.

## Datenschutz

- Der Baum-Pass liegt im `localStorage`, Beweisfotos und Album in der IndexedDB des Browsers. Es gibt kein Konto.
- Hochgeladen wird nur bei „Baum erkennen“, und nur nach Einwilligung (widerrufbar unter „Über Baumjäger“): die Fotos gehen ohne EXIF/GPS über den eigenen Server an Pl@ntNet (Server in Europa), werden dort nicht gespeichert und vom eigenen Server weder gespeichert noch geloggt.
- Eigene Fotos werden im Browser verkleinert und über ein Canvas neu gezeichnet. Dabei gehen EXIF- und GPS-Daten verloren.
- Der Standort wird nur auf Klick abgefragt und nicht übertragen.
- Der Browser lädt Kartenkacheln und Luftbilder direkt von swisstopo (`vectortiles.geo.admin.ch`, `wmts.geo.admin.ch`).
- Bei der Strassensuche geht der Suchtext (ab 3 Zeichen) an den swisstopo-Suchdienst (`api3.geo.admin.ch`). Die Baumsuche läuft nur im Browser.

## Quellen und Lizenzen

- **Quartiere:** Statistische Bezirke der Stadt Bern (32 Bezirke), Geodaten Stadt Bern über [map.bern.ch](https://map.bern.ch/arcgis/rest/services/Geoportal/Statistische_Bezirke/MapServer/0).
- **Baumkataster:** Stadt Bern, über [map.bern.ch](https://map.bern.ch/arcgis/rest/services/Geoportal/Baumkataster/MapServer/0) bzw. [opendata.swiss](https://opendata.swiss/de/dataset?q=Baumkataster%20Bern). Lizenz: „Freie Nutzung. Quellenangabe ist Pflicht.“ In der App steht dauerhaft „Bäume: Stadt Bern (Baumkataster)“.
- **Hintergrundkarte und Luftbild:** © [swisstopo](https://www.swisstopo.admin.ch), Light Base Map (Vektor) und SWISSIMAGE. Kostenlos nach Fair Use (Webapps bis ca. 20'000 Nutzer/Tag), Quellenangabe Pflicht. **Für eine kommerzielle Nutzung vorher bei swisstopo nachfragen ([geodata@swisstopo.ch](mailto:geodata@swisstopo.ch)), da die Lizenzangaben zum Light-Base-Map-Style uneinheitlich sind.**
- **Artfotos:** Wikimedia Commons, nur CC0, CC BY, CC BY-SA und Public Domain. Urheber, Lizenz und Link stehen pro Bild in `site/data/photos.json` und in der App unter jedem Foto. Die Bilder sind verkleinert und ins WebP-Format umgewandelt.
- **Pollen-Blütezeiten:** von Hand gepflegte Richtwerte, keine Messdaten. Die App zeigt Standorte städtischer Bäume, keine gemessene Pollenbelastung.
- **Steckbriefe, Missionen, Geschichten:** eigene Texte, Teil von Baumjäger.
- **MapLibre GL JS:** BSD-3-Clause, siehe `site/vendor/MAPLIBRE-LICENSE.txt`.
- **Schrift Inter:** SIL Open Font License 1.1, siehe `site/fonts/OFL.txt`.
- **Baumjäger selbst:** GNU AGPL-3.0, siehe [LICENSE](LICENSE).
