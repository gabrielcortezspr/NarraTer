# NarraTer × T3 Code: o painel de threads que fala o protocolo de cada fornecedor

> Estudo feito em 2026-12-23 **lendo o código** do T3 Code (commit `e482a68f`, 2026-12-23, branch `main`) e
> **rodando a versão publicada `t3@0.1.17`** (npm) no Windows 10 19045 desta máquina, com Claude Code 2.1.302 e
> Codex CLI 0.179.0. Licença MIT para o código (© 2026 T3 Tools Inc.); nome, logo e ícones são marca registrada
> e **não** entram na MIT (`TRADEMARK.md`). Repositório: <https://github.com/pingdotgg/t3code>.
>
> Não verificado: o build a partir do código (pede Node 26.15.1 e o `vp` do Vite+; a máquina tem Node 24.16);
> o app desktop (Electron) e os apps móveis; o modo de aprovação *Supervised* rodando (só lido no código); Codex
> com login (sem login, o pedido chegou ao app-server e voltou 401); Gemini e OpenCode; T3 Connect, Tailscale e
> a camada remota. A versão rodada (0.1.17) é anterior ao commit lido (o nightly do dia é `0.1.18-nightly.20261223`);
> onde as duas podem divergir, vale o código para "como é" e a execução para "o que se viu".
> As capturas ficaram fora do repositório por causa da marca (ver §5.3).

---

## TL;DR

| | **NarraTer** | **T3 Code** |
|---|---|---|
| Forma | Canvas infinito: cada agente é um terminal num nó | Lista de *threads* por projeto (sidebar) + conversa em texto + painel de diff; desktop, web e celular |
| Como fala com o agente | PTY: digita na TUI do agente e lê a tela (`screen.rs`) | **Protocolo de cada fornecedor**: Claude pelo `@anthropic-ai/claude-agent-sdk` (stream-json), Codex pelo `codex app-server` (JSON-RPC), o resto por **ACP**. Não há TUI do agente |
| Estado do turno | Inferido da tela, medido contra oráculo (D12) | Eventos do protocolo (`turn started/completed`, `startupPhase`), sem heurística |
| Fornecedores | Qualquer CLI (D01) | Lista de adaptadores (Claude, Codex, Cursor, Grok, OpenCode, Antigravity, Kiro, Pi, Muse, fx) + qualquer agente ACP |
| Isolamento | Branch (`git worktree`, `floors.rs`) | Worktree por thread **+ checkpoints em refs Git ocultas** a cada turno (desfazer) |
| Multiagente | Arestas como permissão, `ask` com fila, `recruit`, Lead | `delegate_task` por MCP (outro modelo, outro worktree, outra máquina); subagentes nativos aparecem no pai |
| Aprovação | A do próprio agente, vista na tela (*Needs you*) | Modos *Supervised / Auto-accept edits / Auto / Full access*; **padrão Full access** (no Claude, `bypassPermissions`) |
| Estado durável | Store do front (grafo) + backend (PTYs, fila) | **Event sourcing** em SQLite (`statev2.sqlite`, 164 migrações na 0.1.17) |
| Tamanho | ~19,6 mil linhas de Rust + ~16 mil de TS | ~1,26 milhão de linhas de TS/TSX de produção (+ ~0,82 milhão de testes) |

**Conclusão.** O T3 Code é o caso oposto ao NarraTer no critério que mais pesa no TCC: **troca a tela pelo
protocolo**. Isso dá estado exato, transcrição estruturada, aprovação dentro da interface, *rollback* por
checkpoint e scripts (`t3 thread send --wait`) sem nenhuma heurística, e foi o que se viu rodando: uma tarefa
pequena ao Claude Haiku 4.5 voltou `completed` em 18 s, num worktree próprio, com o diff certo `[observado]`. O
preço é o que a D01 recusou: cada fornecedor é um adaptador grande (o do Claude tem 19 mil linhas) e o agente roda
**sem a sua TUI**. Para o NarraTer, as ideias que valem são os checkpoints por turno, o `--wait` com código de saída
e a camada ACP como **cooperação opcional** (D05), não a troca da tela pelo protocolo.

