# Heimwärts

Ein Weltraum-Aufbauspiel für den Browser. Ein beschädigtes Trägerschiff ist durch ein Wurmloch in eine fremde Galaxie gefallen. Mit rund 400 Menschen an Bord, geführt von der Schiffs-KI ARGOS, muss es Rohstoffe abbauen, sich Stück für Stück ausbauen, forschen, mit fremden Völkern auskommen und den Weg nach Hause finden.

Dies ist das Grundgerüst: spielbar von der ersten Reparatur bis zur Heimkehr, aber bewusst schlank. Es ist so aufgebaut, dass es über Jahre wachsen kann.

## Was drin ist

- **Galaxie** mit 10.000 Sternen in vier Spiralarmen. Planeten, Vorkommen, verborgene Vorkommen und Anomalien entstehen aus einem Startwert und sind bei gleichem Startwert immer gleich.
- **Trägerschiff** mit Modulplätzen. Zu Beginn sind 14 Plätze vorhanden, mehrere Module sind defekt, vier Plätze leer. Die Hülle wächst über Forschung auf bis zu 50 Plätze.
- **Wirtschaft**: Drohnen bauen Erz, Rohgas und Kristalle ab. Die Raffinerie macht daraus Legierungen und Deuterium, der Assembler druckt Bauteile.
- **Forschung**: 35 Technologien in sechs Zweigen (Antrieb, Waffen, Verteidigung, Ressourcenabbau, Industrie, Wissenschaft).
- **Offiziere**: sechs Posten, eigene Charaktererstellung mit gezeichnetem Porträt, eigenem Bild oder fertigem Prompt für ein KI-Bild im Spielstil.
- **Diplomatie**: acht Völker mit Verhältnis, Botschaften, Geschenken, Handel. Befreundete Völker schicken Kontingente an Bord, die das Schiff verstärken.
- **Kampagne**: fünf Leitfeuer führen zum Tor im Zentrum der Galaxie.
- **Zeit**: jederzeit pausierbar (Leertaste), drei Geschwindigkeiten. Ereignisse halten die Zeit an.
- **Spielstände**: automatisch im Browser, zusätzlich Export und Import als Datei.
- Läuft auf Desktop und Handy, lässt sich auf dem Handy zum Startbildschirm hinzufügen.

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

Prüft die Spiellogik ohne Browser (Galaxie, Kampagne lösbar, Bauen, Forschung, Diplomatie, Spielstände). Braucht Node 22 oder neuer.

```bash
cd heimwaerts
npm install --no-save playwright
npx playwright install chromium
npm run test:e2e
```

Spielt die ersten Schritte in einem echten Browser durch, einmal am Desktop und einmal in Handygröße. Der Test sendet dabei dieselben Sicherheitsregeln wie der echte Server. Mit `BASE_URL=https://deine-adresse npm run test:e2e` prüft er einen laufenden Server.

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
| [ARCHITECTURE.md](ARCHITECTURE.md) | Aufbau des Codes und Anleitungen zum Erweitern |
| [DEPLOY.md](DEPLOY.md) | Hosting auf dem eigenen Server mit eigener Domain |
| [art/STYLEGUIDE.md](art/STYLEGUIDE.md) | Einheitlicher Bildstil und KI-Bilder |
| [ROADMAP.md](ROADMAP.md) | Ideen für die nächsten Ausbaustufen |

## Ordner

```
heimwaerts/
├── index.html            Einstieg
├── css/                  Gestaltung und Schriften
├── src/
│   ├── core/             Zufallszahlen
│   ├── data/             Spielinhalte als Daten (Module, Technologien, Völker …)
│   ├── sim/              Spiellogik ohne Browser-Abhängigkeit
│   └── ui/               Ansichten und Bedienung
├── art/                  Stilvorgaben und Motivliste für KI-Bilder
├── assets/               Schriften, Symbole, Bilder
├── tools/                Hilfsprogramme (Bilder erzeugen)
├── tests/                Logiktests und Browser-Test
└── deploy/               Container und Webserver-Konfiguration
```

## Lizenzen

Die Schriften Barlow, Barlow Condensed und Saira Stencil One stehen unter der SIL Open Font License 1.1 und liegen im Ordner `assets/fonts/`. Der Lizenztext steht in `assets/fonts/LICENSE.txt`.
