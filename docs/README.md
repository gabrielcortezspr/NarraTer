# Documentação do NarraTer

Leia X quando Y. Cada fato mora num lugar só; regras permanentes estão no
[`CLAUDE.md`](../CLAUDE.md) da raiz.

## Para quem usa o app

| Arquivo | Leia quando |
|---|---|
| [`../README.md`](../README.md) | Quer saber o que é o NarraTer, como instalar e rodar |
| [`narrater-cli.md`](narrater-cli.md) | Vai usar ou mudar a CLI `narrater`, ou entender o fluxo do `ask` |

## Desenvolvimento

| Arquivo | Leia quando |
|---|---|
| [`estado.md`](estado.md) | Vai começar a trabalhar: onde parou e o próximo passo |
| [`backlog.md`](backlog.md) | Quer saber o que vem depois e o plano de cada etapa |
| [`decisoes.md`](decisoes.md) | Vai mudar algo e quer saber por que está assim |
| [`design.md`](design.md) | Vai mexer na interface: a base "a mesa do narrador" (Dia/Noite, tokens, três vozes, vocabulário, componentes). Carregue também a skill `front` |

## Pesquisa

Estudos de outras ADEs e abordagens (skill `pesquisa`), com o que o NarraTer adota, adapta ou
recusa de cada uma (D25). Um arquivo por assunto.

| Arquivo | Assunto | Data |
|---|---|---|
| [`pesquisa/maestri.md`](pesquisa/maestri.md) | Como o Maestri faz agentes de qualquer fornecedor conversarem; origem do protocolo atual | 2026-10-01 |
| [`pesquisa/orca.md`](pesquisa/orca.md) | Arquitetura do Orca, correlação com o NarraTer; §6 orquestração; §7 como ler a saída do worker além da tela (transcript, cursor) | 2026-10-15 |
| [`pesquisa/leitor-de-estado.md`](pesquisa/leitor-de-estado.md) | Como saber que um agente terminou: CAO (AWS), Orca, o método de medição (`turn_eval`) e os resultados antes/depois | 2026-10-14 |
| [`pesquisa/agent-teams.md`](pesquisa/agent-teams.md) | Agent Teams do Claude Code: caixa de correio, lista de tarefas com dependências, resposta final empurrada; o que reaproveitar sem quebrar a D01 | 2026-10-15 |
| [`pesquisa/comparacao-versoes.md`](pesquisa/comparacao-versoes.md) | Benchmark de orquestração entre versões (A–D): tokens, contexto, tempo e trabalho feito; relatório em `relatorios/orquestracao-versoes.pdf` | 2026-10-15 |
| [`relatorios/equipe-ou-sozinho.pdf`](relatorios/equipe-ou-sozinho.pdf) | Teste desenhado para a equipe ganhar (tarefa `armazem`, 4 módulos independentes): sozinho × equipe paralela × dev + revisor; previsões da literatura contra o medido | 2026-10-16 |
| [`relatorios/quando-orquestrar.pdf`](relatorios/quando-orquestrar.pdf) | Quando orquestrar agentes não compensa: literatura (Kim et al., Vals.ai, Cognition, MAST) e o braço "sozinho" do benchmark (1 terminal: 2,5× mais rápido, 7× menos tokens, mesma nota) | 2026-10-16 |
| [`pesquisa/orquestracao.md`](pesquisa/orquestracao.md) | Estado da arte em orquestração multiagente (MAST, Anthropic, Cognition, Kim et al., Vals.ai), falhas do nosso método e o desenho do gerador de equipes | 2026-10-16 |
| [`pesquisa/ades.md`](pesquisa/ades.md) | Comparação técnica e visual de ADEs (Maestri, Orca, Conductor, Codex, Antigravity, Air, Warp, Cowork, OpenClaw…), diagnóstico visual medido do NarraTer, o que entra no novo front e (§5) o catálogo de features que elas têm e o NarraTer não | 2026-12-01 |
| [`pesquisa/t3code.md`](pesquisa/t3code.md) | Arquitetura do T3 Code, correlação com o NarraTer e a grade do TCC | 2026-12-23 |
| [`pesquisa/ide-para-ade.md`](pesquisa/ide-para-ade.md) | A passagem da IDE para a ADE: linha do tempo, literatura, outras ADEs open source, grade de critérios e o método da avaliação prática (D50) | 2026-12-23 |
| [`pesquisa/ide-fica-para-tras.md`](pesquisa/ide-fica-para-tras.md) | Por que a IDE fica para trás (hipóteses testadas), a onda das ferramentas abertas (estrelas e ritmo de lançamento medidos, ACP, AAIF), para onde vai e onde o NarraTer entra; argumentos para o TCC | 2026-12-23 |
| [`pesquisa/visual.md`](pesquisa/visual.md) | Visual: HIG da Apple, tokens do Orca, Maestri, diagnóstico do NarraTer e de onde vem a porcentagem de uso de cada CLI | 2026-10-14 |

## TCC

| Arquivo | Leia quando |
|---|---|
| [`tcc/sumario.md`](tcc/sumario.md) | Vai escrever o TCC (D50, da IDE à ADE): pergunta, sumário e o que já existe para cada capítulo |
| [`tcc/avaliacao.md`](tcc/avaliacao.md) | Rascunho do capítulo 6: a avaliação prática (mesmo agente em terminal puro, T3 Code, Orca e NarraTer), método, desvios, resultados e leitura |

## Apresentações

| Arquivo | Leia quando |
|---|---|
| [`apresentacao/tcc-andamento.pdf`](apresentacao/tcc-andamento.pdf) | Vai apresentar o TCC: da IDE à ADE (D50), a transição e por que a IDE fica para trás, a grade comparativa (NarraTer, Orca, T3 Code), o estudo de caso do NarraTer e a avaliação prática com resultados. Fonte `.tex` ao lado; gráficos leem `relatorios/dados/` |
| [`apresentacao/ferramenta-e-testes.pdf`](apresentacao/ferramenta-e-testes.pdf) | Vai explicar como o NarraTer é feito (arquitetura, terminal, `ask`, `recruit`, `team create`), como se usa e como os testes evoluíram |
