# Fahrplan

Eine Sammlung von Ausbaustufen, grob nach Aufwand und Reihenfolge sortiert. Nichts davon ist versprochen. Die Liste soll helfen, an einem freien Abend schnell etwas Passendes zu finden.

## Stand heute

Version 0.2 ist von Anfang bis Ende spielbar, auf Deutsch und Englisch: Reparieren, Abbauen, Verarbeiten, Bauen, Sektionen umbauen und Plätze verstärken, 353 Technologien erforschen, Sonden vorausschicken, Springen, Erstkontakte, Handel, Kontingente, Piraten, Dock und Werft, bis zu 100 Charaktere mit Ausrüstung, fünf Leitfeuer, die Aschenflotte am Tor, Heimkehr.

Die Zahlen sind ein erster Wurf. Ein automatischer Testspieler braucht 10.000 bis 15.000 Spieltage für die Kampagne. Von Menschen durchgespielt ist sie noch nicht.

## Als Nächstes (kleine Schritte)

- **Balance nach den ersten Testrunden.** Notieren, wann Rohstoffe knapp werden und wann nichts zu tun ist. Bekannt aus den Läufen des Testspielers: Im späten Spiel laufen die Lager über, die Wirtschaft braucht dort mehr Abnehmer (teurere Spätmodule, Unterhalt der Flotte). Die Spieldauer lässt sich über `TIER_COST` und `SPEEDS` einstellen (siehe `ARCHITECTURE.md`).
- **Mehr Ereignisse.** Der schnellste Weg zu mehr Abwechslung. Ein Ereignis ist ein Eintrag in `events.js` plus Texte in beiden Sprachen.
- **Bilder.** Stil-Anker festlegen, dann Ereignisbilder, Völker und Porträts erzeugen (siehe `art/STYLEGUIDE.md`). Bewusst nach der Spieltiefe eingeplant.
- **Töne.** Ein leiser Klangteppich und ein paar Signaltöne für Ereignisse, mit Lautstärkeregler und Stummschaltung.
- **Einstellungen.** Autopause bei bestimmten Meldungen, Schriftgröße, Farbenblind-Modus für die Sternklassen.
- **Rückmeldung der Tester.** Ein Menüpunkt, der Spielstand und eine kurze Notiz als Datei exportiert, die man per Messenger schicken kann.
- **Weitere Sprachen.** Je Sprache ein Ordner mit vier Dateien (siehe `ARCHITECTURE.md`, „Neue Sprache“).

## 3D: Decks und Planetenoberflächen

Vorbereitet ist die Datenseite in `src/world/scene.js`: Decks und Räume des Trägers aus den Modulplätzen, der Aufenthaltsort jedes Charakters, Planetenoberflächen mit Höhenprofil. Mögliche Stufen:

1. Eine einfache Draufsicht auf ein Deck, in der sich ein Charakter von Raum zu Raum bewegen lässt. Prüft, ob die Daten reichen.
2. Eine 3D-Ansicht (WebGL) für das Schiffsinnere, zuerst mit einfachen Körpern statt Modellen.
3. Außeneinsätze auf Planeten: Landeteam aus Charakteren, Ausrüstung aus dem Inventar entscheidet, was möglich ist.

Bis dahin bleibt das Spiel ohne Abhängigkeiten. Eine 3D-Bibliothek wäre die erste und sollte lokal ausgeliefert werden, damit die Sicherheitsregeln des Servers gleich bleiben.

## Schiff und Besatzung

