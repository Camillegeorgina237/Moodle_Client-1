#!/usr/bin/env bash
# Lance Moodle Client (backend Express + frontend Vite) en arrière-plan
# puis ouvre l'application dans le navigateur par défaut.
# Relancer ce script quand tout tourne déjà ouvre simplement le navigateur.
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"
nvm use default

ROOT="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")/.." && pwd)"
BACK="$ROOT/backend"
FRONT="$ROOT/frontend"
RUN="$ROOT/launcher/.run"
LOGS="$ROOT/launcher/logs"
ICON="$ROOT/launcher/icon.png"

# Ports : lus dans les .env, modifiables avec « node launcher/adresse.mjs »
read_config() {
  local address
  BACK_PORT="$(sed -n 's/^CLIENT_PORT=\([0-9]\{1,\}\).*/\1/p' "$BACK/.env" 2>/dev/null | tail -1)"
  BACK_PORT="${BACK_PORT:-5000}"
  address="$(sed -n 's/^CLIENT_ADDRESS=\([^[:space:]]*\).*/\1/p' "$FRONT/.env" 2>/dev/null | tail -1)"
  address="${address:-http://localhost:5173}"
  # Sans port écrit (adresse modifiée à la main) : 80, comme le navigateur
  FRONT_PORT="$(printf '%s' "$address" | sed -n 's/^.*:\([0-9]\{1,\}\).*/\1/p')"
  FRONT_PORT="${FRONT_PORT:-80}"
  # Sur cette machine on ouvre toujours localhost : ça marche même sans réseau
  URL="http://localhost:$FRONT_PORT"
  NETWORK_URL=""
  case "$address" in
    *//localhost|*//localhost[:/]*|*//127.0.0.1|*//127.0.0.1[:/]*) ;;
    *) NETWORK_URL="$address" ;;
  esac
}
read_config

mkdir -p "$RUN" "$LOGS"

# Un seul lancement à la fois : un double clic sur l'icône démarrait deux backends,
# et le second écrasait backend.pid (l'arrêt visait alors le mauvais processus).
# Le second lancement attend la fin du premier, puis ouvre simplement l'application.
if command -v flock >/dev/null 2>&1; then
  exec 9>"$RUN/launch.lock"
  flock -w 180 9 || { notify "Un autre lancement est en cours."; exit 0; }
fi

# ── Utilitaires ─────────────────────────────────────────────
notify() {
  echo "[Moodle Client] $1"
  if command -v notify-send >/dev/null 2>&1; then
    if [ -f "$ICON" ]; then notify-send -i "$ICON" "Moodle Client" "$1"
    else notify-send "Moodle Client" "$1"; fi
  fi
}

port_open() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }

wait_port() { # $1 port, $2 timeout (s)
  local i=0
  while ! port_open "$1"; do
    sleep 1; i=$((i+1))
    [ "$i" -ge "$2" ] && return 1
  done
  return 0
}

open_browser() {
  local log="$LOGS/browser.log" cmd pid i
  echo "[$(date '+%F %T')] ouverture de $URL (DISPLAY=${DISPLAY:-} WAYLAND=${WAYLAND_DISPLAY:-})" >>"$log"
  for cmd in "xdg-open" "gio open" "sensible-browser" "x-www-browser" "firefox" "google-chrome" "chromium-browser" "chromium"; do
    # shellcheck disable=SC2086
    set -- $cmd
    command -v "$1" >/dev/null 2>&1 || continue
    echo "  essai : $cmd" >>"$log"
    setsid nohup "$@" "$URL" >>"$log" 2>&1 </dev/null &
    pid=$!
    # Une commande qui reste active après 3 s a lancé le navigateur (elle attend sa fermeture)
    for i in 1 2 3; do
      sleep 1
      kill -0 "$pid" 2>/dev/null || break
    done
    if kill -0 "$pid" 2>/dev/null; then echo "  ok (actif)" >>"$log"; return 0; fi
    if wait "$pid" 2>/dev/null; then echo "  ok" >>"$log"; return 0; fi
    echo "  échec, méthode suivante" >>"$log"
  done
  notify "Impossible d'ouvrir le navigateur. Ouvre $URL à la main."
  return 1
}

