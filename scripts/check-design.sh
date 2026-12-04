#!/usr/bin/env bash
# Verificador da base de design "A mesa do narrador" (docs/design.md, D13/D27/D28).
#
#   scripts/check-design.sh            # todo o front (src/)
#   scripts/check-design.sh A.tsx B.ts # só esses arquivos
#   npm run check:design
#
# Com --hook, roda como hook PostToolUse (.claude/settings.json): recebe o JSON da
# ferramenta no stdin, confere só o arquivo editado e, se houver violação, sai
# com 2 para que o agente veja o motivo e corrija na hora.
#
# Regras (cada uma tem o porquê em docs/design.md):
#   1. cor só por token: nada de hex, rgb()/rgba() com números, nem classes da
#      paleta do Tailwind (bg-white, text-amber-400…) fora dos arquivos de tema;
#   2. nada de texto menor que 11 px (text-[8px]…text-[10px]);
#   3. o vocabulário (D47): as palavras da tela vêm de src/lib/narrative.ts, e
#      nomes emprestados do Maestri (Maestro, Portal, Floor, Workspace) ou a
#      cenografia antiga (Act I, premise, the narrator) não voltam para o JSX.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT" || exit 1

# Onde as cores podem morar
ALLOW='^(src/index\.css|src/lib/theme\.ts|src/lib/palette\.ts)$'

hook=0
files=()
if [ "${1:-}" = "--hook" ]; then
  # Hook: {"tool_input":{"file_path":"…"}}
  hook=1
  f=$(jq -r '.tool_input.file_path // .tool_input.path // empty' 2>/dev/null)
  [ -z "$f" ] && exit 0
  f="${f#"$ROOT"/}"
  case "$f" in src/*.ts|src/*.tsx|src/*.css) files=("$f") ;; *) exit 0 ;; esac
elif [ "$#" -gt 0 ]; then
  files=("$@")
else
  mapfile -t files < <(git ls-files 'src/*.ts' 'src/*.tsx' 'src/*.css'; git ls-files --others --exclude-standard 'src/*.ts' 'src/*.tsx' 'src/*.css')
fi

out=""
add() { out+="$1"$'\n'; }

for f in "${files[@]}"; do
  [ -f "$f" ] || continue
  allowed=0; [[ "$f" =~ $ALLOW ]] && allowed=1

  if [ $allowed -eq 0 ]; then
    # 1a. hex (ignora âncoras de URL e comentários de linha simples)
    while IFS= read -r l; do add "$f:$l  → cor em hex: use um token (bg-surface, text-ink-muted, var(--accent)…) ou INKS de src/lib/palette.ts"; done \
      < <(grep -nE "[\"'\`( :]#[0-9a-fA-F]{3}([0-9a-fA-F]{3}([0-9a-fA-F]{2})?)?\b" "$f" | grep -vE '^\s*[0-9]+:\s*//' | grep -vE 'href=|#[0-9a-fA-F]{3,8}\s*\(' | cut -c1-140)
    # 1b. rgb()/rgba() com números
    while IFS= read -r l; do add "$f:$l  → rgb() com números: use rgb(var(--x-rgb) / a) ou um token"; done \
      < <(grep -nE "rgba?\(\s*[0-9]" "$f" | cut -c1-140)
    # 1c. paleta do Tailwind, white/black
    while IFS= read -r l; do add "$f:$l  → classe de paleta: use os tokens (ink, surface, accent, ok, warn, danger, queue, scrim, on-accent)"; done \
      < <(grep -nE "\b(bg|text|border|ring|fill|stroke|from|to|via|accent|outline|divide|placeholder|shadow|decoration)-(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black)\b" "$f" | cut -c1-140)
  fi

  # 2. texto abaixo do piso
  while IFS= read -r l; do add "$f:$l  → texto < 11 px: use text-2xs (11 px, só meta) ou ≥ 12 px"; done \
    < <(grep -nE "text-\[(([0-9]|10)(\.[0-9]+)?)px\]|fontSize:\s*(['\"])?([0-9]|10)(px)?['\",}]" "$f" | cut -c1-140)

  # 3. vocabulário (só JSX: texto entre tags ou em title/placeholder/aria-label)
  case "$f" in
    *.tsx)
      while IFS= read -r l; do add "$f:$l  → vocabulário (D47): use WORDS de src/lib/narrative.ts; nada de Maestro/Portal/Floor/Workspace/Act/premise"; done \
        < <(grep -nE ">[^<{]*\b(Maestro|Portals?|Floors?|Workspaces?|Act [IVX]+|[Pp]remise|[Nn]arrator)\b[^<{]*<|(title|placeholder|aria-label)=\"[^\"]*\b(Maestro|Portals?|Floors?|Workspaces?|[Pp]remise|[Nn]arrator)\b" "$f" | cut -c1-140)
      ;;
  esac
done

if [ -n "$out" ]; then
  n=$(printf '%s' "$out" | grep -c .)
  msg="Base de design (docs/design.md): $n violação(ões)"$'\n'"$out"
  if [ $hook -eq 1 ]; then
    printf '%s' "$msg" >&2
    exit 2
  fi
  printf '%s' "$msg"
  exit 1
fi
[ $hook -eq 1 ] || echo "Base de design: ok (${#files[@]} arquivos)"
exit 0
