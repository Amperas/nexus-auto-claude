# Hearthward im eigenen Homelab

Diese Anleitung stellt Hearthward auf eine eigene, neue VM auf einem Proxmox-Host, legt den Code in ein eigenes Git und gibt dem Spiel eine Adresse im Heimnetz. Sie ergänzt [DEPLOY.md](../DEPLOY.md), das den Container, den Weg ins Internet und den Zugriffsschutz beschreibt.

Alle Befehle sind vollständig. Werte in spitzen Klammern musst du ersetzen. In dieser Datei stehen bewusst keine Adressen eines bestimmten Heimnetzes.

## Was geprüft ist und was nicht

Stand: 28.12.2026.

| Teil | Stand |
|---|---|
| `deploy/proxmox-vm.sh` | **Auf einem echten Proxmox-Host ausgeführt (Proxmox VE 9.3.1, Speicher vom Typ LVM-Thin):** Trockenlauf und echter Lauf mit fester `VMID`. Image geladen, Prüfsumme geprüft, VM angelegt, Platte auf 12 GB vergrößert, VM gestartet. Kein Befehl von `qm`, `pvesh` oder `pvesm` musste geändert werden. Davor: Trockenlauf und vollständiger Lauf mit Platzhalter-Befehlen für Proxmox VE 7.4, 8.2 und 9.1 einschließlich der Abbrüche. **Nicht auf echten Hosts mit 7.x oder 8.x ausgeführt, nicht mit anderen Speichertypen (ZFS, Verzeichnis), nicht mit `DEBIAN=trixie` und nicht mit fester Adresse über `IPCONFIG`.** |
| Cloud-Init-Laufwerk an `ide2` | **In einer echten VM gestartet (Debian 12, Standard-Maschinentyp):** Die VM findet das Laufwerk, übernimmt Benutzer und SSH-Schlüssel, bezieht ihre Adresse per DHCP und vergrößert das Dateisystem auf die volle Platte. Mit dem Maschinentyp `q35` findet Debian 12 das Laufwerk nicht (an der Kernel-Konfiguration geprüft, nicht ausprobiert). |
| `deploy/vm-setup.sh` | **In der echten Cloud-Init-VM ausgeführt (Debian 12):** Warten auf Cloud-Init, Docker aus der Paketquelle von Docker, Variante B über SSH mit Deploy-Schlüssel (nur lesen) von einem Gitea auf einem eigenen SSH-Port geholt, Container gebaut, `/healthz` antwortet `ok`, der Gast-Agent antwortet dem Proxmox-Host. Zweiter Lauf (Aktualisieren) ohne Angaben ebenfalls in der VM ausgeführt. Davor vollständig auf frischem Debian 12 und 13 im Container. **Nicht in einer echten VM geprüft: Debian 13, Variante A und die Wiederholung von `apt-get update` bei belegter Paketsperre.** |
| Variante B (`git subtree split`) | **Ausgeführt:** in ein privates Repository eines Gitea geschoben. Das Spiel liegt im Wurzelordner, die Geschichte bleibt erhalten. |
| Git-Dienst, Reverse Proxy, DNS | **Ausgeführt mit Gitea, Nginx Proxy Manager und Pi-hole:** privates Repository, Deploy-Schlüssel, neuer Proxy-Host mit vorhandenem Zertifikat, lokaler DNS-Eintrag. `https://hearthward.<deine-domain>/healthz` antwortet `ok`, der Browser-Test gegen diese Adresse ist bestanden (Desktop und Handy). Andere Git-Dienste, Reverse Proxys und DNS-Dienste sind nur beschrieben. |
| Weg ins Internet (Tunnel) | Nicht eingerichtet und nicht geprüft. Siehe DEPLOY.md. |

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

`SSH_KEY_FILE` ist der öffentliche Schlüssel, mit dem du dich später von deinem Rechner aus an der VM anmeldest. Zuerst auf den Proxmox-Host kopieren. Nimm den Schlüssel, mit dem du dich auch sonst im Heimnetz anmeldest, und nicht den eigenen Schlüssel des Proxmox-Hosts unter `/root/.ssh`: Mit dem käme nur der Host selbst in die VM.

```bash
scp ~/.ssh/<dein-schluessel>.pub root@<proxmox-host>:/root/hearthward-key.pub
```

Trockenlauf. Er zeigt jeden Befehl, legt aber nichts an:

```bash
DRY_RUN=1 SSH_KEY_FILE=/root/hearthward-key.pub STORAGE=local-lvm BRIDGE=vmbr0 bash /root/proxmox-vm.sh
```

VM anlegen und starten:

```bash
SSH_KEY_FILE=/root/hearthward-key.pub STORAGE=local-lvm BRIDGE=vmbr0 bash /root/proxmox-vm.sh
```

