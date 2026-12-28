# Aufbau

Dieses Dokument erklärt, wie der Code geschnitten ist und wo neue Inhalte hingehören. Ziel ist, dass das Spiel über Jahre wachsen kann, ohne dass man jedes Mal alles verstehen muss.

## Grundsätze

1. **Kein Build, keine Abhängigkeiten.** Reines JavaScript in Modulen, Zeichnen auf Canvas, Gestaltung in CSS. Was im Ordner liegt, ist das, was der Browser lädt.
2. **Inhalte sind Daten.** Module, Technologien, Völker, Rohstoffe, Schiffe, Ausrüstung und Posten stehen als Tabellen in `src/data/`. Ein neues Modul ist ein Eintrag, kein neuer Code.
3. **Kein Text im Code.** Tabellen und Regeln kennen nur Schlüssel. Alle Texte stehen je Sprache in `src/i18n/`. Ein Test verbietet deutsche Texte in der Oberfläche und meldet jeden Schlüssel, der in einer Sprache fehlt.
4. **Die Spiellogik kennt keinen Browser.** Alles in `src/sim/` läuft auch in Node. Deshalb lässt es sich in Millisekunden testen.
5. **Die Oberfläche ändert nichts direkt.** Sie ruft Funktionen aus `src/sim/actions.js` auf und zeichnet danach neu.
6. **Die Galaxie wird berechnet, nicht gespeichert.** Aus dem Startwert entsteht immer dieselbe Galaxie. Der Spielstand enthält nur, was der Spieler verändert hat.

## Schichten

```
src/data   Tabellen: was es gibt           (nur Schlüssel, keine Texte)
   │
src/sim    Regeln: was passiert            (läuft ohne Browser)
   │
src/ui     Darstellung und Bedienung       (läuft nur im Browser)

src/i18n   Texte je Sprache                (von sim nur als Schlüssel benannt, von ui übersetzt)
src/world  Vorbereitung für 3D             (liest den Spielstand, ändert ihn nicht)
```

Abhängigkeiten zeigen nur nach oben in dieser Zeichnung. `sim` importiert nie aus `ui`.

### src/data

| Datei | Inhalt |
|---|---|
| `resources.js` | Rohstoffe, Startvorräte, Grundwerte der Wirtschaft |
| `modules.js` | Schiffsmodule, Sektionen (`BAYS`), Platzstufen (`GRADES`), Hüllenstufen, Startbelegung |
| `tech.js` | Forschungszweige und Entwicklungslinien, aus denen die Technologien entstehen |
| `crew.js` | Posten, Ränge, Werdegänge, Eigenschaften, Namen, Obergrenze der Charaktere |
| `items.js` | Ausrüstung und Inventarplätze der Charaktere |
| `ships.js` | Schiffsklassen für Dock und Werft |
| `civs.js` | Völker, Handel, Kontingente, Verhältnisstufen |

### src/sim

| Datei | Aufgabe |
|---|---|
| `galaxy.js` | Erzeugt Sterne, Systeme, Vorkommen, Anomalien, Leitfeuer, Hoheitsgebiete |
| `state.js` | Neuer Spielstand, Speichern, Laden mit Prüfung |
| `derive.js` | Rechnet aus dem Spielstand alle abgeleiteten Werte aus (Energie, Raten, Reichweite …) |
| `sim.js` | Der Zeitschritt: Abbau, Verarbeitung, Bau, Forschung, Sonden, Werft, Reise, Ankunft, Gefechte |
| `actions.js` | Alles, was der Spieler tun kann |
| `events.js` | Ereignisse mit Entscheidungen |
| `quest.js` | Missionsziele |

### src/ui

`app.js` baut den Rahmen (Kopfleiste, Navigation, Zeitsteuerung, Dialoge, Spielstände, Sprachwahl). Jede Ansicht ist eine eigene Datei mit einer Funktion `createXyView(app)`, die `{ el, render }` zurückgibt. `dom.js` enthält den Helfer `h()` zum Bauen von Elementen, `fill()` zum Neubefüllen und die Symbole. `effects.js` macht aus Wirkungen (`fx`, `mods`, `flags`) lesbare Zeilen, damit keine Beschreibung von Hand gepflegt werden muss.

