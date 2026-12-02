# Estado do projeto

Sobrescrito a cada fechamento de sessão (`/encerrar`). Nunca acrescentado; histórico é `git log`.
Máximo de ~30 linhas: se passar disso, algo aqui deveria estar num commit ou num doc.

## Última sessão

2026-12-02, Gabriel com Claude Code, na `main`. Pesquisa de features de outras ADEs (`docs/pesquisa/ades.md` §5,
etapa I do backlog) e quatro delas feitas: custo em tokens por turno (D40), rascunhos anteriores para voltar um
turno ou a cena (D41), espiar pelo elenco (I8) e a câmera que segue a história (I10).
Antes, em 2026-12-01: fios de tinta e três tintas por estado (D36–D38), terminal de Dia em peso 500 (D39).

## Onde parou

- Rascunho e custo medidos no app real com Claude Code (`docs/pesquisa/dados/d41`); câmera medida com
  `node bench/ui/follow.cjs`; espiada e rascunhos vistos no `ui:shot` (Dia e Noite).
- `costs.jsonl` grava desde hoje: é o histórico para comparar um agente só com orquestração em trabalho real (D22).

## Próximo passo

Usar os rascunhos numa cena real e decidir a poda do depósito (`<data>/narrater/drafts`, só cresce). Depois, das
candidatas da etapa I: o roteiro vivo em três páginas (I1) e o crítico (I2), que estendem a premissa (D35).
Pendente de antes: medir o arrasto numa cena grande no app real (D38).

## Decisões pendentes

- Herdadas: relato como notificação do sistema (U1); Automatic teams; O3.

## Lembrar

- Neste notebook não há Xvfb, xdotool nem tmux. O E2E roda na tela do usuário com HOME separado (as credenciais do
  Claude entram por link). O Playwright do `ui:shot` não é global: use `NODE_PATH` com um `npm i playwright@1.49.1`.
- A cena "Linkedin" antiga do usuário aponta para `~/Projects/NarraTer/Area de Teste` (cópia velha do repositório).
- App real: `npx tauri build --no-bundle`; ou `./iniciar.sh`. Não usar `pkill -f` com padrão da própria linha.
