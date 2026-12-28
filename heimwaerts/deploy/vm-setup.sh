#!/usr/bin/env bash
# Richtet Hearthward in einer frischen Debian-VM ein: Docker installieren,
# Code holen, Container bauen und starten. Mehrfach ausführbar: Ein zweiter
# Lauf holt den neuesten Stand und baut den Container neu.
#
# STAND: Die Schritte „Code holen, Container bauen, starten, prüfen“ sind in
# der Entwicklungsumgebung erprobt. Die Installation von Docker über die
# Paketquelle von Docker wurde hier nicht auf einer echten Debian-VM geprüft.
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
set -euo pipefail

REPO_URL="${REPO_URL:-}"
REPO_BRANCH="${REPO_BRANCH:-}"
GAME_DIR="${GAME_DIR:-heimwaerts}"
SRC="${SRC:-/opt/hearthward-src}"
PORT="${PORT:-8473}"

die() { echo "FEHLER: $*" >&2; exit 1; }
[ -r /etc/os-release ] || die "Kein /etc/os-release gefunden."
. /etc/os-release
[ "${ID:-}" = "debian" ] || die "Dieses Skript ist für Debian gedacht (gefunden: ${ID:-unbekannt})."
SUDO=""; [ "$(id -u)" = "0" ] || SUDO="sudo"

# 1. Docker aus der Paketquelle von Docker
if ! command -v docker >/dev/null || ! docker compose version >/dev/null 2>&1; then
  $SUDO apt-get update
  $SUDO apt-get install -y ca-certificates curl git
  $SUDO install -m 0755 -d /etc/apt/keyrings
  $SUDO curl -fsSL https://download.docker.com/linux/debian/gpg -o /etc/apt/keyrings/docker.asc
  $SUDO chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/debian ${VERSION_CODENAME} stable" | $SUDO tee /etc/apt/sources.list.d/docker.list >/dev/null
  $SUDO apt-get update
  $SUDO apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin qemu-guest-agent
  $SUDO systemctl enable --now docker
  $SUDO systemctl enable --now qemu-guest-agent || true
fi
command -v git >/dev/null || $SUDO apt-get install -y git

# 2. Code holen oder aktualisieren
if [ -d "$SRC/.git" ]; then
  $SUDO git -C "$SRC" pull --ff-only
else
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
