# Backlog

O que vamos fazer, por etapa. O plano de cada etapa é o que foi combinado; o andamento entra como
uma linha de citação sob o título (`/encerrar` atualiza), sem reescrever o plano. Etapas novas
entram no fim.

---

## O · Orquestração: durabilidade e eventos sem exigir cooperação

Origem: [`pesquisa/orca.md`](pesquisa/orca.md) §6.4 · decisão D06.

> Em andamento. 2026-10-14: O1 e O2 concluídas (D07, D08), testadas ponta a ponta no app real sob
> Xvfb; O4 coberta em parte (`wait <id>` retoma um ask depois do timeout do shell, sem reenviar).
> O painel de histórico da aresta ainda lê o ledger em memória, não o `asks.jsonl`.

**O1 · Ask assíncrono + `wait`.** `narrater ask "Dev" "…" --no-wait` devolve um id na hora.
`narrater wait [ids…] [--any|--all] [--timeout S]` devolve eventos
`{id, agent, kind: done|attention|question|exited|timeout, text}` assim que acontecem. O `ask`
síncrono atual passa a ser `--no-wait` + `wait <id>`, sem mudar de comportamento. Começa em
`ask_one` (`src-tauri/src/ipc.rs`), que já tem as fases de entrega e de espera separadas.

**O2 · Asks duráveis.** SQLite (`rusqlite`): id, de, para, prompt, estado
(`queued`/`delivered`/`done`/`attention`/`timeout`/`exited`/`unknown`), resultado e timestamps.
Depois de reiniciar o app, o que estava pendente vira `unknown`; nunca inferir o desfecho. O
painel de histórico da aresta passa a ler daqui (hoje é um `VecDeque` em memória limitado por
`LEDGER_CAP`).

**O3 · Mensagens tipadas opcionais.** `narrater done "resumo" [--failed] [--files a,b]` resolve o
ask com resultado estruturado. `narrater question "Líder" "…" [--options a,b]` vira evento
`question` no `wait` do líder sem encerrar o ask original. `narrater reply <id> "…"` responde.
Generaliza o ask-back atual.

**O4 · `ask --resume <id>`** para reanexar a um ask depois de um timeout do shell do líder, em vez
de reenviar.

**O5 · Resultado = saída desde a entrega.** ✅ 2026-10-15 para o Claude (D20). O `ask` lê no transcript
a resposta final inteira e usa o transcript também para não dar o turno por encerrado antes da hora.
Medido no benchmark: versões E, F e G em `pesquisa/comparacao-versoes.md`. Falta:
- leitor de transcript do Codex (`~/.codex/sessions/**/rollout-*.jsonl`);
- histórico do servidor tmux como segunda fonte, para agentes sem transcript (com
  `CLAUDE_CODE_DISABLE_ALTERNATE_SCREEN` opcional, `pesquisa/orca.md` §7).

**O6 · `narrater tell "Dev" "…"`.** Mensagem sem espera (steering), entregue no próximo idle.

**O7 · Contabilidade no modo Maestro.** A skill `narrater-manager` passa a pedir, depois de cada
`done`, a decisão entre reusar e `dismiss`; `narrater list` mostra quem está ocioso e sem tarefa.

**O8 · Tarefas com dependências no canvas.** Nós de tarefa ligados aos agentes, como quadro
visível, em vez de uma tabela escondida. Depois de O1–O3. Reforçada pelo estudo do Agent Teams
(`pesquisa/agent-teams.md`): quem termina pega sozinho a próxima tarefa livre (`narrater task
next/done`), e quem não coopera recebe a tarefa por mensagem. É o próximo alvo de custo: depois da
O5, o que sobra de custo são as voltas ao Narrador entre fases.

**O9 · Variantes do benchmark.**
- Topologia em triângulo (DevA ↔ DevB) contra a estrela de hoje.
- Statusline ligada contra desligada com mais rodadas: na E, as rodadas sem statusline foram mais
  baratas, mas p = 0,2.
- Uma tarefa mais difícil, sem teto de qualidade.
- ✅ 2026-10-16 **Braço "sozinho"**: 1 terminal venceu a equipe G em tempo, tokens e custo, com a mesma nota
  (D22, `relatorios/quando-orquestrar.pdf`).
- ✅ 2026-10-16 Tarefa paralelizável `armazem` com sozinho × equipe paralela × dev + revisor
  (`relatorios/equipe-ou-sozinho.pdf`): o agente sozinho venceu no tempo e empatou na nota (46/46).
