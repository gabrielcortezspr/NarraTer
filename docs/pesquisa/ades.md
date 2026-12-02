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

## 5. Features que as outras ADEs têm e o NarraTer não (2026-12-01)

> Segunda rodada, pedida depois da cena a partir da premissa (D35): "features que eles têm e nós não, inclusive
> as que não casam com o projeto, só para analisar". Método: buscas na web (documentação oficial quando
> houve, cobertura de lançamento quando não), sem rodar nenhum produto. Tudo o que descreve outro produto é
> `[citado]`; o encaixe na mesa do narrador e o esforço são `[inferido]` (nada foi medido). Fontes no fim da seção.
> Cuidado de nome: **RunMaestro/Maestro** é outro produto, não o Maestri do §1.

Esforço: **P** (dias, só front ou só skill), **M** (uma etapa, backend + front), **G** (muda o modelo do app).
Encaixe: **casa** (cabe na história e na D01), **adaptar** (a ideia casa, a forma deles não), **não casa**.

### 5.1 Plano antes do trabalho: a premissa tem parentes

A cena a partir da premissa (D35) é o nosso lado de uma tendência forte: quase todas as ADEs novas separam
**escrever o que vai ser feito** de **fazer**, e põem um ponto de aprovação no meio.

| Ideia | Quem tem | Na mesa do narrador | Encaixe | Esforço |
|---|---|---|---|---|
| **Spec em três páginas** (requisitos → design → tarefas), cada uma aprovada antes da próxima | Kiro | O Diretor escreve *the outline* (requisitos), *the plan* (desenho) e *the chapters* (tarefas) como notas na margem; o narrador aprova cada uma com um clique antes do elenco entrar | casa | M |
| **Spec vivo**: o documento é atualizado pelos agentes enquanto trabalham, e é a fonte da verdade | Augment Intent | A nota "Premise" vira *the script*: o Diretor risca o que foi feito e anota o que mudou; a página *The premise* mostra o roteiro atual, não só o pedido | casa | M |
| **Coordenador → executores em ondas → verificador** | Augment Intent, Cline "boomerang" | O Diretor já recruta; falta o **revisor obrigatório** (*the critic*) e o elenco entrar **por atos** (ato I termina antes do ato II) | casa | M |
| **Artefatos comentáveis**: plano e *walkthrough* com capturas, onde o usuário comenta como num doc | Antigravity | Comentário do narrador numa linha da nota vira uma fala ao personagem dono da nota (`ask` com o trecho citado) | casa | M |
| **Plano editável antes de executar** | Jules, Factory Spec mode, Cursor plan mode | *Act without asking* desligado faz o Diretor parar depois do plano e esperar *the narrator decides* | casa | P |
| **Um modelo planeja, outro executa** | Cursor plan mode, Amp Oracle | Diretor com modelo forte (opus), elenco com modelo barato (haiku/sonnet); já cabe na escolha de modelo do C1, falta o Diretor propor isso | casa | P |
| **Modos por papel** (Architect / Code / Ask / Debug) | Cline, Roo, Factory | Já temos papéis; o que falta são papéis **somente leitura** (o *Ask* não edita) | adaptar | P |

Leitura: a premissa resolve o **começo** (quem entra na cena). O que as outras têm e nós não é o **meio**: um
documento que evolui e pontos de aprovação explícitos. Spec vivo + três páginas aprovadas é a extensão mais natural.

### 5.2 Verificação: quem confere o trabalho

| Ideia | Quem tem | Na mesa | Encaixe | Esforço |
|---|---|---|---|---|
| **Critic**: revisão adversarial automática antes de o agente dizer que acabou | Jules | Um papel *the critic* que o Diretor sempre põe em cena; o relato ao terminar (D30) só sai depois da leitura do crítico | casa | P |
| **Best-of-N**: o mesmo pedido para N agentes/modelos, avaliação automática, o narrador escolhe | Cursor `/best-of-n`, Cursor 2.0 (até 8 em paralelo) | *Rehearsals*: a mesma fala para 2–3 personagens em andares separados; a página mostra os três *What changed* lado a lado e o narrador escolhe a versão | casa | M |
| **Walkthrough com capturas/gravação** do que foi feito | Antigravity, Devin | O relato ganha a captura do portal no fim (o portal já tira screenshot); para uso pessoal (LinkedIn), é a prova do que mudou | casa | P |
| **Checks e comentários no diff** | Conductor, Codex app (comentário inline vira tarefa) | Comentário numa linha de *What changed* vira fala ao personagem | casa | M |
| **Guarda de ação** (o agente pede antes de ações perigosas, por regra) | Magentic-UI action guards, Factory níveis de autonomia | Níveis de autonomia por personagem (*free hand* / *asks first* / *only reads*) aplicados pela skill e pelo portal, sem flag de fornecedor (D01) | adaptar | M |

