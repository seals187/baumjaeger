# Baumjäger

Eine spielerische Karte aller städtischen Bäume in Bern. Man entdeckt Bäume und sammelt ihre Gattungen im Baum-Pass.

## Bäume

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

## Baum-Pass

**Baum-Pass**:
Die persönliche Sammlung erjagter Gattungen. Sie liegt nur auf dem Gerät der Person.
_Avoid_: Sammlung, Konto, Profil

**Erjagen**:
Eine Gattung gilt als erjagt, sobald ein Baum dieser Gattung in den Baum-Pass eingetragen ist. Weitere Bäume derselben Gattung zählen nicht extra. Es gilt das Ehrensystem, man muss nicht vor Ort sein.
_Avoid_: sammeln (als Fachbegriff), abhaken

**Artfoto**:
Ein frei lizenziertes Bild von Wikimedia Commons, das zeigt, wie eine Gattung aussieht.
_Avoid_: Referenzbild

**Beweisfoto**:
Ein eigenes Foto zu einem Eintrag im Baum-Pass. Es bleibt nur auf dem Gerät der Person.
_Avoid_: Upload, Nutzerfoto

## Pollen

**Pollen-Modus**:
Eine Ansicht, die die Standorte einer allergierelevanten Gattung samt Blütezeit-Richtwerten zeigt. Sie zeigt keine gemessene Pollenbelastung.
