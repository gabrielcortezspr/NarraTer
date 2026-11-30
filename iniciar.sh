#!/usr/bin/env bash
# Inicia o NarraTer com um clique (o ".bat" do projeto).
#
#   ./iniciar.sh                     compila se o código mudou e abre o app
#   ./iniciar.sh --dev               modo de desenvolvimento (hot reload, precisa do terminal aberto)
#   ./iniciar.sh --instalar-atalho   cria o atalho "NarraTer" no menu de aplicativos
#
# Sem argumentos, a compilação só roda quando algum arquivo do app é mais novo que o
# binário de release; nas outras vezes o app abre na hora. O log fica em
# ~/.local/state/narrater/iniciar.log.

# Chamado com `sh iniciar.sh` (dash no Ubuntu): reabre no bash.
[ -n "${BASH_VERSION:-}" ] || exec bash "$0" "$@"

set -euo pipefail

raiz="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"
binario="$raiz/src-tauri/target/release/narrater"
log_dir="${XDG_STATE_HOME:-$HOME/.local/state}/narrater"
log="$log_dir/iniciar.log"
mkdir -p "$log_dir"

avisar() {
  echo "$1"
  command -v notify-send >/dev/null && notify-send -a NarraTer -i "$raiz/src-tauri/icons/icon.png" "NarraTer" "$1" || true
}

instalar_atalho() {
  local destino="${XDG_DATA_HOME:-$HOME/.local/share}/applications/narrater.desktop"
  mkdir -p "$(dirname "$destino")"
  cat >"$destino" <<EOF
[Desktop Entry]
Type=Application
Name=NarraTer
Comment=Canvas de terminais para orquestrar agentes de IA
Exec="$raiz/iniciar.sh"
Icon=$raiz/src-tauri/icons/icon.png
Terminal=false
Categories=Development;
StartupWMClass=narrater
EOF
  chmod +x "$destino"
  command -v update-desktop-database >/dev/null && update-desktop-database "$(dirname "$destino")" 2>/dev/null || true
  echo "Atalho criado: $destino"
  echo "Procure \"NarraTer\" no menu de aplicativos (ou fixe-o na barra)."
}

precisa_compilar() {
  [ -x "$binario" ] || return 0
  [ -n "$(find "$raiz/src" "$raiz/src-tauri/src" "$raiz/src-tauri/assets" \
      "$raiz/index.html" "$raiz/package.json" "$raiz/src-tauri/Cargo.toml" \
      "$raiz/src-tauri/tauri.conf.json" -newer "$binario" -print -quit 2>/dev/null)" ]
}

compilar() {
  cd "$raiz"
  [ -d node_modules ] || npm install
  avisar "Compilando o NarraTer (o código mudou). Isso leva alguns minutos..."
  npm run tauri build -- --no-bundle
}

case "${1:-}" in
  --instalar-atalho)
    instalar_atalho
    ;;
  --dev)
    cd "$raiz"
    [ -d node_modules ] || npm install
    exec npm run tauri dev
    ;;
  "")
    {
      echo "== $(date '+%Y-%m-%d %H:%M:%S')"
      if precisa_compilar; then
        compilar || { avisar "A compilação falhou. Veja $log"; exit 1; }
      fi
    } >>"$log" 2>&1
    cd "$raiz"
    nohup "$binario" >>"$log" 2>&1 &
    disown
    ;;
  *)
    sed -n 2,10p "$0"
    exit 1
    ;;
esac