### 5.3 Voltar atrás

| Ideia | Quem tem | Na mesa | Encaixe | Esforço |
|---|---|---|---|---|
| **Checkpoint por turno** com diff e restaurar código/conversa | Claude Code `/rewind`, Conductor, Cline | *Earlier drafts*: cada turno do personagem fecha um rascunho (commit leve no andar); a página mostra a lista e "voltar a este rascunho" | casa | M |
| **Checkpoint que inclui banco e contexto**, rollback com histórico ramificado | Replit | Fora do alcance: não somos donos do ambiente do agente | não casa | G |
| **Remix/fork de sessão** (começar de onde outra parou) | Devin, Amp handoff | *Retell*: um personagem novo recebe o relato e o diff do outro como deixa | casa | P |

### 5.4 Memória: o que o projeto aprende entre cenas

| Ideia | Quem tem | Na mesa | Encaixe | Esforço |
|---|---|---|---|---|
| **Playbooks gerados de sessões que deram certo** | Devin | Depois de uma cena bem-sucedida, *Keep this as a playbook*: o Diretor escreve a receita (papéis, passos, portais) e a próxima premissa parecida parte dela | casa | M |
| **Knowledge/Memory Bank** do projeto, lido no início | Devin Knowledge, Cline Memory Bank, Kiro steering, Antigravity knowledge | *The narrator's notebook*: arquivos de contexto por cena que entram nos papéis (já temos `CLAUDE.md` + `AGENTS.md` por papel; falta o nível da cena) | casa | P |
| **Plan learning** (planos aprovados viram exemplos para os próximos) | Magentic-UI | Igual aos playbooks, mais automático | adaptar | M |
| **Wiki gerada do repositório** e perguntas sobre ele | Devin DeepWiki | Papel *the archivist*; não é feature do app | não casa (é um papel) | P |
| **Compactação de contexto** do agente | OpenHands condenser | É do agente, não da ADE (D01) | não casa | — |

### 5.5 Gatilhos e rotinas: agentes que acordam sozinhos

| Ideia | Quem tem | Na mesa | Encaixe | Esforço |
|---|---|---|---|---|
| **Hooks por evento** (salvar arquivo → agente roda) | Kiro hooks, RunMaestro Cue (arquivo, timer, fim de agente, GitHub) | *Cues*: uma deixa na aresta ("quando o Redator terminar, o Revisor lê") — o fim de turno já vem da tela, então não exige cooperação | casa | M |
| **Tarefas agendadas** sem repositório | Codex automations, Jules scheduled tasks, Cowork | *Recurring scenes*: "toda segunda, o Pesquisador resume as vagas"; liga com uso pessoal (D26) | casa | M |
| **Tarefas sugeridas** (o agente propõe o que fazer) | Jules suggested tasks | O Diretor ocioso sugere a próxima cena na capa | adaptar | P |
| **Abrir a cena a partir de uma issue/ticket** | Conductor (Linear), GitHub Agent HQ, Orca | A premissa vem de uma issue colada | adaptar | P |

### 5.6 Ver o que está acontecendo

| Ideia | Quem tem | Na mesa | Encaixe | Esforço |
|---|---|---|---|---|
| **Painel de todos os agentes por estado**, com *peek* e resposta sem entrar | Claude Code agent view, Cursor Agents Window, Codex | Já temos *Waiting on the narrator*; falta o *peek*: passar o mouse num personagem do elenco mostra a última fala e deixa responder ali | casa | P |
| **Linha do tempo unificada com sinopse por IA** | RunMaestro Director's Notes | *The story so far* já é isso; a sinopse por IA é o que falta (hoje é prosa montada, não resumo) | casa | P |
| **Custo por tarefa** (tokens e dinheiro por pedido, não por sessão) | Langfuse, LangSmith, Arize (fora das ADEs) | *The ledger*: quanto cada fala custou; o transcript já tem os tokens (o `benchmark` lê) | casa | M |
| **Replay da execução** com vistas trocáveis | Azure Foundry Trace Replay | O `turn_replay` já reproduz gravações; virar *Replay this scene* no app | adaptar | G |
| **Seguir o agente** (a câmera acompanha o que ele edita) | Zed agent following | A câmera do canvas segue o personagem ativo | casa | P |

