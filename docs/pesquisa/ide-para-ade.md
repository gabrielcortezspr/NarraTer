# Da IDE à ADE: linha do tempo, literatura, outras ADEs open source e o método do TCC

> Estudo feito em 2026-12-23 para o TCC (D50), sem rodar nenhum dos produtos citados. Método:
> - **Linha do tempo e literatura**: buscas na web e leitura das páginas primárias (anúncios dos fabricantes,
>   resumos no arXiv, páginas dos relatórios). Os DOIs foram conferidos na API do Crossref
>   (`api.crossref.org/works/<doi>`) no mesmo dia. Tudo o que descreve outro produto ou estudo é `[citado]`, com a URL.
> - **Outras ADEs**: estrelas, licença e último commit tirados da API do GitHub, da página do repositório e do feed
>   `commits.atom` em 2026-12-23. Três repositórios foram clonados (`git clone --depth 1`) e **lidos, não
>   executados**: Vibe Kanban (`09576b3`, 2026-12-05), Claude Squad (`070eb93`, 2026-11-13) e Emdash (`7163ea4`,
>   2026-12-23). O que vem do código é `[observado]` com o caminho; o que vem só do README é `[citado]`.
> - T3 Code e Orca estão fora deste arquivo: ficam em `t3code.md` e `orca.md`.
>
> **Não verificado**: o comportamento real de qualquer ferramenta (nada foi rodado); o texto completo dos relatórios
> DORA 2025 e Stack Overflow 2026 (só as páginas de resumo); a data exata do primeiro lançamento do Aider e do
> OpenCode (só fontes secundárias); quem usou "Agent Development Environment" primeiro (a Letta, segundo fonte
> secundária); a licença de subpastas dos repositórios (só a licença da raiz); a forma atual do Void depois que
> deixou de ser um fork do VS Code. Muitos dos estudos de 2025–2026 sobre supervisão de agentes ainda são
> **preprints** sem revisão por pares, e isso está marcado em cada um.

## TL;DR

| Etapa | Quando | Quem executa | Quem decide | Marco com fonte |
|---|---|---|---|---|
| IDE clássica | 1964–2020 | a pessoa | a pessoa | Dartmouth BASIC, Maestro I, Turbo Pascal |
| Autocompletar com IA | 2021– | a pessoa, com sugestões de linha | a pessoa, sugestão a sugestão | GitHub Copilot, 29/06/2021 |
| Chat no editor | 2023– | a pessoa, com trechos do chat | a pessoa | Copilot X / Copilot Chat, março de 2023 |
| Agente dentro da IDE | nov/2024–2025 | o agente, no editor | a pessoa aprova passos | Windsurf Cascade (13/11/2024), Copilot agent mode (06/02/2025), Cursor Agent padrão (0.46, fev/2025) |
| Agente de terminal | 2023 (Aider) e 2025 | o agente, no shell | a pessoa aprova ou delega | Claude Code (24/02/2025), Codex CLI (16/04/2025), Gemini CLI (25/06/2025) |
| ADE | jun/2025– | vários agentes em paralelo | a pessoa planeja, supervisiona e revisa | Warp 2.0, "the first Agentic Development Environment" (24/06/2025) |

**Conclusões.**
1. O termo "Agentic Development Environment" tem origem verificável: o anúncio do Warp 2.0 em 24/06/2025, assinado
   por Zach Lloyd `[citado]`. Na academia, o par mais próximo é o *Agent Command Environment* (ACE) de Hassan et al.
   (2025): "a command center where humans orchestrate and mentor agent teams" `[citado]`. As duas definições servem
   ao TCC: o lugar de onde a pessoa **comanda e supervisiona** agentes, separado do lugar onde eles **executam**.
2. A literatura mostra que o gargalo mudou de lugar. Com o autocompletar, os ganhos medidos ficam entre 26% e 56%
   em tarefas controladas (Peng et al. 2023; Cui et al. 2026). Com agentes, o trabalho da pessoa vira
   **supervisão**: 33% do tempo observado vai em escrever prompts e conferir respostas (Chou et al. 2026), e 61%
   dos que revisam o código com cuidado aprovam ações do agente sem olhar (Wu et al. 2026). O METR (2025) mediu uma
   desaceleração de 19% em desenvolvedores experientes, enquanto eles achavam ter ganhado 20%. É esse deslocamento,
   de executar para supervisionar, que justifica um ambiente próprio.
3. As ADEs open source se dividem pela forma de falar com o agente:
   - **pela tela** (Claude Squad, Agent Deck, NarraTer);
   - **por hooks e protocolos do fornecedor** (Vibe Kanban, Emdash);
   - **por um protocolo aberto** (ACP: Emdash, OpenHands Agent Canvas, Zed).
   Essa escolha decide quase todo o resto da grade: dependência de fornecedor, como o estado aparece, o que dá para
   aprovar e o que dá para medir.

## 1. Linha do tempo da transição

### 1.1 A IDE clássica: a pessoa executa

- **Dartmouth BASIC (1964)** foi "the first language to have an IDE", que era um ambiente de comandos dentro do
  Dartmouth Time-Sharing System. O **Maestro I** (Softlab) é chamado no mesmo artigo de "the world's first
  integrated development environment", instalado para 22 mil programadores. Nos anos 1980 vieram o Turbo Pascal e
  o THINK C, com interface de tela cheia `[citado]` https://en.wikipedia.org/wiki/Integrated_development_environment
  (fonte terciária; para o texto do TCC, vale buscar a fonte primária do Maestro I).
- `[inferido]` O que a IDE **integra**: editor, compilação, depuração e, depois, controle de versão, tudo em torno
  de uma pessoa que escreve cada linha. A ferramenta acelera a execução e não toma decisões.

### 1.2 Autocompletar com IA (2021)

- **GitHub Copilot**, em prévia técnica no VS Code a partir de **29/06/2021**: um "AI pair programmer" movido pelo
  OpenAI Codex, que sugere linhas ou funções inteiras a partir do contexto `[citado]`
  https://github.blog/2021-06-29-introducing-github-copilot-ai-pair-programmer/. A disponibilidade geral veio em
  junho de 2022: o experimento de Peng et al. terminou em 20/06/2022, "right before GitHub Copilot became generally
  available" `[citado]` https://arxiv.org/abs/2302.06590.
- Papel da pessoa: aceita ou recusa **uma sugestão por vez**. Barke et al. (2023) descrevem dois modos de uso,
  *acceleration* (a pessoa sabe o que quer e a ferramenta só adianta) e *exploration* (a pessoa usa a ferramenta
  para ver opções) `[citado]` https://doi.org/10.1145/3586030.

### 1.3 Chat no editor (2023)

- **Copilot X**, anunciado em março de 2023, trouxe o **Copilot Chat**, "a ChatGPT-like experience in your editor"
  para o VS Code e o Visual Studio, com GPT-4. O autocompletar continuou no Codex por latência `[citado]`
  https://github.blog/2023-03-22-github-copilot-x-the-ai-powered-developer-experience/.