---

## 1. Como o T3 Code funciona

### 1.1 O que é e de onde vem

O README se apresenta como "o *control plane* open source para agentes de código" e o `AGENTS.md` como "uma GUI
mínima para agentes de código", uma alternativa *bring-your-own-subscription* ao Claude Desktop, Codex app, Cursor
Glass e Conductor `[citado: README.md, AGENTS.md]`. Não revende tokens: dirige os agentes que a pessoa já tem logados.
O `AGENTS.md` diz que boa parte das contribuições vem do próprio T3 Code controlado à distância e cita "mais de 500 mil
usuários" `[citado: AGENTS.md; número não verificado]`.

### 1.2 Processos e pacotes

O monorepo (pnpm 12, Vite+ `vp`, TypeScript com **Effect 4**) tem `[observado no código]`:

| Pacote | Papel |
|---|---|
| `apps/server` | O servidor Node (`t3`): WebSocket/RPC, orquestração por eventos, adaptadores de fornecedor, terminais (`node-pty`), Git, checkpoints, MCP HTTP. **Dono de tudo que executa** (`docs/internals/01_architecture.md`) |
| `apps/web` | React 19 + Vite + TanStack Router + Zustand; o terminal embutido usa libghostty compilado para WASM (`packages/terminal-ghostty`) |
| `apps/desktop` | Electron 44, que embrulha o web e embute o servidor |
| `apps/mobile`, `apps/mobile-nitro` | React Native (iOS/Android), clientes remotos do mesmo servidor |
| `packages/contracts` | Contratos do fio (Effect Schema) entre clientes e servidor |
| `packages/client-runtime` | Conexão e estado compartilhados entre web e mobile |
| `packages/effect-codex-app-server` | Cliente JSON-RPC do `codex app-server`, com tipos gerados (`src/_generated`) |
| `packages/effect-acp`, `provider-acp*`, `provider-{cursor,kiro,opencode,pi,fx,muse}` | ACP e os outros fornecedores |
| `packages/source-control-*`, `issue-tracker-*` | GitHub, GitLab, Bitbucket, Azure DevOps, Forgejo…; Jira, Linear |
| `native/resource-monitor` | Rust, telemetria de processos (~5 mil linhas) |

A arquitetura é **cliente-servidor**: um servidor por máquina ("environment"), e desktop, web (`app.t3.codes` ou
o servido localmente) e celular falam com ele por RPC autenticado. O desktop é só mais um cliente que também
hospeda o servidor `[citado: docs/internals/01_architecture.md]`.

**Tamanho** `[medido]`, no commit `e482a68f`, contando linhas de arquivos rastreados pelo Git fora de `.repos/`
(referências vendorizadas, 29,5 mil arquivos) e do `pnpm-lock.yaml`:
`git ls-files "*.ts" | grep -v '^\.repos/' | xargs cat | wc -l` e o mesmo para cada extensão.

| Linguagem | Linhas |
|---|---|
| TypeScript (`.ts`) | 2.094.915 |
| TSX | 555.179 |
| – desses, testes (`.test.`, `testkit`, `/test/`) | 816.599 |
| – desses, gerados (`_generated`, `.gen.`) | 41.866 |
| Kotlin / Swift (apps móveis nativos) | 36.987 / 34.606 |
| Rust | 5.106 |

Sem testes, por área: `apps/server` 442 mil, `apps/web` 428 mil, `packages` 452 mil, `apps/mobile` 206 mil,
`apps/mobile-nitro` 130 mil, `apps/desktop` 56 mil. Só `orchestration-v2/Adapters/ClaudeAdapter.ts` tem 19.098
linhas e `CodexAdapter.ts`, 11.609 `[medido: wc -l]`. Para comparar, o NarraTer no `1434e16` tem 19.641 linhas de
Rust e 16.006 de TS/TSX em `src/` `[medido: mesmo método]`: o T3 Code é ~35× maior.

