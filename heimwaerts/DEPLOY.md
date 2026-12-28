# Hosting auf dem eigenen Server

Diese Anleitung bringt Hearthward als kleinen Container auf einen eigenen Docker-Host und macht es unter einer eigenen Adresse im Internet erreichbar. Ordner, Container und Einstellungen heißen aus der Anfangszeit noch `heimwaerts`. Wer dafür eine eigene VM auf Proxmox anlegen und den Code im eigenen Git halten will, findet die Schritte in [deploy/HOMELAB.md](deploy/HOMELAB.md). Alle Befehle sind vollständig und können kopiert werden. Werte in spitzen Klammern musst du ersetzen.

## Überblick

```
Handy / PC  ──https──►  Cloudflare  ──Tunnel──►  Docker-Host  ──►  Container "heimwaerts" (nginx, Port 8473)
                        Domain, TLS,             cloudflared
                        Zugriffsschutz
```

- Das Spiel besteht nur aus statischen Dateien. Es gibt keine Datenbank und keinen Anwendungsserver.
- Spielstände liegen im Browser des jeweiligen Geräts. Auf dem Server liegt nichts Persönliches.
- Der Container hört nur auf einem Port im Heimnetz. Nach außen geht es über den Tunnel, es muss kein Port am Router geöffnet werden.

Was hier geprüft wurde: Das Image wurde gebaut und gestartet, der Container meldet sich als gesund, liefert alle Dateitypen mit dem richtigen Typ aus, und der Browser-Test läuft gegen den Container vollständig durch (Desktop und Handygröße). Nicht geprüft werden konnte alles, was deine Umgebung betrifft: Tunnel, Domain und Zugriffsschutz.

## 1. Voraussetzungen

- Ein Host mit Docker und Docker Compose (ein Raspberry Pi genügt, das Image ist rund 90 MB groß und braucht kaum Speicher).
- Ein laufender Cloudflare-Tunnel oder ein anderer Weg, eine Adresse nach außen zu geben.
- Eine Domain, die bei Cloudflare verwaltet wird (siehe Schritt 5).

## 2. Code auf den Host holen

Variante A, direkt aus dem Repository. Ist das Repository privat, braucht der Host einen Zugang (Deploy Key oder Token).

```bash
sudo mkdir -p /opt/heimwaerts-src && sudo chown "$USER": /opt/heimwaerts-src
git clone --depth 1 --filter=blob:none --sparse <repo-adresse> /opt/heimwaerts-src
cd /opt/heimwaerts-src && git sparse-checkout set heimwaerts
```

Solange der Stand noch nicht im Hauptzweig liegt, beim Klonen `--branch <zweig>` ergänzen.

Variante B, ohne Git-Zugang auf dem Host. Auf dem Rechner mit dem Code ein Paket bauen und hinüberkopieren:

```bash
tar -C <pfad-zum-repo> --exclude=node_modules --exclude=.env -cJf /tmp/heimwaerts.txz heimwaerts
scp /tmp/heimwaerts.txz <benutzer>@<docker-host>:/tmp/heimwaerts.txz
ssh <benutzer>@<docker-host> 'sudo mkdir -p /opt/heimwaerts-src && sudo tar -C /opt/heimwaerts-src -xJf /tmp/heimwaerts.txz && rm /tmp/heimwaerts.txz'
```

In beiden Fällen liegt das Spiel danach unter `/opt/heimwaerts-src/heimwaerts`.

## 3. Port prüfen

Der Container benutzt Port 8473. Prüfen, ob er frei ist (keine Ausgabe heißt frei):

```bash
ss -ltnp | grep :8473
```

Ist er belegt, einen anderen Port festlegen:

```bash
cd /opt/heimwaerts-src/heimwaerts && printf 'HEIMWAERTS_PORT=8474\n' > .env
```

Läuft der Tunnel auf demselben Host, kann der Port zusätzlich auf den Host selbst beschränkt werden. Dann ist er aus dem Heimnetz nicht mehr direkt erreichbar:

```bash
cd /opt/heimwaerts-src/heimwaerts && printf 'HEIMWAERTS_PORT=8473\nHEIMWAERTS_BIND=127.0.0.1\n' > .env
```

## 4. Bauen und starten

```bash
cd /opt/heimwaerts-src/heimwaerts && docker compose up -d --build
```