- Papel da pessoa: pergunta, recebe um trecho e **ela mesma** aplica. A unidade passa da linha para a conversa.

### 1.4 Agente dentro da IDE (fim de 2024 a 2025)

- **Windsurf Editor** (Codeium), disponível em **13/11/2024**: um fork do VS Code com o agente **Cascade**, anunciado
  como "Agentic Integrated Development Environment" `[citado]`
  https://www.maginative.com/article/codeium-launches-windsurf-editor-an-agentic-integrated-development-environment/
  e https://devin.ai/blog/windsurf-launch.
- **Model Context Protocol (MCP)**, aberto pela Anthropic em **25/11/2024**: um padrão para o assistente se ligar a
  fontes de dados e ferramentas, incluindo ambientes de desenvolvimento `[citado]`
  https://www.anthropic.com/news/model-context-protocol.
- **Copilot agent mode**, em prévia no VS Code Insiders a partir de **06/02/2025** ("GitHub Copilot: The agent
  awakens"). Segundo o blog do VS Code de 24/02/2025, ele "responds to compile and lint errors, monitors terminal and
  test output, and auto-corrects in a loop until the task is completed" `[citado]`
  https://code.visualstudio.com/blogs/2025/02/24/introducing-copilot-agent-mode.
- **Cursor 0.46** (fev/2025): "Agent is now the default mode", e Chat e Composer viram um seletor só `[citado]`
  https://cursor.com/changelog/0-46-x. Uma data de novembro de 2024 para o "Composer agent" não foi confirmada.
- Papel da pessoa: o agente edita vários arquivos e roda comandos **dentro do editor**, e a pessoa aprova passos.
  A IDE continua sendo o centro: o agente é um painel dela.

### 1.5 Agentes de terminal (2023 e 2025)

| Agente | Lançamento | Licença | Fonte |
|---|---|---|---|
| Aider (Paul Gauthier) | maio de 2023 (fonte secundária) | Apache-2.0 (não conferida) | `[citado]` https://www.noze.it/en/insights/aider-pair-programming/ |
| Claude Code | 24/02/2025, "limited research preview" | proprietária | `[citado]` https://www.anthropic.com/news/claude-3-7-sonnet |
| Codex CLI | 16/04/2025 | open source (licença não conferida) | `[citado]` https://techcrunch.com/2025/04/16/openai-debuts-codex-cli-an-open-source-coding-tool-for-terminals |
| OpenCode (SST, hoje Anomaly) | código aberto em abr/2025, lançamento em jun/2025 (fontes secundárias divergem) | MIT | `[citado]` https://aiwiki.ai/wiki/opencode; repositório `anomalyco/opencode` |
| Gemini CLI | 25/06/2025 | Apache-2.0 | `[citado]` https://techcrunch.com/2025/06/25/google-unveils-gemini-cli-an-open-source-ai-tool-for-terminals |

- O anúncio do Claude Code diz que ele "enables developers to delegate substantial engineering tasks to Claude
  directly from their terminal" `[citado]`. A palavra muda de *assistir* para **delegar**.
- `[citado]` O Anthropic Economic Index (28/04/2025, 500 mil interações) achou **79% de automação** nas conversas
  do Claude Code, contra 49% no Claude.ai, e 43,8% de conversas "diretivas", em que o agente completa a tarefa com
  pouca interação (27,5% no Claude.ai). O relatório avisa que as inferências são preliminares
  https://www.anthropic.com/research/impact-software-development.
- `[inferido]` O terminal tirou o agente de dentro do editor. Ele passa a ser um processo que qualquer programa pode
  lançar, ler e conduzir, e é isso que torna possível uma ADE que **não é** uma IDE. Esse é o fundamento da D01 do
  NarraTer.

### 1.6 Ambientes feitos para agentes: a ADE (junho de 2025 em diante)

**Origem do termo.** `[citado]` "Introducing Warp 2.0: Reimagining coding with the Agentic Development Environment",
de Zach Lloyd, publicado em **24/06/2025**: "Today, we're excited to launch Warp 2.0, the first Agentic Development
Environment". O texto não dá definição formal. Descreve um produto feito para o trabalho guiado por prompt, com
vários agentes e colaboração entre pessoa e agente, em oposição a agentes "added to code editors or terminals":
"What's needed is a product native to the agentic workflow"
https://www.warp.dev/blog/reimagining-coding-agentic-development-environment. Guias posteriores repetem a atribuição
ao Warp `[citado, secundária]` https://www.augmentcode.com/guides/what-is-an-agentic-development-environment.
Nenhum uso anterior de "agentic development environment" no sentido de programar com agentes foi encontrado.

**Homônimo a separar.** A Letta anunciou em janeiro de 2025 um *Agent* Development Environment, que serve para
**construir e depurar agentes**, não para programar com eles `[citado, fonte secundária; o anúncio primário não foi
conferido]` https://note.com/53___/n/n670288398d72.

**Na academia.** Hassan et al., "Agentic Software Engineering: Foundational Pillars and a Research Roadmap"
(arXiv:2509.06216, set/2025, v4 em nov/2026), propõem dois ambientes:
- o **ACE** (*Agent Command Environment*), "a command center where humans orchestrate and mentor agent teams";
- o **AEE** (*Agent Execution Environment*), "a digital workspace where agents perform tasks".

`[citado]` https://arxiv.org/abs/2509.06216. `[inferido]` É a melhor âncora teórica para a definição de trabalho
do TCC: a ADE é o ACE, o lugar da pessoa, e o worktree, contêiner ou terminal do agente é o AEE.

**O que veio depois**, como contexto:
- **ACP** (*Agent Client Protocol*), lançado pelo Zed em 27/08/2025 com o Gemini CLI como primeira integração, para
  qualquer agente rodar em qualquer editor. Depois vieram a JetBrains (coautora) e um registro de agentes
  (28/01/2026) `[citado]` https://zed.dev/blog/bring-your-own-agent-to-zed e https://zed.dev/blog/acp-registry.
- **Produtos fechados**, como Conductor, Codex app, Antigravity e JetBrains Air (ver `ades.md` §1).
- **ADEs open source** (§3 deste arquivo, mais T3 Code e Orca). Algumas já fecharam: o **Vibe Kanban anunciou o
  encerramento em 10/04/2026** por falta de modelo de negócio e ficou com a comunidade `[citado]`
  https://www.vibekanban.com/blog/shutdown, e o **Crystal** foi descontinuado em fev/2026, substituído pelo
  Nimbalyst `[citado, README]`.

**Definição de trabalho proposta para o TCC** `[inferido]`: *uma ADE é um ambiente cujo objeto principal é a
sessão de agente, e não o arquivo. Nele a pessoa delega, acompanha o estado, aprova e revisa o trabalho de um ou
mais agentes que executam em ambientes isolados.* A IDE pode continuar existindo ao lado, embutida ou substituída;
essa relação é o critério 2 da grade (§4).

## 2. Base acadêmica e empírica

Todas as referências abaixo foram abertas em 2026-12-23. **[P]** indica revisão por pares, **[pre]** indica
preprint e **[rel]** indica relatório de indústria.

### 2.1 IA dentro da IDE: produtividade e interação

| Referência | Tipo | O que mediu | Achado | Link |
|---|---|---|---|---|
| Peng, Kalliamvakou, Cihon, Demirer (2023), *The Impact of AI on Developer Productivity: Evidence from GitHub Copilot* | [pre] arXiv:2302.06590 | Experimento controlado: escrever um servidor HTTP em JavaScript | Com Copilot, **55,8% mais rápido** | https://arxiv.org/abs/2302.06590 |
| Ziegler et al. (2024), *Measuring GitHub Copilot's Impact on Productivity* | [P] CACM 67(3) | Estudo de caso: impacto na produtividade relatado pelos usuários do Copilot | Versão anterior no MAPS '22 ("Productivity Assessment of Neural Code Completion"); os números não foram conferidos aqui | https://doi.org/10.1145/3633453 |
| Cui, Demirer, Jaffe, Musolff, Peng, Salz (2026), *The Effects of Generative AI on High-Skilled Work* | [P] Management Science | 3 RCTs de campo (Microsoft, Accenture, Fortune 100), 4.867 desenvolvedores | **+26,08% de tarefas concluídas** (EP 10,3%); juniores ganham 27–39%, seniores 8–13% | https://doi.org/10.1287/mnsc.2025.00535 |
| Barke, James, Polikarpova (2023), *Grounded Copilot* | [P] PACMPL OOPSLA1 | Teoria fundamentada sobre o uso do Copilot | Uso bimodal: aceleração e exploração | https://doi.org/10.1145/3586030 |
| Mozannar, Bansal, Fourney, Horvitz (2024), *Reading Between the Lines* | [P] CHI 2024 | 21 programadores rotulam as próprias sessões | Taxonomia CUPS de 12 estados; tempo gasto em verificar sugestões | https://doi.org/10.1145/3613904.3641936 |

### 2.2 Agentes de software: o laço, a interface e os benchmarks

| Referência | Tipo | Achado | Link |
|---|---|---|---|
| Jimenez, Yang, Wettig, Yao, Pei, Press, Narasimhan, *SWE-bench: Can Language Models Resolve Real-World GitHub Issues?* | [P] ICLR 2024 (oral) | 2.294 issues reais de 12 repositórios Python, avaliadas por testes; os melhores modelos da época resolveram só os casos mais simples | https://arxiv.org/abs/2310.06770 |
| Yang, Jimenez, Wettig, Lieret, Yao, Narasimhan, Press, *SWE-agent: Agent-Computer Interfaces Enable Automated Software Engineering* | [P] NeurIPS 2024 | A **interface agente-computador** (ACI) é a contribuição central: a interface feita para o agente muda o resultado (12,5% pass@1 no SWE-bench, na época) | https://arxiv.org/abs/2405.15793 |
| Hassan et al., *Agentic Software Engineering: Foundational Pillars and a Research Roadmap* | [pre] arXiv:2509.06216 | SE para humanos e SE para agentes; ACE e AEE (§1.6) | https://arxiv.org/abs/2509.06216 |
| Li, Zhang, Hassan, *The Rise of AI Teammates in Software Engineering (SE) 3.0* (AIDev) | [pre] arXiv:2507.15003 | 456 mil PRs de 5 agentes (Codex, Devin, Copilot, Cursor, Claude Code) em 61 mil repositórios; a versão de 2026 (arXiv:2602.09185) chega a 932 mil | https://arxiv.org/abs/2507.15003 |

`[inferido]` Para o TCC, o SWE-agent faz a ponte: se a interface **para o agente** muda o desempenho do agente, a
interface **para a pessoa que supervisiona** é o objeto equivalente do lado humano, e é o que uma ADE desenha.

### 2.3 Produtividade com agentes: o que se mediu

- **METR (2025)**, Becker, Rush, Barnes, Rein, *Measuring the Impact of Early-2025 AI on Experienced Open-Source
  Developer Productivity* [pre] arXiv:2507.09089. RCT com 16 desenvolvedores experientes e 246 issues dos próprios
  repositórios grandes, sobretudo Cursor Pro com Claude 3.5/3.7 Sonnet. Com IA, as tarefas levaram **19% mais
  tempo**. Os participantes previam 24% de ganho e, depois, ainda achavam ter ganhado 20% `[citado]`
  https://arxiv.org/abs/2507.09089.
- **METR, atualização de 24/02/2026**: 57 desenvolvedores, 143 repositórios, mais de 800 tarefas, fim de 2025.
  - Estimativas: −18% de tempo nos desenvolvedores que voltaram (IC 95% de −38% a +9%) e −4% nos novos (IC de −15%
    a +9%). Todos os intervalos incluem zero.
  - O METR diz que a estimativa central é um **limite inferior** e um mau indicador: 30–50% dos participantes
    deixaram de submeter tarefas que não queriam fazer sem IA.
  - Sobre o tempo: "time tracking is unreliable for developers running multiple agents concurrently".
  `[citado]` https://metr.org/blog/2026-02-24-uplift-update/. `[inferido]` Esse último ponto é uma **ameaça direta
  à métrica de tempo** numa ADE, e entra no §5.
- **Anthropic Economic Index (abr/2025)**: 79% de automação no Claude Code contra 49% no chat (§1.5).

### 2.4 Pesquisas de adoção (indústria)

- **DORA 2025**, *State of AI-assisted Software Development* [rel], publicado em 23/09/2025, quase 5 mil
  respondentes. Os achados `[citado]`
  https://cloud.google.com/blog/products/ai-machine-learning/announcing-the-2025-dora-report:
  - 90% usam IA no trabalho, e mais de 80% acham que ficaram mais produtivos;
  - 30% confiam pouco ou nada no código gerado;
  - a adoção de IA agora tem relação positiva com o *throughput* de entrega, mas **continua negativa com a
    estabilidade**;
  - "AI doesn't fix a team; it amplifies what's already there".

  O PDF completo, com o *AI Capabilities Model* de sete capacidades, não foi lido
  (https://dora.dev/dora-report-2025/).
- **Stack Overflow Developer Survey 2025** [rel]. Os números `[citado]` https://survey.stackoverflow.co/2025/ai:
  - 84% usam ou pretendem usar IA (n = 33.662);
  - confiança na precisão: 3,1% confiam muito e 19,6% desconfiam muito;
  - **agentes de IA** (n = 31.877): 14,1% usam diariamente no trabalho e 37,9% não pretendem usar;
  - entre os que usam agentes, ~70% dizem que reduziram o tempo em tarefas e ~69% que aumentaram a produtividade;
  - 87% se preocupam com a precisão e 81% com segurança e privacidade.
- **Stack Overflow, pesquisa pulso de abril de 2026** [rel], com 1.100 respondentes e publicada em 27/05/2026, *Agents
  on a leash* `[citado]` https://stackoverflow.blog/2026/05/27/agents-on-a-leash-agentic-ai-remains-mostly-monitored-at-work/:
  - 59% usam agentes no trabalho (eram 31% em 2025), e o uso diário subiu de 14% para 37%;
  - **60% impedem o agente de fazer mudanças no sistema sem aprovação**;
  - **63% raramente ou nunca deixam o agente em piloto automático**;
  - **68% preferem um agente só a vários**: 69% usam um agente, 17% vários especializados e 16% vários
    coordenados.

  `[inferido]` Isso conversa com a D22 do NarraTer (o padrão medido é um agente só).
- **Stack Overflow Developer Survey 2026** [rel], com mais de 30 mil respondentes. Assistentes ou agentes de código
  são usados por 66%, e 73% desses os usam todo dia. Os agentes mais usados são **Claude Code (66%)** e **GitHub
  Copilot (59%)**. O texto não deixa claro o denominador `[citado]`
  https://stackoverflow.blog/2026/10/06/the-results-of-the-2026-developer-survey-are-here/.

### 2.5 Supervisão humana e autonomia

Clássicos, para o vocabulário:
- **Parasuraman, Sheridan, Wickens (2000)**, *A model for types and levels of human interaction with automation*
  [P], IEEE Trans. SMC-A. A automação varia em níveis e em quatro funções (adquirir informação, analisar, decidir e
  agir) `[citado]` https://doi.org/10.1109/3468.844354.
- **Amershi et al. (2019)**, *Guidelines for Human-AI Interaction* [P], CHI 2019 `[citado]`
  https://doi.org/10.1145/3290605.3300233. Traz 18 diretrizes. `[inferido, de memória]` Entre elas: deixar claro o
  que o sistema pode fazer, permitir corrigir e dispensar com facilidade, e explicar por que agiu. Antes de citar no
  texto, confira a lista no artigo.
- **Feng, McDonald, Zhang (2025)**, *Levels of Autonomy for AI Agents* [pre] arXiv:2506.12469. Cinco níveis
  definidos pelo **papel da pessoa**: operador, colaborador, consultor, aprovador e observador. A autonomia é uma
  escolha de projeto, independente da capacidade do modelo `[citado]` https://arxiv.org/abs/2506.12469.

Estudos empíricos com agentes de código, quase todos preprints de 2025–2026:

| Referência | Tipo | Método | Achado para a ADE |
|---|---|---|---|
| Huang, Reyna, Lerner, Xia, Hempel, *Professional Software Developers Don't Vibe, They Control* | [pre] arXiv:2512.14012 | 13 observações de campo e 99 questionários (≥ 3 anos de experiência) | Os experientes mantêm o controle do desenho e da implementação; preferem colaborar a delegar por inteiro. https://arxiv.org/abs/2512.14012 |
| Chou, Kim, Kartik, Jackson, Schimmer, Zimmermann, Jones, *Developers as Managers of AI Agents: A Workplace Shadowing Study* | [pre] arXiv:2610.33588 | 11 profissionais, ~15 h acompanhadas, 255 prompts | **33,4% do tempo** em escrever prompts ou conferir respostas; de 0 a 101,6 trocas de tarefa por hora; padrões *Supervisor*, *Delegator* e *Learner*; pedem ferramentas para **gerenciar a atenção entre tarefas de agentes simultâneas**. https://arxiv.org/abs/2610.33588 |
| Park, Arvi, Lee, Lim, Ma, Kim, *The Work Behind Delegation: A Framework for Supervising AI Coding Agents* | [pre] arXiv:2609.24234 (em revisão) | 19 desenvolvedores experientes e discussões do Reddit | Adapta o **controle supervisório de Sheridan** em sete estágios com laços; o esforço se concentra no planejamento; parte da supervisão é delegada a outros agentes; a orientação recorrente vira artefato reutilizável. https://arxiv.org/abs/2609.24234 |
| Wu, Wermke, Li, Stolee, Xu, *From Delegation to Action Approval* | [pre] arXiv:2611.10058 | Questionário com 203 usuários de agentes | **61%** dos que revisam o código com cuidado aprovam algum tipo de ação sem olhar; supervisionar continua mentalmente pesado; para dar mais autonomia, pedem agentes **limitados, observáveis ou reversíveis**. https://arxiv.org/abs/2611.10058 |
| Balepur et al., *(Im)Paired Programming: Coding Agents Improve Productivity but Harm Understanding* | [pre] arXiv:2607.26375 | 54 estudantes, agente × chatbot | O agente ajuda a terminar e reduz a compreensão do código; aceitar edições no automático se associa a compreensão menor. https://arxiv.org/abs/2607.26375 |

`[inferido]` As três exigências de Wu et al. (*limitado, observável, reversível*) correspondem a três critérios da
grade: isolamento, estado do agente e supervisão. A "atenção entre tarefas simultâneas" de Chou et al. é o problema
que as filas de *Needs you* das ADEs atacam.

## 3. Outras ADEs open source

### 3.1 Levantamento

Números de 2026-12-23. As estrelas são aproximadas e mudam todo dia. "Último commit" vem do feed do branch padrão.

| Projeto | Repositório | Licença (raiz) | Estrelas | Último commit | Forma | Situação |
|---|---|---|---|---|---|---|
| **Vibe Kanban** | BloopAI/vibe-kanban | Apache-2.0 | ~29,1 mil | 2026-12-05 | App web local (`npx`) + desktop Tauri; quadro kanban → workspaces | Encerramento anunciado em 10/04/2026; mantido pela comunidade |
| **Claude Squad** | smtg-ai/claude-squad | AGPL-3.0 | ~9,0 mil | 2026-11-13 | TUI em Go sobre tmux | Ativo |
| **Emdash** ("Emdash Classic") | generalaction/emdash | Apache-2.0 | ~6,4 mil | 2026-12-23 | Desktop Electron; agentes em paralelo, terminal ou chat | Ativo (YC W26) |
| **Paradev** (ex-Superset) | ParadevAI/Paradev | MIT | ~17,7 mil | 2026-12-23 | Desktop (macOS; Linux experimental; sem Windows) + web e iOS | Ativo |
| **OpenHands Agent Canvas** | OpenHands/OpenHands | MIT | ~96,2 mil | 2026-12-23 | "Developer control center" web auto-hospedado; agentes locais, Docker ou VM | Ativo; virou ADE (antes era só o agente OpenHands) |
| **Agent Deck** | asheshgoplani/agent-deck | MIT | ~1,4 mil | 2026-12-22 | TUI sobre tmux + web; "research preview" | Ativo |
| **OpenChamber** | openchamber/openchamber | MIT | ~14,0 mil | 2026-12-22 | Desktop, web e extensão do VS Code em torno do OpenCode | Ativo |
| **Xum** (ex-Mux, Coder) | coder/xum | AGPL-3.0 | ~2,1 mil | 2026-12-23 | Desktop com laço de agente próprio; worktree, local ou SSH | Ativo |
| **Nimbalyst** (ex-Crystal) | Nimbalyst/nimbalyst | MIT | ~2,2 mil | 2026-12-22 | Workspace para pessoa e IA | O Crystal (`stravu/crystal`, MIT, ~3,1 mil) foi descontinuado em fev/2026 |
| **OpenCode** (agente com desktop) | anomalyco/opencode | MIT | ~235,5 mil | 2026-12-23 | Agente de terminal + app desktop (beta) + web; servidor HTTP (`opencode serve`) | Ativo. É **agente**, não ADE, mas outras ADEs o usam como motor |
| **Zed** (painel de agente) | zed-industries/zed | GPL-3.0 (editor) | ~97,5 mil | 2026-12-23 | Editor com painel de agente; agentes externos por ACP | Ativo. É **IDE que embute** agentes |
| **Void** | voideditor/void | MIT | ~28,7 mil | 2026-12-23 | O README atual diz "the open source AI IDE… swarms, review bots, and manager agents"; a versão antiga, fork do VS Code, foi para `void-legacy` | Ativo; a forma atual não foi verificada |
| **Cline** | cline/cline | Apache-2.0 | ~72,3 mil | 2026-12-16 | Extensão do VS Code | Ativo. É **agente na IDE**, não ADE |

`[inferido]` Para o comparativo do TCC, as mais úteis, junto com T3 Code, Orca e NarraTer, são:
- **Vibe Kanban**: a mais popular das ADEs "puras", com adaptador por fornecedor, e um caso de encerramento;
- **Claude Squad**: lê a tela, como o NarraTer, e é mínima;
- **Emdash**: hooks e ACP, e diz explicitamente que **não** infere estado pela tela, o oposto da D01;
- **OpenHands Agent Canvas**: ACP e contêiner, vinda da pesquisa acadêmica.

As três primeiras foram lidas no código (§3.2–3.4). Zed e Cline servem de controle: são IDEs que **embutem**
agentes.

### 3.2 Vibe Kanban (código lido, `09576b3`)

- **Stack** `[observado]`: backend em Rust (workspace em `crates/`, servidor `axum` em `crates/server`), frontend
  React 18 + Vite (`packages/local-web`, `packages/web-core`), casca desktop Tauri 2 (`crates/tauri-app`). Roda com
  `npx vibe-kanban` e abre no navegador. Tem também um modo remoto e relays (`crates/relay-*`).
- **Como fala com o agente** `[observado]`: um adaptador por fornecedor em `crates/executors/src/executors/`, cada
  um no **protocolo estruturado daquele agente**:
  - Claude Code: `--output-format=stream-json --input-format=stream-json --include-partial-messages`
    (`claude.rs`), com hooks `PreToolUse` para aprovação de ferramentas;
  - Codex: `codex app-server` (`codex.rs`), com os tipos de `codex-app-server-protocol`;
  - Gemini CLI: `--experimental-acp` (`gemini.rs`); Copilot, Kilo e outros também por ACP (`acp_server.rs`,
    `executors/acp/`);
  - OpenCode: `opencode serve --hostname 127.0.0.1 --port 0`, por HTTP (`opencode.rs`);
  - Cursor e Amp: `stream-json` (`cursor.rs`, `amp.rs`).

  Os logs de cada um são normalizados para um formato comum (`normalize_logs`).
- **Aprovação** `[observado]`: no Claude, se nem `plan` nem `approvals` estiverem ligados, o modo é
  `BypassPermissions` (`claude.rs`, `permission_mode`). Por padrão, o agente **não pede licença**. Com `approvals`,
  cada uso de ferramenta passa por um serviço de aprovação da interface (`approvals.rs`).
- **Isolamento** `[observado]`: um `git worktree` por workspace (`crates/worktree-manager/src/worktree_manager.rs`,
  `git worktree add` pela CLI do git). `portable-pty` aparece só no terminal do workspace
  (`crates/local-deployment`).
- **Coordenação** `[observado]`: não há conversa entre agentes. Há um **servidor MCP** (`crates/mcp/src/task_server/tools/`)
  que deixa um agente listar, criar e atribuir issues do quadro, ou seja, o agente mexe no plano e não fala com
  outro agente.
- **Leitura** `[inferido]`: é o extremo "cooperativo" da grade. O estado e a aprovação são precisos porque vêm do
  protocolo de cada fornecedor, e o custo é manter cerca de dez adaptadores que quebram quando a CLI muda. É o
  modelo que a D01 do NarraTer recusou.

### 3.3 Claude Squad (código lido, `070eb93`)

- **Stack** `[observado]`: Go, TUI com Bubble Tea e Lip Gloss (`go.mod`), `creack/pty`. Cada instância é uma
  **sessão tmux** (`session/tmux/tmux.go`). A pasta `web/` é só o site (Next.js).
- **Como fala com o agente** `[observado]`: lança qualquer programa (`-p`, padrão `claude`) dentro do tmux, envia
  teclas (`SendKeys`, `TapEnter`) e **lê a tela** com `tmux capture-pane -p -e -J`. O estado sai de duas regras em
  `HasUpdated()`:
  - se o hash da tela mudou desde o último tique, o agente está trabalhando;
  - se a tela tem um texto de permissão, o agente espera a pessoa: `"No, and tell Claude what to do differently"`
    (Claude), `"(Y)es/(N)o/(D)on't ask again"` (Aider), `"Yes, allow once"` (Gemini).
- **Supervisão** `[observado]`: `--autoyes` liga um daemon (`daemon/daemon.go`) que aceita os prompts sozinho. A
  revisão é do diff antes do push.
- **Isolamento** `[observado]`: `git worktree add` por instância (`session/git/worktree_ops.go`).
- **Coordenação**: nenhuma; são instâncias paralelas independentes.
- **Leitura** `[inferido]`: é o parente mais próximo da D01, porque tudo passa pela tela e funciona com qualquer
  CLI. Mas a regra é uma string por fornecedor e um hash de tela, sem medição contra um oráculo. O NarraTer faz a
  mesma aposta com um leitor medido (`turn_eval`, D12; `leitor-de-estado.md`).

### 3.4 Emdash (código e documentação interna lidos, `7163ea4`)

- **Stack** `[observado]`: Electron 45, React 19, `@xterm/xterm` 6, `node-pty` (`apps/emdash-desktop/package.json`).
  Monorepo com `packages/core`, `plugins`, `chat-ui` e `wire`, além de um `apps/workspace-server` para máquinas
  remotas por SSH/SFTP. A arquitetura está documentada para agentes em `agents/architecture/*.md`.
- **Como fala com o agente** `[observado]`: dois caminhos (`agents/integrations/providers.md`):
  1. **terminal TUI** (PTY): o app instala **hooks** na configuração global de cada fornecedor, marcados com versão,
     para saber atividade, fim e atenção;
  2. **ACP**: 24 dos 38 fornecedores registrados são "ACP-capable". A conversa vira chat estruturado, com
     permissões, subagentes como sessões filhas e transcrição (`agents/architecture/acp-runtime.md`).
- **Estado**, numa frase que é o oposto da D01: "Emdash **does not infer agent status from terminal output**. If a
  provider has no hook/plugin integration for an event, the renderer should not show or notify an inferred status"
  (`agents/integrations/providers.md`) `[observado]`.
- **Isolamento** `[observado]`: um worktree e um branch por tarefa (`agents/architecture/git-runtime.md`), local ou
  remoto.
- **Supervisão** `[observado]`: um pedido de permissão pendente no ACP põe a sessão em `awaiting-input`; para o
  Claude, sessão nova começa em modo Manual, e não `auto`. Diff, PR e checks de CI ficam no app.
- **Extensão** `[citado, README]`: issues de Linear, GitHub, Jira, GitLab e outros viram tarefas; plugin por
  fornecedor (`packages/plugins/src/agents/impl/`).
- **Leitura** `[inferido]`: é o meio-termo. Usa o terminal real, mas confia em hooks e ACP para o estado, e quando
  o fornecedor não coopera **não mostra estado nenhum**, em vez de adivinhar. A D05 do NarraTer é o inverso: a
  cooperação melhora e a tela garante.

### 3.5 As outras, pelo README (não lidas no código)

- **Paradev** `[citado]`: cada tarefa tem worktree, branch e terminal. Roda "in a terminal or as a chat" e, local,
  na nuvem ou em máquina remota, sobrevive ao fechar o laptop. "Agents can drive it too": CLI, servidor MCP e skills
  para um agente orquestrar outros.
- **OpenHands Agent Canvas** `[citado]`: "self-hosted developer control center". Roda o agente OpenHands ou
  "any ACP-compatible agent" (Claude Code, Codex, Gemini, OpenCode…) em backends locais, Docker ou VM, e faz
  automações agendadas ligadas a Slack, GitHub e Linear. O README avisa que o modo sem sandbox dá ao agente acesso
  total ao sistema de arquivos.
- **Agent Deck** `[citado]`: cada agente numa sessão tmux. Lê o estado pelos hooks quando o fornecedor os tem e
  pela tela quando não tem ("Where a harness has hooks, agent-deck reads status from them; otherwise it reads the
  screen"), o mesmo desenho da D05. `agent-deck session send` digita numa sessão; há um *conductor* que vigia as
  outras.
- **OpenChamber** `[citado]`: um *lead* dirige outros agentes; *Session Goals* conferem o resultado a cada turno;
  *Multi-run* manda a mesma tarefa a até cinco modelos e compara.
- **Zed** `[citado]`: a IDE embute agentes externos por ACP. É o caso "a IDE absorve a ADE".

## 4. Grade de critérios

### 4.1 Os critérios e por que cada um

| # | Critério | Valores possíveis | Por que está na grade |
|---|---|---|---|
| 1 | **Forma da interface** | IDE · painel na IDE · TUI · app desktop · web · canvas · quadro (kanban) · threads | Define a unidade que a pessoa vê (arquivo, sessão, tarefa ou mapa). Barke et al. e Mozannar et al. mostram que o desenho da interação muda o uso; Chou et al. pedem interfaces para **a atenção entre tarefas simultâneas** |
| 2 | **Relação com a IDE** | substitui · convive (abre o editor ao lado) · embute (é a IDE) | É a pergunta do TCC (a passagem). Zed e Copilot agent mode embutem; Claude Squad e NarraTer convivem; Hassan et al. separam o ACE da execução |
| 3 | **Como fala com o agente** | tela/PTY · hooks · protocolo do fornecedor (stream-json, app-server) · protocolo aberto (ACP) · API/SDK própria · laço próprio | É a interface agente-ambiente; o SWE-agent mostra que a interface muda o resultado do agente. Decide os critérios 4, 5 e 10 |
| 4 | **Dependência de fornecedor** | qualquer CLI · lista fechada de adaptadores · um fornecedor | Custo de manutenção e risco de ficar preso: o NarraTer viveu isso em julho (D01); o Vibe Kanban mantém cerca de dez adaptadores |
| 5 | **Como mostra o estado do agente** | inferido da tela · hooks · eventos do protocolo · não mostra | Observabilidade, uma das três exigências de Wu et al.; vem também de Amershi et al. (deixar claro o que o sistema está fazendo) |
| 6 | **Isolamento** | mesma pasta · worktree · contêiner/VM · máquina remota | O "limitado" e o "reversível" de Wu et al.; o AEE de Hassan et al.; o DORA associa IA a menos estabilidade |
| 7 | **Multiagente e coordenação** | um agente · paralelos independentes · coordenador → executores · agentes conversam | A pesquisa pulso do SO 2026 mostra 68% preferindo um agente; a D22 mediu que um agente só ganha na tarefa comum. A grade registra o que a ferramenta permite, não o que é melhor |
| 8 | **Supervisão e aprovação humana** | sem aprovação (bypass) · aprovação por ferramenta · plano aprovado antes · revisão de diff/PR | Níveis de Parasuraman et al. e Feng et al. (operador → observador); 60% restringem mudanças sem aprovação (SO 2026); 61% aprovam ações sem olhar (Wu et al.) |
| 9 | **Extensibilidade** | CLI para agentes · MCP · plugins · skills/arquivos de instrução · integrações (issues, chat) | Park et al.: desenvolvedores transformam orientação recorrente em **artefatos reutilizáveis** |
| 10 | **O que dá para medir** | tempo por turno · tokens/custo · intervenções · diff · testes | Sem medida não há avaliação (§5). O METR mostra que o tempo é frágil com agentes concorrentes |

### 4.2 A grade preenchida

Profundidade da evidência: **C** = código lido; **R** = só README e documentação; **N** = o NarraTer, conhecido por
dentro. T3 Code e Orca entram nesta tabela a partir de `t3code.md` e `orca.md`.

| Critério | NarraTer (N) | Vibe Kanban (C) | Claude Squad (C) | Emdash (C) | OpenHands Agent Canvas (R) | Paradev (R) | Agent Deck (R) | Zed (R, controle) |
|---|---|---|---|---|---|---|---|---|
| 1 Forma | Canvas desktop (Tauri 2) | Kanban web local + desktop | TUI (tmux) | Desktop (Electron), terminal ou chat | Web auto-hospedada | Desktop + web + iOS | TUI (tmux) + web | IDE com painel |
| 2 IDE | Convive | Convive; tem diff, preview e PR | Convive | Convive; tem diff, PR e CI | Convive | Convive; tem diff e PR | Convive | **Embute** |
| 3 Fala | PTY + tela; CLI `narrater` entre agentes | Protocolo de cada fornecedor (stream-json, app-server, ACP, HTTP) | tmux: teclas + `capture-pane` | PTY + hooks **ou** ACP | ACP + agente próprio | Terminal ou chat; CLI/MCP para agentes | tmux; hooks se houver | ACP |
| 4 Fornecedor | Qualquer CLI (D01) | ~10 adaptadores | Qualquer programa; prompt detectado só em 3 | 38 plugins, 24 com ACP | Agentes ACP | "Any CLI agent" | Lista de harnesses | Agentes ACP |
| 5 Estado | Tela, medido contra oráculo (D12) | Eventos normalizados do protocolo | Hash da tela + string de prompt | Hooks/ACP; sem integração, **nenhum** | Eventos ACP (inferido) | Não verificado | Hooks, senão tela | Eventos ACP |
| 6 Isolamento | Branch (`git worktree`) | Worktree por workspace | Worktree por instância | Worktree; remoto por SSH | Docker, VM ou local (sem sandbox por padrão no modo simples) | Worktree; local, nuvem ou remoto | Worktree opcional | Não (pasta do projeto) |
| 7 Multiagente | Arestas como permissão, `ask` com fila, `recruit`, modo Lead | Paralelos; agente mexe no quadro por MCP | Paralelos independentes | Paralelos; subagentes ACP visíveis | Paralelos; automações | Agentes orquestram outros por CLI/MCP | `session send`, *conductor* | Um por thread |
| 8 Supervisão | *Needs you* / *You decide*; aprovação da tela do próprio agente | Padrão **bypass**; aprovação por ferramenta opcional; comentário no diff | `--autoyes` opcional; revisão do diff | Permissões ACP, Claude em Manual por padrão; diff/PR | Não verificado | Revisão em *Changes* | Não verificado | Permissões do agente |
| 9 Extensão | Skills e roles por arquivo, CLI, Browser (CDP), rotinas | MCP, executores em Rust | Mínima | Plugins, integrações de issues, MCP | Automações (Slack, GitHub, Linear), backends | CLI, MCP, skills | MCP e skills por sessão | ACP Registry, extensões |
| 10 Medir | `turn_eval`, benchmark, uso pela statusline/transcript | Logs normalizados com uso de tokens (inferido de `normalize_logs`) | Só a tela | Uso e contexto no redutor ACP (inferido) | Não verificado | Não verificado | Não verificado | Não verificado |

`[inferido]` O que todas têm em comum, e que pode servir de **definição operacional** de ADE no capítulo 4:
1. a unidade é a **sessão ou tarefa de agente**, não o arquivo;
2. a **visão de vários agentes ao mesmo tempo** com o estado de cada um;
3. o **isolamento por worktree** (todas as lidas);
4. a **revisão do diff** como ponto de controle.

Onde divergem: **como falam com o agente** (tela, hooks, protocolo) e **quanto aprovam antes de agir**.

## 5. Proposta de avaliação prática

### 5.1 Pergunta e hipótese

**Pergunta.** Mantido o mesmo agente e o mesmo modelo, o ambiente (IDE com assistente ou ADE) muda o tempo, as
intervenções humanas, a correção e o custo para concluir a mesma tarefa?

`[inferido]` Hipóteses, com a literatura que as sustenta:
- **H1**: as ADEs não mudam a correção final, porque o agente é o mesmo e a correção depende sobretudo do modelo.
- **H2**: as ADEs reduzem as intervenções de **aprovação** e aumentam as de **revisão**, em linha com Huang et al. e
  Wu et al.
- **H3**: o tempo de parede cai pouco numa tarefa de um agente só, mas o tempo ativo da pessoa cai mais. É
  consistente com METR 2025/2026: o ganho é incerto e o tempo da pessoa é o que muda.

### 5.2 Braços

Cada braço fixa a versão (commit ou release) no dia da coleta.

| Braço | Ambiente | Agente / modelo |
|---|---|---|
| **B0** (controle IDE) | VS Code + GitHub Copilot em modo agente | Claude Sonnet escolhido no seletor do Copilot (mesma família dos outros braços) |
| **B1** | Terminal puro (Claude Code numa janela) | Claude Code, mesmo modelo, permissões no padrão |
| **B2** | T3 Code | Claude Code, mesmo modelo |
| **B3** | Orca | Claude Code, mesmo modelo |
| **B4** | NarraTer | Claude Code, mesmo modelo, um terminal (D22) |
| **B5** (opcional) | Vibe Kanban ou Emdash | Claude Code, mesmo modelo, **aprovação ligada** (o padrão do Vibe Kanban é bypass, §3.2) |

`[inferido]` O B1 é o braço-chave. Como quase todas as ADEs embrulham o mesmo Claude Code, comparar cada ADE com
o B1 isola **o efeito do ambiente**, e comparar B0 com B1 isola **a passagem da IDE para o agente de terminal**.
Sem o B1, não dá para separar o efeito do agente do efeito do ambiente.

### 5.3 Tarefas

- **T1, multifuncional num repositório pequeno**: reaproveitar o fixture `pedidos` do benchmark
  (`bench/orquestracao/fixture/pedidos`). São uma funcionalidade nova (`PEDIDO-MULTIMOEDA.md`) e duas reclamações a
  investigar, com **31 testes escondidos** (`bench/orquestracao/oculto/`) que o agente nunca vê. A tarefa já tem
  linha de base medida: um terminal só tirou 31/31 em ~1,6 min (`comparacao-versoes.md`).
- **T2, paralelizável**: o fixture `armazem` (4 módulos independentes, `relatorios/equipe-ou-sozinho.pdf`), para
  dar às ADEs com vários agentes a chance de mostrar vantagem.
- **T3, de compreensão (opcional)**: uma correção num repositório open source real e maior, com o teste do PR
  original como oráculo, ao estilo SWE-bench. Atende à crítica do METR de que tarefas sintéticas pequenas não
  representam repositórios grandes.

O pedido é o mesmo texto, colado igual em todos os braços, com o critério de pronto explícito: "todos os testes
passam".

### 5.4 Protocolo

1. **Ambiente zerado por rodada**, como no `rodar.py`:
   - HOME próprio (config do agente, skills, sessões);
   - pasta copiada do fixture;
   - mesmas variáveis de ambiente;
   - nenhum `CLAUDE.md` ou skill do autor vazando.

   Na ADE, nenhuma skill própria além das que o produto instala sozinho; isso é registrado como parte do braço.
2. **Ordem aleatória** dos braços por bloco, para diluir aprendizado e variação de carga da API. Sugestão: ≥ 5
   rodadas por braço e tarefa, mais um piloto de 1 rodada por braço para acertar o roteiro.
3. **Roteiro do operador escrito antes** (pré-registro, num commit antes da coleta). A pessoa só pode:
   - **aprovar** um pedido de permissão que esteja numa lista permitida (editar arquivos do projeto, rodar os
     testes) e recusar o resto;
   - **destravar** com uma frase fixa ("continue") se o agente parar sem dizer que terminou;
   - **corrigir** com uma frase fixa contendo a saída dos testes **visíveis**, se o agente declarar pronto e os
     testes visíveis falharem;
   - **resgatar** (editar o código à mão ou reiniciar), o que encerra a rodada como falha assistida.
4. **Limite de tempo** de 40 min por rodada, o mesmo do benchmark.
5. **Fim**: quando o agente declara pronto e os testes visíveis passam, ou quando o tempo acaba. Só então rodam os
   testes escondidos.
6. **Gravação**: tela inteira (OBS) e um registro de eventos com carimbo de tempo, anotado no momento ou tirado da
   gravação depois: cada intervenção, com tipo e instante.

### 5.5 Métricas e como coletar

| Métrica | Definição | Coleta |
|---|---|---|
| **Tempo de parede** | Do envio do pedido ao fim (§5.4.5) | Carimbos do registro de eventos |
| **Tempo ativo humano** | Soma dos intervalos em que a pessoa lê, aprova, digita ou revisa | Gravação, codificada por duas pessoas num subconjunto (concordância κ de Cohen) |
| **Intervenções** | Contagem por tipo: aprovação, destravar, correção, resgate | Registro de eventos; o tipo segue o roteiro (§5.4.3) |
| **Correção** | Fração de testes escondidos que passam, testes visíveis e regressões (testes que passavam no fixture e quebraram) | `oculto/placar.py` |
| **Custo em tokens** | Entrada, cache escrito, cache lido e saída, por rodada | Transcript do Claude Code (`~/.claude/projects/…jsonl`), **deduplicado por `message.id`**, porque somar por linha conta a mais (`ades.md` §6.3, `[medido]`). No B0 (Copilot) não há transcript com tokens: registrar "não disponível" em vez de estimar |
| **Custo em dólar** | Tokens × preço público da API do dia, rotulado "a preço de API" | Calculado; nunca medido na assinatura |
| **Esforço percebido** (secundária) | NASA-TLX curto ao fim de cada rodada | Questionário |

**Análise.**
- Medianas e intervalo interquartil por braço, com todos os pontos no gráfico.
- Mann–Whitney (como em `agregar.py`) com o delta de Cliff como tamanho de efeito, e correção de Holm para as
  comparações múltiplas contra o B1.
- Nenhuma afirmação de "melhor" sem o tamanho de efeito e o n. Com n = 5 por braço, só diferenças grandes aparecem,
  e o texto deve dizer isso.

### 5.6 Ameaças à validade

**Interna**
- *O operador é o autor do NarraTer*, então há viés a favor do B4. Mitigações:
  - roteiro pré-registrado;
  - correção por testes escondidos, que não dependem de julgamento;
  - se possível, um segundo operador que não conhece o NarraTer em parte das rodadas;
  - publicar as gravações e os registros.
- *Aprendizado*: o operador aprende a tarefa. Mitigação: ordem aleatória e piloto descartado.
- *Não determinismo do modelo e mudanças de versão*: a mesma rodada dá resultados diferentes, e agentes e ADEs
  mudam toda semana. Mitigação: repetições, versões fixadas e coleta concentrada em poucos dias.
- *Configuração de permissão diferente entre braços* (bypass no Vibe Kanban, Manual no Emdash, padrão no Claude
  Code). Isso muda as intervenções de forma mecânica. Mitigação: igualar o modo de permissão sempre que a
  ferramenta deixar, e registrar quando não deixar.
- *Instrução extra injetada pela ADE* (skills, preâmbulos de orquestração): faz parte do braço, mas precisa ser
  descrita, porque muda o contexto e os tokens.

**De construto**
- *Tempo de parede não é produtividade*: com agentes concorrentes, o tempo fica ambíguo (METR 2026). Por isso há o
  tempo ativo humano em separado.
- *Tokens não são custo* para quem usa assinatura. Reportar tokens e, à parte, o dólar a preço de API.
- *Testes escondidos medem só o que cobrem*: qualidade de código, legibilidade e compreensão (Balepur et al.) ficam
  de fora. Opcional: uma revisão cega do diff por uma segunda pessoa, com rubrica.
- *"Intervenção" depende de quanto o agente pergunta*, e o agente pode trabalhar mais por perguntar menos. Separar
  as intervenções por tipo resolve parte disso.

**Externa**
- Uma pessoa, duas ou três tarefas pequenas em Python e um modelo: não generaliza para equipes, repositórios
  grandes ou outras linguagens. O METR 2025 é o lembrete de que desenvolvedores experientes em repositórios
  próprios grandes se comportam de outro jeito.
- As ferramentas escolhidas são open source e locais. Produtos fechados (Cursor, Conductor, Codex app) ficam fora
  da medição e entram só na discussão.

**De conclusão**
- n pequeno e alta variância: tratar o resultado como exploratório, reportar intervalos e não só p-valores, e
  evitar declarar empate a partir de "não significativo".

### 5.7 O que é preciso construir antes de rodar

`[inferido]`
1. Um script de rodada por braço, generalizando `bench/orquestracao/rodar.py` para lançar cada ferramenta, ou
   pelo menos preparar o ambiente zerado e a pasta, quando a ferramenta só abre pela GUI.
2. Um extrator de tokens do transcript do Claude Code com deduplicação, reaproveitando o que o `benchmark` já lê.
3. Uma planilha ou JSON de eventos por rodada (tipo, instante) e o script de análise (`agregar.py` + Holm + Cliff).
4. O piloto: uma rodada de T1 em B1 e B4, para calibrar o roteiro e o limite de tempo.

## 6. Fontes acadêmicas mais úteis para o referencial

1. Yang et al. (2024), **SWE-agent: Agent-Computer Interfaces Enable Automated Software Engineering**, NeurIPS 2024.
   https://arxiv.org/abs/2405.15793. Ancora o argumento de que a interface muda o desempenho.
2. Becker, Rush, Barnes, Rein (2025), **Measuring the Impact of Early-2025 AI on Experienced Open-Source Developer
   Productivity** (METR), arXiv:2507.09089, e a atualização de 2026. https://arxiv.org/abs/2507.09089. É o
   contraponto aos ganhos do autocompletar e tem a ameaça do tempo com agentes concorrentes.
3. Hassan et al. (2025), **Agentic Software Engineering: Foundational Pillars and a Research Roadmap**,
   arXiv:2509.06216. https://arxiv.org/abs/2509.06216. Traz o ACE e o AEE, a âncora teórica da ADE.
4. Cui, Demirer, Jaffe, Musolff, Peng, Salz (2026), **The Effects of Generative AI on High-Skilled Work**, Management
   Science. https://doi.org/10.1287/mnsc.2025.00535. É a melhor evidência causal da era do assistente na IDE (junto
   com Peng et al. 2023).
5. Wu et al. (2026), **From Delegation to Action Approval**, arXiv:2611.10058, lido junto com Chou et al. (2026,
   arXiv:2610.33588) e Feng et al. (2025, arXiv:2506.12469). https://arxiv.org/abs/2611.10058. São a base empírica
   da supervisão; são preprints, a conferir se saírem publicados antes da entrega.