### 1.3 Como fala com os agentes: o protocolo de cada um

Esta é a diferença central. Não há PTY nem tela entre o T3 Code e o agente `[observado no código e rodando]`:

- **Claude Code**: pelo **Claude Agent SDK** (`@anthropic-ai/claude-agent-sdk` 0.3.326, `apps/server/package.json`).
  O adaptador (`apps/server/src/orchestration-v2/Adapters/ClaudeAdapter.ts`) chama `query()` apontando
  `pathToClaudeCodeExecutable` para o `claude` instalado e instala um `canUseTool` em todos os modos, que é por onde
  passam as aprovações e o `AskUserQuestion`. No log da execução (`userdata/logs/provider/events.<thread>.log`)
  todas as 42 linhas eram do protocolo `claude-agent-sdk.query` (mensagens `stream_event`, `assistant`, `tool_use`
  de `Read` e `Edit`) `[observado]`.
- **Codex**: pelo **`codex app-server`** (`apps/server/src/provider/codexLaunchArgs.ts`), JSON-RPC por stdio. O log
  mostra o `initialize` com `clientInfo: "T3 Code"` e a resposta do Codex `[observado]`.
- **Os demais**: **ACP** (Agent Client Protocol), v2 quando o agente oferece, senão v1, inclusive qualquer agente do
  ACP Registry ou um comando local (`docs/user/providers-acp.md`). A regra interna é seguir o ACP à risca e não
  criar exceções por agente; adaptador nativo só para protocolo que não é ACP (`docs/internals/03_providers.md`).
- **MCP de volta**: cada thread recebe um servidor MCP autenticado do próprio T3 (`t3-code`; na execução o Claude o
  listou como `connected`) com ferramentas como `delegate_task`, `schedule_task`, `t3_thread_read`,
  `t3_thread_configure`, `t3_workflow` (`apps/server/src/mcp/`) `[observado]`.

A regra de projeto que organiza isso é "capacidades honestas": cada adaptador declara o que o fornecedor suporta
(fork, rollback, steering, subagentes, modos de permissão), e a orquestração degrada pelo que foi declarado, nunca
pelo nome do fornecedor; **modos de permissão não são emulados** respondendo aprovações sozinho
(`docs/internals/03_providers.md`) `[citado]`.

### 1.4 Estado durável: orquestração por eventos

O servidor decide tudo como eventos (`Orchestrator.ts` → `EventSink.ts` → `EffectWorker.ts` em
`apps/server/src/orchestration-v2/`): o orquestrador serializa comandos e decide eventos **sem I/O**; o `EventSink`
grava eventos, projeções, recibos de comando e efeitos de *outbox* numa transação SQLite; o *effect worker* executa
os efeitos (iniciar turno no fornecedor, capturar checkpoint) depois do commit, em filas separadas por tipo para que
um fornecedor travado não segure um *Stop* `[citado: docs/internals/01_architecture.md]`. Ao subir, o servidor rodou
as migrações e uma "V2 orchestration recovery" (runs terminalizados, sessões paradas, efeitos aposentados)
`[observado: log do t3 serve]`. O banco é `userdata/statev2.sqlite` (`node:sqlite`). A thread sobrevive ao processo
do agente; a sessão do fornecedor pode ser parada e retomada.

### 1.5 Isolamento: worktree por thread e checkpoints ocultos

Cada thread pode rodar num worktree próprio (`--worktree <base>` na CLI, ou pela interface). Na execução, o T3
criou `t3home/worktrees/t3proj/t3-ce97f5de-…` numa branch com nome gerado pelo pedido (`t3/fix-soma-addition-bug`),
e a pasta principal ficou intocada `[observado: git worktree list, git status]`.