### src/i18n und src/core/i18n.js

Jede Sprache ist ein Ordner mit vier Dateien: `ui.js` (Oberfläche), `game.js` (Module, Rohstoffe, Posten, Völker, Meldungen), `tech.js` (Technologien), `events.js` (Ereignisse). `index.js` meldet die Sprachen an.

- `t('schluessel', { name: 'Wert' })` übersetzt. Platzhalter stehen als `{name}` im Text, Mehrzahl als `{n|Sonde|Sonden}`.
- Die Spiellogik übersetzt nie selbst. Sie gibt `[schluessel, parameter]` zurück, die Oberfläche macht daraus mit `tx()` Text. So bleibt das Logbuch auch nach einem Sprachwechsel in der neuen Sprache lesbar.
- Fehlt ein Schlüssel in einer Sprache, erscheint der deutsche Text.

### src/world

`scene.js` beschreibt, was eine spätere 3D-Ansicht braucht: Decks und Räume des Trägers aus den Modulplätzen (`describeShipInterior`), den Aufenthaltsort eines Charakters (`homeRoom`) und Planetenoberflächen mit Höhenprofil (`describeSurface`, `heightAt`). Alles ist aus dem Spielstand berechnet und bei gleichem Startwert gleich. Eine Darstellung gibt es noch nicht.

## Der Spielstand

Ein einziges Objekt (`state`). Die wichtigsten Teile:

| Feld | Bedeutung |
|---|---|
| `seed` | Startwert der Galaxie |
| `day` | Spielzeit in Tagen |
| `res` | Vorräte |
| `ship` | Name, Hülle, Hüllenstufe, Position, Reise und die Modulplätze: je Platz Modul `m`, Stufe `lv`, Zustand `st`, Sektion `ty`, Platzstufe `gr` |
| `crew` | Kopfzahl und Moral der Besatzung |
| `mining` | Welche Drohnen an welchem Vorkommen arbeiten |
| `jobs` | Laufende Bauvorhaben |
| `tech` | Erforschtes, aktuelles Projekt, Fortschritt |
| `chars` | Bis zu 100 Charaktere mit Posten (oder Reserve), Erfahrung, Porträt und Inventar `inv` |
| `locker` | Schiffslager für Ausrüstung |
| `probes` | Sonden im Flug |
| `docked`, `yard` | Angedockte Schiffe und der laufende Werftauftrag |
| `policy` | Vorgaben des Spielers, z. B. die Legierungsreserve |
| `systems` | Was in besuchten Systemen passiert ist (Erkundung, Abbau, erledigte Anomalien) |
| `civs` | Verhältnis und Kontaktstand je Volk |
| `guests` | Kontingente an Bord |
| `quest` | Fragmente, bekannte Leitfeuer, erreichte Ziele, Stand der Aschenflotte (`ashen`) |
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
export function repair(state, g, i) {
  const slot = state.ship.slots[i];
  if (!slot || slot.st !== 'damaged') return no('err.nothingToRepair');
  // bezahlen, Auftrag anlegen, ins Logbuch schreiben
  return ok();
}
```

Immer `(state, g, ...)` als erste Parameter, immer `{ ok, msg }` zurück. `msg` ist ein Textschlüssel mit Parametern, nie fertiger Text. Die Oberfläche ruft `app.act(repair, slotIndex)` auf und zeigt die Übersetzung an. Zu vielen Aktionen gibt es eine Auskunftsfunktion (`upgradeInfo`, `bayInfo`, `gradeInfo`, `probeInfo`, `shipInfo` …), die sagt, ob die Aktion möglich ist und was sie kostet. Ein Test stellt sicher, dass alle Aktionen diese Form haben.

## So erweiterst du das Spiel

### Neues Modul

Eintrag in `MODULES` in `src/data/modules.js`:

```js
greenhouse: { cat: 'supply', bay: 'gen', max: 6,
  cost: { metal: 70, parts: 20 }, days: 10, energy: -3, crew: 8,
  fx: { supplies: 5, morale: 2 } },