- **Escritor barato + revisor** (Sonnet ou Haiku escrevendo, Opus revisando) contra o Opus sozinho: é o caso
  em que a pesquisa prevê ganho (Vals.ai) e o candidato a modelo padrão do gerador (`pesquisa/orquestracao.md` §7).
- **Equipe paralela com modelos iguais**, para separar o efeito do Haiku lento do efeito da coordenação.
- **Uma tarefa em que o Opus sozinho erre**: em 18 rodadas de duas tarefas, ele nunca deixou de passar um teste.

> 2026-10-16: O10, O11 e O12 feitas (D23, D24; `pesquisa/orquestracao.md` §8). Pendentes da linha:
> - montagem "gerada" no benchmark: o Narrador com Automatic teams decide sozinho; mede se escolhe "solo" quando deve;
> - `team dismiss` (desmontar a equipe pelo nome) e o estado "propor e confirmar" da chave;
> - `--check` com o ambiente do terminal do alvo (virtualenv, variáveis), se algum projeto precisar.

**O10 · Comando de aceite.** ✅ `narrater ask … --check "CMD"` (e o mesmo campo na tarefa da O8): no fim do turno o
backend roda o comando no cwd do alvo; se falhar, o ask termina em `attention` com a saída, em vez de `done`. Não exige
cooperação (D01). Ataca a família de falhas de verificação (`pesquisa/orquestracao.md` §3 F3).

**O11 · Gerador de equipes.** ✅ Especificação de equipe como dados (membros com preset, **modelo**, role, worktree e se
escrevem; arestas; notas com a tarefa e o critério de aceite; limite de agentes), aplicada de uma vez por
`narrater team create spec.json` e desfeita por `team dismiss <id>`, com layout em grupo. Modelos de partida: sozinho,
dev + revisor, dev + QA, leque de leitura, devs em paralelo com worktrees. Entradas: tela do app (sem IA), pedido a um
agente, e automático pelo Narrador quando a preferência "O Narrador pode montar equipes" (em `preferences.rs`) estiver
ligada, passando pelo portão da skill (≥ 2 subtarefas independentes com arquivos disjuntos, verificador com contexto
limpo, ou contexto que não cabe). A decisão e o motivo vão para uma nota (`pesquisa/orquestracao.md` §4).

**O12 · Laço e estagnação.** ✅ (pedido repetido; estagnação sem progresso continua aberta) Perceber o líder repetindo o mesmo pedido ou um ask sem progresso (MAST: repetição é 15,7%
das falhas; Magentic-One replaneja depois de 2 passos parados) e avisar no painel Activity (`pesquisa/orquestracao.md` §3 F7).

**Fora do escopo** (D06): heartbeat obrigatório, `worker_done` exigido, Run/Task/Dispatch,
federação entre máquinas.

---

## E · Detecção de estado declarativa

Origem: [`pesquisa/orca.md`](pesquisa/orca.md) §4 B1.

> Não iniciada. Achado de 2026-10-14: um **shell dentro do tmux** rodando um comando sem saída
> (`sleep 6`) é dado como ocioso em ~1 s, porque com tmux o backend não enxerga o processo em
> primeiro plano (`compute_turn` em `pty.rs`) e a tela parada parece fim de turno. Um ask para
> esse shell volta antes da hora. Corrigir aqui (ex.: perguntar ao tmux `#{pane_current_command}`).
>
> Em andamento. 2026-10-14: shell no tmux corrigido (D10); título da janela capturado e usado,
> com o catálogo do Orca (D11); avaliador `turn_eval` com oráculo, `turn_replay` e teste de
> transcrições reais (D12). Resultados em [`pesquisa/leitor-de-estado.md`](pesquisa/leitor-de-estado.md) §5.
> Falta: regras como dados (JSON), transcrições de Codex/Gemini/OpenCode, onboarding e diálogo de
> confiança como estado próprio, espera de tarefas em segundo plano do Claude.

Trocar as listas fixas de `screen.rs` (`BUSY`, padrões de attention) por regras JSON por agente
(região, regex, prioridade, `requiresQuiet`), partindo dos arquivos do Orca
(`src/main/runtime/agent-state-rules/*.json`, MIT, com atribuição). Capturar o título da janela
(OSC 0/2), que hoje não guardamos e é o sinal mais confiável do Claude Code. Validar cada regra
com o `turn_probe`.

