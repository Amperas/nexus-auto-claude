#!/usr/bin/env bash
# Legt auf einem Proxmox-Host eine NEUE, eigene VM für Hearthward an
# (Debian-Cloud-Image mit Cloud-Init). Bestehende VMs und Container werden
# nicht angefasst: Das Skript bricht ab, wenn die VM-Nummer oder der Name
# schon vergeben ist, und es löscht nichts.
#
# STAND: Auf einem echten Host mit Proxmox VE 9.3 ausgeführt (Trockenlauf und
# echter Lauf), für 7.x und 8.x nur mit Platzhalter-Befehlen geprüft. Siehe
# die Tabelle „Was geprüft ist und was nicht“ in HOMELAB.md. Bitte zuerst den
# Trockenlauf ansehen.
#
# Voraussetzung: Proxmox VE ab 7.2 (import-from). Die Option --ciupgrade
# gibt es erst ab 8.0; auf 7.x lässt das Skript sie weg.
#
# Aufruf auf dem Proxmox-Host als root:
#
#   DRY_RUN=1 SSH_KEY_FILE=/root/hearthward-key.pub bash proxmox-vm.sh     # nur anzeigen
#   SSH_KEY_FILE=/root/hearthward-key.pub bash proxmox-vm.sh               # anlegen
#
# SSH_KEY_FILE ist der öffentliche Schlüssel des Rechners, von dem aus du dich
# später an der VM anmeldest (vorher auf den Host kopieren), NICHT der eigene
# Schlüssel des Proxmox-Hosts unter /root/.ssh.
#
# Einstellungen (alle optional außer SSH_KEY_FILE):
#   VM_NAME=hearthward      Name der VM
#   VMID=                   leer = nächste freie Nummer des Clusters. Bei mehreren
#                           Proxmox-Hosts ohne Cluster besser selbst eine Nummer
#                           wählen, die auf keinem der Hosts vergeben ist.
#   STORAGE=local-lvm       Speicher für die Festplatte der VM
#   BRIDGE=vmbr0            Netzwerkbrücke
#   CORES=2  MEMORY=2048    Kerne, Arbeitsspeicher in MB
#   DISK=12G                Größe der Festplatte
#   IPCONFIG=ip=dhcp        oder z. B. "ip=<adresse>/24,gw=<gateway>"
#   CI_USER=hearth          Benutzer in der VM (Anmeldung nur per SSH-Schlüssel)
#   DEBIAN=bookworm         bookworm (12) oder trixie (13)
#   IMAGE_DIR=/var/lib/vz/template/iso
set -euo pipefail

VM_NAME="${VM_NAME:-hearthward}"
VMID="${VMID:-}"
STORAGE="${STORAGE:-local-lvm}"
BRIDGE="${BRIDGE:-vmbr0}"
CORES="${CORES:-2}"
MEMORY="${MEMORY:-2048}"
DISK="${DISK:-12G}"
IPCONFIG="${IPCONFIG:-ip=dhcp}"
CI_USER="${CI_USER:-hearth}"
DEBIAN="${DEBIAN:-bookworm}"
IMAGE_DIR="${IMAGE_DIR:-/var/lib/vz/template/iso}"
SSH_KEY_FILE="${SSH_KEY_FILE:-}"
DRY_RUN="${DRY_RUN:-0}"

die() { echo "FEHLER: $*" >&2; exit 1; }
run() { echo "+ $*"; if [ "$DRY_RUN" != "1" ]; then "$@"; fi; }
case "$DRY_RUN" in 0|1) ;; *) die "DRY_RUN muss 0 oder 1 sein." ;; esac

case "$DEBIAN" in
  bookworm) DEB_NUM=12 ;;
  trixie) DEB_NUM=13 ;;
  *) die "DEBIAN muss bookworm oder trixie sein." ;;
