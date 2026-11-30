# NarraTer × outras ADEs: comparação técnica e visual

> Estudo feito em 2026-11-30, sem rodar nenhum dos produtos comparados. Fontes:
> - páginas oficiais abertas num Chromium headless (texto e capturas de tela), com os links na tabela do §1;
> - buscas na web, sobretudo documentação oficial e cobertura de lançamento;
> - o CSS do Orca (`src/renderer/src/assets/main.css`, branch `main`, baixado do GitHub nesse dia).
>
> O NarraTer foi capturado rodando o frontend real no navegador, com um backend Tauri falso que devolve
> uma cena fixa (`img/narrater-2026-11.png`; o método está no §3).
>
> Não verificado: comportamento real de qualquer produto citado (só o que as páginas dizem); a interface do Codex
> app, porque a página da OpenAI pediu verificação do Cloudflare e não abriu; preços e planos. As capturas dos
> outros produtos ficaram fora do repositório por direito autoral. Este arquivo descreve o que se viu e cita a URL.

## TL;DR

| ADE | Forma | Agentes | Isolamento | Navegador | Fora de código | Visual padrão |
|---|---|---|---|---|---|---|
| **NarraTer** | Canvas | Qualquer CLI, pela tela | Andares (`git worktree`) | Portal (Chrome via CDP) | Possível, não pensado para isso | Escuro |
| Maestri | Canvas | Qualquer CLI, pelo PTY | Workspaces | Portal web, simulador iOS, Android | Sim, pelos usuários (vendas, designer) | **Claro** |
| Orca | Abas + painéis | Qualquer CLI | Worktree por agente | Chrome via CDP | Bots vindos de Slack, Linear e GitHub | Claro e escuro |
| Conductor | Três colunas | Claude Code, Codex, Cursor, OpenCode | Worktree por workspace | Não visto | Não | **Claro** |
| Codex app | Threads por projeto | Só o Codex | Local, worktree ou nuvem | Não visto | Automações | Não visto |
| Antigravity | Editor + Agent Manager | Gemini e outros | Workspaces | Navegador próprio | Não | Claro (site) |
| JetBrains Air | Tarefas | Codex, Claude, Gemini, Junie, ACP | Contêiner ou worktree | Não visto | Não | Claro (site) |
| Warp | Terminal com abas | Próprio + CLIs de terceiros | Não | Não | Não | Escuro e claro |
| Claude Cowork | Chat + tarefas | Só o Claude | Pastas permitidas | Embutido | **É o foco** | **Claro quente** |
| OpenClaw | Agente pessoal | Próprio | Perfil de navegador separado | Perfil isolado ou aba logada | **É o foco** | — |

**Conclusões.**
1. O canvas, que é a forma do NarraTer, quase só existe no Maestri. Os outros escolhem a lista de tarefas ou
   threads com um painel de revisão, e o Maestri escreve que isso é o que "a indústria" vende.
2. Quase todas as ADEs usam fundo claro, e as que têm tema escuro também oferecem o claro. O NarraTer é o
   mais escuro da comparação: luminância média de 15 em 255, contra 229 no Maestri e 244 no Conductor (§3).
3. Agentes para uso pessoal, como "edite meu LinkedIn", são um segmento próprio (Cowork, OpenClaw). Ele resolve o
   que o NarraTer ainda não tem: permissão antes de agir fora, sessão logada no navegador e tarefas agendadas
   sem repositório.

## 1. As ADEs, uma a uma

### Maestri (themaestri.app)

`[citado]` https://www.themaestri.app/en, `/remote`, seções `#features`, `#ombro`, `#built-for-mac` e `#pricing`,
lidas em 2026-11-30. Origem do protocolo do NarraTer (`maestri.md`).

- **Hoje roda em macOS, Windows e Linux**, além de **Remote** (iPhone, iPad, Android) e **Box** (servidor próprio).
  O Remote se pareia com o computador por um código de seis dígitos e conversa por **Maestri Wire**, um
  protocolo documentado e "aberto a qualquer coisa que você construa". No celular: todos os agentes ao vivo,
  "qual parou esperando por você", aprovar ou recusar com um toque e um terminal real.
