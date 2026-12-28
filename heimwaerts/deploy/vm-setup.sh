#!/usr/bin/env bash
# Richtet Hearthward in einer frischen Debian-VM ein: Docker installieren,
# Code holen, Container bauen und starten. Mehrfach ausführbar: Ein zweiter
# Lauf holt den neuesten Stand und baut den Container neu.
#
# STAND: Siehe die Tabelle „Was geprüft ist und was nicht“ in HOMELAB.md.
#
# Aufruf in der VM (als Benutzer mit sudo):
#
#   REPO_URL=<adresse-des-repositories> bash vm-setup.sh
#
# Einstellungen:
#   REPO_URL=      Git-Adresse (privates Gitea oder GitHub). Pflicht beim ersten Lauf.
#   REPO_BRANCH=   Zweig; leer = Standardzweig des Repositories
#   GAME_DIR=heimwaerts   Ordner des Spiels im Repository; "." wenn das Repository nur das Spiel enthält
#   SRC=/opt/hearthward-src   Ablage des Codes
#   PORT=8473      Port des Spiels in der VM
# Beim zweiten Lauf (Aktualisieren) genügt "bash vm-setup.sh": Ordner des
# Spiels und Port werden aus dem ersten Lauf übernommen.
set -euo pipefail

REPO_URL="${REPO_URL:-}"
REPO_BRANCH="${REPO_BRANCH:-}"
GAME_DIR="${GAME_DIR:-}"
SRC="${SRC:-/opt/hearthward-src}"
PORT="${PORT:-}"

die() { echo "FEHLER: $*" >&2; exit 1; }
[ -r /etc/os-release ] || die "Kein /etc/os-release gefunden."
. /etc/os-release
[ "${ID:-}" = "debian" ] || die "Dieses Skript ist für Debian gedacht (gefunden: ${ID:-unbekannt})."
SUDO=""; [ "$(id -u)" = "0" ] || SUDO="sudo"
# "apt-get install" wartet bis zu fünf Minuten auf die Paketsperre. Für
# "apt-get update" gilt diese Wartezeit nicht, daher apt_update mit Wiederholung.
APT="$SUDO env DEBIAN_FRONTEND=noninteractive apt-get -o DPkg::Lock::Timeout=300"
apt_update() { local i; for i in $(seq 1 30); do if $APT update; then return 0; fi; sleep 10; done; die "apt-get update ist nach 30 Versuchen gescheitert."; }

# 0. Beim ersten Start einer Cloud-Init-VM laufen noch Paket-Updates.
# Erst weitermachen, wenn Cloud-Init fertig ist.
if command -v cloud-init >/dev/null; then
  echo "Warte auf den Abschluss von Cloud-Init ..."
  $SUDO cloud-init status --wait >/dev/null 2>&1 || true
fi

# 1. Docker aus der Paketquelle von Docker
if ! command -v docker >/dev/null || ! docker compose version >/dev/null 2>&1; then
  apt_update
  $APT install -y ca-certificates curl git
  $SUDO install -m 0755 -d /etc/apt/keyrings
  $SUDO curl -fsSL https://download.docker.com/linux/debian/gpg -o /etc/apt/keyrings/docker.asc
  $SUDO chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/debian ${VERSION_CODENAME} stable" | $SUDO tee /etc/apt/sources.list.d/docker.list >/dev/null
  apt_update
  $APT install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin qemu-guest-agent
  $SUDO systemctl enable --now docker
  $SUDO systemctl start qemu-guest-agent || true
fi
if ! command -v git >/dev/null || ! command -v curl >/dev/null; then $APT install -y git curl ca-certificates; fi

# 2. Code holen oder aktualisieren. Git läuft als der Benutzer, der das Skript
# startet (nicht über sudo), damit dessen Deploy-Schlüssel in ~/.ssh gilt.
# Der Schlüssel des Git-Servers wird beim ersten Kontakt übernommen; ohne das
# bliebe der Aufruf über ssh an der Rückfrage hängen.
export GIT_SSH_COMMAND="${GIT_SSH_COMMAND:-ssh -o StrictHostKeyChecking=accept-new -o BatchMode=yes}"
if [ -d "$SRC/.git" ]; then
  [ -O "$SRC" ] || die "$SRC gehört einem anderen Benutzer. Bitte als derselbe Benutzer wie beim ersten Lauf starten."
  git -C "$SRC" pull --ff-only
  # Ohne Angabe die Lage des Spiels aus dem ersten Lauf erkennen
  if [ -z "$GAME_DIR" ]; then
    if [ -f "$SRC/docker-compose.yml" ] && [ ! -d "$SRC/heimwaerts" ]; then GAME_DIR="."; else GAME_DIR="heimwaerts"; fi
  fi
else
  GAME_DIR="${GAME_DIR:-heimwaerts}"
  [ -n "$REPO_URL" ] || die "REPO_URL fehlt (Adresse des Repositories)."
  $SUDO mkdir -p "$SRC"
  $SUDO chown "$(id -un)": "$SRC"
  if [ "$GAME_DIR" = "." ]; then
    git clone --depth 1 ${REPO_BRANCH:+--branch "$REPO_BRANCH"} "$REPO_URL" "$SRC"
  else
    git clone --depth 1 --filter=blob:none --sparse ${REPO_BRANCH:+--branch "$REPO_BRANCH"} "$REPO_URL" "$SRC"
    git -C "$SRC" sparse-checkout set "$GAME_DIR"
  fi
fi
GAME="$SRC/$GAME_DIR"
[ -f "$GAME/docker-compose.yml" ] || die "In $GAME liegt keine docker-compose.yml. Stimmt GAME_DIR?"
# Ohne Angabe den Port aus dem ersten Lauf behalten, sonst 8473
if [ -z "$PORT" ] && [ -r "$GAME/.env" ]; then PORT="$(sed -n 's/^HEIMWAERTS_PORT=\([0-9][0-9]*\)$/\1/p' "$GAME/.env" | head -1)"; fi
PORT="${PORT:-8473}"
[[ "$PORT" =~ ^[0-9]+$ ]] || die "PORT muss eine Zahl sein."

# 3. Port prüfen, Container bauen und starten
if ss -ltnp 2>/dev/null | grep -q ":${PORT} " && ! $SUDO docker ps --format '{{.Names}}' | grep -qx heimwaerts; then
  die "Port $PORT ist in der VM schon belegt. Anderen Port wählen: PORT=8474 bash vm-setup.sh"
fi
printf 'HEIMWAERTS_PORT=%s\n' "$PORT" > "$GAME/.env"
chmod 600 "$GAME/.env"
(cd "$GAME" && $SUDO docker compose up -d --build)

# 4. Prüfen
for _ in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:${PORT}/healthz" >/dev/null 2>&1; then
    echo "Hearthward läuft: http://$(hostname -I | awk '{print $1}'):${PORT}/"
    exit 0
  fi
  sleep 2
done
die "Der Container antwortet nicht auf /healthz. Logs: (cd $GAME && $SUDO docker compose logs --tail 50)"
