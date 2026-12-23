# Por que a IDE fica para trás, a onda das ferramentas abertas e para onde isso vai

> Estudo feito em 2026-12-23, sem rodar nenhum dos produtos citados. É uma **análise argumentativa**: cada hipótese
> foi testada contra fontes e aparece como confirmada, refutada ou parcial. Método:
> - **Medições próprias** (`[medido]`), todas em 2026-12-23 por volta de 16:32 UTC:
>   - estrelas, data de criação e licença pela API pública do GitHub
>     (`Invoke-RestMethod https://api.github.com/repos/<dono>/<repo>`, sem token; o limite de 60 pedidos por hora
>     acabou antes de medir `openclaw`, `continue`, `kilocode`, `cmux` e o repositório do ACP);
>   - ritmo de lançamento dos agentes de terminal pelo registro do npm (`curl https://registry.npmjs.org/<pacote>`,
>     contando versões `X.Y.Z` sem sufixo pelo campo `time`; script em node no scratchpad da sessão, reproduzível
>     com o comando do §1.5);
>   - versões estáveis do VS Code por `curl https://update.code.visualstudio.com/api/releases/stable`.
> - **Fontes citadas** (`[citado]`): páginas oficiais e posts de fornecedores abertos com WebFetch ou curl nesse
>   dia; pesquisas de desenvolvedores (Stack Overflow 2025 e 2026, JetBrains AI Pulse jan/2026 e Developer
>   Ecosystem 2026); cobertura de imprensa quando não havia fonte primária. Quando a citação veio só do trecho de um
>   buscador, e não da página lida, o texto diz "via busca".
>
> **Não verificado:** comportamento real de qualquer produto (só o que as páginas dizem); as páginas do blog da
> JetBrains sobre o Air (março, setembro e outubro de 2026) devolveram 403/202 e foram citadas via busca; o relatório
> completo do Developer Ecosystem 2025 (só a manchete de 85%); a fatia de IDEs no Stack Overflow 2026 (o post de
> resultados não traz). Estrelas do GitHub são um indicador fraco de adoção (ver §2.4). Nada aqui sobre preços.
>
> Não repete: a linha do tempo e a literatura acadêmica (`ide-para-ade.md`), a arquitetura do T3 Code
> (`t3code.md`) e do Orca (`orca.md`), nem a descrição produto a produto de `ades.md`.

## TL;DR

| Hipótese ("a IDE fica para trás porque…") | Veredito | Evidência mais forte |
|---|---|---|
| H1. É organizada em torno do arquivo; o agente trabalha em tarefas | **Confirmada**, e admitida pelos próprios fornecedores de IDE | Cursor 2.0: interface "centrada em agentes, não em arquivos"; Google: agentes "não deveriam ser chatbots num painel lateral" |
| H2. O chat é um painel preso a uma janela | **Confirmada para 2025, corrigida em 2026** | VS Code (ago/2026): o agente rodava no *extension host* de cada janela; fechar a janela parava o agente |
| H3. Uma sessão por vez | **Era verdade; refutada para as versões atuais** | Cursor 2.0 (out/2025), VS Code 1.109 (fev/2026), Zed (abr/2026) já rodam agentes em paralelo |
| H4. Presa a um fornecedor de modelo | **Parcial**: as IDEs abriram, mas nos termos delas | VS Code roda Claude e Codex sob assinatura do Copilot; JetBrains: "excelência do produto pesa mais que o aprisionamento ao ecossistema" |
| H5. Ciclo de lançamento lento, plugins pesados | **Parcial**: o VS Code passou a lançar toda semana *por causa* dos agentes | 41 versões estáveis do VS Code em 2026 contra 310 do Claude Code `[medido]` |
| H6. O gargalo passou a ser supervisão e revisão | **Confirmada**, e é onde a IDE pode recuperar terreno | Cursor 2.0 e compra do Graphite; 63% raramente deixam o agente em piloto automático (SO, abr/2026) |
| H7. Agentes de terminal evoluem e crescem mais rápido | **Confirmada** em ritmo e em adoção | Claude Code de 18% para 39% de uso no trabalho em seis meses; Copilot de 29% para 21% (JetBrains) |

**Conclusão em três frases.** A IDE não ficou para trás por falta de IA, e sim porque **a unidade de trabalho mudou de
arquivo para tarefa** e o dono da sessão do agente não era a IDE. As IDEs líderes reagiram em 2026 virando, por dentro,
um "anfitrião de agentes" com várias janelas clientes (VS Code), ou trazendo uma ADE para dentro (JetBrains Air), e as
ADEs ganharam painel de diff e revisão. `[inferido]` As duas se encontram no meio, e a pergunta "a IDE vira componente
da ADE ou a ADE vira modo da IDE?" importa menos do que **quem é dono da sessão do agente e por qual protocolo os
clientes falam com ela**: é nessa camada que a "abertura" (qualquer CLI, ACP, MCP, AGENTS.md) está sendo disputada, e
é nela que o NarraTer fez sua aposta (D01: o terminal como o protocolo mais baixo e mais aberto).

---

## 1. Por que a IDE fica para trás: as hipóteses testadas

### 1.1 H1 — A IDE é organizada em torno do arquivo; o agente, em torno da tarefa

**Confirmada.** O argumento mais forte é que os próprios fornecedores de IDE escreveram isso ao lançar produtos novos:

- `[citado]` Cursor 2.0 (29/10/2025): a nova interface foi "designed from the ground up to be centered around agents
  rather than files"; ainda dá para "open files in the new layout or switch back to the classic IDE".
  https://cursor.com/blog/2-0
- `[citado]` Google Antigravity (20/11/2025): "agents shouldn't just be chatbots in a sidebar; they should have their
  own dedicated space to work" e "The tools of yesterday focused on helping you write code faster; the tools of
  tomorrow need to help you orchestrate it". O produto tem duas superfícies: o **Editor** (a IDE) e o **Manager**
  ("spawn, orchestrate, and observe multiple agents working asynchronously across different workspaces").
  https://developers.googleblog.com/en/build-with-google-antigravity-our-new-agentic-development-platform/
- `[citado]` JetBrains Research (abr/2026), sobre o Air: "While traditional IDEs add tools to the code editor, Air is
  built from the ground up to orchestrate agents". Arquivo baixado com curl em 2026-12-23 de
  https://blog.jetbrains.com/research/2026/04/which-ai-coding-tools-do-developers-actually-use-at-work/
- `[citado]` Steve Yegge, no debate com Nathan Sobo (Zed, 12/08/2025): "the IDE monolith architecture is kind of
  flawed"; "I'm no longer building cars, I'm now running a factory full of workers building cars".
  https://zed.dev/blog/death-of-the-ide

Ressalva: são declarações de quem vende o produto novo, logo evidência de **como a indústria enxerga** a mudança, não
medição de que a forma "arquivo" atrapalha. `[inferido]` A medição possível é a do capítulo 6 do TCC (mesma tarefa
numa IDE com assistente e numa ADE).

### 1.2 H2 — O chat é um painel preso a uma janela e a um workspace

**Confirmada para a arquitetura de 2025; corrigida pelo VS Code em 2026.** A evidência é técnica e vem da própria
Microsoft:

- `[citado]` "Introducing the Agent Host" (VS Code, 26/08/2026, Lourens, Peet e Murtaugh): antes, o *harness* do
  agente rodava dentro do *extension host* de cada janela, então **fechar a janela parava o agente**. A correção foi
  mover sessão e adaptadores para um processo dedicado; a sessão "no longer depends on the specific folder or editor
  window where it started", "all editor windows and the Agents window connect to the single host process" e
  **"our UI is a client"**. https://code.visualstudio.com/blogs/2026/08/26/agent-host-architecture

Esse é, para o TCC, o argumento mais limpo de por que a IDE ficava para trás: o modelo de extensão da IDE amarra o
tempo de vida do agente ao tempo de vida de uma janela de edição. Agente de tarefa longa precisa de um dono que não
seja a janela. É exatamente o que as ADEs têm desde o começo (no NarraTer, o backend é dono dos PTYs; CLAUDE.md,
"Quem é dono de quê").

### 1.3 H3 — Uma sessão por vez

**Era verdade; está refutada para as versões atuais das IDEs principais.** As IDEs copiaram o paralelismo das ADEs
em menos de um ano:

| Data | O que | Fonte |
|---|---|---|
| 29/10/2025 | Cursor 2.0: vários agentes em paralelo, cada um em `git worktree` ou máquina remota | `[citado]` cursor.com/blog/2-0 |
| 20/11/2025 | Antigravity: Agent Manager com agentes assíncronos em vários workspaces | `[citado]` developers.googleblog.com |
| 05/02/2026 | VS Code 1.109: agentes locais, em background (worktree) e na nuvem; Claude e Codex ao lado do Copilot; subagentes em paralelo | `[citado]` code.visualstudio.com/blogs/2026/02/05/multi-agent-development |
| 22/04/2026 | Zed: "orchestrate multiple agents, each running in parallel in the same window", com barra de threads | `[citado]` zed.dev/blog/parallel-agents |
| out/2026 | JetBrains leva o Air para dentro das IDEs (EAP): "we expect Air to become the primary experience for agentic workflows in JetBrains IDEs" | `[citado, via busca]` blog.jetbrains.com/ai/2026/10/air-in-ides-eap/ |

`[inferido]` Portanto "a IDE só faz uma sessão" não serve como argumento no TCC em dezembro de 2026. O argumento que
sobra é outro: **o paralelismo chegou à IDE depois e copiado da ADE** (worktree por agente, lista de sessões,
caixa de entrada de estados), o que mostra de onde veio a inovação.

### 1.4 H4 — Acoplamento a um fornecedor de modelo

**Parcial.** As IDEs abriram para outros agentes, mas cada uma abre nos seus termos:

- `[citado]` VS Code: Claude e Codex rodam "under the same Copilot subscription"; os harnesses do Claude e do Codex
  ficam desligados quando há configuração corporativa do Copilot; as sessões do Codex vindas da extensão da OpenAI
  são "editor-only" (fev a ago/2026, documentação do VS Code, via busca:
  https://code.visualstudio.com/docs/copilot/agents/third-party-agents).
- `[citado]` GitHub Agent HQ (Universe, out/2025): prometeu Claude Code, Jules, Codex, Cognition e xAI; em fev/2026
  entraram só Claude e Codex, em prévia, para Copilot Pro+ e Enterprise, gastando *premium requests*.
  https://github.blog/news-insights/company-news/pick-your-agent-use-claude-and-codex-on-agent-hq/
- `[citado]` Cursor 2.0 lançou junto o **Composer**, modelo próprio: a IDE comercial também puxa para o modelo da casa.
- `[citado]` Antigravity: Gemini 3 Pro com limites "generosos", Claude Sonnet 4.5 e GPT-OSS como opção.
- Contraponto, a favor da abertura: `[citado]` JetBrains integra Claude Agent, Codex, Copilot e OpenCode no chat das
  IDEs, e "dozens of other agents, including Cursor, can be added via the Agent Client Protocol (ACP)" (post de
  18/08/2026, baixado com curl). E escreve, no post de abril: "The shift toward best-of-breed agents demonstrates
  that product excellence now outweighs ecosystem lock-in".

`[inferido]` O acoplamento deixou de ser técnico (dá para plugar outro agente) e passou a ser **comercial** (o
agente de terceiros entra pela assinatura e pela política da plataforma). As ferramentas abertas (§2) se definem
justamente por não intermediar a assinatura: "T3 Code does not resell tokens" `[citado]` README do T3 Code.

### 1.5 H5 — Ciclo de lançamento lento e base de plugins pesada

**Parcial, e o dado é interessante porque a IDE reagiu.**

`[medido]` Versões estáveis (`X.Y.Z` sem sufixo) publicadas, 2026-12-23:

| Ferramenta | Versões estáveis em 2026 | Últimos 90 dias | Total desde a 1ª estável |
|---|---|---|---|
| Claude Code (`@anthropic-ai/claude-code`, 2.1.357) | **310** | 68 | 595 desde 24/02/2025 |
| OpenCode (`opencode-ai`, 1.19.6) | 243 | 10 | 951 desde 31/05/2025 |
| Codex CLI (`@openai/codex`, 0.180.0) | 131 | 37 | 227 desde 16/04/2025 |
| Gemini CLI (`@google/gemini-cli`, 0.74.1) | 94 | 17 | 214 desde 25/06/2025 |
| VS Code (1.151.1) | **41** versões menores (1.111 a 1.151) | — | — |

Método: `node releases.js <arquivos npm>` filtra `time[v]` entre `2026-01-01` e `2027-01-01` com
`/^\d+\.\d+\.\d+$/`; VS Code pela lista de `update.code.visualstudio.com/api/releases/stable`.

- `[citado]` O VS Code trocou o ciclo **mensal por semanal** a partir da 1.111 (março de 2026), e a cobertura liga a
  mudança ao ritmo das ferramentas de IA; autores de extensão reclamaram que a janela de teste caiu de ~4 semanas
  para 7 dias (Thurrott, DevClass, Visual Studio Magazine, via busca:
  https://www.devclass.com/development/2026/03/12/microsoft-ships-vs-code-weekly-adds-autopilot-mode-so-ai-can-wreak-havoc-without-bothering-you/5208978).
- `[observado]` O repositório da extensão `microsoft/vscode-copilot-chat` está **arquivado** (API do GitHub,
  `archived: true`), com o aviso de que o código foi para o repositório principal do VS Code. A IA deixou de ser
  extensão e virou núcleo.

`[inferido]` A hipótese "a IDE é lenta" está meio errada: o VS Code hoje lança toda semana. Mas a reação confirma a
pressão: a IDE precisou mudar o processo de engenharia inteiro e tirar a IA do modelo de extensão para acompanhar
CLIs que lançam várias vezes por semana. O agente de terminal ainda lança ~7× mais versões (310 contra 41), e é uma
peça só; a IDE carrega editor, depurador, LSP e um ecossistema de extensões que precisa continuar funcionando.

### 1.6 H6 — O gargalo passou a ser supervisão e revisão, não digitação

**Confirmada**, por fornecedores e por pesquisas:

- `[citado]` Cursor 2.0: "we've seen two new bottlenecks emerge: reviewing code and testing the changes".
- `[citado]` Cursor comprou o Graphite (revisão de código, *stacked diffs*) em 19/12/2025; o anúncio diz que revisar,
  fazer merge com segurança e colaborar viraram o gargalo à medida que escrever código ficou mais rápido
  (cursor.com/blog/graphite; Fortune e TechCrunch, via busca).
- `[citado]` Antigravity: "Verify with Artifacts, not logs" (planos, capturas, gravações do navegador).
- `[citado]` Stack Overflow, pulso de abril/2026 (1.100 respostas, publicado em 27/05/2026): **63%** raramente ou
  nunca deixam agentes em piloto automático; **60%** bloqueiam mudanças de sistema sem aprovação; a revisão humana
  "remains the gold standard". https://stackoverflow.blog/2026/05/27/agents-on-a-leash-agentic-ai-remains-mostly-monitored-at-work/
- `[citado]` Stack Overflow 2025: só 3,1% confiam muito na precisão da saída da IA, 19,6% desconfiam muito; 87% se
  preocupam com a precisão do que os agentes produzem. https://survey.stackoverflow.co/2025/ai
- `[citado]` METR: em 2025, 16 desenvolvedores experientes de open source levaram **19% mais tempo** com IA,
  achando que tinham ganhado 20%; na atualização de 24/02/2026 a estimativa ficou em −4% (IC −15% a +9%), com o
  próprio METR dizendo que viés de seleção torna o dado difícil de ler. https://metr.org/blog/2026-02-24-uplift-update/

`[inferido]` Este é o ponto em que a IDE **não** fica para trás: revisar diff, navegar símbolo e depurar são as
coisas que a IDE faz há 25 anos. O que mudou é que a revisão passou a ser *de muitas mudanças paralelas vindas de
agentes*, e as ADEs responderam com painéis de diff próprios (Conductor: "Changes / Checks / Review" e "Ready to
merge"; Orca: diff e commit embutidos; `ades.md` §1). Ver §3.

### 1.7 H7 — Agentes de terminal evoluem e crescem mais rápido que extensões de IDE

**Confirmada.** Ritmo (§1.5) e adoção:

- `[citado]` JetBrains AI Pulse, jan/2026 (>10.000 desenvolvedores profissionais, oito idiomas, ponderado): Copilot
  29% de uso no trabalho, "growth… has stalled"; Cursor e Claude Code empatados em 18%; Claude Code com CSAT 91% e NPS
  54; Codex 3%; Antigravity 6% dois meses após o lançamento.
- `[citado]` JetBrains Developer Ecosystem 2026 (mai–jul/2026), post de 18/08/2026: **90%** dos desenvolvedores
  profissionais usam agentes de código no trabalho ao menos semanalmente, **68%** diariamente; **Claude Code 39%**
  (EUA: 47%) e é a ferramenta principal de 31%; **Codex de 3% para 16%**; **Copilot de 29% para 21%**; **Cursor de
  18% para 12%**; OpenCode 7% de uso e 42% de conhecimento "without a big company name behind it"; Antigravity
  estável em 6%; JetBrains AI/Junie ~9%. https://blog.jetbrains.com/research/2026/08/18/ai-coding-agent-adoption-2026
- `[citado]` Stack Overflow 2026 (>30.000 respostas, publicado em 06/10/2026): entre quem usa assistentes ou agentes,
  **Claude Code 66%** e Copilot 59% são "the agents of choice"; 66% dos usuários de IA trabalham em agentes de código.
  https://stackoverflow.blog/2026/10/06/the-results-of-the-2026-developer-survey-are-here/
- `[citado]` Stack Overflow: uso de agentes no trabalho foi de **31%** (2025) para **59%** (pulso de abr/2026); uso
  diário de 14% para 37%.
- `[citado]` Anthropic, via Simon Willison (12/02/2026): Claude Code passou de US$ 2,5 bi de receita anualizada,
  tendo chegado a US$ 1 bi uns seis meses após o lançamento geral. https://simonwillison.net/2026/Feb/12/anthropic/
  (números posteriores, como US$ 8 bi, só aparecem em fontes secundárias sem confirmação; não usar.)

Ressalva de método: as pesquisas medem "ferramenta", e Claude Code e Codex também rodam *dentro* de IDEs (extensões,
ACP, Agents window). `[inferido]` O que os números mostram com segurança é que **o agente escolhido passou a ser
independente da IDE escolhida**: o desenvolvedor escolhe o agente pelo resultado e o pluga onde quiser. Isso é o
que a JetBrains chama de "best-of-breed agents".

### 1.8 Os contra-argumentos: onde a IDE ainda ganha

1. **Base instalada.** `[citado]` Stack Overflow 2025: VS Code 75,9%, Visual Studio 29%, IntelliJ 27,1%; Cursor
   17,9%, Zed 7,3%, Windsurf 4,9%. "Subscription-based, AI-enabled IDEs weren't able to topple the dominance of
   Visual Studio and Visual Studio Code." https://survey.stackoverflow.co/2025/technology
2. **A IDE absorve rápido.** VS Code com Agents window, Agent Host, worktrees, Claude e Codex e lançamento semanal;
   Zed com threads paralelas; JetBrains com o Air dentro da IDE (§1.3). Em um ano a IDE copiou quase tudo que
   definia uma ADE em 2025.
3. **Inteligência de código.** `[citado, via busca]` O Air anuncia "Java and Kotlin IDE intelligence" e que a tarefa
   pode citar linha, commit ou símbolo (`ades.md`, JetBrains Air). A JetBrains vende a ADE dela justamente como
   "agentes com o entendimento estrutural da IDE". `[inferido]` Indexação semântica, refatoração segura e navegação
   por símbolo são ativos da IDE que uma ADE de terminal não tem de graça.
4. **Depuração.** Não achei medição de agentes usando depurador melhor ou pior dentro de IDE contra fora dela.
   `[inferido]` Fica como argumento plausível, sem evidência neste estudo.
5. **ADEs também morrem.** `[citado]` Vibe Kanban diz no README que está sendo encerrado e virou mantido pela
   comunidade (`ades.md`); Conductor foi comprado pela Meta em 04/11/2026 e o Conductor Cloud saiu do ar em 20/11
   (TechCrunch e SiliconANGLE, via busca); `[medido]` `RooCodeInc/Roo-Code` está arquivado (API do GitHub). O
   mercado de ADEs é volátil; as IDEs têm décadas.
6. **Cautela com agente sozinho.** `[citado]` Stack Overflow, abr/2026: 69% usam **um agente só**, 17% vários
   especializados, 16% vários coordenados. O "muitos agentes em paralelo" que justifica a ADE é prática de minoria
   (alinhado com a D22 do NarraTer). `[inferido]` Para quem usa um agente por vez, um painel na IDE pode bastar.

**Síntese do §1.** A IDE ficou para trás em 2025 por três razões que se sustentam com evidência: unidade de trabalho
errada (arquivo, não tarefa), dono errado da sessão (a janela) e extensão como lugar da IA. Em 2026 as IDEs líderes
corrigiram as três, **imitando a ADE**. O que ainda falta medir é se a IDE reformada entrega o mesmo que a ADE numa
tarefa real (capítulo 6 do TCC).

---

## 2. A onda das ferramentas abertas e feitas para agentes

### 2.1 O que está acontecendo

Entre fevereiro de 2025 e dezembro de 2026 surgiram três camadas, cada uma mais aberta que a anterior:

| Camada | Exemplos | O que tem de "aberto" |
|---|---|---|
| Agentes de terminal | Claude Code (fev/2025), Codex CLI (abr/2025), Gemini CLI (jun/2025), OpenCode, Qwen Code, goose | Rodam em qualquer terminal; vários são open source (Codex, Gemini CLI, OpenCode, goose); leem AGENTS.md e skills |
| ADEs que aceitam qualquer agente | Maestri, Orca, T3 Code, Vibe Kanban, Claude Squad, Paradev (ex-Superset), NarraTer | Não vendem modelo nem token; o agente é do usuário |
| ADEs e IDEs de fornecedor que viraram anfitriãs | Codex app (fev/2026), Cursor 2.0, Antigravity, VS Code Agents window, JetBrains Air, Warp | Aceitam outros agentes, mas dentro da conta ou da plataforma do fornecedor |

### 2.2 Adoção medida pelo GitHub

`[medido]` API do GitHub, 2026-12-23 ~16:32 UTC. "Por dia" é a média desde a criação do repositório (total ÷ dias),
não a taxa atual; o GitHub não dá a série histórica sem paginar os stargazers, o que o limite sem token não permitiu.

| Repositório | Estrelas | Criado em | Média/dia | Licença |
|---|---|---|---|---|
| `stablyai/orca` | **207.320** | 17/03/2026 | **736** | MIT |
| `anomalyco/opencode` (ex-`sst/opencode`) | 235.548 | 30/04/2025 | 391 | MIT |
| `pingdotgg/t3code` | **109.570** | 08/02/2026 | **345** | MIT |
| `anthropics/claude-code` (issues e plugins; o CLI não é open source) | 160.222 | 22/02/2025 | 240 | — |
| `openai/codex` | 139.786 | 13/04/2025 | 226 | Apache-2.0 |
| `google-gemini/gemini-cli` | 110.206 | 17/04/2025 | 179 | Apache-2.0 |
| `cline/cline` (extensão de IDE) | 72.314 | 06/07/2024 | 80 | Apache-2.0 |
| `BloopAI/vibe-kanban` | 29.076 | 14/06/2025 | 52 | Apache-2.0 |
| `microsoft/vscode` | 194.701 | 03/09/2015 | 47 | MIT |
| `zed-industries/zed` | 97.478 | 20/02/2021 | 46 | (várias) |
| `ParadevAI/Paradev` (ex-`superset-sh/superset`) | 17.662 | 21/10/2025 | 41 | MIT |
| `smtg-ai/claude-squad` | 9.012 | 09/03/2025 | 14 | AGPL-3.0 |
| `agentsmd/agents.md` | 26.187 | 19/08/2025 | — | MIT |
| `modelcontextprotocol/modelcontextprotocol` | 9.992 | 24/09/2024 | — | — |
| `agentclientprotocol/agent-client-protocol` | 4.942 | 23/06/2025 | — | Apache-2.0 |
| `warpdotdev/warp` (cliente aberto em abr/2026) | 66.413 | 2021 (era só issues) | — | AGPL-3.0 |
| `aaif-goose/goose` (ex-`block/goose`) | 58.116 | 23/08/2024 | — | Apache-2.0 |

`[inferido]` Leituras que a tabela sustenta, com cautela:
- Em dez meses, **Orca e T3 Code juntos passaram das 300 mil estrelas**, mais que o VS Code acumulou em onze anos. A
  média diária do Orca é ~15× a do VS Code.
- Os repositórios de "casca" para agentes (Orca, T3 Code) crescem mais rápido que os próprios agentes (Codex, Gemini
  CLI) por dia de vida.
- Os renomes (`sst`→`anomalyco`, `block`→`aaif-goose`, `superset`→`ParadevAI`) mostram projetos mudando de dono ou
  indo para fundações (goose foi para a AAIF, §2.3).

### 2.3 A tendência de abertura: quatro padrões

1. **Aceitar qualquer agente de CLI.** `[citado]` Orca: "Works with any CLI agent — if it runs in a terminal, it runs
   in Orca", com mais de 30 agentes listados e "+ any CLI agent" (README, 2026-12-23). T3 Code: "The open-source
   control plane for coding agents", Claude Code, Codex, OpenCode, Antigravity, Kiro e "any ACP agent"; "T3 Code does
   not resell tokens" (README). Maestri: o terminal como API universal (`maestri.md`, TL;DR).
2. **ACP (Agent Client Protocol).** `[citado]` Lançado pelo Zed em 27/08/2025 com o Gemini CLI como primeira
   integração, licença Apache (zed.dev/acp); JetBrains aderiu em outubro de 2025 (The Register, 07/10/2025) e pôs
   ACP em beta nas IDEs em dezembro; registro de agentes ACP no ar em 28/01/2026 (zed.dev/blog/acp-registry). É o
   "LSP dos agentes": um editor fala com qualquer agente que implemente o protocolo.
3. **MCP e AGENTS.md numa fundação neutra.** `[citado]` A Linux Foundation criou a **Agentic AI Foundation** em
   09/12/2025 com MCP (Anthropic), AGENTS.md (OpenAI) e goose (Block) como projetos fundadores; membros platina
   incluem AWS, Anthropic, Block, Bloomberg, Cloudflare, Google, Microsoft e OpenAI.
   https://www.linuxfoundation.org/press/linux-foundation-announces-the-formation-of-the-agentic-ai-foundation
4. **Abrir o cliente.** `[citado]` Warp abriu o código do cliente sob AGPL em abril de 2026, com a OpenAI como
   patrocinadora fundadora; a orquestração em nuvem (Oz) continua fechada (Help Net Security, 30/04/2026).
   `[citado]` A Microsoft abriu e depois incorporou o Copilot Chat no núcleo do VS Code (2025–2026).

`[inferido]` Por que abrir virou estratégia: (a) os agentes competem por resultado e o usuário troca de agente a cada
modelo novo (Codex de 3% para 16% em seis meses), então a ferramenta que prende num agente perde o usuário na
próxima troca; (b) a ferramenta aberta não precisa negociar acesso a modelo, porque o usuário traz a assinatura;
(c) o padrão comum (AGENTS.md, skills, MCP) barateia suportar mais um agente. O custo da abertura é que a ferramenta
fica sem dados estruturados do agente, a menos que ele implemente um protocolo (ACP, app-server, hooks).

### 2.4 Ressalvas sobre o "boom"

- `[inferido]` Estrela não é uso. Projetos de desenvolvedores famosos (o T3 Code é do Theo, da Ping) atraem estrelas
  de audiência; há mercado de estrelas compradas; e uma ADE tem audiência mais ampla que um CLI de agente. As
  pesquisas de uso (§1.7) **não listam** Orca nem T3 Code; nenhuma fonte independente de uso dessas ADEs foi achada.
- `[citado]` Consolidação já começou: Conductor na Meta (nov/2026), Vibe Kanban em encerramento, Windsurf partido
  entre Google (licença de US$ 2,4 bi e o CEO, jul/2025) e Cognition (o resto), depois que a compra pela OpenAI por
  ~US$ 3 bi caiu (TechCrunch, Bloomberg, via busca). A tecnologia licenciada do Windsurf está na base do Antigravity
  (Thoughtworks Radar, via busca).

### 2.5 Antigravity e o nome "zerogravity"

- `[citado]` O produto do Google se chama **Google Antigravity**, lançado em prévia pública em 20/11/2025 junto com o
  Gemini 3. Fontes de terceiros o descrevem como fork do VS Code construído sobre tecnologia licenciada do Windsurf;
  o post do Google não menciona o fork (Thoughtworks Radar; OpenSourceForU, via busca).
- `[citado]` "ZeroGravity": a busca achou só uma página promocional num subdomínio do Lovable
  (`claude-sparkle-craft.lovable.app`) que se posiciona *contra* o Antigravity e promete "swarm agents" e
  "royalties" por prompt; nenhum produto estabelecido, repositório ou cobertura de imprensa com esse nome. Há vários
  agentes de terminal chamados "Zero" (Gitlawb, aimlapi, Twigpine), sem relação. **Conclusão: o autor se lembrava do
  Antigravity.**
- `[inferido]` O Antigravity é o caso didático de **IDE se transformando em ADE**: a mesma aplicação tem um Editor
  (IDE clássica) e um Manager (ADE), com troca por atalho (`ades.md`). Mesmo assim, adoção estável em 6%
  (JetBrains, mai–jul/2026), com força na Índia (15%).

---

## 3. Para onde vai: a IDE vira componente da ADE, ou a ADE vira modo da IDE?

### 3.1 As duas direções estão acontecendo ao mesmo tempo

**ADE → IDE (a ADE ganha pedaços de IDE):**
- `[citado]` Conductor: coluna "Changes / Checks / Review" e botão Merge; Orca: "built-in diff review and commit";
  Codex app: a revisão das mudanças fica na thread (`ades.md`).
- `[citado, via busca]` JetBrains Air nasceu como ADE separada (prévia em mar/2026, sobre a base do Fleet, que tinha
  sido abandonado, segundo The Register) e ganhou "IDE intelligence" para Java e Kotlin.

**IDE → ADE (a IDE vira anfitriã de agentes):**
- `[citado]` VS Code: Agents window separada (`code --agents`), Agent Host como processo dono das sessões, e "our UI
  is a client".
- `[citado]` Antigravity e Cursor 2.0: a janela principal deixa de ser o editor e passa a ser a lista de agentes.
- `[citado, via busca]` JetBrains, out/2026: o Air entra nas IDEs e deve virar "the primary experience for agentic
  workflows in JetBrains IDEs".

### 3.2 A tese deste estudo: o centro é o dono da sessão

`[inferido]` As duas perguntas ("componente" ou "modo") supõem que o centro é uma **janela**. A evidência de 2026
aponta outro centro: um **processo que é dono da sessão do agente**, com várias janelas clientes.

- O VS Code fez isso explicitamente (Agent Host + Agent Host Protocol; editor, Agents window, navegador e celular
  como clientes). `[citado]`
- O T3 Code se descreve como "control plane" com clientes web, desktop e celular `[citado]` (README; detalhes em
  `t3code.md`).
- O Maestri tem núcleo em Swift dono dos PTYs e Remote no celular pelo protocolo Maestri Wire (`maestri.md`,
  `ades.md`).
- O NarraTer: o backend Rust é dono dos PTYs, do estado de turno e da fila; o canvas e a CLI são clientes (CLAUDE.md).

Nesse desenho, IDE e ADE viram **dois clientes de um mesmo anfitrião**: o editor serve para ler e mexer em código
(revisão, navegação, depuração), e a ADE serve para delegar, ver estado e aprovar. A disputa real passa a ser **quem
hospeda a sessão e por qual protocolo** (Agent Host Protocol da Microsoft, ACP do Zed e da JetBrains, app-server do
Codex, ou o próprio terminal). Previsão que derrubaria a tese: se, em 2027, os produtos voltarem a amarrar o agente a
uma janela de editor (por exemplo, se o Agents window do VS Code for removido e as sessões voltarem ao extension host).

### 3.3 O que é mais provável, separando medido de suposto

- `[medido]`/`[citado]` A IA na IDE saiu da extensão e foi para o núcleo, e depois para um processo separado
  (VS Code, 2025→2026).
- `[citado]` 69% usam um agente só e 63% não deixam o agente em piloto automático (SO, abr/2026).
- `[inferido]` Para quem usa um agente só, a **ADE vira um modo da IDE** (Agents window, Air dentro da IDE) e é
  suficiente; para quem delega trabalho paralelo, longo ou sem repositório (D26), a **IDE vira o visualizador de
  diff** chamado pela ADE. Os dois grupos coexistem; o segundo é minoria hoje e cresce (uso diário de agentes de 14%
  para 37% em um ano, SO).
- `[inferido]` A IDE tem a vantagem da revisão (H6), e é aí que ela deve se firmar: o componente "revisar o que o
  agente fez" é o pedaço de IDE que toda ADE está reimplementando.

---

## 4. Onde o NarraTer se encaixa

| Eixo | IDEs de fornecedor (VS Code, Cursor, Antigravity) | ADEs por protocolo (T3 Code via ACP; Air via ACP) | ADEs por terminal (Maestri, Orca, NarraTer) |
|---|---|---|---|
| Como fala com o agente | SDK do fornecedor dentro do anfitrião (Claude Agent SDK, Copilot SDK) | Protocolo que o agente precisa implementar | O PTY: o que o agente escreve na tela |
| O agente precisa cooperar? | Sim (adaptador por harness) | Sim (implementar ACP ou ter adaptador) | **Não** (D01) |
| Quais agentes | Os que a plataforma aceita e a assinatura cobre | Os que falam ACP + adaptadores | Qualquer CLI |
| O que ganha | Eventos estruturados: diff, chamadas de ferramenta, permissões | Idem, padronizado | Universalidade; sobrevive à troca de agente |
| O que perde | Abertura (comercial) | Agente sem ACP fica fora | Estado inferido da tela (precisa de medição, D12) |

`[inferido]` O NarraTer está no polo **mais aberto** da tendência: escolheu o terminal como protocolo, o único que
todo agente já fala, e instruções por arquivo (skills, AGENTS.md), que a AAIF tornou padrão neutro. A evidência do §2
favorece essa aposta: o agente preferido muda rápido (Claude Code 18%→39%, Codex 3%→16%, Copilot 29%→21% em seis
meses), e quem está preso a um protocolo de fornecedor precisa de um adaptador novo a cada troca. O Orca, a ADE de
crescimento mais rápido da tabela, faz a mesma aposta ("if it runs in a terminal, it runs in Orca").

O custo também está nos dados: o terminal não dá diff estruturado, chamada de ferramenta nem pedido de permissão
tipado; por isso o NarraTer mede o leitor de estado contra um oráculo (D12, `leitor-de-estado.md`). `[inferido]` O
caminho coerente com a D05 é aceitar protocolo como **opcional que melhora** (ler ACP ou o app-server quando o agente
tiver, cair na tela quando não), sem nunca exigir. O T3 Code já trata ACP como um provedor entre outros
(`t3code.md`).

Onde o NarraTer diverge do resto da onda:
- **Canvas e arestas como permissão.** Quase ninguém mais usa canvas (`ades.md`, conclusão 1); as IDEs que viraram
  ADE escolheram lista de sessões.
- **Padrão de um agente só (D22)**, que coincide com o dado do Stack Overflow (69% um agente).
- **Uso fora de código (D26)**, que as IDEs, por definição, não cobrem e as ADEs de código também não.
- Falta o que H6 mostra ser o gargalo: **revisão de diff de primeira classe**. É o pedaço de IDE que o NarraTer não
  tem e que Conductor, Orca e Codex app têm (`ades.md` §5.2).

---

## 5. Para o TCC

### 5.1 Argumentos prontos e onde entram em `docs/tcc/sumario.md`

| # | Argumento | Rótulos | Entra em |
|---|---|---|---|
| A1 | A IDE ficou para trás não por falta de IA, mas porque a unidade de trabalho passou de arquivo para tarefa; os próprios fornecedores de IDE dizem isso ao lançar seus modos de agente (Cursor, Google, JetBrains) | `[citado]` | 1 (contexto) e 2.4 (definição de ADE) |
| A2 | O limite era arquitetural: o agente vivia no extension host de uma janela; a correção do VS Code (Agent Host, "our UI is a client") é a IDE adotando a arquitetura da ADE | `[citado]` | 2.2 (IA dentro da IDE) |
| A3 | Hipóteses "uma sessão por vez" e "ciclo lento" estavam certas em 2025 e foram corrigidas em 2026, imitando a ADE; o VS Code passou a lançar toda semana e tirou a IA da extensão | `[citado]`, `[medido]` | 2.2 e 4.5 (discussão) |
| A4 | O gargalo virou revisão e supervisão (Cursor, compra do Graphite, SO: 63% não deixam em piloto automático; METR) | `[citado]` | 2.5 (supervisão) e 6 (o que medir na avaliação) |
| A5 | O agente escolhido ficou independente da IDE escolhida ("best-of-breed"): Claude Code 18%→39%, Codex 3%→16%, Copilot 29%→21%, Cursor 18%→12% em seis meses (JetBrains) | `[citado]` | 1 (justificativa) e 2.3 (agentes de software) |
| A6 | A abertura virou estratégia: qualquer CLI (Orca, T3 Code, Maestri), ACP (Zed+JetBrains), MCP e AGENTS.md numa fundação neutra (AAIF), cliente do Warp aberto | `[citado]`, `[medido]` (estrelas) | 2.4 e 3.1 (critério de seleção: open source) |
| A7 | Orca e T3 Code somam >300 mil estrelas em dez meses, mais que o VS Code em onze anos, mas não aparecem em nenhuma pesquisa de uso: sinal de interesse, não de adoção | `[medido]`, `[inferido]` | 3.1 (justifica escolher esses dois) e 7 (limitações) |
| A8 | Tese: IDE e ADE convergem para clientes de um anfitrião dono da sessão; a disputa é pelo protocolo (Agent Host Protocol, ACP, app-server, terminal) | `[inferido]` sobre `[citado]` | 4.5 e 7 |
| A9 | O NarraTer ocupa o polo mais aberto (terminal, D01), pagando com estado inferido da tela, que mede (D12); a lacuna é a revisão de diff | `[inferido]`, `[medido]` (D12) | 5.2 e 5.7 |
| A10 | Contra-argumentos que o texto deve encarar: base instalada do VS Code (75,9%), IDE absorvendo a ADE em um ano, 69% usam um agente só, ADEs morrendo ou sendo compradas | `[citado]` | 4.5 e 6 (discussão) |

Sugestão de frase de abertura para o capítulo 1 (com as fontes acima): "Em outubro de 2025 o Cursor anunciou uma
interface 'centrada em agentes, e não em arquivos'; em agosto de 2026 a equipe do VS Code escreveu que sua própria
interface havia se tornado 'um cliente' do processo que hospeda o agente. Entre essas duas frases está a passagem
que este trabalho estuda."

### 5.2 Figuras e tabelas sugeridas

1. **Tabela das hipóteses H1–H7** com veredito e evidência (o TL;DR deste arquivo), para a seção 2.2 ou 4.5.
2. **Linha do tempo da convergência** (2025–2026), duas faixas: "IDE vira ADE" (Cursor 2.0, Antigravity, VS Code
   1.109, Zed paralelo, Agent Host, Air na IDE) e "ADE ganha IDE" (Conductor review, Orca diff, Air com IDE
   intelligence). Pode ser fundida à linha do tempo de `ide-para-ade.md`.
3. **Gráfico de barras: adoção no trabalho, jan/2026 × mai–jul/2026** (JetBrains): Claude Code, Copilot, Cursor,
   Codex, Antigravity, OpenCode. Dados no §1.7.
4. **Gráfico: uso de agentes 2025 × 2026** (SO: 31%→59% qualquer frequência; 14%→37% diário; JetBrains 2026: 90%
   semanal, 68% diário). Deixar claro que são populações e perguntas diferentes.
5. **Tabela de estrelas e média por dia** (§2.2), com a nota de que estrela não é uso. Se possível, refazer com a
   série histórica (paginar stargazers com token) para mostrar a curva e não só a média.
6. **Tabela de ritmo de lançamento** (§1.5): agentes de terminal × VS Code em 2026.
7. **Diagrama "anfitrião e clientes"**: um processo dono da sessão do agente e, em volta, editor, janela de agentes,
   celular, CLI; uma versão para VS Code, uma para T3 Code e uma para NarraTer (backend Rust + canvas + CLI).
8. **Quadro "como a ferramenta fala com o agente"** (§4): SDK do fornecedor × protocolo (ACP) × terminal, com o
   que cada um ganha e perde.
9. **Gráfico: um agente × vários** (SO, abr/2026: 69% / 17% / 16%) ao lado do resultado da D22, para a seção 2.5.

### 5.3 O que falta para fechar a evidência

- Série histórica de estrelas (precisa de token do GitHub) e downloads do npm por semana (`api.npmjs.org/downloads`)
  dos agentes de terminal e do T3 Code (`npx t3`).
- Ler o relatório completo do Developer Ecosystem 2025 e as páginas do Air que deram 403.
- Achar medição sobre depuração por agentes dentro e fora da IDE (contra-argumento 4 está sem evidência).
- A avaliação prática do capítulo 6 é o que transforma A1–A4 de `[citado]` em `[medido]`.
