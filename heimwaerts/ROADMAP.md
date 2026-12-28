# Fahrplan

Eine Sammlung von Ausbaustufen, grob nach Aufwand und Reihenfolge sortiert. Nichts davon ist versprochen. Die Liste soll helfen, an einem freien Abend schnell etwas Passendes zu finden.

## Stand heute

Das Grundgerüst ist von Anfang bis Ende spielbar: Reparieren, Abbauen, Verarbeiten, Bauen, Forschen, Springen, Erstkontakte, Handel, Kontingente, fünf Leitfeuer, Heimkehr. Die Zahlen sind ein erster Wurf. Wie lange eine Partie dauert und wo sie zäh wird, zeigt erst das Spielen.

## Als Nächstes (kleine Schritte)

- **Balance nach den ersten Testrunden.** Notieren, wann Rohstoffe knapp werden und wann nichts zu tun ist. Fast alles lässt sich in `src/data/` über Zahlen einstellen.
- **Mehr Ereignisse.** Der schnellste Weg zu mehr Abwechslung. Ein Ereignis ist ein Eintrag in `events.js`.
- **Bilder.** Stil-Anker festlegen, dann die neun Ereignisbilder und acht Völker erzeugen (siehe `art/STYLEGUIDE.md`).
- **Töne.** Ein leiser Klangteppich und ein paar Signaltöne für Ereignisse, mit Lautstärkeregler und Stummschaltung.
- **Einstellungen.** Autopause bei bestimmten Meldungen, Schriftgröße, Farbenblind-Modus für die Sternklassen.
- **Rückmeldung der Tester.** Ein Menüpunkt, der Spielstand und eine kurze Notiz als Datei exportiert, die man per Messenger schicken kann.

## Schiff und Besatzung

- **Mehr Mutterschiff-Gefühl.** Module mit Nachbarschaftsboni (Raffinerie neben Lager), Decks mit eigenem Charakter, sichtbare Schäden am Rumpf.
- **Beiboote.** Jäger, Bergungsschiffe und Aufklärer als eigene Einheiten aus dem Hangar statt nur als Zahlenwert.
- **Aufklärer vorausschicken.** Systeme erkunden, ohne mit dem Träger hinzuspringen.
- **Besatzung mit Gesichtern.** Benannte Spezialisten unterhalb der Offiziere, Verletzungen, Beförderungen, Verluste, die im Logbuch bleiben.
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

Heute entscheidet ein Vergleich von Angriffs- und Verteidigungswert. Mögliche Stufen:

1. Gefechtsbericht mit mehreren Runden und Entscheidungen (angreifen, abdrehen, verhandeln).
2. Jägerstaffeln und Geschütze als einzelne Werte mit Stärken und Schwächen.
3. Eine einfache taktische Ansicht.

## Technik

- **Spielstände auf dem Server.** Ein kleiner Dienst neben dem Container, damit PC und Handy denselben Stand haben. Braucht Konten oder einen persönlichen Code und damit ein Datenschutzkonzept.
- **Offline spielbar.** Ein Service Worker, der die Dateien auf dem Gerät hält. Erst sinnvoll, wenn sich das Spiel seltener ändert, weil alte Versionen sonst hängen bleiben.
- **Erzeugungsversion der Galaxie im Spielstand**, bevor der Generator das erste Mal umgebaut wird (siehe `ARCHITECTURE.md`).
- **Mehrsprachigkeit.** Alle Texte stehen heute auf Deutsch direkt im Code. Für eine zweite Sprache müssten sie in Sprachdateien wandern.
- **Eigenes Repository.** Das Spiel liegt als Ordner in einem Repository mit anderem Zweck. Ein eigenes Repository macht Versionen, Fehlerlisten und das Ausrollen einfacher.
- **Automatische Tests bei jedem Push**, sobald das Spiel ein eigenes Repository hat.

## Gemeinsam spielen

- **Startwert teilen.** Geht schon: Wer denselben Text als Galaxie-Startwert eingibt, spielt in derselben Galaxie. Daraus lässt sich ein Vergleich machen (wer ist nach 500 Tagen am weitesten).
- **Rollenspielgruppe.** Jeder führt einen Offizier, einer das Schiff. Als erste Stufe genügt ein gemeinsamer Bildschirm und ein exportierter Stand, der reihum weitergegeben wird.
- **Echter Mehrspielermodus.** Großer Schritt, braucht einen Server, der die Simulation rechnet. Die Trennung von Logik und Oberfläche ist dafür die Voraussetzung und schon vorhanden.