**E5 · Turno digitado direto cai para idle em 1 s** (D31). Em 1 de 7 rodadas do `bench/e2e/relato.sh`, o
leitor de estado foi `running` → `idle` logo depois do Enter e não voltou a `running` enquanto o Claude
trabalhava, e o relato se perdeu. Gravar a sessão (`.cast`), reproduzir com `turn_replay` e medir com o
`turn_eval` antes de mudar `screen.rs` (D12).
> 2026-11-30: concluído (D32, commits 38cb464 e a6631b5). A causa não era o leitor de tela: a tarefa começou antes
> de o app ver o Claude pronto depois do boot. Depois da correção, 12 de 12 rodadas tiveram relato, 9 delas com a
> corrida forçada.

**E6 · `turn_eval` com o Claude Code atual.** O 2.1.332 no tmux não anima mais o glifo do título
(`pesquisa/leitor-de-estado.md` §7). Medir o leitor contra o oráculo com a versão atual, no PTY direto e no tmux,
antes que um turno sem "esc to interrupt" no rodapé e com a tela parada vire um idle falso.
> 2026-11-30: concluído (D33). Claude 2.1.332: 12/12 no PTY direto. No tmux, 12/12 mas ~0,8 s mais lento, porque o
> tmux do app não repassava o título. Agora repassa, e a latência é igual à do PTY direto. O `FINISH_MIN` caiu
> para 4 s, com 8 de 8 relatos no app real. O "0/3 na permissão" era artefato do conf vazio do turn_eval.

---

## P · Ponte com o Orca (experimento)

Origem: [`pesquisa/orca.md`](pesquisa/orca.md) §4 C · decisão D05.

> Não iniciada. Antes: instalar o Orca numa máquina Linux e conferir a saída `--json`.

Nó "Orca" no canvas, só leitura primeiro (`orca worktree ps --json`,
`orca orchestration worker-list --json`); depois `narrater ask` atravessando para terminais do
Orca via `terminal send --enter --wait-submit` + `terminal wait --for tui-idle` + `terminal read`.
Sempre opcional.

---

## V · Visual e uso dos agentes

Origem: [`pesquisa/visual.md`](pesquisa/visual.md).

> Em andamento. 2026-10-14: perfil "Palco" definido em [`design.md`](design.md) (D13–D16); V1
> (tokens), V2 (tiles e arestas) e V3 (moldura em vidro, atalhos fora da barra lateral) aplicados;
> capturas antes/depois em `pesquisa/img/`. 2026-10-15: V4 feito para o Claude via statusline
> (D17) e conexões viraram cordas com física (D18). Falta: uso de Codex e Gemini, modo claro, revisar painéis
> secundários (chat, composer, role manager, paleta) peça por peça. Achado: no boot com tmux, a
> resposta do terminal à consulta DA (`1;2c0;276;0c`) às vezes aparece digitada no prompt.

**V1 · Tokens.** Refazer `src/index.css` em pares superfície/texto, com níveis base × elevado
(canvas, painel, tile, popover), bordas em branco translúcido, texto em quatro níveis e o acento
restrito a estado (seleção, foco, agente trabalhando).

**V2 · Tiles e arestas.** Raio de ~10 px, cabeçalho integrado ao corpo, scrollbar discreta, texto
do cabeçalho ≥ 11 px; arestas discretas que só ganham cor e movimento quando há conversa.

**V3 · Barra lateral e moldura.** Barra lateral e toolbar como camada de controle translúcida
(o equivalente web do material "regular": `backdrop-filter` com blur e luminosidade); atalhos
saem da barra lateral.

**V4 · Uso dos agentes.** Backend lê a porcentagem por CLI (Claude, Codex, Gemini primeiro) no
modelo `usedPercent`/`windowMinutes`/`resetsAt`; o front mostra uma barra fina por janela (5 h,
7 dias) no tile do agente e um resumo na moldura, com cinza < 60%, amarelo < 80%, vermelho acima.
Feito para o Claude (D17). Pendente: Codex (`codex app-server`, `account/rateLimits/read`) e
Gemini (`retrieveUserQuota`).

**E · turn_eval vaza marcadores de sessão.** (Resolvido em 2026-11-30, b14e536: usa `is_inherited_session_var`.) O `turn_eval` remove só 3 variáveis do ambiente do
filho. O Claude medido herdou o id de sessão da sessão que o disparou (o `session_id` da statusline
era o da sessão pai). Usar a mesma lista de `pty.rs` (`is_inherited_session_var`) e medir de novo.

**V5 · Cordas, próximos passos.** Medir a física com dezenas de nós; evitar que uma corda fique
presa entre dois nós próximos (escolher o lado do contorno pelo caminho mais curto); cordas
paralelas entre o mesmo par não podem se sobrepor.