### 5.7 Interação

| Ideia | Quem tem | Na mesa | Encaixe | Esforço |
|---|---|---|---|---|
| **Voz** (ditado ou conversa) | Cursor, Claude Code push-to-talk, Antigravity, Codex, VS Code | **Narrar em voz alta**: é literalmente o papel do narrador. Ditado no *Narrate to* | casa (forte na identidade) | M |
| **Resumo em áudio** do que foi feito | Jules (commits) | O relato lido em voz (*the narrator reads back*) | casa | P |
| **Visual edits**: clicar num elemento do preview e descrever a mudança | Lovable, Bolt | Clicar no portal e o elemento vai como contexto da fala | adaptar | M |
| **Co-tasking no navegador**: o usuário assume o controle e devolve | Magentic-UI | O portal já é compartilhado; falta o sinal "o narrador está com a caneta" (o agente espera) | casa | P |

### 5.8 Colaboração, remoto e governança (mais distante)

| Ideia | Quem tem | Na mesa | Encaixe | Esforço |
|---|---|---|---|---|
| **Compartilhar uma thread/cena** por link | Amp thread sharing | Exportar a cena como leitura (*the story so far* + relatos) | adaptar | M |
| **Pairing**: o branch do agente espelhado no seu editor com sync bidirecional | Imbue Sculptor | Abrir o andar no editor do usuário; sync é do editor | adaptar | P |
| **Contêiner por agente** com imagem cacheada | Sculptor, JetBrains Air, OpenHands | Liga com a pergunta Windows/Docker, adiada | não casa agora | G |
| **Protocolo padrão de agente** (ACP) e registro | Zed ACP Registry, JetBrains Air | Contradiz a D01 como **exigência**; como opcional que melhora (D05), poderia ler o estado do turno por ACP quando houver | adaptar | G |
| **Mission control de organização**, audit, atribuir issue a agente | GitHub Agent HQ | Fora: o NarraTer é a mesa de uma pessoa | não casa | G |
| **Doar tokens a projetos abertos** | RunMaestro Symphony | Curioso, fora do escopo | não casa | — |
| **Pesquisa em repositórios remotos** como subagente | Amp Librarian | Papel *the librarian*, não feature | não casa (é um papel) | P |

### 5.9 Leitura

`[inferido]` As ideias que mais **contam a história** e mais estendem a premissa:

1. **Roteiro vivo em três páginas** (Kiro + Intent): a premissa vira *outline → plan → chapters*, aprovados um a um,
   e o Diretor mantém o roteiro atualizado. É o próximo passo direto da D35.
2. **O crítico** (Jules, Intent Verifier): um papel que sempre lê antes do relato. Barato (é papel + skill) e
   ataca o maior risco de deixar agentes "agirem sem perguntar".
3. **Ensaios** (best-of-N): a mesma fala para mais de um personagem, o narrador escolhe a melhor versão.
4. **Rascunhos anteriores** (checkpoints): voltar a um turno, por andar.
5. **Deixas e cenas recorrentes** (Kiro hooks, Maestro Cue, Codex automations): agentes que acordam por evento
   ou por agenda, sem cooperação, porque o fim do turno já vem da tela.
6. **Narrar em voz alta**: a feature mais fiel ao nome do projeto.
7. **Playbooks**: a cena que deu certo vira receita para a próxima premissa.

Não incorporar, mesmo sendo bons nos outros: contêiner por agente e rollback de banco (não somos donos do
ambiente), mission control de organização (o público é uma pessoa) e qualquer protocolo como **exigência** (D01).