- **Ombro**: um companheiro local (Apple Foundation Models) que observa os agentes e, quando um termina, resume
  o que aconteceu e sugere o próximo passo numa janela flutuante fora do app.
- Funcionalidades listadas: equipe que conversa direto; papéis reutilizáveis com nomes divertidos ("Bug
  Whisperer", "Docs Goblin"); uma "cara de chat" para cada terminal com sete assuntos; portais (site, simulador
  iOS, emulador Android, celular real), lendo a árvore de elementos; **compositor flutuante com `@`** para citar
  terminal, nota ou portal, colar imagem e manter um rascunho por terminal; notas escritas pelos agentes; um
  canvas por contexto, com atalhos ao estilo tmux; desenho à mão.
- **Uso fora de código** `[citado, depoimentos no site]`: "orquestração de um departamento de vendas com 8
  agentes (CRO, VP, RevOps, BDR, SDR…)"; "sou designer e estou construindo alguns agentes para automatizar minha
  rotina".
- **Visual** `[observado, capturas do site]`:
  - canvas branco com grade fina cinza;
  - tiles de terminal brancos e com tema claro, ou seja, texto escuro sobre branco;
  - barra lateral cinza-clara com filtro, projetos agrupados e contagem de terminais;
  - toolbar flutuante centrada com ícones monocromáticos;
  - notas amarelas, desenhos em cor viva e zoom "100%" no canto;
  - nativo em Swift e AppKit com Liquid Glass, "renderização de TUI perfeita em qualquer zoom".

### Orca (onorca.dev, código aberto)

`[citado]` Site e `main.css`; estudo anterior em `orca.md` e `visual.md`.

- "Agent IDE": roda Claude Code, Codex ou qualquer agente em paralelo, cada um no seu worktree. **Bots** recebem
  tarefas do Slack, do Linear ou do GitHub. Há um coordenador ("Task from coordinator") e uma barra de status
  com o uso por provedor. Roda em Linux, macOS e Windows.
- **Tema**: `:root` é **claro** (`--background: #fff`, `--muted: #f5f5f5`, `--border: #e5e5e5`, `--sidebar:
  #fafafa`), e `.dark` é a variante (`#0a0a0a`, bordas a 7% de branco). O site mostra o escuro.

### Conductor (conductor.build)

`[citado]` Site, documentação e The New Stack. `[observado]` Captura do site em 2026-11-30, que exibia o banner
"Conductor is joining Meta".

- App de Mac que roda vários agentes em paralelo, cada tarefa com workspace, branch, arquivos, terminal, diff e
  revisão próprios.
- **Layout de três colunas, claro**:
  - à esquerda, os workspaces: fixados e "meus", cada um com a idade ("10h", "7d"), o avatar de quem colabora e
    um fio verde no item ativo;
  - no centro, a conversa, com as chamadas de ferramenta recolhidas ("17 tool calls, 3 messages");
  - à direita, **Changes 74 / Checks / Review**, com a lista de arquivos, `+N −N` em verde e vermelho e, no topo,
    o PR com **"Ready to merge"** e o botão Merge.

### Codex app (OpenAI)

`[citado]` openai.com/index/introducing-the-codex-app e developers.openai.com/codex/app.

- "Central de comando": uma thread por agente, agrupadas por projeto; threads locais, em worktree ou na nuvem;
  a revisão das mudanças fica na thread; automações rodam em worktrees de fundo.

### Google Antigravity

`[citado]` developers.googleblog.com e guias de terceiros.

- Dois modos: o **Editor**, que é a IDE, e o **Agent Manager**, uma "central de missão" com workspaces,
  Playground, navegador e uma caixa de entrada de conversas com estado ("Idle", "Blocked"). A troca entre os dois
  é Cmd/Ctrl+E.

### JetBrains Air

`[citado]` blog.jetbrains.com/air, de março a outubro de 2026.

- Delega tarefas a vários agentes (Codex, Claude Agent, Gemini CLI, Junie e, depois, Copilot, OpenCode, Cline e
  outros via **ACP**).
- A tarefa pode citar uma linha, um commit ou um símbolo. Roda em contêiner ou worktree e traz as mudanças de
  volta. "Roda tarefas Windows em Docker."

### Warp

`[citado]` docs.warp.dev.