```

Dazu die Texte in jeder Sprache in `src/i18n/<sprache>/game.js`:

```js
'mod.greenhouse': 'Gewächshaus',
'mod.greenhouse.desc': 'Frisches Grün hebt die Stimmung und füllt die Vorratskammern.',
```

`fx` enthält die Wirkung pro Ausbaustufe. Welche Schlüssel es gibt und wie sie verrechnet werden, steht in `derive.js`. Ein neuer Wirkungsschlüssel braucht dort eine Zeile und einen Text `fxm.<schlüssel>` (Module) oder `fx.<schlüssel>` (Technologien, Schiffe, Ausrüstung). `bay` nennt die Sektion, in der das Modul 25 % mehr leistet. Mit `need: true` lässt es sich nur dort bauen. `tech` ist optional und schaltet das Modul erst nach dieser Technologie frei.

### Neue Technologie

Technologien entstehen aus Entwicklungslinien. Eine Zeile in `LINES` in `src/data/tech.js` ergibt mehrere Stufen:

```js
['deepcore', 'mining', 4, 3, { mining: 0.15 }, { req: ['drill2'] }],
```

Das sind drei Technologien `deepcore1` bis `deepcore3` im Zweig Ressourcenabbau, die erste auf Rang 4, jede mit +15 % Abbau. Der Kopf der Datei erklärt alle Felder. Dazu die Texte `tech.deepcore` und `tech.deepcore.desc` in `src/i18n/<sprache>/tech.js`. Die Stufennummer und die Beschreibung der Wirkung ergänzt die Oberfläche selbst. Die Kosten je Rang stehen in `TIER_COST`.

### Neues Ereignis

Eintrag in `EVENTS` in `src/sim/events.js`. Ein Ereignis ist eine Funktion, die Titel, Text, Bildschlüssel und Entscheidungen liefert. Alle Texte sind Schlüssel (`T` ist eine Kurzform für `[schluessel, parameter]`):

```js
plague: (state) => ({
  title: T('ev.plague.title'),
  art: 'event.crew',
  text: T('ev.plague.text', { cases: 12 }),
  choices: [
    { label: T('ev.plague.seal'), hint: T('ev.plague.sealHint'), run: () => { state.crew.morale -= 5; return T('ev.plague.sealRes'); } },
    { label: T('ev.plague.work'), run: () => { state.crew.count -= 3; return T('ev.plague.workRes'); } },
  ],
}),
```

Die Texte dazu kommen in `src/i18n/<sprache>/events.js`. Ausgelöst wird ein Ereignis, indem irgendwo `state.event = { kind: 'plague' }` gesetzt wird, typischerweise in `sim.js` bei der Ankunft oder nach Zufall.

### Neue Sprache

1. Den Ordner `src/i18n/en/` kopieren, zum Beispiel nach `src/i18n/fr/`, und die vier Dateien übersetzen. Schlüssel und Platzhalter in geschweiften Klammern bleiben unverändert.
2. In `src/i18n/index.js` die vier Dateien importieren und mit `registerLocale('fr', { name: 'Français', locale: 'fr-FR' }, { … })` anmelden.
3. In `tests/sim.test.mjs` die Sprache in die Liste des Tests „Sprachen“ aufnehmen. Er meldet fehlende Schlüssel und abweichende Platzhalter.

Die Sprachwahl im Titelbild und im Menü zeigt die neue Sprache von selbst an.

### Neue Schiffsklasse, neue Ausrüstung

Schiffsklassen stehen in `SHIPS` in `src/data/ships.js` (Texte `ship.<id>`), Ausrüstung in `ITEMS` in `src/data/items.js` (Texte `item.<id>`). Beide bringen ihre Wirkung als `mods` mit und werden von Werft, Dock, Lager und Personalakte automatisch angeboten.

### Neues Volk

Eintrag in `CIVS` in `src/data/civs.js` mit `id`, Farbe, Handelsangeboten und optional einem Kontingent (`guest`). Name und Begrüßung stehen in den Sprachdateien. Die Hoheitsgebiete verteilt `galaxy.js` automatisch. Achtung: Ein zusätzliches Volk verändert die Verteilung in bestehenden Galaxien, siehe „Die Galaxie stabil halten“.

### Neues Missionsziel

Eintrag in `OBJECTIVES` in `src/sim/quest.js`. Die Reihenfolge ist der rote Faden. `test` bekommt den Spielstand und gibt wahr zurück, sobald das Ziel erreicht ist. Die Texte heißen `obj.<id>` und `obj.<id>.hint`.

### Neue Ansicht

1. Datei `src/ui/xyView.js` mit `export function createXyView(app)`, die `{ el, render }` zurückgibt.
2. In `app.js` in die Liste der Ansichten und in die Navigation eintragen.
3. Ein Symbol in `dom.js` ergänzen und den Namen als `ui.nav.<id>` in die Sprachdateien schreiben.

### Neuer Rohstoff

Eintrag in `RES` und `RES_ORDER` in `src/data/resources.js`, Name als `res.<id>` in den Sprachdateien. Die Kopfleiste, Kosten und Handel übernehmen ihn automatisch. Woher er kommt (Abbau, Verarbeitung, Handel), muss in `galaxy.js`, `sim.js` oder `civs.js` ergänzt werden.

## Sicherheit im Browser

- Texte werden nie als HTML eingefügt. `h()` setzt Text immer als Textknoten. Nur im Code erzeugte Grafiken (SVG) gehen über die Eigenschaft `svg`.
- Importierte Spielstände werden in `deserialize()` vollständig geprüft und auf sinnvolle Bereiche begrenzt.
- Der Server erlaubt nur Inhalte von der eigenen Adresse (Content-Security-Policy in `deploy/nginx.conf`). Der Browser-Test prüft das mit. Wer später etwas von einem fremden Server laden will, muss die Regel dort bewusst erweitern.

## Spieldauer einstellen

Zwei Stellen bestimmen, wie lange eine Kampagne dauert:

- `TIER_COST` in `src/data/tech.js`: Forschungspunkte je Rang.
- `SPEEDS` in `src/ui/app.js`: Spieltage pro Sekunde je Geschwindigkeitsstufe.

`npm run balance` lässt einen automatischen Testspieler (`tools/autoplay.mjs`) die Kampagne durchspielen und zeigt, nach wie vielen Spieltagen er wie weit ist. Er spielt mit einer einfachen, festen Strategie und ersetzt kein Probespielen, findet aber Sackgassen in der Wirtschaft. Nach Änderungen an Kosten oder Erträgen lohnt ein Lauf mit zwei, drei Startwerten: `node tools/autoplay.mjs 7 24000`.

## Tests

| Befehl | Prüft |
|---|---|
| `node --test` | Spiellogik: Galaxie gleichbleibend, Technologiebaum vollständig erreichbar, Kampagne lösbar, Bauen, Sektionen und Platzstufen, Sonden, Dock und Werft, Piraten, Charaktere und Ausrüstung, Spielstände samt Übernahme alter Stände, Dauerlauf. Dazu die Sprachen: gleiche Schlüssel und Platzhalter in allen Sprachen, kein fest eingebauter Text in der Oberfläche |
| `npm run test:e2e` | Echter Browser, Desktop und Handygröße, Deutsch und Englisch: Spielstart, Reparatur, Bau, Sektion umbauen, Forschung, Sonde, Sprung, Besatzung, Dock, Speichern und Laden, kein seitliches Überlaufen, keine unübersetzten Schlüssel |
| `npm run balance` | Kein Test mit Bestanden oder Durchgefallen, sondern eine Messung der Spieldauer |

Faustregel: Jede neue Regel bekommt einen Logiktest. Jede neue Schaltfläche, die den Spielstand ändert, bekommt eine Zeile im Browser-Test, die den Spielstand danach prüft.