Fontes desta seção: Kiro (kiro.dev/docs/specs, /hooks, /steering); Google Antigravity (antigravity.google,
blog de lançamento); Cursor (cursor.com/changelog 2.0 e 3, docs de plan mode e best-of-n); Devin
(docs.devin.ai: playbooks, knowledge, DeepWiki); Jules (jules.google, blog do Google); Conductor
(docs.conductor.build); Amp (ampcode.com/manual); Augment Intent (augmentcode.com); Imbue Sculptor
(imbue.com/sculptor); Replit (docs.replit.com/checkpoints); Factory (docs.factory.ai); Cline (docs.cline.bot);
Magentic-UI (github.com/microsoft/magentic-ui); GitHub Agent HQ (github.blog); Zed (zed.dev/acp);
RunMaestro (docs.runmaestro.ai: director-notes, maestro-cue, features); Claude Code (code.claude.com/docs:
agent-view, checkpointing); Codex app (developers.openai.com/codex/app: features, automations); OpenHands
(docs.openhands.dev/sdk/arch/condenser); observabilidade (langfuse.com/resources/engineering/coding-agent-tracing,
augmentcode.com/guides/agent-observability-for-ai-coding).

## 6. Análise de quatro features escolhidas pelo usuário (2026-12-02)

> O usuário escolheu, do §5: rascunhos anteriores ("para o caso de a orquestração dar errado sem querer"), espiar
> sem entrar, quanto cada fala custou (também por cena, com histórico, para a análise do projeto e de usuários
> futuros) e a câmera que segue o personagem. Aqui: o que o código já tem, como faríamos, riscos e ordem.
> Medido nesta análise: só o rascunho em pasta de teste e a contagem do transcript (abaixo). O resto é `[inferido]`.

### 6.1 Rascunhos anteriores (*earlier drafts*)

**O que já existe.** Andares (`floors.rs`, um `git worktree` por personagem); cópias do canvas
(`BackupsSheet`: uma a cada 10 min, as últimas 30), que guardam o desenho da cena e não os arquivos; e o
começo e o fim de cada turno, lidos da tela (`pty.rs`: `turn_start`, `submitted_at`, D32).

**Como.** No começo de cada turno, o app guarda uma cópia do conteúdo dos arquivos da pasta (um *snapshot*, como um commit; não é imagem) num **repositório git só do
NarraTer**, fora da pasta (`--git-dir` em `~/.local/share/narrater/drafts/<pasta>`, índice temporário,
`write-tree` + `commit-tree`). Não toca no `HEAD`, no índice nem nos branches do usuário, respeita o `.gitignore`
e funciona **em pasta sem repositório** (uso pessoal, D26). Voltar = `read-tree` + `checkout-index` + apagar o
que não estava na cópia. `[medido]` numa pasta de teste sem git: dois rascunhos, diff entre eles (1 arquivo
alterado, 1 apagado, 1 novo) e volta ao primeiro: o apagado voltou, o novo saiu, e nenhum `.git` apareceu na
pasta. Não respeita D01? Respeita: nada é pedido ao agente.

**Na tela.** Na página do personagem, *Earlier drafts*: um rascunho por turno, com a fala que o abriu, o *took* e
o que mudou (o diff entre dois rascunhos). "Return to this draft" pede confirmação e interrompe o personagem antes.
O caso que motivou o pedido, a orquestração que sai do rumo, pede o nível da **cena**: *Return the scene to …*
volta todos os personagens ao rascunho do mesmo momento e o canvas à cópia mais próxima.

**Limites que precisam estar escritos na tela.**
- **O que saiu da mesa não volta:** um post publicado no LinkedIn, um e-mail, um `git push`, um banco. Rascunho
  é arquivo local. Para ações fora, a proteção é *asks first* (nível de autonomia, §5.2), não o rascunho.
- **A memória do agente não volta:** o contexto da conversa é do agente (D01). Depois de voltar, ou o personagem
  segue sabendo o que fez (e o narrador conta que voltou), ou recomeça com sessão nova e o relato como deixa.
- **Personagens na mesma pasta** (sem andar): a cópia é da pasta, e a volta desfaz o trabalho dos dois. Avisar.
- Custo em repositório grande (`add -A` a cada turno) e espaço em disco: medir antes; podar rascunhos velhos.

Esforço: **M**. Risco principal: apagar arquivo do usuário por engano; precisa de testes de restauração
(arquivo novo, apagado, renomeado, ignorado, binário) antes de ir para a tela.

### 6.2 Espiar sem entrar (*peek*)

