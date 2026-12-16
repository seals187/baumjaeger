# 🌳 Baumjäger

**Baumjäger** zeigt alle rund 24'000 städtischen Bäume von Bern auf einer swisstopo-Karte und macht daraus eine Entdeckungstour für Familien und Schulklassen: Bäume anklicken, Gattungen erjagen und im **Baum-Pass** sammeln („Du hast 23 von 84 Baumgattungen erjagt“).

- Karte mit allen Stadtbäumen (Laub-, Nadel-, Obstbäume), Heatmap bei kleinem Zoom
- Filter, Suche (deutsch oder lateinisch), Infokarte mit Artfoto und Luftbild-Ausschnitt
- Statistik mit den häufigsten Gattungen
- Pollen-Modus (Birke, Hasel, Erle, Esche, Platane) mit Blütezeit-Richtwerten
- Baum-Pass mit eigenen Beweisfotos – bleibt nur auf deinem Gerät
- Umschalter Karte / Luftbild, „Mein Standort“
- Desktop und Handy

Keine Datenbank, kein Backend-Server, kein Build-Schritt: Ein Caddy liefert statische Dateien aus, ein kleiner Python-Job holt täglich die Baumdaten.

## Installation

Voraussetzung: Docker mit Compose.

```sh
git clone https://github.com/seals187/baumjaeger.git
cd baumjaeger
cp .env.example .env      # Werte anpassen, siehe unten
docker compose up -d
```

Danach `http://localhost` öffnen. Beim ersten Start holt der `sync`-Container die Baumdaten (etwa 1 Minute). Bis dahin zeigt die Seite einen Hinweis.

Neu bauen und alte Container und Images dieses Projekts aufräumen (das Datenvolume bleibt):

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
| `SYNC_HOUR`     | Stunde des täglichen Abrufs (Europe/Zurich)                                                     | `4`      |

## Aufbau

```
docker compose
├── web   – caddy:2-alpine: liefert ./site und das Volume "data" (zstd/gzip, CSP, Caching)
└── sync  – python:3-alpine, nur Standardbibliothek: holt die Baumdaten beim Start
            und täglich um 04:00, schreibt /data/trees.geojson und meta.json (atomar)
```

```
site/
├── index.html, style.css, app.js, photos.js   eigener Code, ES-Module
├── vendor/                                     MapLibre GL JS 5.24.2 (lokal, kein CDN)
├── img/species/                                Artfotos (WebP, max. 800 px)
└── data/names.json, pollen.json, photos.json   Gattungsnamen, Pollen-Richtwerte, Bildnachweise
sync/sync.py                                    Abruf des Baumkatasters
tools/fetch_photos.py                           einmaliges Holen der Artfotos
```

Der sync-Job prüft, dass die Anzahl der Bäume mit `returnCountOnly` übereinstimmt und alle Koordinaten in Bern liegen. Schlägt der Abruf fehl, bleibt die alte `trees.geojson` bestehen. Die Gattungsbezeichnungen der Stadt werden vereinheitlicht (z. B. „Prunus Kultursorte“ → *Prunus*, „Malus-Hybriden“ → *Malus*). Begriffe stehen in [GLOSSARY.md](GLOSSARY.md).

MapLibre 5 statt 6: Version 6 ist rund 180 KB (gzip) grösser. Damit wäre das Ziel „erster Seitenaufruf unter 1 MB“ nicht erreichbar.

### Artfotos neu holen

Lokal ist kein Python nötig:

```sh
docker run --rm -v "$PWD:/w" -w /w python:3-alpine sh -c "pip install -q pillow && python tools/fetch_photos.py"
```

`--force` holt alles neu, `--only Acer,Tilia` nur einzelne Gattungen. Ungeeignete Bilder lassen sich in `OVERRIDES` im Skript durch einen festen Commons-Dateinamen ersetzen.

## Datenschutz

- Der Baum-Pass liegt im `localStorage`, die Beweisfotos in der IndexedDB des Browsers. Es gibt kein Konto und keinen Upload.
- Eigene Fotos werden im Browser verkleinert und über ein Canvas neu gezeichnet. Dabei gehen EXIF- und GPS-Daten verloren.
- Der Standort wird nur auf Klick abgefragt und nicht übertragen.
- Der Browser lädt Kartenkacheln und Luftbilder direkt von swisstopo (`vectortiles.geo.admin.ch`, `wmts.geo.admin.ch`).

## Quellen und Lizenzen

- **Baumkataster:** Stadt Bern, über [map.bern.ch](https://map.bern.ch/arcgis/rest/services/Geoportal/Baumkataster/MapServer/0) bzw. [opendata.swiss](https://opendata.swiss/de/dataset?q=Baumkataster%20Bern). Lizenz: „Freie Nutzung. Quellenangabe ist Pflicht.“ In der App steht dauerhaft „Bäume: Stadt Bern (Baumkataster)“.
- **Hintergrundkarte und Luftbild:** © [swisstopo](https://www.swisstopo.admin.ch), Light Base Map (Vektor) und SWISSIMAGE. Kostenlos nach Fair Use (Webapps bis ca. 20'000 Nutzer/Tag), Quellenangabe Pflicht. **Für eine kommerzielle Nutzung vorher bei swisstopo nachfragen ([geodata@swisstopo.ch](mailto:geodata@swisstopo.ch)), da die Lizenzangaben zum Light-Base-Map-Style uneinheitlich sind.**
- **Artfotos:** Wikimedia Commons, nur CC0, CC BY, CC BY-SA und Public Domain. Urheber, Lizenz und Link stehen pro Bild in `site/data/photos.json` und in der App unter jedem Foto. Die Bilder sind verkleinert und ins WebP-Format umgewandelt.
- **Pollen-Blütezeiten:** von Hand gepflegte Richtwerte, keine Messdaten. Die App zeigt Standorte städtischer Bäume, keine gemessene Pollenbelastung.
- **MapLibre GL JS:** BSD-3-Clause, siehe `site/vendor/MAPLIBRE-LICENSE.txt`.
- **Baumjäger selbst:** GNU AGPL-3.0, siehe [LICENSE](LICENSE).
