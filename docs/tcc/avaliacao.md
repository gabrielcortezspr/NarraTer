# Capítulo 6 (rascunho): avaliação prática

> Rascunho do capítulo de resultados do TCC (D50), escrito em 2026-12-23 a partir da primeira coleta. O método completo
> proposto está em `docs/pesquisa/ide-para-ade.md` §5; aqui está o que foi de fato rodado, com os desvios. Dados por
> rodada em `bench/ide-ade/resultados/2026-12-23/`; tabela e gráficos gerados por `bench/ide-ade/agregar.mjs`
> (`docs/relatorios/dados/aval-ide-ade.csv`). Apresentação: `docs/apresentacao/tcc-andamento.pdf`, seção "Avaliação
> prática".

## 6.1 Pergunta

**Q4.** Mantidos o agente e o modelo, o ambiente (terminal puro ou uma ADE) muda o tempo, o custo e a correção para
concluir a mesma tarefa?

O terminal puro (B1) é o grupo de controle: quase todas as ADEs embrulham o mesmo Claude Code, então comparar cada uma
com ele isola **o efeito do ambiente**, separado do efeito do agente.

## 6.2 Método desta coleta

**Variante autônoma.** O protocolo de `ide-para-ade.md` §5.4 prevê um operador humano com roteiro, gravação de tela e
intervenções por tipo. Esta primeira coleta roda **sem pessoa**: o pedido avisa que ninguém responde durante o
trabalho, e o modo de permissão é o mesmo em todos os braços, **sem aprovação**. Ela mede só o que não depende de
supervisão (tempo, tokens, correção). O que a ADE muda na supervisão fica para as rodadas com operador (§6.6).

| Braço | Ambiente | Como o Claude roda |
|---|---|---|
| B1 | Terminal puro | `claude -p --dangerously-skip-permissions`, sem ADE |
| B2 | T3 Code 0.1.17 | `t3 thread start --provider claudeAgent --wait` (Claude pelo Agent SDK, modo *Full access*, padrão do T3) |
| B3 | Orca 1.4.321 | worktree criado pelo Orca (`orca worktree create`), Claude na TUI num terminal do Orca |
| B4 | NarraTer (`main`, 2026-12-23) | um terminal com Claude no canvas (D22), pedido como prompt inicial |

**Igual em todos.**
- Agente e modelo: Claude Code 2.1.302 com Opus 5.5 (`--model claude-opus-5-5`), esforço padrão.
- O pedido: o texto da tarefa `armazem` da bancada de orquestração (`bench/orquestracao/rodar.py`, abertura
  "solo"), sem citar ferramenta nenhuma, colado igual nos quatro braços (`pedido.txt` em cada rodada).
- Fim: a linha `TAREFA CONCLUIDA` no transcript do Claude, ou 40 min.
- Máquina: Windows 10 19045 (RTX 3080), conta Claude Pro.

**Tarefa.** `armazem`: um repositório Python com quatro pedidos (`docs/PEDIDOS.md`) e quatro reclamações
(`docs/RECLAMACOES.md`). A correção é medida por **46 testes escondidos** (`bench/orquestracao/oculto/test_armazem.py`)
que o agente nunca vê. A solução de referência faz 46/46, e o código inicial faz 12/46 `[medido]`.

**Métricas.**
- Testes escondidos que passam (placar `oculto/placar.py`).
- Tempo do envio do pedido até a linha de fim, pelo carimbo do transcript.
- Tokens processados (entrada + *cache* criado + *cache* lido) e de saída, somados por `message.id` em todos os
  transcripts do Claude com a pasta da rodada.
- Contexto inicial: os tokens de entrada da primeira chamada à API, para separar o contexto fixo de cada ambiente do
  trabalho do agente.

**Ordem.** Um piloto (r0) por braço, descartado. Depois, três blocos com os quatro braços em paralelo, em ordem
sorteada.

### Desvios e incidentes (registrados antes da análise)

1. **Permissão.** A primeira tentativa usou o modo de permissão de cada ferramenta e travou: o Claude parou pedindo
   aprovação sem ninguém para responder. Todos os braços passaram para o modo sem aprovação. Na TUI, o Claude mostra
   uma vez por máquina um aviso desse modo; ele foi aceito pelo roteiro na primeira rodada do Orca, como faria um
   operador.
2. **Orca sem `--agent`.** O `orca worktree create --agent claude` usa a permissão configurada no Orca para o Claude
   ("Use Claude's own settings"), que só se muda pela interface. Por isso o Orca cria o worktree e o Claude sobe num
   terminal do Orca com a mesma linha de comando dos outros braços. Os hooks do Orca continuam acompanhando o agente.
3. **Pasta confiável.** No terminal comum, o Claude pergunta se confia na pasta nova do worktree. O `--agent` do Orca
   e o NarraTer já marcam a pasta; aqui o roteiro aceitou a pergunta. A primeira r1 do Orca ficou 40 min parada nessa
   tela antes da correção (`b3-r1-travou.log`) e foi repetida.
4. **Erro da API.** No piloto do Orca, a resposta da API parou no meio ("response stopped arriving"). O agente ficou
   ocioso até o limite. O roteiro passou a encerrar essas rodadas como "erro de API" depois de 2 min. Não houve outro
   caso nas rodadas válidas.
5. **Repetições do Orca fora do bloco.** A r1 e a terceira rodada do Orca (gravada como r4, porque a pasta da r2
   ficou presa por um terminal aberto) rodaram depois dos blocos, com menos concorrência na API que os outros braços.

## 6.3 Resultados

`[medido]` Mediana (mínimo–máximo) de 3 rodadas por braço; todas as rodadas válidas concluíram.

