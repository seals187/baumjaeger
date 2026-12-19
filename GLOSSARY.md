# Baumjäger

Eine spielerische Karte aller städtischen Bäume in Bern. Man entdeckt Bäume und sammelt ihre Gattungen im Baum-Pass.

## Bäume

**Kataster**:
Der Baumkataster der Stadt Bern: alle städtischen Bäume mit Baumnummer, Gattung, Art, Typ, Pflanzjahr und Standort. Baumjäger holt ihn jede Nacht neu.
_Avoid_: Datenbank, Baumliste

**Baum**:
Ein einzelner städtischer Baum aus dem Baumkataster der Stadt Bern, erkennbar an seiner Baumnummer.
_Avoid_: Objekt, Feature, Eintrag

**Baumnummer**:
Die Nummer, die die Stadt Bern einem Baum gibt und die auf der Infokarte erscheint.
_Avoid_: ID, Objectid

**Gattung**:
Die bereinigte botanische Gattung eines Baums, lateinisch benannt (z. B. *Tilia*) und mit deutschem Namen angezeigt (Linde). Sorten- und Hybridbezeichnungen der Stadt werden ihrer Gattung zugeordnet (z. B. „Prunus Kultursorte“ → *Prunus*).
_Avoid_: Sorte, Baumart (im Sinne von Gattung)

**Art**:
Die genauere Bezeichnung eines Baums innerhalb seiner Gattung, so wie die Stadt sie führt, meist deutsch (z. B. „Spitzahorn“).
_Avoid_: Spezies, lateinische Art

**Typ**:
Grobe Einteilung eines Baums in Laubbaum, Nadelbaum, Obstbaum oder unbekannt.
_Avoid_: Kategorie, Klasse

**Seltene Gattung**:
Eine Gattung mit weniger als 30 Bäumen in Bern.
_Avoid_: seltene Art

**Pflanzjahr vor 1900 (geschätzt)**:
So wird das Pflanzjahr 1890 angezeigt, weil die Stadt diesen Wert als Platzhalter für alte Bäume mit unbekanntem Pflanzjahr verwendet.

**Infokarte**:
Die kleine Karte, die sich öffnet, wenn man auf der Karte einen Baum antippt: Luftbild, Quartier, Baumnummer, Gattung, Art und Pflanzjahr, dazu „In den Pass“.
_Avoid_: Popup, Viereck

**Luftbild**:
Die Ansicht von oben aus Aufnahmen von swisstopo, die aus dem Flugzeug gemacht werden. Es kann einige Jahre älter sein als der Kataster, sehr junge Bäume fehlen darauf deshalb manchmal.
_Avoid_: Satellitenbild, Satellitenansicht

**Kartenfilter**:
Welche Bäume die Karte gerade zeigt, etwa nur Nadelbäume, seltene Gattungen, eine Gattung oder eine Art. Die Anzahl unter den Chips zählt genau diese Bäume.
_Avoid_: Ebene, Layer

## Baum-Pass

**Baum-Pass**:
Die persönliche Sammlung erjagter Gattungen. Sie liegt nur auf dem Gerät der Person.
_Avoid_: Sammlung, Konto, Profil

**Erjagen**:
Eine Gattung gilt als erjagt, sobald ein Baum dieser Gattung in den Baum-Pass eingetragen ist. Weitere Bäume derselben Gattung zählen nicht extra. Es gilt das Ehrensystem, man muss nicht vor Ort sein. Auch eine Erkennung kann eine Gattung erjagen, wenn sie im Berner Kataster vorkommt.
_Avoid_: sammeln (als Fachbegriff), abhaken

**Artfoto**:
Ein frei lizenziertes Bild von Wikimedia Commons, das zeigt, wie eine Gattung aussieht.
_Avoid_: Referenzbild

**Beweisfoto**:
Ein eigenes Foto zu einem Eintrag im Baum-Pass. Es bleibt nur auf dem Gerät der Person.
_Avoid_: Upload, Nutzerfoto

**Abzeichen**:
Eine Auszeichnung, die sich aus dem Baum-Pass ergibt, etwa für eine geschaffte Mission oder für 10 erjagte Gattungen. Sie wird nicht verdient und gespeichert, sondern immer aus dem Pass abgelesen.
_Avoid_: Badge, Trophäe, Medaille

**Album**:
Erkannte Bäume, deren Gattung nicht im Berner Kataster vorkommt, mit Foto, Name und Datum. Es bleibt nur auf dem Gerät und zählt nicht für Pass oder Abzeichen.
_Avoid_: Sammlung, Galerie

## Erkennen

