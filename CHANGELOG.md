# Changelog

Alle wichtigen Änderungen an Baumjäger. Format nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/), Versionen nach [Semantic Versioning](https://semver.org/lang/de/).

## [Unreleased]

## [0.0.7] - 2026-12-21

### Geändert

- Karte: Bäume sind immer nach Typ eingefärbt (Laubbaum grün, Nadelbaum dunkelgrün, Obstbaum orange), die Legende zeigt die drei Typen.
- Pollen-Radar: Die Box mit der Anzahl in der Nähe ist im Dunkelmodus gut lesbar (helle Schrift). Die Pollenbäume sind kräftiger orange, etwas grösser und haben einen weissen Rand.
- «Baum erkennen»: Auf dem PC steht der Knopf nur noch in der Kopfzeile, der schwebende Knopf auf der Karte erscheint nur auf dem Handy.

## [0.0.6] - 2026-12-19

### Geändert

- Erjagen läuft an einer Stelle (`site/pass.js`): Infokarte, Steckbrief und Erkennung tragen gleich ein und melden gleich zurück. Eine Erkennung zeigt jetzt auch den Stand «n von 84».
- Fragen an den Baumkataster (nächster Baum, Bäume im Umkreis, Vorzeigebaum) beantwortet `site/kataster.js`. Kartenfilter entstehen aus einer Beschreibung, Karte und Zählung können nicht mehr auseinanderlaufen.
- «Baum erkennen»: Der identify-Container ordnet jeden Treffer selbst der Kataster-Gattung zu (z. B. *Sophora* → *Styphnolobium*), die App übernimmt das Feld `gattung`.
- Neue Unit-Tests ohne Browser: `sh tests/unit.sh`.
- `docker-compose.yml` enthält nur noch die fertigen Images von ghcr.io und lässt sich so direkt auf einen Server kopieren. Das Bauen aus dem Quellcode steht in `docker-compose.dev.yml` (nutzt `redeploy.sh`).

## [0.0.5] - 2026-12-19

### Neu

- Pollen-Radar: Chip «Alle» zeigt alle Pollenbäume zusammen, mit der Anzahl im Umkreis von 500 m pro Gattung.

## [0.0.4] - 2026-12-19

### Neu

- **Baum erkennen**: Einen beliebigen Baum fotografieren (Blatt, Rinde, Blüte, Frucht oder ganzer Baum, bis zu 3 Fotos), die Art bestimmt Pl@ntNet. Ergebnis mit den 3 besten Treffern, Artporträt mit eigenen Merkmalen und Texten, Bern-Bezug (Anzahl, nächster Baum, „Auf der Karte zeigen“) und Kurzbeschreibung aus Wikipedia. Gattungen aus dem Kataster lassen sich in den Pass eintragen, das Foto wird zum Beweisfoto; andere Bäume kommen ins neue Album auf der Pass-Seite.
- Neuer Container `identify` (Image `ghcr.io/seals187/baumjaeger-identify`): ruft Pl@ntNet und Wikipedia serverseitig auf, mit Tageslimit (`PLANTNET_DAILY_LIMIT`) und Limit pro Client. Ohne `PLANTNET_API_KEY` ist die Funktion aus.
- Einwilligung vor der ersten Erkennung, widerrufbar unter „Über Baumjäger“.
- Artfotos zeigen jetzt immer den ganzen Baum (vorher bei rund 50 Gattungen nur Blatt, Blüte, Frucht, Stamm oder eine Tafel). Chitalpa, Osagedorn und Hagebuttenbirne haben neu ein Artfoto – jetzt alle 84 Gattungen.
- Hell/Dunkel-Modus für die ganze App: „Automatisch“ (Einstellung des Geräts), „Hell“ oder „Dunkel“, umschaltbar in der Kopfzeile und unter „Mehr“. Die Karte und das gedruckte Arbeitsblatt bleiben hell.

## [0.0.3] - 2026-12-19

### Neu

- Infokarte auf der Karte zeigt oben ein Luftbild des Baums (swisstopo). Antippen schaltet die Karte auf Luftbild und zoomt zum Baum. Bei jungen Bäumen ein Hinweis, dass sie auf dem Luftbild evtl. noch fehlen.

### Behoben

- Handy: Die Liste aller Baumarten war breiter als der Bildschirm, rechts wurden Bilder abgeschnitten. Ebenso einige Steckbriefe mit langen Namen (z. B. Mehlbeere/Eberesche, Urweltmammutbaum) und das Arbeitsblatt.

## [0.0.2] - 2026-12-19

### Neu

- Steckbrief-Texte (Herkunft, Wuchshöhe, Herbstfarbe, „Wusstest du?“) für die restlichen 43 Gattungen – jetzt haben alle 84 Gattungen einen vollständigen Steckbrief.
- Blattfotos für Chitalpa, Mispel, Hagebuttenbirne und Hibalebensbaum – jetzt für alle 84 Gattungen, damit auch überall das Bestimmungs-Quiz.
- Lesetipps mit Autoren und einem Kinderbuch.

### Geändert

- Magnolie und Hartriegel: Die Kopfzeile des Steckbriefs nennt jetzt zuerst die Leitart (Kobushi-Magnolie, Etagen-Hartriegel), wie der Abschnitt „Blatt & Merkmale“.

## [0.0.1] - 2026-12-19

Erste Version.

### Neu

- **Karte** mit allen rund 24'000 Stadtbäumen von Bern (Baumkataster), swisstopo-Karte und Luftbild, Filter (Laub, Nadel, Obst, seltene Gattungen), Suche nach Baum, Art oder Adresse und Auswahl der Baumart aus einer Liste.
- **Jagd:** Missionen in Berner Quartieren mit Zielen, Geheimbaum und Abzeichen.
- **Baum-Pass:** erjagte Gattungen und eigene Beweisfotos, nur im Browser gespeichert.
- **Steckbriefe** für alle 84 Gattungen mit Artfoto, Luftbild und dem Abschnitt „Blatt & Merkmale“: Blattfoto der Leitart, Erkennungsmerkmale, „Durchs Jahr“, Blüte/Frucht/Rinde/Wuchs, „Nicht verwechseln“ und Bestimmungs-Quiz.
- **Geschichten** (Baum des Monats, Bern in Zahlen, Arbeitsblatt für Schulklassen) und **Pollen-Radar**.
- Täglicher Abgleich der Baumdaten mit der Stadt Bern (`sync`-Container).
- Docker-Images `ghcr.io/seals187/baumjaeger` (Web) und `ghcr.io/seals187/baumjaeger-sync` für linux/amd64 und linux/arm64.

[0.0.7]: https://github.com/seals187/baumjaeger/releases/tag/v0.0.7
[0.0.6]: https://github.com/seals187/baumjaeger/releases/tag/v0.0.6
[0.0.5]: https://github.com/seals187/baumjaeger/releases/tag/v0.0.5
[0.0.4]: https://github.com/seals187/baumjaeger/releases/tag/v0.0.4
[0.0.3]: https://github.com/seals187/baumjaeger/releases/tag/v0.0.3
[0.0.2]: https://github.com/seals187/baumjaeger/releases/tag/v0.0.2
[0.0.1]: https://github.com/seals187/baumjaeger/releases/tag/v0.0.1