Das Skript nimmt die nächste freie VM-Nummer des Hosts, lädt das Debian-Cloud-Image, prüft dessen Prüfsumme und richtet die VM mit 2 Kernen, 2 GB Arbeitsspeicher und 12 GB Platte ein. Am Ende nennt es die MAC-Adresse der VM und den Befehl, mit dem sich genau diese VM wieder entfernen lässt.

Gibt es mehrere Proxmox-Hosts ohne gemeinsamen Cluster, die Nummer besser selbst wählen (`VMID=<nummer>` vor den Aufruf setzen, im Trockenlauf und im echten Lauf): eine Nummer, die auf keinem der Hosts vergeben ist. Sonst trägt die neue VM dieselbe Nummer wie eine fremde VM auf einem anderen Host, und ein Rückweg-Befehl auf dem falschen Host träfe die falsche VM.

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

Als `REPO_URL` dann die SSH-Adresse des Repositories angeben, und zwar die des Git-Dienstes selbst: Ein Name, der auf den Reverse Proxy zeigt, leitet nur die Webseite weiter, nicht SSH. Hört der Git-Dienst nicht auf Port 22, die Form `ssh://git@<git-host>:<port>/<besitzer>/hearthward.git` benutzen. Den Schlüssel des Git-Servers übernimmt `vm-setup.sh` beim ersten Kontakt von selbst.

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

Die Antwort ist `ok`. Der Browser-Test läuft erst über die HTTPS-Adresse aus Schritt 4: Direkt über `http://<adresse-der-vm>:8473` meldet er Fehler, auch wenn das Spiel in Ordnung ist.

## 4. Adresse im Heimnetz

Das Spiel soll unter einem Namen wie `hearthward.<deine-domain>` erreichbar sein. Dafür braucht es zwei Dinge:

1. **Namensauflösung.** Der Name muss im Heimnetz auf den Reverse Proxy zeigen. Gibt es schon einen Platzhalter-Eintrag für alle Unteradressen der Domain, ist nichts zu tun. Sonst im DNS-Dienst des Heimnetzes (Router oder zum Beispiel Pi-hole) einen Eintrag für `hearthward.<deine-domain>` auf die Adresse des Reverse Proxy setzen.
2. **Eintrag im Reverse Proxy.** Ein neuer Host für `hearthward.<deine-domain>`, der an `http://<adresse-der-vm>:8473` weiterleitet, mit dem vorhandenen Zertifikat der Domain. Im Nginx Proxy Manager: „Proxy Hosts“ → „Add Proxy Host“, Domain eintragen, Schema `http`, Ziel und Port wie oben, unter „SSL“ das Zertifikat wählen und „Force SSL“ einschalten.

Steht vor dem Reverse Proxy eine zentrale Anmeldung (zum Beispiel Authelia über `auth_request`), landet auch der neue Host dahinter: `/healthz` antwortet dann mit `302` statt `ok`, und der Browser-Test sieht die Anmeldeseite. Soll das Spiel im Heimnetz ohne Anmeldung laufen, nur diesen einen Host ausnehmen. Im Nginx Proxy Manager unter „Advanced“:

```nginx
location / {
    auth_request off;
    include conf.d/include/proxy.conf;
}
```

Bestehende Einträge bleiben unberührt. Prüfen von einem Rechner im Heimnetz:

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://hearthward.<deine-domain>/ && curl -s https://hearthward.<deine-domain>/healthz
```

Erwartet: `200` und `ok`. Danach der Browser-Test gegen die neue Adresse. Er braucht Playwright mit Chromium; beides steht nicht in `package.json` und wird einmalig ohne Eintrag dort installiert:

```bash
cd <pfad-zum-repo>/heimwaerts && npm install --no-save playwright && npx playwright install chromium
```

Dann der Test:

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

Container anhalten, ohne etwas zu löschen. Variante A:

```bash
ssh hearth@<adresse-der-vm> 'cd /opt/hearthward-src/heimwaerts && sudo docker compose stop'
```

Variante B:

```bash
ssh hearth@<adresse-der-vm> 'cd /opt/hearthward-src && sudo docker compose stop'
```

VM anhalten (auf dem Proxmox-Host, `<nummer>` aus der Ausgabe von Schritt 1):

```bash
qm shutdown <nummer>
```

VM endgültig entfernen. Das löscht nur diese eine VM samt ihrer Platte. Nur auf dem Proxmox-Host ausführen, auf dem die VM liegt:

```bash
qm stop <nummer> && qm destroy <nummer> --purge
```

Danach den Eintrag im Reverse Proxy und gegebenenfalls den DNS-Eintrag wieder entfernen.

## Später: Umzug auf einen externen Server

Der Container ist derselbe. Auf dem neuen Server genügt `vm-setup.sh` (Debian) oder die Schritte aus DEPLOY.md. Danach zeigt die Domain auf den neuen Server statt auf das Homelab. Spielstände ziehen nicht mit um, weil sie an der Adresse im Browser hängen: Bleibt die Adresse gleich, bleiben sie erhalten. Ändert sie sich, vorher im Spiel exportieren und danach importieren.