**Erkennung**:
Die Bestimmung eines Baums aus eigenen Fotos durch den Dienst Pl@ntNet. Sie liefert bis zu drei Treffer und ist immer eine Schätzung.
_Avoid_: Scan, KI-Bestimmung

**Treffer**:
Eine Art, die eine Erkennung vorschlägt, mit einer Wahrscheinlichkeit in Prozent.
_Avoid_: Resultat, Match

**Artporträt**:
Die Seite zu einem Treffer: Beschreibung der Art, Merkmale und, wenn die Gattung in Bern vorkommt, der Bern-Bezug mit Link zum Steckbrief der Gattung. Anders als der Steckbrief beschreibt es eine Art und kann auch Bäume ausserhalb Berns betreffen.
_Avoid_: Steckbrief (für Treffer), Artenseite

## Jagd

**Mission**:
Eine Aufgabe in einem markierten Gebiet: Finde dort bestimmte Gattungen und einen Geheimbaum. Es ist immer höchstens eine Mission aktiv.
_Avoid_: Quest, Challenge, Rundgang (als Fachbegriff)

**Ziel**:
Eine Gattung, die man in einer Mission innerhalb des Gebiets finden muss.
_Avoid_: Aufgabe, Checkpoint

**Geheimbaum**:
Das letzte Ziel einer Mission. Es ist eine seltene Gattung, deren Name erst nach dem Finden erscheint.

**Gefunden**:
Ein Ziel ist gefunden, sobald man während der aktiven Mission einen Baum dieser Gattung im Gebiet einträgt.
_Avoid_: erledigt, abgehakt

## Baumarten und Geschichten

**Steckbrief**:
Die Seite zu einer Gattung mit Blattfoto und Merkmalen der Leitart, Wissenswertem und Zahlen aus Bern. Wird sie von einem Baum aus geöffnet, zeigt sie zusätzlich diesen Baum.
_Avoid_: Artenseite, Profil

**Leitart**:
Die Art, die der Steckbrief einer Gattung im Abschnitt „Blatt & Merkmale“ beschreibt: die in Bern häufigste Art der Gattung (z. B. Spitzahorn für *Acer*). Gehört ein Baum zu einer anderen Art, weist der Steckbrief darauf hin, dass die Merkmale abweichen können.
_Avoid_: typische Art, Hauptart

**Blattfoto**:
Ein frei lizenziertes Bild von Wikimedia Commons, das ein Blatt (bei Nadelbäumen die Nadeln) der Leitart zeigt.
_Avoid_: Blattbild, Detailfoto

**Merkmal**:
Ein beobachtbares Erkennungszeichen der Leitart, etwa Blattform, Blattrand, Anordnung am Zweig oder ein Wintermerkmal wie die Knospen.
_Avoid_: Eigenschaft, Attribut

**Verwechslung**:
Eine andere Gattung oder Art, die der Gattung ähnlich sieht und im Steckbrief unter „Nicht verwechseln“ gegenübergestellt wird.
_Avoid_: Doppelgänger

**Durchs Jahr**:
Wann die Leitart im Mittelland Knospen, Blätter, Herbstfärbung, Blüte und Früchte zeigt, als Richtwerte im Steckbrief.
_Avoid_: Phänologie (für Besucher), Kalender

**Bestimmungs-Quiz**:
Ein Spiel im Steckbrief: Ein Blattfoto erscheint, und man wählt aus drei Gattungen die richtige, darunter die Gattung selbst und ihre Verwechslung.

**Vorzeigebaum**:
Der Baum, den ein Steckbrief ohne Baum-Kontext zeigt: der älteste Baum der Gattung mit echtem Pflanzjahr.

**Kurios im Kataster**:
Eine Auffälligkeit in den Daten der Stadt, etwa ein Ginkgo, der als Nadelbaum eingetragen ist.

**Quartier**:
Einer der 32 Statistischen Bezirke der Stadt Bern, in dem ein Baum steht (z. B. Kirchenfeld).
_Avoid_: Stadtteil (das sind die 6 grösseren Einheiten), Kreis

**Baum des Monats**:
Eine Gattung, die die Seite „Geschichten“ einen Monat lang vorstellt.

## Pollen

**Pollen-Modus**:
Eine Ansicht, die die Standorte einer allergierelevanten Gattung samt Blütezeit-Richtwerten zeigt. Sie zeigt keine gemessene Pollenbelastung. In der App heisst sie „Pollen-Radar“.
_Avoid_: Pollenprognose, Pollenbelastung

**Dichte**:
Wie viele Bäume einer Pollen-Gattung im Umkreis von 500 m stehen, eingeteilt in niedrig, mittel und hoch.
