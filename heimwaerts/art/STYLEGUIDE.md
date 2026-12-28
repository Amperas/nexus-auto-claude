# Bildstil

Das Spiel kommt ohne ein einziges Bild aus: Porträts, Wappen und Ereignisbilder werden gezeichnet. Jedes dieser Platzhalterbilder lässt sich einzeln durch ein richtiges Bild ersetzen. Dieses Dokument beschreibt, wie alle Bilder denselben Stil behalten, auch wenn sie über Monate hinweg entstehen.

## Der Stil in einem Satz

Gemalte Science-Fiction-Konzeptkunst in gedämpftem Marineblau und Schiefergrau, mit warmem Bernsteinlicht als Akzent und kühlem Cyan als Kantenlicht. Sichtbarer Pinselstrich, leichtes Filmkorn, nüchterner militärischer Realismus. Kein Text im Bild.

Die Farben passen zur Oberfläche: Bernstein steht dort für Befehle und Auswahl, Cyan für Sensordaten.

## Wie der Stil gleich bleibt

Drei Dinge zusammen sorgen dafür:

1. **Feste Textbausteine.** `art/style.json` enthält den Stilsatz (`prefix`) und je einen Baustein für Offiziersporträts (`portrait`), Szenen (`scene`) und fremde Wesen (`alien`). Jeder Prompt beginnt mit diesen Bausteinen. Nur das Motiv ändert sich.
2. **Ein Stil-Anker.** Ein einziges Bild, das den Stil genau trifft, liegt als `art/reference.png`. Das Werkzeug schickt es bei jeder Anfrage mit. Bildmodelle halten einen Stil deutlich besser, wenn sie ein Beispiel sehen.
3. **Alles in einem Durchgang prüfen.** Neue Bilder immer neben die vorhandenen legen und vergleichen. Fällt eines heraus, einzeln neu erzeugen.

Den Stil ändert man an genau einer Stelle: in `art/style.json`. Danach den Anker neu wählen und alle Bilder neu erzeugen, sonst mischen sich zwei Stile.

## Bilder und ihre Schlüssel

Das Spiel fragt Bilder über Schlüssel ab. Welche Datei zu welchem Schlüssel gehört, steht in `assets/art/manifest.json`:

```json
{
  "event.gate": "event.gate.png",
  "civ.vael": "civ.vael.webp"
}
```

Fehlt ein Schlüssel, zeichnet das Spiel den Platzhalter. Es kann also Bild für Bild ersetzt werden.

| Schlüssel | Wo es erscheint | Seitenverhältnis | Empfohlene Größe |
|---|---|---|---|
| `event.intro`, `event.artifact`, `event.derelict`, `event.ruins`, `event.signal`, `event.hazard`, `event.beacon`, `event.gate`, `event.crew` | Kopfbild im Ereignisdialog (wird beschnitten) | 16:9 | 1280 × 720 |
| `civ.<id>` (`vael`, `orrim`, `thessari`, `ix`, `nuun`, `kharr`, `silent`, `ael`) | Kontakte und Erstkontakt | 1:1 | 768 × 768 |
| `officer.<posten>` (`co`, `xo`, `eng`, `sci`, `tac`, `med`) | Festes Porträt für einen Posten, für alle Spieler gleich | 4:5 | 768 × 960 |

Dateinamen dürfen nur Buchstaben, Ziffern, Punkt, Binde- und Unterstrich enthalten und müssen auf `.png`, `.jpg`, `.jpeg` oder `.webp` enden. Motivbeschreibungen für Ereignisse und Völker stehen in `art/subjects.json`.

Bilder möglichst als WebP oder JPEG mit rund 150 bis 300 KB ablegen. PNG aus Bildgeneratoren ist oft mehrere Megabyte groß und macht das Spiel auf dem Handy träge.

## Offiziersporträts

Offiziere erstellt jeder Spieler selbst. Deshalb gibt es zwei Wege:

**Im Spiel (für jeden Spieler):**

1. Besatzung → Offizier „Bearbeiten“.
2. Aussehen einstellen, dann „Prompt für KI-Bild anzeigen“. Der Text landet in der Zwischenablage.
3. Den Prompt in Gemini (oder ein anderes Bildprogramm) einfügen und das Bild speichern.
4. Im Editor „Eigenes Bild“ wählen. Das Bild wird verkleinert und im Browser gespeichert. Es wandert beim Export des Spielstands mit.

**Per Werkzeug (für die eigene Runde):**

```bash
cd heimwaerts && GEMINI_API_KEY=<dein-schluessel> node tools/generate-art.mjs --officers <exportierter-spielstand.json>
```

Erzeugt für jeden Offizier des Spielstands ein Porträt in `assets/portraits/`. Diese Bilder anschließend im Editor über „Eigenes Bild“ zuweisen.

## Bilder mit dem Werkzeug erzeugen

Das Werkzeug `tools/generate-art.mjs` ruft die Gemini-Bild-API auf („Nano Banana“), speichert die Bilder in `assets/art/` und trägt sie ins Manifest ein.

Erst ansehen, was geschickt würde (braucht keinen Schlüssel):

```bash
cd heimwaerts && node tools/generate-art.mjs --dry-run
```

Den Stil-Anker erzeugen: ein einzelnes Motiv, so oft wiederholen, bis es gefällt.

```bash
cd heimwaerts && GEMINI_API_KEY=<dein-schluessel> node tools/generate-art.mjs --only event.intro --force
```

Das gelungene Bild als Anker ablegen (liefert Google ein JPEG, heißt die Datei `event.intro.jpg` und der Anker entsprechend `art/reference.jpg`):

```bash
cd heimwaerts && cp assets/art/event.intro.png art/reference.png
```

Alle übrigen Motive erzeugen. Vorhandene werden übersprungen:

```bash
cd heimwaerts && GEMINI_API_KEY=<dein-schluessel> node tools/generate-art.mjs
```

Einzelne Motive neu erzeugen:

```bash
cd heimwaerts && GEMINI_API_KEY=<dein-schluessel> node tools/generate-art.mjs --only civ.ix,event.gate --force
```

Hinweise:

- Den Schlüssel gibt es in Google AI Studio. Er gehört nie in eine Datei im Repository. Entweder wie oben vor den Befehl schreiben oder einmal pro Terminalsitzung mit `export GEMINI_API_KEY=<dein-schluessel>` setzen.
- Google benennt die Bildmodelle öfter um. Meldet das Werkzeug „model not found“, den aktuellen Namen aus der Gemini-Dokumentation mitgeben: `GEMINI_IMAGE_MODEL=<modellname>`.
- Stand der Prüfung: Der Ablauf ohne Netz (`--dry-run`, Fehlermeldungen, Einlesen eines Spielstands) ist getestet. Der Aufruf der Google-Schnittstelle selbst konnte beim Schreiben nicht ausprobiert werden, weil kein Schlüssel vorlag. Beim ersten echten Lauf mit einem einzelnen Motiv beginnen.
- Die Bildgenerierung kostet je nach Tarif Geld pro Bild. Das Werkzeug erzeugt nur, was fehlt.

## Ohne Werkzeug

Jeder Prompt aus `--dry-run` lässt sich auch von Hand in die Gemini-App einfügen. Das Bild dann unter dem Schlüsselnamen in `assets/art/` speichern und von Hand ins Manifest eintragen.

## Checkliste für ein neues Bild

- Beginnt der Prompt mit den Bausteinen aus `style.json`?
- War der Stil-Anker dabei?
- Stimmen Seitenverhältnis und Dateigröße?
- Kein Text, kein Wasserzeichen, keine Signatur im Bild?
- Wirkt es neben den vorhandenen Bildern wie aus derselben Hand?
- Steht der Schlüssel im Manifest?