esac
IMAGE="debian-${DEB_NUM}-genericcloud-amd64.qcow2"
BASE_URL="https://cloud.debian.org/images/cloud/${DEBIAN}/latest"

for tool in qm pvesh pvesm pveversion wget sha512sum; do command -v "$tool" >/dev/null || die "$tool fehlt. Läuft das Skript auf dem Proxmox-Host?"; done
[ "$(id -u)" = "0" ] || die "Bitte als root ausführen."
[ -n "$SSH_KEY_FILE" ] && [ -r "$SSH_KEY_FILE" ] || die "SSH_KEY_FILE muss auf einen lesbaren öffentlichen Schlüssel zeigen (z. B. /root/hearthward-key.pub)."
grep -qE '^(ssh-|ecdsa-|sk-)' "$SSH_KEY_FILE" || die "$SSH_KEY_FILE sieht nicht nach einem öffentlichen SSH-Schlüssel aus."
[[ "$VM_NAME" =~ ^[a-zA-Z0-9][a-zA-Z0-9-]*$ ]] || die "VM_NAME darf nur Buchstaben, Ziffern und Bindestriche enthalten."

# Proxmox-Version: import-from gibt es ab 7.2, --ciupgrade ab 8.0
read -r PVE_MAJOR PVE_MINOR <<<"$(pveversion | sed -n 's|^pve-manager/\([0-9][0-9]*\)\.\([0-9][0-9]*\).*|\1 \2|p')"
[[ "${PVE_MAJOR:-}" =~ ^[0-9]+$ && "${PVE_MINOR:-}" =~ ^[0-9]+$ ]] || die "Die Proxmox-Version ließ sich nicht erkennen (pveversion)."
if [ "$PVE_MAJOR" -lt 7 ] || { [ "$PVE_MAJOR" -eq 7 ] && [ "$PVE_MINOR" -lt 2 ]; }; then
  die "Proxmox VE $PVE_MAJOR.$PVE_MINOR ist zu alt. Das Skript braucht mindestens 7.2 (import-from)."
fi
CI_UPGRADE=()
if [ "$PVE_MAJOR" -ge 8 ]; then CI_UPGRADE=(--ciupgrade 1); fi

# Nichts Bestehendes anfassen
if qm list | awk 'NR>1 {print $2}' | grep -qx "$VM_NAME"; then die "Eine VM mit dem Namen $VM_NAME gibt es schon."; fi
if command -v pct >/dev/null && pct list | awk 'NR>1 {print $NF}' | grep -qx "$VM_NAME"; then die "Einen Container mit dem Namen $VM_NAME gibt es schon."; fi
[ -n "$VMID" ] || VMID="$(pvesh get /cluster/nextid)"
[[ "$VMID" =~ ^[0-9]+$ ]] || die "Ungültige VM-Nummer: $VMID"
if qm status "$VMID" >/dev/null 2>&1; then die "Die VM-Nummer $VMID ist schon vergeben."; fi
if command -v pct >/dev/null && pct status "$VMID" >/dev/null 2>&1; then die "Die Nummer $VMID gehört schon einem Container."; fi
pvesh get "/storage/${STORAGE}" >/dev/null 2>&1 || die "Den Speicher $STORAGE gibt es nicht. Vorhandene Speicher zeigt: pvesm status"
# Der Speicher muss auf diesem Host aktiv sein und VM-Platten aufnehmen (Inhalt „Disk image“).
pvesm status --content images 2>/dev/null | awk 'NR>1 && $3 == "active" {print $1}' | grep -qx "$STORAGE" \
  || die "Der Speicher $STORAGE ist hier nicht aktiv oder nimmt keine VM-Platten auf. Passende Speicher zeigt: pvesm status --content images"
[ -e "/sys/class/net/${BRIDGE}" ] || die "Die Netzwerkbrücke $BRIDGE gibt es nicht. Vorhandene Brücken zeigt: ip -br link show type bridge"