# ── Node / npm (le lanceur graphique ne charge pas ~/.bashrc) ─
if ! command -v npm >/dev/null 2>&1; then
  export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
  # shellcheck disable=SC1091
  [ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh" >/dev/null 2>&1
fi
if ! command -v npm >/dev/null 2>&1; then
  notify "Node.js / npm introuvable. Installe Node.js puis relance."
  exit 1
fi

# ── Déjà lancé ? On ouvre juste le navigateur ───────────────
if port_open "$BACK_PORT" && port_open "$FRONT_PORT"; then
  notify "Déjà en cours d'exécution — ouverture du navigateur."
  open_browser
  exit 0
fi

# ── Première exécution : préparation ────────────────────────
notify "Démarrage de Moodle Client…"

# Crée les .env absents (avec des clés propres à cette machine : ne jamais perdre
# ENCRYPTION_KEYS) et recalcule l'adresse réseau si elle est en mode automatique.
node "$ROOT/launcher/adresse.mjs" --preparer || { notify "Configuration des adresses impossible."; exit 1; }
read_config

SETUP_LOG="$LOGS/setup.log"
: > "$SETUP_LOG"

setup_fail() {
  notify "Échec de la préparation ($1). Voir launcher/logs/setup.log"
  exit 1
}

# Dépendances absentes, ou package-lock.json plus récent que la dernière installation
# (après un git pull qui ajoute une dépendance)
needs_install() { # $1 = dossier du projet
  [ ! -d "$1/node_modules" ] || [ "$1/package-lock.json" -nt "$1/node_modules/.package-lock.json" ]
}
# Client Prisma absent, ou schéma modifié depuis la dernière génération (après un git pull)
needs_generate() {
  local schema
  for schema in master user; do
    [ -f "$BACK/prisma/$schema/generated/index.d.ts" ] || return 0
    [ "$BACK/prisma/$schema/schema.prisma" -nt "$BACK/prisma/$schema/generated/index.d.ts" ] && return 0
  done
  return 1
}

if needs_install "$BACK"; then
  notify "Installation des dépendances du backend…"
  (cd "$BACK" && npm install) >>"$SETUP_LOG" 2>&1 || setup_fail "npm install backend"
fi
if needs_install "$FRONT"; then
  notify "Installation des dépendances du frontend…"
  (cd "$FRONT" && npm install) >>"$SETUP_LOG" 2>&1 || setup_fail "npm install frontend"
fi
# Le backend en cours (nodemon) redémarre tout seul quand le client Prisma est régénéré
if needs_generate; then
  (cd "$BACK" && npm run db:generate) >>"$SETUP_LOG" 2>&1 || setup_fail "prisma generate"
fi
# master.db n'est PAS créée ici : le backend applique lui-même les migrations au démarrage
# ("prisma db push" créerait une base sans historique de migrations, que "migrate deploy" refuse : P3005)
mkdir -p "$BACK/data"

# ── Lancement en arrière-plan (sessions détachées) ──────────
if ! port_open "$BACK_PORT"; then
  cd "$BACK" || exit 1
  setsid nohup npm run dev >"$LOGS/backend.log" 2>&1 </dev/null &
  echo $! >"$RUN/backend.pid"
fi
if ! port_open "$FRONT_PORT"; then
  cd "$FRONT" || exit 1
  # Ouvert au réseau : on sert la version compilée, jamais le serveur de développement
  FRONT_SCRIPT=dev
  if [ -n "$NETWORK_URL" ]; then
    FRONT_SCRIPT=preview
    notify "Préparation de l'application pour le réseau…"
    npm run build >"$LOGS/build.log" 2>&1 || { notify "La compilation a échoué. Voir launcher/logs/build.log"; exit 1; }
  fi
  setsid nohup npm run "$FRONT_SCRIPT" >"$LOGS/frontend.log" 2>&1 </dev/null &
  echo $! >"$RUN/frontend.pid"
fi

wait_port "$BACK_PORT" 60 || { notify "Le backend ne démarre pas. Voir launcher/logs/backend.log"; exit 1; }
wait_port "$FRONT_PORT" 60 || { notify "Le frontend ne démarre pas. Voir launcher/logs/frontend.log"; exit 1; }

notify "Prêt — ouverture de $URL${NETWORK_URL:+ (autres ordinateurs : $NETWORK_URL)}"
open_browser
