# Estado do projeto

Sobrescrito a cada fechamento de sessão (`/encerrar`). Nunca acrescentado; histórico é `git log`.
Máximo de ~30 linhas: se passar disso, algo aqui deveria estar num commit ou num doc.

## Última sessão

2026-11-30, Gabriel com Claude Code, `main`, no notebook do Gabriel. Feitos: o `iniciar.sh` (abre o app, compila
só quando o código muda) e o atalho no menu; a instalação antiga (cópia em `~/Projects/NarraTer`) foi desinstalada.
Depois, a cena a partir da premissa (D35, etapa C do backlog).

## Onde parou

- A cena vazia pergunta a premissa. *Set the scene* põe um Diretor (Maestro, papel gerado) que recebe a deixa
  quando fica pronto, monta o elenco (D22), abre portais e começa. A aba *The premise* fica na capa, acima do elenco.
- O modelo agora se escolhe em chips (aliases do CLI); "opus 5.5" gravado é corrigido para `opus`.
- As skills dizem que há navegador (portal) para qualquer site.
- No app real, `bench/e2e/premissa.sh` passou nas 2 rodadas: LinkedIn (sozinho, portal no login, nota, notificação)
  e elenco (3 portais, Reviewer por `--spec`, revisão feita). Dados em `pesquisa/dados/premissa/`.

## Próximo passo

C7 do backlog: o login no portal vira item de *Waiting on the narrator*. Depois, C5 (Diretor Codex/Gemini) e C6
(*Give a new direction* medido no app real). O Codex ainda depende de uma chave da OpenAI (U1).

## Decisões pendentes

- Herdadas: relato como notificação do sistema (U1); Automatic teams; O3.

## Lembrar

- Neste notebook não há Xvfb, xdotool nem tmux. O E2E roda na tela do usuário com HOME separado (as credenciais do
  Claude entram por link). O Playwright do `ui:shot` não é global: use `NODE_PATH` com um `npm i playwright@1.49.1`.
- A cena "Linkedin" antiga do usuário aponta para `~/Projects/NarraTer/Area de Teste` (cópia velha do repositório).
- App real: `npx tauri build --no-bundle`; ou `./iniciar.sh`. Não usar `pkill -f` com padrão da própria linha.