Além disso, **cada turno grava um checkpoint em ref Git oculta**: apareceram
`refs/t3/orchestration-v2/checkpoints/<thread>/ordinal/0` e `/1` (antes e depois do turno), sem commits na branch
da pessoa `[observado: git for-each-ref]`. Os checkpoints alimentam o diff por turno e o *restore*; se o fornecedor
não consegue voltar a conversa, o T3 recusa o *revert* antes de tocar nos arquivos
(`docs/internals/01_architecture.md`) `[citado]`.

### 1.6 Interface

A tela (captura em `scratchpad/t3ui-2.png`, fora do repositório) tem `[observado]`:
- **sidebar** de threads por projeto, cada uma com estado (*Settle*/*Settled*), máquina e ícone do fornecedor;
- a **conversa** no centro: o pedido, "Worked for 11s" recolhível (as ferramentas usadas) e a resposta;
- um **painel à direita** com a máquina, o worktree, "Open in VS Code", a branch e *Changes vs master +1 −1*;
- o **compositor** embaixo com sugestão ("commit this"), modelo (*Haiku 4.5, Thinking On*) e microfone.

É uma interface de **chat por tarefa**, não de terminal. Há terminal embutido (5.000 linhas de scrollback no
servidor, `docs/user/terminal.md`), mas para a pessoa, não para o agente.

### 1.7 Multiagente, aprovação, extensões

- **Subagentes** (`docs/user/subagents.md`): o agente chama `delegate_task` (outro fornecedor/modelo, worktree isolado
  ou máquina ligada) e o filho vira uma thread com compositor próprio; subagentes nativos do Claude/Codex aparecem no
  pai como leitura. *Stop* no pai para os filhos; o filho nunca passa do modo de permissão do pai `[citado]`.
- **Aprovação** (`docs/user/permission-modes.md`): *Supervised*, *Auto-accept edits*, *Auto* (a revisão automática
  do próprio fornecedor) e *Full access*, **este o padrão** para novas threads `[citado]`. Na execução o Claude
  rodou com `permissionMode: "bypassPermissions"` `[observado: log do protocolo]`. *Push* com hooks Git abaixo de
  *Full access* pede confirmação sempre.
- **Agentes de fora** (`docs/user/outside-agents.md`): o servidor expõe MCP em `/mcp` (OAuth), para Claude Code,
  Codex ou ChatGPT lançarem e acompanharem threads (`t3_thread_launch`, `t3_thread_wait`). Na máquina, `t3 thread
  start|send|show|list|configure` faz o mesmo por script, com `--wait` que sai `1` em falha e `2` quando o agente
  pergunta algo `[citado; start/show/list observados]`.
- **Workflows** (Labs): scripts TypeScript duráveis que encadeiam agentes, passos, agendas e aprovações humanas, com
  checkpoint por passo (`docs/user/workflows.md`) `[citado]`.
- Integrações: PR em um botão, GitHub/GitLab/…, Jira/Linear, navegador embutido, 1Password, voz.

### 1.8 O que se rodou no Windows (2026-12-23)

| Passo | Resultado |
|---|---|
| `npm install t3@0.1.17` num diretório do scratchpad | OK. O pacote npm tem 15 KB: é um lançador que **baixa o executável da release** para `~/.t3/runtime/versions/0.1.17` (488 MB), mesmo com `--base-dir` apontando para outro lugar `[observado]` |
| Build do código (`vp i && vp run dev`) | **Não tentado**: `package.json` exige Node 26.15.1 e pnpm 12.26 pelo `vp`; a máquina tem Node 24.16 |
| `t3 serve --base-dir <scratch>/t3home --port 3787 <projeto>` | OK em ~3 s: migrações, "Listening on http://127.0.0.1:3787", token de pareamento e QR code no terminal `[observado]` |
| Primeira subida | `WARN Claude Agent CLI health check failed (PlatformError)`: o `claude.exe` do winget não estava no `PATH` do processo. Com o diretório do pacote no `PATH`, a sonda achou Claude 2.1.302, logado, plano Pro (`caches/claudeAgent.json`) `[observado]` |
| `t3 thread start … --provider claude` | Falhou: "Provider instance "claude" is disabled". O id da instância é **`claudeAgent`** (`packages/contracts/src/model.ts`) `[observado]` |
| `t3 thread start <proj> "<corrija soma em calc.py e responda DONE>" --provider claudeAgent --model claude-haiku-4-5 --worktree HEAD --wait --json` | **OK em 18 s** (relógio do shell): `{"status":"completed","reply":"DONE"}`; diff `- a - b / + a + b` no worktree; a UI mostrou "Worked for 11s" `[observado]` |
| Tokens da rodada | Transcript gravado pelo Claude em `~/.claude/projects/<worktree>/…jsonl` com `entrypoint: "t3-code"`; deduplicado por `message.id`: 3 mensagens, 26 entrada, 42.620 cache escrito, 83.387 cache lido, 509 saída `[medido: script Node sobre o jsonl]` |
| Mesma tarefa pelo Codex (`--provider codex --model gpt-5.5`) | Falhou com `401 Unauthorized` da OpenAI (Codex sem login); o erro chegou limpo ao `--wait` como `status: failed` `[observado]` |
| UI no navegador | Chrome headless (Playwright) abriu o *pairing URL*, autenticou e mostrou a thread `[observado]` |

---

## 2. Como o NarraTer faz hoje

- **PTY e tela** (`src-tauri/src/pty.rs`, `src-tauri/src/screen.rs`): cada agente roda na sua TUI num PTY; o backend
  espelha a saída num `vt100` e deriva *working / idle / attention* só da tela (hash de conteúdo, rodapé, *settle* de
  1,2 s), sem hooks nem cooperação (D01). A regra é medida contra oráculo com `turn_eval` (D12).
- **CLI entre agentes** (`src-tauri/src/ipc.rs`, `src-tauri/src/bin/narrater-cli/`, `asks.rs`): `narrater ask`
  enfileira, digita quando o alvo está ocioso, espera o turno e devolve a tela; toda chamada passa por
  `resolve_target`, e só quem tem aresta pode falar.
- **Branches** (`src-tauri/src/floors.rs`): worktree ou cópia por branch, fora do projeto, com *land*.
- **Canvas** (`src/components/Canvas`, `TerminalTile`): React Flow + xterm.js; o store do front é a fonte da
  verdade do grafo.
- Supervisão: *Needs you* / *You decide* a partir da tela do próprio agente; o modo de permissão é o do agente.

---

## 3. Correlação: onde ganhamos e onde perdemos

| Conceito | NarraTer | T3 Code | Observação |
|---|---|---|---|
| Canal com o agente | Teclas no PTY + tela (`pty.rs`, `screen.rs`) | Agent SDK / app-server / ACP (`orchestration-v2/Adapters/`) | O T3 recebe eventos tipados; o NarraTer lê pixels de texto |
| Fim do turno | Heurística medida (`screen.rs`, D12) | Evento do protocolo | O T3 não tem falso "terminou"; o NarraTer não depende do fornecedor |
| Novo fornecedor | Funciona no dia (é só um programa de terminal) | Precisa de adaptador ou de ACP | ACP reduz o custo, mas o Claude e o Codex são adaptadores próprios de 19 mil e 11 mil linhas |
| TUI do agente | A pessoa vê e usa a TUI real (slash commands, `/model`) | Não há TUI; a interface do T3 substitui a do agente | No T3, o "Claude Code" é o motor, não a interface |
| Worktree | `floors.rs` | Worktree por thread, branch com nome gerado | Equivalentes |
| Desfazer turno | Não há | Checkpoint em `refs/t3/…/checkpoints` a cada turno | Ganho claro do T3 |
| Script / espera | `narrater ask` (bloqueia até o turno acabar) | `t3 thread send --wait` (códigos 0/1/2), MCP `t3_thread_wait` | Equivalentes; o T3 separa "falhou" de "precisa de você" no código de saída |
| Agente fala com agente | Arestas como permissão; o alvo não precisa cooperar | `delegate_task` por MCP, sem topologia; o pai espera o filho | O NarraTer controla quem fala com quem; o T3 confia no modo de permissão |
| Aprovação | A do agente, na tela dele | Na interface do T3 (e no celular), via `canUseTool` / protocolo | O T3 leva a aprovação para qualquer dispositivo; padrão *Full access* |
| Estado durável | Store do front + backend | Event sourcing em SQLite, recuperação ao subir | O T3 sobrevive a reinício com a thread inteira |
| Remoto | Workspaces SSH/Docker | Servidor por máquina, web/celular, Tailscale, túnel próprio | O T3 nasceu remoto |
| Visão de conjunto | Canvas: todos os agentes e as relações | Lista de threads com estado | O canvas mostra relações; a lista mostra fila |
| Tamanho | ~36 mil linhas | ~1,26 milhão (sem testes) | |

**Onde ganhamos.** Qualquer CLI no dia, com a TUI real (D01); topologia explícita de quem fala com quem; um código
que uma pessoa entende inteiro; o canvas como mapa de vários agentes. **Onde perdemos.** Estado exato sem heurística,
transcrição estruturada na própria interface, desfazer por turno, aprovação fora da máquina, recuperação depois de
reinício, distribuição (winget, scoop, npx, celular).

---

## 4. O que incorporar (e o que não)

**Incorporar** `[inferido; nenhuma destas foi medida no NarraTer]`:
1. **Checkpoint por turno em ref Git oculta.** Ao fim de cada turno detectado pela tela, gravar
   `refs/narrater/checkpoints/<agente>/<n>` (`git stash create` + `update-ref`, sem tocar a branch). Dá diff por
   turno e "voltar a antes deste pedido" sem depender do fornecedor, o que respeita a D01. Onde: `floors.rs` ou um
   módulo novo chamado de `pty.rs` na transição para *idle*.
2. **Códigos de saída do `ask`** iguais aos do `t3 thread send --wait`: 0 concluído, 1 falhou, 2 o alvo pede você
   (*attention*). Hoje quem chama precisa ler o texto.
3. **ACP como cooperação opcional (D05).** Um agente que fala ACP poderia ser lido pelos eventos em vez da tela, com a
   tela como reserva. Fica como experimento: medir com `turn_eval` se melhora algo antes de manter.
4. **"Capacidades honestas"** como regra de documentação: o NarraTer dizer, por agente, o que funciona (bracketed
   paste, detecção de *attention*) em vez de supor.

**Não incorporar:**
- **Trocar a tela pelo protocolo.** Seria refazer o julho que a D01 recusou: um adaptador por fornecedor, do tamanho
  do `ClaudeAdapter.ts`, e a perda da TUI real. A condição que derrubaria isso: o ACP virar padrão nos agentes que o
  NarraTer usa *e* a medição mostrar que a tela erra mais que o protocolo.
- **Event sourcing completo.** Resolve problemas de um servidor multi-dispositivo que o NarraTer não tem.
- **Padrão *Full access*.** O NarraTer deixa o agente no padrão dele.

---

## 5. Para o TCC: o T3 Code na passagem IDE → ADE

### 5.1 A grade (mesmos critérios de `ide-para-ade.md` §4.1)

| # | Critério | T3 Code | Evidência |
|---|---|---|---|
| 1 | Forma da interface | **Threads** (lista por projeto + conversa + painel de diff), em desktop (Electron), web e celular | `[observado]` UI; `[citado]` README |
| 2 | Relação com a IDE | **Convive**: "Open in VS Code" no painel; tem diff, commit, push e PR próprios, mas não é editor | `[observado]` |
| 3 | Como fala com o agente | **Protocolo do fornecedor** (Claude Agent SDK, Codex app-server) e **protocolo aberto** (ACP) para os demais; MCP próprio injetado em cada thread | `[observado]` logs do protocolo; `[citado]` `03_providers.md` |
| 4 | Dependência de fornecedor | **Lista de adaptadores** (10 nativos) **+ qualquer agente ACP**; um programa de terminal sem ACP não entra | `[citado]` `providers-acp.md`; `[medido]` tamanho dos adaptadores |
| 5 | Como mostra o estado | **Eventos do protocolo** (início, fase de *startup*, fim, pergunta pendente), persistidos; *Settle/Settled* na sidebar | `[observado]` |
| 6 | Isolamento | **Worktree por thread** + **checkpoint por turno** em refs ocultas; máquina remota opcional | `[observado]` `git worktree list`, `git for-each-ref` |
| 7 | Multiagente / coordenação | **Coordenador → executores** por `delegate_task` (outro modelo, worktree ou máquina); subagentes nativos visíveis; workflows duráveis (Labs) | `[citado]` `subagents.md`, `workflows.md` |
| 8 | Supervisão e aprovação | Quatro modos; **padrão Full access (bypass)**; aprovação na interface e no celular; revisão de diff/PR; *push* com hook sempre pergunta abaixo de Full access | `[citado]` `permission-modes.md`; `[observado]` `bypassPermissions` |
| 9 | Extensibilidade | MCP para dentro (ferramentas T3) e para fora (`/mcp` com OAuth), CLI `t3 thread`, ACP Registry, workflows em TS, skills, integrações de forge e issues | `[citado]` |
| 10 | O que dá para medir | Tempo por turno ("Worked for 11s"), transcript do Claude com `entrypoint: "t3-code"` (tokens deduplicáveis), diff por checkpoint, `--wait --json` com status, log NDJSON do protocolo por thread, métricas internas (`report:server`) | `[observado]`/`[medido]` §1.8 |

### 5.2 Leitura para o argumento do TCC

- `[inferido]` O T3 Code é o exemplo mais claro de ADE que **substitui a interface do agente** e não só a da IDE: a
  pessoa não vê o Claude Code, vê o T3. Isso o coloca num polo do critério 3, com o NarraTer (tela) no outro e o Orca
  (tela + hooks) no meio.
- `[inferido]` Ele confirma a definição operacional de `ide-para-ade.md` §4.2: a unidade é a thread, há visão de várias
  ao mesmo tempo com estado, isolamento por worktree e diff como ponto de controle. Acrescenta um quinto traço que
  as outras lidas não têm: **o turno como unidade reversível** (checkpoint).
- `[inferido]` O padrão *Full access* reforça o achado de que as ADEs empurram a supervisão da **aprovação** para a
  **revisão** (H2 de `ide-para-ade.md` §5.1).

### 5.3 Para o braço B2 da avaliação prática

- **Viável no Windows sem build**: `npx t3@<versão>` ou `npm install t3@<versão>` e `t3 serve`. Fixar a versão no dia
  (aqui, 0.1.17) e registrar que o lançador baixa ~488 MB para `~/.t3/runtime`. `[observado]`
- **Ameaça à validade**: no B2 o Claude Code roda **por SDK, sem TUI**, com o system prompt e as ferramentas MCP do T3
  somados (o primeiro turno escreveu ~41 mil tokens de cache). Não é "o mesmo Claude Code" do B1 na interface; o
  modelo é o mesmo. Registrar isso na seção de ameaças. `[medido]` tokens §1.8; `[inferido]` a causa.
- **Permissões**: o padrão é *Full access*; para comparar com o B1 "no padrão", decidir antes se o B2 roda em
  *Supervised* (mais parecido com o Claude Code interativo) ou no padrão do produto, e escrever o porquê.
- **Coleta**: `t3 thread start … --wait --json` dá status e tempo por script; o transcript em `~/.claude/projects`
  serve para tokens pelo mesmo método dos outros braços.
- **Capturas**: guardar fora do repositório (a marca T3 Code não entra na MIT); no texto, citar a versão e a URL.
