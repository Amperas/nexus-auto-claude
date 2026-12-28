# Aufbau

Dieses Dokument erklärt, wie der Code geschnitten ist und wo neue Inhalte hingehören. Ziel ist, dass das Spiel über Jahre wachsen kann, ohne dass man jedes Mal alles verstehen muss.

## Grundsätze

1. **Kein Build, keine Abhängigkeiten.** Reines JavaScript in Modulen, Zeichnen auf Canvas, Gestaltung in CSS. Was im Ordner liegt, ist das, was der Browser lädt.
2. **Inhalte sind Daten.** Module, Technologien, Völker, Rohstoffe und Posten stehen als Tabellen in `src/data/`. Ein neues Modul ist ein Eintrag, kein neuer Code.
3. **Die Spiellogik kennt keinen Browser.** Alles in `src/sim/` läuft auch in Node. Deshalb lässt es sich in Millisekunden testen.
4. **Die Oberfläche ändert nichts direkt.** Sie ruft Funktionen aus `src/sim/actions.js` auf und zeichnet danach neu.
5. **Die Galaxie wird berechnet, nicht gespeichert.** Aus dem Startwert entsteht immer dieselbe Galaxie. Der Spielstand enthält nur, was der Spieler verändert hat.

## Schichten

```
src/data   Tabellen: was es gibt
   │
src/sim    Regeln: was passiert            (läuft ohne Browser)
   │
src/ui     Darstellung und Bedienung       (läuft nur im Browser)
```

Abhängigkeiten zeigen nur nach oben in dieser Zeichnung. `sim` importiert nie aus `ui`.

### src/data

| Datei | Inhalt |
|---|---|
| `resources.js` | Rohstoffe, Startvorräte, Grundwerte der Wirtschaft |
| `modules.js` | Schiffsmodule, Hüllenstufen, Startbelegung |
| `tech.js` | Forschungszweige und Technologien |
| `crew.js` | Posten, Ränge, Werdegänge, Eigenschaften, Namen |
| `civs.js` | Völker, Handel, Kontingente, Verhältnisstufen |

### src/sim

| Datei | Aufgabe |
|---|---|
| `galaxy.js` | Erzeugt Sterne, Systeme, Vorkommen, Anomalien, Leitfeuer, Hoheitsgebiete |
| `state.js` | Neuer Spielstand, Speichern, Laden mit Prüfung |
| `derive.js` | Rechnet aus dem Spielstand alle abgeleiteten Werte aus (Energie, Raten, Reichweite …) |
| `sim.js` | Der Zeitschritt: Abbau, Verarbeitung, Bau, Forschung, Reise, Ankunft |
| `actions.js` | Alles, was der Spieler tun kann |
| `events.js` | Ereignisse mit Entscheidungen |
| `quest.js` | Missionsziele |

### src/ui

`app.js` baut den Rahmen (Kopfleiste, Navigation, Zeitsteuerung, Dialoge, Spielstände). Jede Ansicht ist eine eigene Datei mit einer Funktion `createXyView(app)`, die `{ el, render }` zurückgibt. `dom.js` enthält den Helfer `h()` zum Bauen von Elementen und die Symbole.

## Der Spielstand

Ein einziges Objekt (`state`). Die wichtigsten Teile:

| Feld | Bedeutung |
|---|---|
| `seed` | Startwert der Galaxie |
| `day` | Spielzeit in Tagen |
| `res` | Vorräte |
| `ship` | Name, Hülle, Hüllenstufe, Modulplätze, Position, Reise |
| `crew` | Kopfzahl und Moral der Besatzung |
| `mining` | Welche Drohnen an welchem Vorkommen arbeiten |
| `jobs` | Laufende Bauvorhaben |
| `tech` | Erforschtes, aktuelles Projekt, Fortschritt |
| `officers` | Die sechs Führungsoffiziere |
| `systems` | Was in besuchten Systemen passiert ist (Erkundung, Abbau, erledigte Anomalien) |
| `civs` | Verhältnis und Kontaktstand je Volk |
| `guests` | Kontingente an Bord |
| `quest` | Fragmente, bekannte Leitfeuer, erreichte Ziele |
| `event` | Ein offenes Ereignis, das auf eine Entscheidung wartet |

Abgeleitete Werte (zum Beispiel die Forschungsrate) stehen nie im Spielstand. Sie kommen immer frisch aus `derive(state)`.

### Spielstände über Versionen hinweg

`SAVE_VERSION` in `state.js` ist die Versionsnummer des Formats. `deserialize()` ist die einzige Stelle, an der alte Spielstände gelesen werden. Regeln:

- Neues Feld: in `newGame()` anlegen und in `deserialize()` mit einem Standardwert ergänzen, falls es fehlt. Die Versionsnummer muss dafür nicht steigen.
- Bedeutung eines Feldes ändert sich: Versionsnummer erhöhen und in `deserialize()` einen Umbau für ältere Stände schreiben.
- Den Test „Speichern und Laden“ in `tests/sim.test.mjs` erweitern.

### Die Galaxie stabil halten

Weil die Galaxie aus dem Startwert berechnet wird, verändert jede Änderung an der Erzeugung in `galaxy.js` auch die Galaxien bestehender Spielstände. Für Testspieler heißt das: Ihr Schiff steht plötzlich in einem anderen System. Sobald Leute ernsthaft spielen, deshalb:

- Erzeugung nur noch ergänzen, nicht umbauen, oder
- eine Erzeugungsversion im Spielstand ablegen und alte Versionen des Generators behalten.

Die Reihenfolge der Zufallszahlen ist Teil des Formats. Ein zusätzlicher Zufallsaufruf mitten in einer Funktion verschiebt alles danach.

