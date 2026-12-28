#!/usr/bin/env bash
# Publica la WEB (repo `vtuberdex`). Los plugins de Minecraft NO se tocan aquí.
#
#   La WEB sigue la etiqueta `v*` más alta (`sort -V`), que crea el job `etiquetar` de CI solo cuando
#   `validar` pasó en `main` (ver .github/workflows/ci.yml). Se comprueba además que el commit
#   etiquetado esté en `main`: una etiqueta empujada a mano desde otra rama no se publica.
#
#   web : clon propio -> npm ci -> scripts/release.sh -> comprueba que responde -> si no, vuelve al release anterior
#
# POR QUÉ clones propios y no el checkout de desarrollo: ahí vive vps-base-local con cambios a medias y
# `next dev` comparte .next/ con el build (ver AGENTS.md). Aquí nunca se toca el árbol de trabajo de nadie.
# POR QUÉ la primera vuelta solo anota: no hay forma de saber qué commit corre hoy, y publicar a ciegas
# la última etiqueta (que puede ir por detrás de lo que sirve la VPS) sería un retroceso. Desde ahí, solo lo NUEVO.
# POR QUÉ un commit fallido no se reintenta: cada intento es un build entero; se espera al commit siguiente.
#
# Se instala en /usr/local/sbin/vtuberdex-autodeploy (ver scripts/systemd/LEEME.md): no corre desde un
# checkout que él mismo actualiza. VTD_AUTO_DRY=1 solo informa.
set -uo pipefail

ESTADO="${VTD_ESTADO:-$HOME/.local/share/vtuberdex-auto}"
REPO_WEB="${REPO_WEB:-git@github.com:vtuberdex/vtuberdex.git}"
RAMA_WEB="${RAMA_WEB:-main}"
SALUD_WEB="${SALUD_WEB:-http://127.0.0.1:3100/api/vtubers?perPage=1}"
DRY="${VTD_AUTO_DRY:-0}"

mkdir -p "$ESTADO"
exec 9>"$ESTADO/.cerrojo"
flock -n 9 || { echo "otra vuelta sigue en marcha"; exit 0; }
[ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh"

log() { echo "[$(date '+%F %T')] $*"; }
leer() { [ -f "$ESTADO/$1" ] && cat "$ESTADO/$1" || true; }
anotar() { printf '%s' "$2" > "$ESTADO/$1"; }

dir_de() { echo "$ESTADO/$1"; }

# La web: el commit de la etiqueta `vX.Y.Z` más alta, si ese commit está en `RAMA_WEB`. Imprime el SHA.
sincronizar_web() { # $1 url
  local d; d="$(dir_de web)"
  [ -d "$d/.git" ] || git clone --quiet "$1" "$d" || return 1
  # `--prune` con el refspec de etiquetas: una etiqueta borrada en GitHub también desaparece aquí.
  git -C "$d" fetch --quiet --prune origin \
    "+refs/heads/$RAMA_WEB:refs/remotes/origin/$RAMA_WEB" "+refs/tags/*:refs/tags/*" || return 1
  local etiqueta; etiqueta="$(git -C "$d" tag --list 'v*' | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' | sort -V | tail -1)"
  [ -n "$etiqueta" ] || { log "web: no hay etiquetas v*" >&2; return 1; }
  local sha; sha="$(git -C "$d" rev-parse "$etiqueta^{commit}")" || return 1
  git -C "$d" merge-base --is-ancestor "$sha" "origin/$RAMA_WEB" || {
    log "web: $etiqueta (${sha:0:7}) no está en $RAMA_WEB; no se publica" >&2
    return 1
  }
  echo "$sha"
}
llevar_a() { local d; d="$(dir_de "$1")"; git -C "$d" checkout --quiet -f --detach "$2" && git -C "$d" clean -fdq; }

# Health check con reintentos: justo tras reiniciar, el primer curl puede agotar su timeout aunque el servicio levante enseguida.
# SALUD_INTENTOS (6 por defecto) y SALUD_PAUSA (5 s por defecto) acotan el tiempo antes de declarar el fallo.
esperar_salud() { # $1 url
  local i
  for ((i = 1; i <= ${SALUD_INTENTOS:-6}; i++)); do
    sleep "${SALUD_PAUSA:-5}"
    curl -fsS -o /dev/null --max-time 10 "$1" && return 0
  done
  return 1
}

# ---------- web ----------
desplegar_web() {
  local sha="$1" d="$ESTADO/web"
  log "web: publicando ${sha:0:7}"
  llevar_a web "$sha" || return 1
  ( cd "$d" && npm ci --no-audit --no-fund && npm test ) || { log "web: tests/instalación fallaron"; return 1; }
  local previo; previo="$(readlink /var/www/vtuberdex.com || true)"
  ( cd "$d" && nice ./scripts/release.sh ) || { log "web: release.sh falló"; return 1; }
  esperar_salud "$SALUD_WEB" && { log "web: ${sha:0:7} publicado y respondiendo"; return 0; }
  log "web: no responde tras publicar; vuelvo a $previo"
  if [ -n "$previo" ]; then sudo ln -sfn "$previo" /var/www/vtuberdex.com && sudo systemctl restart vtuberdex; fi
  return 1
}

# ---------- vuelta ----------
vuelta_web() {
  local sha; sha="$(sincronizar_web "$REPO_WEB")" || { log "web: sin etiqueta publicable (o sin GitHub)"; return; }
  local hecho; hecho="$(leer web.desplegado)"
  if [ -z "$hecho" ]; then anotar web.desplegado "$sha"; log "web: punto de partida ${sha:0:7} (no se publica)"; return; fi
  [ "$sha" = "$hecho" ] || [ "$sha" = "$(leer web.fallido)" ] && return
  if [ "$DRY" = 1 ]; then log "web: [dry] publicaría ${sha:0:7} (hoy ${hecho:0:7})"; return; fi
  if desplegar_web "$sha"; then anotar web.desplegado "$sha"; else anotar web.fallido "$sha"; fi
}

vuelta_web
exit 0
