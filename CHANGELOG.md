# Changelog

Alle wichtigen Änderungen an Baumjäger. Format nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/), Versionen nach [Semantic Versioning](https://semver.org/lang/de/).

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

[0.0.1]: https://github.com/seals187/baumjaeger/releases/tag/v0.0.1