Prüfen:

```bash
docker ps --filter name=heimwaerts --format '{{.Names}}  {{.Status}}  {{.Ports}}'
curl -s http://127.0.0.1:8473/healthz
curl -s -o /dev/null -w '%{http_code} %{content_type}\n' http://127.0.0.1:8473/
```

Erwartet: Status `Up … (healthy)`, die Antwort `ok` und `200 text/html; charset=utf-8`. Im Heimnetz ist das Spiel jetzt unter `http://<docker-host>:8473` spielbar.

## 5. Eigene Domain

### Die Domain bei Cloudflare

Zwei Möglichkeiten:

- **Unteradresse einer vorhandenen Domain**, zum Beispiel `hearthward.<deine-domain>`. Dafür ist nichts weiter nötig, weiter mit dem Tunnel.
- **Ganz neue Domain.** Bei einem Anbieter registrieren (oder direkt bei Cloudflare unter „Domain Registration“), dann im Cloudflare-Dashboard „Add a domain“ wählen und beim Anbieter die beiden angezeigten Cloudflare-Nameserver eintragen. Sobald die Domain als „Active“ erscheint, weiter mit dem Tunnel.

### Der Tunnel

Wird der Tunnel im Cloudflare-Dashboard verwaltet (Token-Tunnel):

1. Zero Trust → Networks → Tunnels → deinen Tunnel öffnen → „Public Hostname“ → „Add a public hostname“.
2. Subdomain und Domain eintragen, zum Beispiel `hearthward` und `<deine-domain>`. Für eine eigene Domain ohne Unteradresse das Feld Subdomain leer lassen.
3. Service: Type `HTTP`, URL `<ip-des-docker-hosts>:8473`. Läuft `cloudflared` selbst als Container, ist `localhost` der Tunnel-Container und nicht der Host. Dann die Heimnetz-Adresse des Docker-Hosts eintragen.
4. Speichern. Den DNS-Eintrag legt Cloudflare selbst an.

Wird der Tunnel über eine lokale `config.yml` verwaltet, dort eine Regel vor der letzten Auffangregel ergänzen:

```yaml
ingress:
  - hostname: hearthward.<deine-domain>
    service: http://<ip-des-docker-hosts>:8473
  - service: http_status:404
```

Danach den DNS-Eintrag anlegen und den Tunnel neu starten:

```bash
cloudflared tunnel route dns <tunnel-name> hearthward.<deine-domain>
docker restart <name-des-cloudflared-containers>
```

### Von außen prüfen

```bash
curl -s -o /dev/null -w '%{http_code} %{content_type}\n' https://hearthward.<deine-domain>/
curl -s https://hearthward.<deine-domain>/healthz
```

Wer das Repository auf einem Rechner mit Node hat, kann das ganze Spiel gegen die öffentliche Adresse durchspielen lassen:

```bash
cd <pfad-zum-repo>/heimwaerts && BASE_URL=https://hearthward.<deine-domain> npm run test:e2e
```

Mit aktivem Zugriffsschutz (Schritt 6) scheitert dieser Test an der Anmeldeseite. Das ist dann richtig so.

## 6. Zugriffsschutz für Tester (empfohlen)

Ohne Schutz kann jeder mit der Adresse spielen. Das ist ungefährlich, weil der Server nichts speichert, aber für eine Testrunde ist eine Einladungsliste angenehmer. Cloudflare Access ist bis 50 Personen kostenlos und braucht keine Konten: Tester geben ihre E-Mail-Adresse ein und bekommen einen Einmalcode.

1. Zero Trust → Access → Applications → „Add an application“ → „Self-hosted“.
2. Name `Hearthward`, Adresse `hearthward.<deine-domain>`, Sitzungsdauer zum Beispiel einen Monat.
3. Policy: Action `Allow`, Include → `Emails` → die Adressen der Tester eintragen.
4. Als Anmeldeweg „One-time PIN“ aktiv lassen.

Neue Tester kommen später einfach in die Liste der Policy. Wer ein vorhandenes Anmeldesystem wie Authelia vor dem Reverse Proxy betreibt, kann stattdessen dieses nutzen.

## 7. Auf dem Handy spielen

Die Adresse im Browser öffnen. Für ein eigenes Symbol und Vollbild:

- **Android (Chrome):** Menü → „Zum Startbildschirm hinzufügen“.
- **iPhone (Safari):** Teilen → „Zum Home-Bildschirm“.

## 8. Spielstände

- Jeder Spielstand liegt im Browser des Geräts, mit dem gespielt wird. PC und Handy haben getrennte Stände.
- Zum Umziehen: im Spiel Menü → „Als Datei exportieren“, auf dem anderen Gerät Menü → „Importieren“ → „Datei wählen“.
- **Wichtig:** Der Browser bindet Spielstände an die Adresse. Wechselt das Spiel später die Domain, sind die Stände unter der neuen Adresse nicht sichtbar. Vor einem Domainwechsel alle Tester exportieren lassen. Am besten die endgültige Adresse festlegen, bevor die Testrunde beginnt.
- Privates Surfen und „Websitedaten löschen“ entfernen den Stand. Ein Export ab und zu ist die Sicherung.

## 9. Aktualisieren

Variante A (Git):

```bash
cd /opt/heimwaerts-src && git pull && cd heimwaerts && docker compose up -d --build
```

Variante B (Paket): Schritt 2 B wiederholen, danach:

```bash
cd /opt/heimwaerts-src/heimwaerts && docker compose up -d --build
```

Tester bekommen die neue Version beim nächsten Laden der Seite. Der Server lässt Code nicht zwischenspeichern, ein „hartes Neuladen“ ist nicht nötig.

Bevor ein Update eingespielt wird, das Spielregeln oder die Galaxie verändert, den Abschnitt „Spielstände über Versionen hinweg“ in [ARCHITECTURE.md](ARCHITECTURE.md) lesen.

## 10. Anhalten, zurückrollen, entfernen

```bash
cd /opt/heimwaerts-src/heimwaerts && docker compose stop
```

```bash
cd /opt/heimwaerts-src/heimwaerts && docker compose start
```

Auf einen älteren Stand zurück (Variante A):

```bash
cd /opt/heimwaerts-src && git log --oneline -5 -- heimwaerts
cd /opt/heimwaerts-src && git checkout <commit> -- heimwaerts && cd heimwaerts && docker compose up -d --build
```

Ganz entfernen (Container und Image, der Ordner bleibt):

```bash
cd /opt/heimwaerts-src/heimwaerts && docker compose down --rmi local
```

## Fehlersuche

| Anzeichen | Ursache und Abhilfe |
|---|---|
| Container startet ständig neu, im Log steht `socketpair() failed (13: Permission denied)` | Auf manchen Proxmox-Hosts blockiert das Standard-AppArmor-Profil von Docker diesen Aufruf. In `docker-compose.yml` unter `security_opt` die Zeile `- apparmor=unconfined` ergänzen und neu starten. |
| `docker logs heimwaerts` zeigt `bind() to 0.0.0.0:8080 failed` | Sollte nicht vorkommen, der Container hat seinen eigenen Port 8080. Wurde `network_mode: host` ergänzt, kollidiert er mit einem anderen Dienst. |
| Seite lädt, bleibt aber leer | Browser-Konsole öffnen. Meldungen mit „Content Security Policy“ heißen: Neuer Code lädt etwas von außerhalb. Regel in `deploy/nginx.conf` bewusst erweitern oder die Datei lokal ablegen. |
| Von außen 502 „Bad Gateway“ | Der Tunnel erreicht den Container nicht. Im Tunnel die Adresse des Docker-Hosts prüfen (nicht `localhost`, wenn `cloudflared` im Container läuft) und Schritt 4 wiederholen. |
| Tester sehen eine alte Version | Ein Reverse Proxy davor speichert zwischen. Dort das Zwischenspeichern für diese Adresse abschalten. |

Logs ansehen:

```bash
docker logs --tail 50 heimwaerts
```

## Was im Container steckt

- `nginxinc/nginx-unprivileged` (läuft ohne Root-Rechte), Dateisystem nur lesbar, alle Sonderrechte entzogen.
- Ausgeliefert werden nur `index.html`, `manifest.webmanifest`, `css/`, `src/`, `assets/` und `art/style.json`. Tests, Werkzeuge und Unterlagen bleiben draußen.
- Sicherheits-Header inklusive strenger Content-Security-Policy: Das Spiel lädt nichts von fremden Servern, auch keine Schriften.
- `/healthz` für die Zustandsprüfung.
