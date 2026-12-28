# Hearthward im eigenen Homelab

Diese Anleitung stellt Hearthward auf eine eigene, neue VM auf einem Proxmox-Host, legt den Code in ein eigenes Git und gibt dem Spiel eine Adresse im Heimnetz. Sie ergänzt [DEPLOY.md](../DEPLOY.md), das den Container, den Weg ins Internet und den Zugriffsschutz beschreibt.

Alle Befehle sind vollständig. Werte in spitzen Klammern musst du ersetzen. In dieser Datei stehen bewusst keine Adressen eines bestimmten Heimnetzes.

## Was geprüft ist und was nicht

Stand: 28.12.2026.

| Teil | Stand |
|---|---|
| `deploy/proxmox-vm.sh` | Syntax geprüft. Trockenlauf und vollständiger Lauf mit Platzhalter-Befehlen für Proxmox VE 7.4, 8.2 und 9.1, einschließlich der Abbrüche (Version zu alt, Speicher, Netzwerkbrücke, Name vergeben, Fehler nach dem Anlegen). Optionen von `qm` gegen die Dokumentation von Proxmox VE 9.3 und die Versionshinweise abgeglichen. Das Debian-Image wurde wirklich geladen und seine Prüfsumme geprüft. **Nicht auf einem echten Proxmox-Host ausgeführt.** |
| Cloud-Init-Laufwerk an `ide2` | An der Kernel-Konfiguration der Debian-Cloud-Kernel (12 und 13) geprüft: Der Treiber für das Laufwerk ist enthalten. Das gilt für den Standard-Maschinentyp, den das Skript benutzt. Mit dem Maschinentyp `q35` findet Debian 12 das Laufwerk nicht. **Nicht in einer echten VM gestartet.** |
| `deploy/vm-setup.sh` | Vollständig ausgeführt auf frischem Debian 12 und Debian 13 mit systemd (Container als Ersatz für die VM): Docker aus der Paketquelle von Docker installiert, Variante B geholt, Container gebaut, `/healthz` antwortet `ok`, zweiter Lauf (Aktualisieren) und Browser-Test gegen den Container bestanden. **Nicht geprüft: eine echte Cloud-Init-VM (Warten auf Cloud-Init, Gast-Agent) und das Holen über SSH mit Deploy-Schlüssel.** |
| Variante B (`git subtree split`) | In ein Probe-Repository ausgeführt: Das Spiel liegt im Wurzelordner, die Geschichte bleibt erhalten. |
| Git-Dienst, Reverse Proxy, DNS | Beschrieben, nicht ausgeführt. Diese Schritte hängen von deiner Umgebung ab. |

Deshalb: Zuerst den Trockenlauf ansehen, dann Schritt für Schritt vorgehen. Das VM-Skript legt nur Neues an. Es bricht ab, wenn Name oder Nummer schon vergeben sind, und löscht nichts. Scheitert ein Schritt nach dem Anlegen, nennt es den Befehl, der genau diese eine VM wieder entfernt.

## Überblick

```
Browser im Heimnetz ──► Reverse Proxy (vorhanden) ──► neue VM „hearthward“ ──► Container (Port 8473)
                         hearthward.<deine-domain>      Debian, Docker
```

## 1. Neue VM anlegen (auf dem Proxmox-Host)

Das Skript auf den Proxmox-Host kopieren:

```bash
scp heimwaerts/deploy/proxmox-vm.sh root@<proxmox-host>:/root/proxmox-vm.sh
```

Das Skript braucht Proxmox VE ab 7.2. Auf dem Proxmox-Host die Version prüfen und ansehen, welche Speicher VM-Platten aufnehmen und welche Netzwerkbrücken es gibt:

```bash
pveversion && pvesm status --content images && ip -br link show type bridge
```

Trockenlauf. Er zeigt jeden Befehl, legt aber nichts an:

```bash
DRY_RUN=1 SSH_KEY_FILE=/root/.ssh/id_ed25519.pub STORAGE=local-lvm BRIDGE=vmbr0 bash /root/proxmox-vm.sh
```

`SSH_KEY_FILE` ist der öffentliche Schlüssel, mit dem du dich später an der VM anmeldest. Liegt er auf deinem Rechner, vorher hinüberkopieren:

```bash
scp ~/.ssh/id_ed25519.pub root@<proxmox-host>:/root/hearthward-key.pub
```

VM anlegen und starten:

```bash
SSH_KEY_FILE=/root/hearthward-key.pub STORAGE=local-lvm BRIDGE=vmbr0 bash /root/proxmox-vm.sh
```

Das Skript nimmt die nächste freie VM-Nummer, lädt das Debian-Cloud-Image, prüft dessen Prüfsumme und richtet die VM mit 2 Kernen, 2 GB Arbeitsspeicher und 12 GB Platte ein. Am Ende nennt es die MAC-Adresse der VM und den Befehl, mit dem sich genau diese VM wieder entfernen lässt.

Feste Adresse statt DHCP:

```bash
SSH_KEY_FILE=/root/hearthward-key.pub IPCONFIG="ip=<adresse>/24,gw=<gateway>" bash /root/proxmox-vm.sh
```

Empfehlung: DHCP lassen und der VM im Router über ihre MAC-Adresse eine feste Adresse zuweisen.

## 2. Code ins eigene Git legen

Im eigenen Git-Dienst (zum Beispiel Gitea) ein leeres, privates Repository `hearthward` anlegen. Dann auf dem Rechner mit dem Code:

Variante A, das ganze Repository spiegeln (einfach, behält die Geschichte):

```bash
cd <pfad-zum-repo> && git remote add homelab <adresse-des-eigenen-repositories> && git push homelab <zweig>:main
```

Variante B, nur das Spiel als eigenes Repository (sauberer für die Zukunft). `git subtree split` erzeugt einen Zweig, der nur den Ordner des Spiels und dessen Geschichte enthält. Dafür muss die ganze Geschichte vorliegen. Antwortet `git rev-parse --is-shallow-repository` mit `true`, vorher `git fetch --unshallow` ausführen.

```bash
cd <pfad-zum-repo> && git subtree split --prefix=heimwaerts -b hearthward-only && git push <adresse-des-eigenen-repositories> hearthward-only:main
```

Bei Variante B liegt das Spiel im Wurzelordner des neuen Repositories. In Schritt 3 dann `GAME_DIR=.` setzen.

Braucht die VM einen Zugang zum privaten Repository, in der VM einen eigenen Schlüssel erzeugen und dessen öffentlichen Teil im Git-Dienst als Deploy-Schlüssel (nur lesen) für dieses eine Repository eintragen:

```bash
ssh-keygen -t ed25519 -N "" -f ~/.ssh/id_ed25519 -C hearthward-vm && cat ~/.ssh/id_ed25519.pub
```

Als `REPO_URL` dann die SSH-Adresse des Repositories angeben. Hört der Git-Dienst nicht auf Port 22, die Form `ssh://git@<git-host>:<port>/<besitzer>/hearthward.git` benutzen. Den Schlüssel des Git-Servers übernimmt `vm-setup.sh` beim ersten Kontakt von selbst.

## 3. Spiel in der VM einrichten

Skript in die VM kopieren:

```bash
scp heimwaerts/deploy/vm-setup.sh hearth@<adresse-der-vm>:/home/hearth/vm-setup.sh
```

In der VM ausführen. Variante A (Spiel liegt im Ordner `heimwaerts`):

```bash
ssh hearth@<adresse-der-vm> 'REPO_URL=<adresse-des-eigenen-repositories> bash /home/hearth/vm-setup.sh'
```

Variante B (Repository enthält nur das Spiel):

