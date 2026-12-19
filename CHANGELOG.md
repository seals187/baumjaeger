# Changelog

Alle wichtigen Änderungen an Baumjäger. Format nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/), Versionen nach [Semantic Versioning](https://semver.org/lang/de/).

## [0.0.4] - 2026-12-19

### Neu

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

[0.0.3]: https://github.com/seals187/baumjaeger/releases/tag/v0.0.3
[0.0.2]: https://github.com/seals187/baumjaeger/releases/tag/v0.0.2
[0.0.1]: https://github.com/seals187/baumjaeger/releases/tag/v0.0.1