- Foi quem lançou o termo "ADE" (Warp 2.0, junho de 2025).
- Avisos de agente:
  - painel com os agentes ativos;
  - **caixa de notificações** (sino);
  - toasts quando um agente fica bloqueado, por exemplo pedindo permissão para um comando ou para aplicar um diff;
  - abas verticais com um ícone de estado para os agentes de CLI de terceiros.

### Paradev (ex-Superset) e Vibe Kanban

`[citado]` superset.sh e github.com/BloopAI/vibe-kanban.

- **Paradev**: workspace de código aberto para Claude Code, Codex e outros, local ou na nuvem. Escuro.
- **Vibe Kanban**: um quadro kanban de tarefas, com um branch por workspace e revisão do diff. O README diz que
  o projeto está sendo encerrado e passou a ser mantido pela comunidade.

### Claude Cowork (Anthropic)

`[citado]` claude.com/product/cowork e support.claude.com.

- Agente de desktop para trabalho **que não é código**:
  - lê e escreve arquivos locais nas pastas permitidas;
  - **pede permissão antes de usar cada aplicativo**, mostra o que está fazendo e pode ser parado a qualquer
    passo;
  - tem navegador embutido, que abre sites e preenche formulários;
  - divide tarefas em frentes paralelas;
  - agenda tarefas recorrentes;
  - aceita conectores MCP, skills e plugins.
- Visual `[observado]`: fundo off-white quente, títulos com serifa, botões pretos.

### OpenClaw (código aberto)

`[citado, fontes secundárias]` Blogs e listagens do ClawHub; a documentação oficial não foi conferida.

- Agente pessoal que roda na máquina do usuário.
- Navegador de duas formas:
  - um **perfil de Chromium só do agente**, isolado do navegador pessoal;
  - uma extensão (Browser Relay) que liga o agente a **uma aba que o usuário já tem aberta e logada**.
- Skills de uma loja da comunidade.

### Canvas de fluxo: OpenAI Agent Builder e n8n

`[citado]` developers.openai.com e n8n.io.

- O **Agent Builder** era um canvas de nós com arestas tipadas e um nó de **aprovação humana**. A página diz
  que o produto está sendo descontinuado e sai do ar em 30/11/2026.
- O **n8n** continua com canvas de fluxo e lançou um agente pessoal ("Nod").
- `[inferido]` Em canvas de fluxo, o desenho é o programa. No NarraTer e no Maestri, o desenho é o mapa de quem
  fala com quem, e quem decide é o agente. São dois usos do mesmo gesto visual.

## 2. Como o NarraTer faz hoje

O que já existe (`narrater-cli.md`, `maestri.md` §7):
- canvas com terminais, notas, portais, arquivos e desenho;
- arestas como permissão;
- `ask` com fila, `--check` e `wait`;
- `recruit` e `team create`;
- andares com `git worktree`;
- rotinas;
- NarraTer Chat;
- painel Activity;
- uso do Claude e anel de contexto.

Para "agente pessoal", as peças já estão lá:
- um portal com perfil persistente (`~/.local/share/narrater/browser-profile`), onde o usuário pode se logar uma
  vez no LinkedIn pelo tile;
- rotinas para tarefas recorrentes;
- terminais que não precisam de repositório.

O que falta é desenho para esse uso, e não infraestrutura (§4).

## 3. Diagnóstico visual do NarraTer (2026-11-30)

**Método.**
- `npx vite`, com o frontend real.
- Playwright injeta, antes de carregar a página, um `window.__TAURI_INTERNALS__` falso:
  - responde `load_scene` com cinco nós (Narrador/Claude, Dev/Codex, Reviewer/Claude, uma nota, um portal);
  - responde `workspaces_layout`, `usage_snapshot` e `preferences_get` com valores fixos;
  - responde `[]` para listas e `null` para o resto;
  - emite `pty_output` e `pty_status` com texto de exemplo.
- Viewport de 1600×960.
- O script ficou no scratchpad da sessão. Se for útil de novo, entra em `bench/ui/`.

**Achados.**

