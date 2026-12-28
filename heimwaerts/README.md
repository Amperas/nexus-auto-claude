# Hearthward

Ein Weltraum-Aufbauspiel für den Browser, auf Deutsch und Englisch. Ein Trägerschiff, gebaut für einen Krieg, ist durch ein Wurmloch in eine fremde Galaxie gefallen. Mit rund 400 Menschen an Bord, geführt von der Schiffs-KI ARGOS, muss es Rohstoffe abbauen, sich Platz für Platz ausbauen, forschen, mit fremden Völkern auskommen, Piraten abwehren und den Weg nach Hause finden. Der Feind, für den das Schiff gebaut wurde, zeigt sich erst ganz am Ende.

Der Ordner heißt aus der Anfangszeit noch `heimwaerts`, ebenso der Container und die Schlüssel der Spielstände im Browser. Das bleibt so, damit vorhandene Spielstände und Installationen weiter funktionieren.

## Was drin ist (Version 0.2)

- **Galaxie** mit 10.000 Sternen in vier Spiralarmen. Planeten, Vorkommen, verborgene Vorkommen und Anomalien entstehen aus einem Startwert und sind bei gleichem Startwert immer gleich.
- **Trägerschiff** mit Modulplätzen, die sich weiterentwickeln: Jeder Platz lässt sich zu einer Sektion umbauen (Flugdeck, Forschung, Medizin und Kybernetik, Industrie, Gefechtssektion) und in vier Stufen verstärken. Die Hülle wächst von 14 auf bis zu 96 Plätze. 33 Module mit bis zu zehn Ausbaustufen.
- **Forschung**: 353 Technologien in 111 Entwicklungslinien und zwölf Zweigen.
- **Sonden** erkunden Nachbarsysteme im Voraus. **Bergbaudrohnen** und **Roboterteams** fliegen sichtbar vom Träger zu Vorkommen und Fundstellen.
- **Dock und Werft**: Korvetten, Fregatten, Zerstörer und Hilfsschiffe bauen. Raumjachten und Überlebende können andocken.
- **Besatzung**: bis zu 100 benannte Charaktere mit eigenem Porträt, zehn Führungsposten, Reserve, Erfahrung, Ausrüstung in sechs Inventarplätzen, Schiffslager und Fertigung.
- **Diplomatie**: acht Völker mit Verhältnis, Botschaften, Geschenken, Handel und Kontingenten, die an Bord kommen.
- **Gefahren**: Piraten, die mit der Zeit stärker werden, und im Endspiel die Aschenflotte am Tor.
- **Zwei Sprachen** von Anfang an, umschaltbar im Titelbild und im Menü. Weitere Sprachen sind je ein Ordner mit vier Dateien.
- **Zeit**: jederzeit pausierbar (Leertaste), drei Geschwindigkeiten. Ereignisse halten die Zeit an.
- **Spielstände**: automatisch im Browser, zusätzlich Export und Import als Datei. Stände aus Version 0.1 werden übernommen.
- Läuft auf Desktop und Handy, lässt sich auf dem Handy zum Startbildschirm hinzufügen.
- **Vorbereitet, noch nicht spielbar**: Daten für begehbare Decks und Planetenoberflächen in 3D (`src/world/scene.js`).

## Stand der Balance

Die Zahlen sind ein erster Wurf und noch nicht von Menschen durchgespielt. Ein automatischer Testspieler (`npm run balance`) spielt die Kampagne mit einer einfachen Strategie durch. In vier Galaxien brauchte er zwischen 9.800 und 15.200 Spieltage bis zur Heimkehr. Bei mittlerer Geschwindigkeit (ein Spieltag pro Sekunde) sind das knapp drei bis gut vier Stunden reine Laufzeit, dazu kommt die Zeit für Entscheidungen in der Pause. Wie lange ein Mensch wirklich braucht und wo es zäh wird, zeigt erst das Probespielen. Die beiden Stellschrauben dafür stehen in `src/data/tech.js` (`TIER_COST`) und `src/ui/app.js` (`SPEEDS`).

## Starten

Es gibt keinen Build-Schritt und keine Abhängigkeiten. Ein beliebiger statischer Webserver genügt.

```bash
cd heimwaerts
python3 -m http.server 8080
```

Danach im Browser `http://localhost:8080` öffnen. Die Datei `index.html` direkt per Doppelklick zu öffnen funktioniert nicht, weil Browser JavaScript-Module nur über einen Server laden.

## Testen

```bash
cd heimwaerts
node --test
```

Prüft die Spiellogik ohne Browser (Galaxie, Technologiebaum, Kampagne, Bauen, Sonden, Dock, Piraten, Charaktere, Spielstände) und die Sprachen: Jeder Text muss auf Deutsch und Englisch vorhanden sein. Braucht Node 22 oder neuer.

```bash
cd heimwaerts
npm install --no-save playwright
npx playwright install chromium
npm run test:e2e
```

Spielt die ersten Schritte in einem echten Browser durch, einmal am Desktop und einmal in Handygröße, in beiden Sprachen. Der Test sendet dabei dieselben Sicherheitsregeln wie der echte Server. Mit `BASE_URL=https://deine-adresse npm run test:e2e` prüft er einen laufenden Server.

```bash
cd heimwaerts
npm run balance
```

Lässt den automatischen Testspieler laufen und zeigt alle 500 Spieltage den Stand (Technologien, Plätze, Kampfkraft, Vorräte).

## Bedienung

| Taste | Wirkung |
|---|---|
| Leertaste | Pause an/aus |
| 1, 2, 3 | Geschwindigkeit |
| Esc | Dialog schließen |
| Mausrad, Ziehen, Zwei-Finger-Geste | Karte zoomen und verschieben |

## Weitere Unterlagen

| Datei | Inhalt |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | Aufbau des Codes und Anleitungen zum Erweitern, auch für neue Sprachen |
| [DEPLOY.md](DEPLOY.md) | Hosting auf einem Docker-Host mit eigener Domain |
| [deploy/HOMELAB.md](deploy/HOMELAB.md) | Eigene VM auf Proxmox, eigenes Git, Adresse im Heimnetz |
| [art/STYLEGUIDE.md](art/STYLEGUIDE.md) | Einheitlicher Bildstil und KI-Bilder |
| [ROADMAP.md](ROADMAP.md) | Ideen für die nächsten Ausbaustufen |

## Ordner

```
heimwaerts/
├── index.html            Einstieg
├── css/                  Gestaltung und Schriften
├── src/
│   ├── core/             Zufallszahlen, Übersetzung
│   ├── data/             Spielinhalte als Tabellen (Module, Technologien, Schiffe, Ausrüstung …)
│   ├── i18n/             Texte je Sprache (de, en)
│   ├── sim/              Spiellogik ohne Browser-Abhängigkeit
│   ├── ui/               Ansichten und Bedienung
│   └── world/            Vorbereitung für 3D (Decks, Oberflächen), nur Daten
├── art/                  Stilvorgaben und Motivliste für KI-Bilder
├── assets/               Schriften, Symbole, Bilder
├── tools/                Hilfsprogramme (Bilder erzeugen, Testspieler)
├── tests/                Logiktests und Browser-Test
└── deploy/               Container, Webserver-Konfiguration, Skripte für eine eigene VM
```

## Lizenzen

Die Schriften Barlow, Barlow Condensed und Saira Stencil One stehen unter der SIL Open Font License 1.1 und liegen im Ordner `assets/fonts/`. Der Lizenztext steht in `assets/fonts/LICENSE.txt`.