**Achado (V4).** O texto que o vt100 extrai mostra os caracteres de desenho de linha DEC como
`qqqq` nas respostas de `ask`; traduzir o conjunto G0 especial.

---

## F · Novo front, claro e limpo

Origem: [`pesquisa/ades.md`](pesquisa/ades.md) §3 e §4 · decisões D26, D27.

> 2026-11-30: estudo comparativo feito. O protótipo v1 (claro e neutro) foi recusado como genérico; o v2, "a mesa do
> narrador" (D28), foi aprovado e implementado (D29), com verificação pelo `ui:shot` (Dia e Noite).
> - Feitos: F0, F2, F7, e F4 em parte (a seção *Waiting on the narrator* lista quem está em `attention`).
> - Já existia: F5, o cartão do tile abaixo de 0,35 de zoom, agora com nome em serifa e estado narrado.
> - Falta: F3 (medir TUIs reais no Dia); F4 com asks `failed`.
> - Depois, F6 (D31): página do personagem com *The story*, *What changed* e *Checks*, vista no app real
>   (`bench/e2e/relato.sh`). F3 em parte: o Claude Code com tema "light" fica legível no Dia; o tema escuro
>   padrão dele ainda não foi visto.

**F0 · Vocabulário do Narrador.** Trocar os textos da interface pelo vocabulário do `CLAUDE.md` (personagem, cena,
elenco, *the story so far*, *narrate to*, estados narrados), mantendo o termo técnico em tooltips e na CLI.

**F1 · Protótipo.** Uma página com a direção visual (tema claro, caixa "Precisa de você", tile em cartão,
painel do agente) aprovada pelo usuário antes de mexer no código.

**F2 · Tokens com dois temas.** `src/index.css` com os valores claros em `:root` e os escuros em
`[data-theme="dark"]`; seletor Claro/Escuro/Sistema nas preferências. Tirar o hex dos seis componentes
(`ades.md` §3) e o acento por tipo de tile.

**F3 · Terminais claros.** Tema claro do xterm, medido com Claude Code, Codex e OpenCode reais: as cores
das TUIs no fundo claro precisam ficar legíveis (D12). Se não ficarem, os terminais ficam escuros dentro da
moldura clara.
> 2026-11-30: concluído (D34). O tema escuro do Claude no terminal de Dia tinha destaques entre 1,0 e 2,7:1; com
> `minimumContrastRatio: 4.5` do xterm, os mesmos elementos ficam entre 3,9 e 5,0:1 pelo píxel mais escuro.

**F4 · Caixa "Precisa de você".** Topo da barra lateral: agentes em `attention`, asks `failed`, pedidos de
permissão; um clique centraliza o tile.
> 2026-11-30: concluído. *Waiting on the narrator* lista quem está em `attention` (pedido de permissão incluído) e
> os checks `failed` das últimas 2 h ainda não abertos.

**F5 · Zoom semântico.** Abaixo de um zoom em que o texto do terminal fique menor que ~9 px, o tile vira
cartão: nome, estado, última linha útil, fila.

**F6 · Painel do agente.** À direita: Conversa / Mudanças (diff do andar) / Verificação (`--check`), com
"Pronto para juntar".

**F7 · Tipografia.** Piso de 12 px na moldura, 11 px só para meta em maiúsculas; trocar os 54 usos de
8–10 px.

## U · Agentes para uso pessoal

Origem: [`pesquisa/ades.md`](pesquisa/ades.md) §4, itens 9–11 · decisão D26.

**U1 · Relato ao terminar** (substitui a "aprovação antes de agir fora", recusada pelo usuário, D30).
Quando um personagem termina uma tarefa que veio de você (compositor, chat, rotina ou digitada no
terminal), o app registra *X finished the task* em *the story so far*, com o tempo e o que ele disse no
fim (transcript, quando há), e mostra o aviso com *Read the story*.
> 2026-11-30: feito (D30). No app real com Claude Code, 6 de 7 rodadas geraram o relato com o texto do
> transcript (D31). Falta: Codex, e decidir se o relato também vira notificação do sistema quando a janela está
> sem foco.

**U2 · Workspace sem repositório e papéis pessoais.** Workspace sem git (sem andares) e modelos de papel
para tarefas pessoais (redator, pesquisador, assistente).

**U3 · Portal na aba logada do usuário.** Ligar um portal a uma aba já aberta do navegador do usuário (como o
relay do OpenClaw).