| Achado | Evidência |
|---|---|
| Escuro demais: a tela inteira é quase preta | `[medido]` Luminância média em tons de cinza (PIL `ImageStat`, 0–255): NarraTer **15,0**; Orca no tema escuro (site) 24,1; Maestri 228,9; Cowork 239,0; Conductor 243,5 |
| Na vista geral, o texto dos terminais fica ilegível | `[observado]` Com o *fit view* da cena de cinco nós, o texto dos tiles fica com ~5 px (`img/narrater-2026-11.png`) |
| Texto pequeno demais, contra `design.md` (piso de 11 px) | `[medido]` `grep` em `src/components`: 35× `text-[10px]`, 16× `text-[9px]` e 3× `text-[8px]`, em 17 componentes |
| Hex fixo nos componentes, contra a D13 | `[medido]` Seis componentes com cor em hex: cada tipo de tile tem seu acento (`FileTreeTile` `#7aa7ff`, `PortalTile` `#64d2ff`, `AttachmentTile` `#ff7eb6`); `RoleManager`, `Toolbar` e `ChatPanel` com paletas próprias |
| Moldura disputa espaço com o conteúdo | `[observado]` A toolbar flutuante cobre o topo dos tiles quando há zoom; a nota é um bloco oliva escuro; o chip "Maestro" é amarelo saturado |
| A barra lateral não ajuda a agir | `[observado]` Mostra Scenes, Roles, Usage e Routines, mas não diz **quem precisa de você**, que é a pergunta que Maestri Remote, Antigravity e Warp respondem primeiro |

## 4. O que incorporar (e o que não)

### Visual (para o novo front)

1. **Tema claro como padrão, com o escuro como opção** (Maestri, Conductor, Cowork, Orca). Os tokens passam a ter
   dois conjuntos; os componentes não mudam, se a D13 for cumprida. Os terminais também ficam claros (Maestri).
   Risco `[inferido]`: TUIs com cores fixas para fundo escuro. Precisa ser medido com Claude Code, Codex e
   OpenCode reais antes de virar padrão (D12).
2. **Canvas com grade clara** (Maestri) em vez de pontos sobre preto.
3. **Caixa "Precisa de você"** no topo da barra lateral: agentes em `attention`, asks `failed` e pedidos de
   permissão, com um clique para levar ao tile (Antigravity, Warp, Maestri Remote).
4. **Zoom semântico**: abaixo de certo zoom, o tile vira um cartão legível, com nome, estado, a última linha útil
   e a fila, em vez de texto de 5 px. Resolve o achado da vista geral sem perder o mapa.
5. **Painel do agente à direita**, com Conversa / Mudanças / Verificação: o diff do andar, o resultado do
   `--check` e um "Pronto para juntar" (Conductor). Para uso pessoal, "Mudanças" vira "O que ele fez".
6. **Resumo ao terminar** (Ombro): quando um agente fica ocioso depois de um ask, aparece um resumo curto. A fonte
   é a resposta que o `ask` já extrai (D20), sem modelo novo.
7. **Uma cor de acento só**, sem um acento por tipo de tile. O tipo aparece pelo ícone (corrige o achado da D13).
8. **Piso de 12 px no texto da moldura** e 11 px só para meta em maiúsculas.

### Técnico e de escopo

9. **Aprovação antes de agir fora** (Cowork, nó de aprovação do Agent Builder). Num uso como "edite meu LinkedIn",
   o agente prepara e o usuário aprova antes do envio. Sem quebrar a D01: é uma regra da skill e do portal
   (`portal submit` pede confirmação no tile), não uma flag do agente.
10. **Workspace sem repositório e papéis pessoais** (Maestri, depoimentos de vendas e designer): modelos de papel
    para tarefas pessoais (redator, pesquisador, assistente de agenda) e workspace sem git, sem andares.
11. **Portal ligado à aba logada do usuário** (OpenClaw relay). Hoje o perfil é separado. Fica para depois do 9,
    porque dá ao agente a sessão real do usuário.
12. **Acesso remoto** (Maestri Remote/Wire): fica fora por ora; liga-se à pergunta de Windows e Docker da mesma
    sessão, adiada pelo usuário.

**Não incorporar:**
- canvas de fluxo como programa (Agent Builder): contradiz a D01, porque o agente decide e o desenho é permissão;
- kanban como forma principal: o Vibe Kanban está sendo encerrado, e a lista já existe no painel Activity.