**O que já existe.** Tudo o que a espiada mostra: estado narrado (`agent_activity`), última resposta
(`transcript::latest_answer`), as últimas linhas da tela (`ScreenModel`), a fila, e o envio que o *Narrate to* já faz.

**Como.** Passar o mouse num personagem do **elenco** (barra lateral) ou num tile pequeno demais para ler (zoom
afastado) abre um cartão: o estado (*is at work, 2 min*), a última fala dele (ou a pergunta, se *waits for you*) e
uma linha para responder, que envia como o *Narrate to*. Enter envia; Esc fecha; clicar leva ao tile.

**Cuidado.** Quando o personagem espera uma **permissão** (menu 1/2/3 do Claude), responder às cegas de um cartão é
arriscado: o cartão mostra o trecho da tela e manda abrir o tile, em vez de enviar tecla. Esforço: **P**.

### 6.3 Quanto cada fala custou (*the ledger*)

**O que já existe.** (a) A linha de status do Claude (`usage.rs`, D17) dá o custo **acumulado da sessão** e o
contexto em uso; vive só na memória. (b) O transcript traz, em cada mensagem do assistente, `usage` com tokens de
entrada, de cache (escrita e leitura) e de saída, e o `model` `[observado]` no transcript desta sessão.

**Armadilha medida.** O mesmo `message.id` aparece em várias linhas do transcript (uma por bloco):
`[medido]` 1061 linhas com `usage` para 490 mensagens distintas, 322 repetidas, no transcript desta sessão.
Somar por linha conta tokens a mais; tem de deduplicar por `message.id`.

**Como.** Ao fim de cada turno (o mesmo ponto do relato, D30), somar o `usage` das mensagens do turno e gravar uma
linha em `~/.config/narrater/ledger.jsonl`: data, cena, personagem, papel, agente, modelo, começo da fala, *took*,
tokens (entrada, cache escrito, cache lido, saída) e a fonte (`transcript`, `statusline` ou `none`).
Grava-se **tokens**, não dólares: preço muda e quem usa assinatura (Pro/Max) não paga por token. O dólar aparece
como estimativa rotulada ("at API prices"), ou pelo delta do custo da linha de status quando houver.
Agentes sem transcript lido (Codex, OpenCode, Gemini): a linha registra `none` em vez de inventar (o formato do
Codex ainda não foi verificado aqui).

**Na tela.** Cada linha *finished* de *The story so far* ganha "· 48k tokens"; a página do personagem e a da cena
mostram o total; uma página *The ledger* mostra o histórico por dia e por cena. Vocabulário: *what it cost*.

**Para o TCC.** É o instrumento que faltava fora do `benchmark`: uso real, cena a cena, para comparar um agente só
com orquestração (D22) em trabalho de verdade, não só na tarefa do benchmark. Por isso a gravação deve começar
**antes** da tela: o histórico só existe a partir do dia em que se começa a gravar. Esforço: **M** (gravação P).

### 6.4 A câmera segue a história (*follow the story*)

**O que já existe.** O canvas já sabe enquadrar um personagem (`narrater:reveal-node` → `fitView`, usado pelo
elenco e pela paleta de comandos).

**Como.** Um botão *Follow the story* na barra: quando um personagem começa a trabalhar ou termina, a câmera desliza
até ele. Com vários trabalhando ao mesmo tempo, enquadra **todos os que trabalham** em vez de pular de um a outro
(senão a câmera fica pingando). Também *Follow this character* no menu do tile, para fixar um só (como no Zed).

**Regras para não atrapalhar.** Nunca mexer a câmera enquanto o narrador arrasta, desenha ou digita num terminal; só
depois de alguns segundos sem mouse. Qualquer movimento manual desliga o seguir. Custo: animar o viewport com
cena grande tem o mesmo peso do arrasto (D38, ~53 fps com 30 personagens no Chromium). Esforço: **P**.

### 6.5 Ordem sugerida

1. **Gravar o ledger** (só backend): barato, e cada dia sem gravar é histórico perdido para a análise.
2. **Rascunhos anteriores**: a proteção que o usuário pediu; o maior cuidado de teste.
3. **Espiar sem entrar** e **seguir a história**: pequenos, usam o que já existe; bons para fechar a semana.
4. **A tela do ledger** quando houver alguns dias de dados para mostrar.