echo "Proxmox VE $PVE_MAJOR.$PVE_MINOR"
echo "Neue VM: $VM_NAME (Nummer $VMID), $CORES Kerne, $MEMORY MB, Platte $DISK auf $STORAGE, Netz $BRIDGE, $IPCONFIG"

# Image holen und prüfen
run mkdir -p "$IMAGE_DIR"
if [ ! -s "$IMAGE_DIR/$IMAGE" ]; then run wget -q --show-progress -O "$IMAGE_DIR/$IMAGE.part" "$BASE_URL/$IMAGE"; run mv "$IMAGE_DIR/$IMAGE.part" "$IMAGE_DIR/$IMAGE"; fi
if [ "$DRY_RUN" != "1" ]; then
  want="$(wget -q -O - "$BASE_URL/SHA512SUMS" | awk -v f="$IMAGE" '$2 == f {print $1}')"
  have="$(sha512sum "$IMAGE_DIR/$IMAGE" | awk '{print $1}')"
  [ -n "$want" ] && [ "$want" = "$have" ] || die "Prüfsumme des Images stimmt nicht. Datei $IMAGE_DIR/$IMAGE löschen und erneut starten."
fi

# VM anlegen. Scheitert danach ein Schritt, bleibt die halb eingerichtete VM
# stehen (das Skript löscht nichts) und der Rückweg wird genannt.
created=0
on_exit() {
  local rc=$?
  if [ "$rc" != "0" ] && [ "$created" = "1" ]; then
    echo "ABBRUCH: Die VM $VMID ist nur zum Teil eingerichtet. Rückweg, nur auf dem Host $(hostname) ausführen (löscht nur diese eine VM): qm destroy $VMID --purge" >&2
  fi
}
trap on_exit EXIT
run qm create "$VMID" --name "$VM_NAME" --ostype l26 --cores "$CORES" --memory "$MEMORY" --cpu host \
  --net0 "virtio,bridge=${BRIDGE}" --scsihw virtio-scsi-single --serial0 socket --vga serial0 --agent enabled=1 --onboot 1 \
  --description "Hearthward (Browser-Spiel). Angelegt von deploy/proxmox-vm.sh."
if [ "$DRY_RUN" != "1" ]; then created=1; fi
run qm set "$VMID" --scsi0 "${STORAGE}:0,import-from=${IMAGE_DIR}/${IMAGE},discard=on,ssd=1"
run qm set "$VMID" --ide2 "${STORAGE}:cloudinit" --boot order=scsi0
run qm set "$VMID" --ciuser "$CI_USER" --sshkeys "$SSH_KEY_FILE" --ipconfig0 "$IPCONFIG" "${CI_UPGRADE[@]}"
# "qm resize" heißt seit 7.3 auch "qm disk resize"; der alte Name gilt auf allen Versionen.
run qm resize "$VMID" scsi0 "$DISK"
run qm start "$VMID"

if [ "$DRY_RUN" = "1" ]; then echo "Trockenlauf beendet. Es wurde nichts angelegt."; exit 0; fi
mac="$(qm config "$VMID" | sed -n 's/^net0:.*virtio=\([0-9A-Fa-f:]*\).*/\1/p')"
cat <<EOF

Die VM $VM_NAME (Nummer $VMID) startet jetzt. Der erste Start dauert ein bis zwei Minuten.
  Netzwerkkarte (MAC): ${mac:-unbekannt}
  Bei DHCP findest du die Adresse der VM in der Geräteliste deines Routers unter dieser MAC.
Weiter geht es in der VM mit deploy/vm-setup.sh (siehe deploy/HOMELAB.md):
  ssh ${CI_USER}@<adresse-der-vm>
Rückweg, falls die VM nicht gebraucht wird (nur auf dem Host $(hostname) ausführen, löscht nur diese eine VM):
  qm stop $VMID && qm destroy $VMID --purge
EOF