```bash
ssh hearth@<adresse-der-vm> 'REPO_URL=<adresse-des-eigenen-repositories> GAME_DIR=. bash /home/hearth/vm-setup.sh'
```

Das Skript installiert Docker, holt den Code nach `/opt/hearthward-src`, baut den Container und wartet, bis er antwortet. Am Ende nennt es die Adresse. Prüfen:

```bash
curl -s http://<adresse-der-vm>:8473/healthz
```

Die Antwort ist `ok`.

## 4. Adresse im Heimnetz

Das Spiel soll unter einem Namen wie `hearthward.<deine-domain>` erreichbar sein. Dafür braucht es zwei Dinge:

1. **Namensauflösung.** Der Name muss im Heimnetz auf den Reverse Proxy zeigen. Gibt es schon einen Platzhalter-Eintrag für alle Unteradressen der Domain, ist nichts zu tun. Sonst im DNS des Routers einen Eintrag für `hearthward.<deine-domain>` auf die Adresse des Reverse Proxy setzen.
2. **Eintrag im Reverse Proxy.** Ein neuer Host für `hearthward.<deine-domain>`, der an `http://<adresse-der-vm>:8473` weiterleitet, mit dem vorhandenen Zertifikat der Domain. Im Nginx Proxy Manager: „Proxy Hosts“ → „Add Proxy Host“, Domain eintragen, Schema `http`, Ziel und Port wie oben, unter „SSL“ das Zertifikat wählen und „Force SSL“ einschalten.

Bestehende Einträge bleiben unberührt. Prüfen von einem Rechner im Heimnetz:

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://hearthward.<deine-domain>/ && curl -s https://hearthward.<deine-domain>/healthz
```

Erwartet: `200` und `ok`. Danach der Browser-Test gegen die neue Adresse:

```bash
cd <pfad-zum-repo>/heimwaerts && BASE_URL=https://hearthward.<deine-domain> npm run test:e2e
```

Den Weg ins Internet (Tunnel) und den Zugriffsschutz für Testspieler beschreibt [DEPLOY.md](../DEPLOY.md), Abschnitte 5 und 6. Solange dort nichts eingerichtet ist, bleibt das Spiel im Heimnetz.

## 5. Aktualisieren

Neuen Stand ins eigene Git schieben (Schritt 2), dann in der VM dasselbe Skript noch einmal ausführen. Es holt den neuen Stand und baut den Container neu. Ordner des Spiels und Port übernimmt es aus dem ersten Lauf, bei beiden Varianten:

```bash
ssh hearth@<adresse-der-vm> 'bash /home/hearth/vm-setup.sh'
```

Spielstände liegen im Browser der Spieler und bleiben dabei erhalten.

## 6. Rückweg

Container anhalten, ohne etwas zu löschen (Variante A; bei Variante B heißt der Ordner `/opt/hearthward-src`):

```bash
ssh hearth@<adresse-der-vm> 'cd /opt/hearthward-src/heimwaerts && sudo docker compose stop'
```

VM anhalten (auf dem Proxmox-Host, `<nummer>` aus der Ausgabe von Schritt 1):

```bash
qm shutdown <nummer>
```

VM endgültig entfernen. Das löscht nur diese eine VM samt ihrer Platte:

```bash
qm stop <nummer> && qm destroy <nummer> --purge
```

Danach den Eintrag im Reverse Proxy und gegebenenfalls den DNS-Eintrag wieder entfernen.

## Später: Umzug auf einen externen Server

Der Container ist derselbe. Auf dem neuen Server genügt `vm-setup.sh` (Debian) oder die Schritte aus DEPLOY.md. Danach zeigt die Domain auf den neuen Server statt auf das Homelab. Spielstände ziehen nicht mit um, weil sie an der Adresse im Browser hängen: Bleibt die Adresse gleich, bleiben sie erhalten. Ändert sie sich, vorher im Spiel exportieren und danach importieren.