| Braço | Concluiu | Escondidos | Tempo (min) | Tokens processados (mil) | Saída (mil) | Contexto inicial |
|---|---|---|---|---|---|---|
| B1 terminal puro | 3/3 | 46/46 | 2,7 (2,7–3,2) | 590 (534–648) | 20,5 | 26 mil |
| B2 T3 Code | 3/3 | 46/46 | 3,2 (2,8–3,9) | 878 (767–998) | 22,7 | 46 mil |
| B3 Orca | 3/3 | 46/46 | 2,8 (2,7–2,8) | 699 (630–763) | 19,1 | 41 mil |
| B4 NarraTer | 3/3 | 46/46 | 2,7 (2,6–3,7) | 635 (575–1.075) | 20,1 | 41 mil |

Delta de Cliff contra o B1 (positivo = maior que no terminal puro; |d| ≥ 0,474 é efeito grande):

| Braço | Escondidos | Tempo | Tokens processados |
|---|---|---|---|
| B2 T3 Code | 0,00 | 0,78 | 1,00 |
| B3 Orca | 0,00 | 0,00 | 0,78 |
| B4 NarraTer | 0,00 | −0,11 | 0,33 |

Com n = 3 por braço, o resultado é exploratório. Os deltas descrevem estas rodadas e não sustentam teste de
significância.

## 6.4 Leitura

1. **A correção não mudou** (hipótese H1 de `ide-para-ade.md` §5.1 confirmada nesta tarefa). Todas as rodadas
   concluídas fizeram 46/46. Quem decide a nota é o agente e o modelo, e com o Opus 5.5 a `armazem` ficou **no
   teto**, como já tinha acontecido com a `pedidos` e no estudo de orquestração (D22). `[medido]`
2. **O tempo também não mudou** nas ADEs que rodam o Claude na TUI: Orca e NarraTer ficaram com o terminal puro. O T3
   Code ficou um pouco mais lento (mediana 3,2 contra 2,7 min). `[medido]`
3. **A diferença em tokens vem do contexto fixo de cada forma de rodar o Claude.**
   - `[medido]` A TUI do Claude começa com cerca de 15 mil tokens a mais que o `claude -p`, e o valor é igual no Orca
     e no NarraTer (41 mil contra 26 mil). O T3 Code começa com 46 mil.
   - `[inferido]` Os 5 mil a mais do T3 vêm do *prompt* e das ferramentas MCP que ele acrescenta. Como o contexto é
     relido a cada chamada, esse custo fixo vira +8% (NarraTer), +18% (Orca) e +49% (T3) no total. Ou seja, o custo
     a mais das ADEs de terminal é o da TUI do agente, não o da ADE.
4. **O que as ADEs mudam ficou fora desta medição.** `[inferido]` Sem pessoa e sem aprovação, a variante autônoma não
   vê a supervisão: o estado de cada agente, a aprovação, a revisão do diff, o isolamento do worktree. É nessa camada
   que a literatura e os estudos (`ide-fica-para-tras.md` H6) põem a diferença.
5. **Os incidentes dizem algo sobre as ADEs.** `[observado]` O agente que parou num erro da API ou numa pergunta de
   confiança ficou parado até o limite, porque ninguém estava olhando. É o caso de uso de *Needs you* (NarraTer) e
   "waiting for an answer" (Orca). As ferramentas detectaram o estado: o Orca mostrou "waiting for an answer" no
   `worktree ps`. Mas, numa rodada autônoma, ninguém age.

## 6.5 Ameaças à validade

- **Teto**: a tarefa não separa os braços em correção. Falta uma tarefa difícil ou um repositório real.
- **Amostra pequena** (n = 3) e **concorrência desigual** (as repetições do Orca rodaram fora dos blocos).
- **Sem pessoa**: não mede intervenções, tempo ativo humano nem a qualidade da supervisão.
- **Instrução extra da ADE**: o T3 injeta *prompt* e ferramentas MCP, e as skills instaladas (NarraTer, Orca) entram no
  contexto de todos os braços, porque ficam na configuração global do Claude. Faz parte do braço, mas muda o contexto.
- **Os hooks do Orca** estavam ativos em todas as sessões do Claude da máquina, inclusive nos outros braços.
- **Autor e ferramenta**: quem constrói o NarraTer também o avalia. Mitigação: testes escondidos, mesmo pedido, dados
  e roteiro publicados.
- **Um modelo, um fornecedor, uma máquina** (Windows 10), e ferramentas que mudam toda semana (versões fixadas acima).

## 6.6 Próximos passos

1. **Rodadas com operador**, com aprovação ligada e o roteiro de `ide-para-ade.md` §5.4, medindo intervenções por tipo
   e tempo ativo humano: é aí que se espera ver o efeito das ADEs (H2, H3).
2. **Tarefa fora do teto**: uma tarefa difícil ou uma correção num repositório real, com o teste do PR como oráculo.
3. **Braço IDE** (B0: VS Code com Copilot em modo agente), para fechar a comparação IDE × ADE. Depende de assinatura.
4. **Mais rodadas** (≥ 5 por braço) e a análise completa (Mann–Whitney, delta de Cliff, correção de Holm).

## 6.7 Como reproduzir

```sh
# Windows, com Claude Code, Orca 1.4.321, T3 Code 0.1.17 (npm install t3@0.1.17) e o NarraTer instalados
set AVAL_RUNS=C:\aval
set AVAL_T3=C:\t3run\node_modules\.bin\t3.cmd
node bench/ide-ade/rodar.mjs b1 1        # b1 terminal puro, b2 T3 Code, b3 Orca, b4 NarraTer
node bench/ide-ade/agregar.mjs C:\aval   # tabela, delta de Cliff e docs/relatorios/dados/aval-ide-ade.csv
```