- **Mehr Mutterschiff-Gefühl.** Module mit Nachbarschaftsboni (Raffinerie neben Lager), Decks mit eigenem Charakter, sichtbare Schäden am Rumpf.
- **Staffeln als Einheiten.** Jäger und Bomber einzeln mit Piloten aus der Besatzung statt als Zahlenwert des Moduls.
- **Angedockte Schiffe mit Aufträgen.** Fregatten auf Geleitschutz, Frachter auf Handelsfahrt, Jachten mit Passagieren und eigenen Geschichten.
- **Besatzung mit Schicksal.** Verletzungen, Verluste, die im Logbuch bleiben, Beziehungen zwischen Charakteren.
- **Mehr Ausrüstung.** Seltene Fundstücke, Sätze, die zusammen mehr bewirken, Ausrüstung von fremden Völkern.
- **Offiziere mit Geschichte.** Persönliche Ereignisketten je Werdegang und Eigenschaft.
- **ARGOS als Figur.** Die Schiffs-KI kommentiert Entscheidungen, hat eine eigene Entwicklung und eigene Ziele.

## Galaxie und Erkundung

- **Mehr Arten von Fundstellen.** Mehrstufige Ausgrabungen, die Zeit und ein Team binden.
- **Regionen mit Charakter.** Nebel, die Sensoren stören, Sternhaufen mit reichen Vorkommen, Leerräume zwischen den Armen.
- **Geschichte der Erbauer.** Fragmente, die sich über die Kampagne zu einer Erzählung fügen.
- **Zweites Kampagnenende.** Bleiben statt heimkehren, wenn das Schiff groß und die Bündnisse stark genug sind.

## Diplomatie

- **Aufträge der Völker.** Liefern, erkunden, vermitteln, mit Folgen für das Verhältnis zu ihren Nachbarn.
- **Beziehungen untereinander.** Wer den Thessari hilft, verärgert das Vael-Konkordat.
- **Kontingente mit Eigenleben.** Spannungen an Bord zwischen Völkern, gemeinsame Feste, Bitten und Forderungen.
- **Fremde Technik.** Module, die es nur über ein bestimmtes Volk gibt.

## Kampf

Heute entscheidet ein Vergleich von Angriffs- und Verteidigungswert, Geleitschiffe und Staffeln zählen mit. Piraten werden mit der Zeit stärker, die Aschenflotte wartet am Tor. Mögliche Stufen:

1. Gefechtsbericht mit mehreren Runden und Entscheidungen (angreifen, abdrehen, verhandeln).
2. Jägerstaffeln und Geschütze als einzelne Werte mit Stärken und Schwächen.
3. Eine einfache taktische Ansicht.

## Technik

- **Spielstände auf dem Server.** Ein kleiner Dienst neben dem Container, damit PC und Handy denselben Stand haben. Braucht Konten oder einen persönlichen Code und damit ein Datenschutzkonzept.
- **Offline spielbar.** Ein Service Worker, der die Dateien auf dem Gerät hält. Erst sinnvoll, wenn sich das Spiel seltener ändert, weil alte Versionen sonst hängen bleiben.
- **Erzeugungsversion der Galaxie im Spielstand**, bevor der Generator das erste Mal umgebaut wird (siehe `ARCHITECTURE.md`).
- **Eigenes Repository.** Das Spiel liegt als Ordner in einem Repository mit anderem Zweck. Ein eigenes Repository (zum Beispiel im privaten Git, siehe `deploy/HOMELAB.md`) macht Versionen, Fehlerlisten und das Ausrollen einfacher.
- **Umzug auf einen externen Server.** Der Container ist derselbe. Es ändern sich nur der Host und der Weg der Domain (siehe `DEPLOY.md`).
- **Automatische Tests bei jedem Push**, sobald das Spiel ein eigenes Repository hat.

## Gemeinsam spielen

- **Startwert teilen.** Geht schon: Wer denselben Text als Galaxie-Startwert eingibt, spielt in derselben Galaxie. Daraus lässt sich ein Vergleich machen (wer ist nach 500 Tagen am weitesten).
- **Rollenspielgruppe.** Jeder führt einen Offizier, einer das Schiff. Als erste Stufe genügt ein gemeinsamer Bildschirm und ein exportierter Stand, der reihum weitergegeben wird.
- **Echter Mehrspielermodus.** Großer Schritt, braucht einen Server, der die Simulation rechnet. Die Trennung von Logik und Oberfläche ist dafür die Voraussetzung und schon vorhanden.