## Der Zeitschritt

`app.js` ruft pro Bild mehrmals `step(state, g, STEP)` mit festen 0,05 Tagen auf. Feste Schritte sorgen dafür, dass das Spiel bei jeder Geschwindigkeit gleich rechnet. `step()` schreibt Meldungen für die Oberfläche in `state._fx`. Die Oberfläche leert diese Liste nach jedem Bild. `_fx` wird nicht gespeichert.

## Aktionen

Jede Aktion hat dieselbe Form:

```js
export function repair(state, g, slotIndex) {
  // prüfen, bezahlen, Spielstand ändern
  return { ok: true, msg: 'Reparatur begonnen.' };
}
```

Immer `(state, g, ...)` als erste Parameter, immer `{ ok, msg }` zurück. Die Oberfläche ruft `app.act(repair, slotIndex)` auf und zeigt `msg` an. Ein Test stellt sicher, dass alle Aktionen diese Form haben.

## So erweiterst du das Spiel

### Neues Modul

Eintrag in `MODULES` in `src/data/modules.js`:

```js
greenhouse: {
  name: 'Gewächshaus', cat: 'Versorgung', max: 3, tech: 's2',
  cost: { metal: 70, parts: 20 }, days: 10, energy: -3, crew: 8,
  fx: { supplies: 5, morale: 2 },
  desc: 'Frisches Grün hebt die Stimmung und füllt die Vorratskammern.',
},
```

`fx` enthält die Wirkung pro Ausbaustufe. Welche Schlüssel es gibt und wie sie verrechnet werden, steht in `derive.js`. Ein neuer Wirkungsschlüssel braucht dort eine Zeile. `tech` ist optional und schaltet das Modul erst nach dieser Technologie frei.

### Neue Technologie

Eintrag in `TECH` in `src/data/tech.js`:

```js
m6: { name: 'Tiefkernbohrung', branch: 'mining', tier: 6, req: ['m5'],
      mods: { mining: 0.5 }, desc: 'Abbau +50 %.' },
```

`mods` sind prozentuale Aufschläge, `flags` schalten Fähigkeiten frei. Der Baum in der Forschungsansicht ordnet sich selbst nach `branch` und `tier`.

### Neues Ereignis

Eintrag in `EVENTS` in `src/sim/events.js`. Ein Ereignis ist eine Funktion, die Titel, Text, Bildschlüssel und Entscheidungen liefert:

```js
plague: (state) => ({
  title: 'Fieber auf Deck 4',
  art: 'event.crew',
  text: 'Das Lazarett meldet zwölf Fälle in zwei Tagen.',
  choices: [
    { label: 'Deck abriegeln', hint: 'Moral sinkt', run: () => { state.crew.morale -= 5; return 'Die Lage beruhigt sich nach einer Woche.'; } },
    { label: 'Weiterarbeiten', run: () => { state.crew.count -= 3; return 'Drei Menschen überleben das Fieber nicht.'; } },
  ],
}),
```

Ausgelöst wird ein Ereignis, indem irgendwo `state.event = { kind: 'plague' }` gesetzt wird, typischerweise in `sim.js` bei der Ankunft oder nach Zufall.

### Neues Volk

Eintrag in `CIVS` in `src/data/civs.js` mit `id`, Name, Farbe, Begrüßungstext, Handelsangeboten und optional einem Kontingent (`guest`). Die Hoheitsgebiete verteilt `galaxy.js` automatisch. Achtung: Ein zusätzliches Volk verändert die Verteilung in bestehenden Galaxien, siehe „Die Galaxie stabil halten“.

### Neues Missionsziel

Eintrag in `OBJECTIVES` in `src/sim/quest.js`. Die Reihenfolge ist der rote Faden. `test` bekommt den Spielstand und gibt wahr zurück, sobald das Ziel erreicht ist.

### Neue Ansicht

1. Datei `src/ui/xyView.js` mit `export function createXyView(app)`, die `{ el, render }` zurückgibt.
2. In `app.js` in die Liste der Ansichten und in die Navigation eintragen.
3. Ein Symbol in `dom.js` ergänzen.

### Neuer Rohstoff

Eintrag in `RES` und `RES_ORDER` in `src/data/resources.js`. Die Kopfleiste, Kosten und Handel übernehmen ihn automatisch. Woher er kommt (Abbau, Verarbeitung, Handel), muss in `galaxy.js`, `sim.js` oder `civs.js` ergänzt werden.

## Sicherheit im Browser

- Texte werden nie als HTML eingefügt. `h()` setzt Text immer als Textknoten. Nur im Code erzeugte Grafiken (SVG) gehen über die Eigenschaft `svg`.
- Importierte Spielstände werden in `deserialize()` vollständig geprüft und auf sinnvolle Bereiche begrenzt.
- Der Server erlaubt nur Inhalte von der eigenen Adresse (Content-Security-Policy in `deploy/nginx.conf`). Der Browser-Test prüft das mit. Wer später etwas von einem fremden Server laden will, muss die Regel dort bewusst erweitern.

## Tests

| Befehl | Prüft |
|---|---|
| `node --test` | Spiellogik: Galaxie gleichbleibend, Kampagne auf mehreren Startwerten lösbar, Bauen, Forschen, Diplomatie, Spielstände, Dauerlauf über 400 Tage |
| `npm run test:e2e` | Echter Browser, Desktop und Handygröße: Spielstart, Reparatur, Bau, Forschung, Sprung, Erstkontakt, Speichern und Laden, kein seitliches Überlaufen |

Faustregel: Jede neue Regel bekommt einen Logiktest. Jede neue Schaltfläche, die den Spielstand ändert, bekommt eine Zeile im Browser-Test, die den Spielstand danach prüft.