## C · A cena a partir da premissa ("orquestrar a orquestração")

Origem: pedido do usuário em 2026-11-30 (cena "Linkedin": modelo digitado, cena vazia, agente que recusou o
LinkedIn por "não ter navegador") · decisão D35.

> 2026-11-30: C1, C2, C3 e C4 feitos e medidos no app real com Claude Code (`bench/e2e/premissa.sh`, 2 rodadas: só
> o Diretor com portal no LinkedIn; Diretor + Reviewer com 3 portais). Falta: C5, C6 e C7.

**C1 · Modelo por escolha.** Chips com os aliases do CLI (`opus`, `sonnet`, `haiku`, `fable` no Claude) e *Other…*;
`normalizeModel` corrige "opus 5.5" já gravado.

**C2 · Set the scene.** A cena vazia pergunta a premissa, o agente Diretor, o modelo, a pasta e *Act without asking*;
o Diretor (Maestro, papel gerado) recebe a deixa quando fica pronto.

**C3 · A página *The premise*.** Premissa, elenco, portais na mesa e *Give a new direction*; numa cena sem Diretor, o
formulário.

**C4 · Navegador sempre à mão.** As skills `narrater` e `narrater-portal` dizem que há portal para qualquer site ou
conta, com login feito pelo narrador.

**C5 · Diretor de outros fornecedores.** Rodar `bench/e2e/premissa.sh` com Codex, Gemini CLI e OpenCode como
Diretor; o papel vai como `AGENTS.md`.

**C6 · Nova direção no app real.** Medir *Give a new direction*: a premissa troca, a nota "Premise" acompanha, o
elenco que sobrou sai (`narrater dismiss`).

**C7 · Login entregue ao narrador.** Quando o Diretor espera um login no portal, a cena entra em *Waiting on the
narrator* com um clique que leva ao portal (hoje há só a notificação do sistema e a frase na resposta).

## I · Ideias das outras ADEs (candidatas, não decididas)

Origem: pesquisa de 2026-12-01, `docs/pesquisa/ades.md` §5 (catálogo completo, com quem tem cada ideia e o
encaixe). Aqui só as que mais contam a história; nenhuma virou decisão ainda, o usuário vai analisar.

**I1 · Roteiro vivo em três páginas.** A premissa (D35) vira *outline → plan → chapters*, cada página aprovada pelo
narrador, e o Diretor mantém o roteiro atualizado enquanto o elenco trabalha (Kiro specs, Augment Intent).

**I2 · O crítico.** Papel que lê o trabalho antes do relato ao terminar (Jules critic, Intent Verifier).

**I3 · Ensaios.** A mesma fala para 2–3 personagens em andares separados; o narrador escolhe a versão
(Cursor best-of-N).

**I4 · Rascunhos anteriores.** Cópia dos arquivos da pasta (snapshot, não imagem) a cada turno num git só do NarraTer (funciona sem repositório), voltar
um personagem ou a cena inteira (Claude Code rewind, Conductor). Escolhida pelo usuário; análise no §6.1.

**I5 · Deixas e cenas recorrentes.** Uma aresta que dispara quando o outro termina; cenas agendadas para uso pessoal
(Kiro hooks, RunMaestro Cue, Codex automations).

**I6 · Narrar em voz alta.** Ditado no *Narrate to* e relato lido em voz.

**I7 · Playbooks.** A cena que deu certo vira receita para a próxima premissa (Devin).

**I8 · Espiar sem entrar.** Cartão ao passar o mouse no elenco: estado, última fala, responder dali (Claude Code
agent view). Escolhida pelo usuário; §6.2.

**I9 · O ledger.** Tokens por fala, por cena e histórico em `ledger.jsonl`; dólar só como estimativa. Escolhida pelo
usuário; §6.3. Gravar primeiro, tela depois.

**I10 · Seguir a história.** A câmera acompanha quem trabalha, sem atrapalhar o narrador (Zed agent following).
Escolhida pelo usuário; §6.4.

> Ordem sugerida (§6.5): I9 gravação → I4 → I8 e I10 → tela do I9.
>
> 2026-12-02: I9 (gravação e tela, D40), I4 (D41), I8 e I10 feitos. Medidos: testes de restauração e de custo no
> backend, `bench/ui/follow.cjs` para a câmera, capturas do `ui:shot` (*rascunhos*, *espiar*). Falta: rascunho
> contra agente real que edita logo no começo do turno (D41, *Revisar se*), poda do depósito de rascunhos e custo de
> outros agentes (Codex).
