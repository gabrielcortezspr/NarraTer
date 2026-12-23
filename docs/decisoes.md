# Registro de decisões

Por que o NarraTer é como é. Uma entrada por decisão que teve **alternativa real**. Se não havia
escolha, não é decisão. O registro também serve de base para relatório técnico ou artigo: cada
afirmação precisa poder ser conferida por quem não estava na sessão.

**Este arquivo só cresce.** Nunca reescreva uma entrada: decisão revista ganha entrada nova que
cita a antiga. O histórico de mudança de ideia também é informação.

## Formato (a partir de D09; D01–D08 migradas no mesmo dia, ver D09)

Cada entrada tem seis campos:

- **Contexto**: o problema, sem a solução.
- **Decisão**: o que fizemos.
- **Alternativas consideradas**: cada uma com o motivo concreto de ter sido recusada. É o campo que
  impede alguém de "consertar" a decisão sem saber por que ela existe.
- **Evidência**: o que sustenta a escolha. Cada item tem um rótulo:
  - `[medido]` número obtido por um método descrito e reproduzível (comando, máquina, repetições);
  - `[observado]` comportamento visto num teste ou execução, com o cenário;
  - `[citado]` fonte com caminho, versão ou commit (código, documentação, mensagem de commit);
  - `[inferido]` raciocínio sem medição. Vale, mas é a evidência mais fraca, e o texto diz isso.
- **Consequência**: o que isso custou ou travou.
- **Revisar se**: a condição observável que invalidaria a decisão. Uma decisão sem essa condição
  não pode ser refutada.

## Índice por área

| Área | Decisões |
|---|---|
| Comunicação entre agentes | D01, D02, D06, D08, D20, D21, D24 |
| Leitor de estado | D10, D11, D12 |
| Persistência | D07 |
| Uso dos agentes | D17, D40 |
| CLI e distribuição | D03 |
| Escopo do produto | D04, D05, D25, D26 |
| Processo | D09, D19 |
| Orquestração | D22, D23 |
| Design | D13, D14, D15, D16, D18, D27, D28, D29, D36, D37, D38, D42 |
| Uso pessoal e relato | D30, D31 |
| Segurança (voltar atrás) | D41 |

---

## D01 · O terminal é a API universal; o agente não precisa cooperar

`2026-10-01` · comunicação · commit `dcf3aaf` · mecânica em `src-tauri/src/screen.rs` e `ipc.rs`; estudo em [`pesquisa/maestri.md`](pesquisa/maestri.md) · *reconstruída em 2026-10-14 a partir dos commits*

**Contexto.** Entre 2026-07-05 e 2026-07-13 o NarraTer usou um protocolo cooperativo: o ask
entregava `[narrater de X #id]` e esperava o alvo responder com `narrater reply <id>` ou a tool MCP
`reply_message`, o fim do turno vinha de um *Stop hook* e as instruções iam por
`--append-system-prompt` e `--mcp-config`.

**Decisão.** Ler o estado do turno da tela renderizada (vt100 headless por PTY), entregar o prompt
quando o alvo está ocioso e devolver a tela no fim do turno. Instruções por skills e por
`CLAUDE.md`/`AGENTS.md`. MCP e hooks removidos.

**Alternativas consideradas.**
- *Manter o protocolo cooperativo* (resposta por ID, hooks, MCP), que é o modelo do Orca: recusada
  porque só funcionava com quem conhece o protocolo; um alvo que não conhece o `#id` deixa o ask
  travado até o timeout.
- *Cooperativo com uma camada por fornecedor* (flags e hooks específicos de cada CLI): recusada
  porque o custo cresce com cada fornecedor e quebra quando uma CLI muda.

**Evidência.**
- `[citado]` `bb49171` (resposta por `#id`) e `e13adc9` (idle por hook) implementaram o modelo
  cooperativo; a mensagem de `dcf3aaf` registra que "na prática só funcionava com o Claude Code".
- `[observado]` estudo do Maestri 0.19.4 rodando no Linux (`pesquisa/maestri.md` §1): o ask lê a
  tela e funciona com agentes de fornecedores diferentes sem flag nenhuma.
- `[citado]` o Orca, que é cooperativo, gasta boa parte da skill de orquestração tratando o worker
  que não segue o contrato (`skill-guides/orchestration.md`, seção "Canonical supervised loop",
  versão 1.4.214).
- Não há medição da taxa de falha do modelo cooperativo com agentes não Claude; a evidência da
  falha é a experiência registrada no commit.

**Consequência.** Qualquer agente que roda shell participa. Em troca, a resposta é a tela (sem
estrutura, limitada ao que cabe nela) e a detecção de turno depende de heurísticas que precisam
ser testadas contra cada CLI (`turn_probe`).

**Revisar se:** a detecção pela tela errar com frequência num agente que importa (medir com
`turn_probe` e com asks reais), ou se surgir um padrão de hooks adotado pela maioria das CLIs.

## D02 · Criar uma aresta não notifica os agentes

`2026-07-13` · comunicação · commit `18b4163` · `resolve_target` em `src-tauri/src/ipc.rs` · *reconstruída em 2026-10-14*

**Contexto.** Cada aresta nova enfileirava uma notificação de sistema nos dois agentes, e cada uma
auto-submetia um turno, gastando tokens mesmo sem nenhuma mensagem trafegar.

**Decisão.** A aresta só atualiza a tabela de rotas do backend. O agente descobre os colegas na
hora de mandar (`narrater list`) e o backend valida cada envio.

**Alternativas consideradas.**
- *Avisar os agentes ao conectar*: recusada pelo custo de um turno por agente a cada aresta.
- *Avisar só no próximo turno do agente, sem auto-submeter*: não foi implementada; dependeria de
  injetar texto no prompt de um agente que pode estar trabalhando.

**Evidência.**
- `[citado]` a mensagem de `18b4163` descreve o turno auto-submetido por aresta.
- `[inferido]` o custo em tokens não foi medido; o argumento é que um turno sem tarefa é gasto
  puro.

**Consequência.** Conectar é gratuito. Os agentes não têm a topologia na memória e precisam
consultar `list`; as skills dizem isso explicitamente.

**Revisar se:** agentes errarem destinatário ou deixarem de delegar por não consultar `list`.

## D03 · A CLI `narrater` é um binário Rust, não um script Python

`2026-10-08` · CLI · commit `ea446c6` · `src-tauri/src/bin/narrater-cli/` · *reconstruída em 2026-10-14*

**Contexto.** A CLI é chamada pelos agentes a cada ask, check e note. O script Python dependia de
um Python no sistema e em cada workspace remoto.

**Decisão.** Reescrever em Rust só com `std` + `serde_json`, com os mesmos comandos e mensagens.

**Alternativas consideradas.**
- *Manter o Python*: mais fácil de editar, mas mais lento e com uma dependência de runtime.
- *Shell script com curl*: é o que os workspaces remotos usam (`assets/narrater-remote.sh`); não
  serve localmente porque a CLI fala com um socket Unix e precisa montar JSON.

**Evidência.**
- `[medido]` segundo `ea446c6`: ~2 ms por chamada contra ~58 ms do Python. O método (máquina,
  repetições) não foi registrado no commit; a medição não pode ser reproduzida exatamente.
- `[observado]` paridade conferida com 103 linhas de comando contra o CLI Python (payload, stdout,
  stderr e exit code), segundo `ea446c6`.

**Consequência.** Um binário a mais no build (`beforeDevCommand` compila a CLI antes do app).
Mudança na CLI exige recompilar.

**Revisar se:** a CLI precisar rodar onde não há binário compilado para a arquitetura.

## D04 · Sem portais Android; o foco é agentes em terminais no PC

`2026-10-12` · escopo · commit `0812446` · *reconstruída em 2026-10-14*

**Contexto.** Os portais de dispositivo (adb, emulador, tile de toque) puxavam dependências e
manutenção para fora do núcleo do produto.

**Decisão.** Remover os portais Android, a skill `narrater-portal-devices` e as dependências
`image` e `roxmltree`.

**Alternativas consideradas.**
- *Manter como recurso secundário*: recusada pelo custo de manutenção numa área sem uso no foco
  atual.

**Evidência.**
- `[citado]` mensagem de `0812446`.
- `[inferido]` é um julgamento de escopo, sem medição de uso.

**Consequência.** Menos superfície. O app apaga a skill antiga onde a encontrar
(`RETIRED_SKILLS` em `ipc.rs`).

**Revisar se:** o fluxo de trabalho com apps mobile voltar a ser um caso de uso principal.

## D05 · Não fundir o NarraTer com o Orca; trazer as ideias

`2026-10-14` · escopo · commits `4c144b5`, `4a14591` · estudo em [`pesquisa/orca.md`](pesquisa/orca.md)

**Contexto.** O Orca (MIT) resolve o mesmo problema e tem uma camada de orquestração madura. A
ideia era juntar os dois projetos.

**Decisão.** Manter os códigos separados. Portar ideias e, como experimento opcional, falar com
uma instância do Orca pela CLI `--json` dele.

**Alternativas consideradas.**
- *Fork do Orca com o canvas dentro*: recusada pelo tamanho e pelo ritmo de mudança (evidência
  abaixo); manter o fork custaria mais que o próprio NarraTer.
- *NarraTer embutido no Orca*: stacks incompatíveis (Electron/TypeScript contra Tauri/Rust).
- *Contribuir um canvas para o Orca*: possível pela licença, mas seria uma feature enorme num
  código com regras rígidas, e o NarraTer perderia a topologia como permissão.

**Evidência.**
- `[medido]` linhas de código, contadas em 2026-10-14 com `find … | xargs cat | wc -l`: Orca
  (commit `dd4d0fa5`, `src/`, `.ts`/`.tsx` sem testes) 2.077.207; NarraTer 11.588 de Rust +
  9.183 de TypeScript. Razão de cerca de 100×.
- `[citado]` o README do Orca diz "we ship daily"; não medimos a cadência de releases.
- `[citado]` `package.json` do Orca: Electron 43, React 19, node-pty.

**Consequência.** O NarraTer mantém a identidade (canvas, topologia, zero cooperação). Uma ponte
com o Orca, se vier, depende de uma CLI de terceiros que muda rápido e precisa ser opcional.

**Revisar se:** o Orca publicar uma API de extensão estável, ou se o NarraTer passar a precisar
de uma parte grande do que o Orca já tem (editor, review de diff, integrações).

## D06 · Na orquestração, cooperação é opcional e melhora o resultado; nunca é exigida

`2026-10-14` · comunicação · estudo em [`pesquisa/orca.md`](pesquisa/orca.md) §6 · plano em [`backlog.md`](backlog.md) etapa O

**Contexto.** O estudo do Orca mostrou o que perdemos com o ask só observado: nada era durável, a
resposta não tem estrutura nem sucesso/falha, o líder fica bloqueado e pergunta do worker se
confunde com resposta.

**Decisão.** Trazer a durabilidade e o modelo de eventos (ask assíncrono, `wait`, asks
persistidos) sem pedir nada ao agente, e oferecer mensagens tipadas (`done`, `question`, `reply`)
como caminho opcional: se o agente usar, o resultado fica estruturado; se não usar, a tela vale.

**Alternativas consideradas.**
- *Adotar o contrato do Orca* (Run/Task/Dispatch, heartbeat e `worker_done` obrigatórios):
  recusada porque é o modelo cooperativo abandonado em D01.
- *Não mudar nada*: recusada pelas perdas listadas no contexto.

**Evidência.**
- `[citado]` contrato do worker do Orca: `skill-guides/orchestration/references/worker-contract.md`
  e `src/main/runtime/orchestration/preamble.ts` (versão 1.4.214).
- `[observado]` D01: a experiência de julho com resposta obrigatória por ID.
- `[inferido]` que mensagens tipadas opcionais vão melhorar a qualidade das respostas ainda não
  foi testado; é a hipótese da etapa O3.

**Consequência.** Duas fontes para o fim de um ask (tela ou mensagem tipada), e o backend precisa
decidir qual vale quando chegam as duas.

**Revisar se:** na O3, os agentes ignorarem as mensagens tipadas na maioria dos casos (não
compensam), ou se a tela e a mensagem tipada divergirem com frequência.

## D07 · Asks persistidos em JSON Lines, não em SQLite

`2026-10-14` · persistência · commit `95fb11a` · mecânica em `src-tauri/src/asks.rs` · etapa O2 do [`backlog.md`](backlog.md)

**Contexto.** A etapa O2 pedia asks duráveis, e o plano (vindo do Orca, que usa SQLite com
migrações) falava em `rusqlite`.

**Decisão.** Um arquivo `~/.config/narrater/asks.jsonl`, uma linha por mudança de estado (a última
linha de um id vale), compactado na carga para os 500 mais recentes e reescrito por arquivo
temporário + rename. Os registros ficam num `HashMap` em memória.

**Alternativas consideradas.**
- *SQLite via `rusqlite`*: recusada por trazer dependência C, tempo de compilação e migrações de
  schema para um dado que cabe na memória (evidência abaixo).
- *Um JSON inteiro reescrito a cada mudança* (como as cenas): recusada porque cada mudança de
  estado reescreveria até 4 MB.

**Evidência.**
- `[medido]` bancada `asks_bench` (`cargo test --release asks_bench -- --ignored --nocapture`),
  Xeon 2,8 GHz com 4 vCPUs, 3 rodadas: pior caso de 2.000 linhas com respostas de 8 KB (16,8 MB)
  carrega e compacta em 100–110 ms, para 4,2 MB com 500 registros; gravar um registro custa
  7,7–7,9 µs.
- `[medido]` uso real no teste ponta a ponta: 10 linhas, 3,6 KB.
- `[citado]` chat, rotinas, links e cenas já persistem em JSON em `~/.config/narrater/`
  (`chat.rs`, `routines/mod.rs`, `names.rs`, `scene.rs`).

**Consequência.** Sem consultas ad hoc nem transações. Um ask em andamento quando o app para volta
como `unknown`, nunca com um desfecho inventado.

**Revisar se:** a carga passar de ~1 s no uso real, se precisarmos de consultas entre asks (ex.:
dependências entre tarefas, etapa O8), ou se dois processos precisarem escrever no arquivo.

## D08 · Todo ask roda em segundo plano; `wait` sem ids só coleta os `--no-wait`

`2026-10-14` · comunicação · commit `95fb11a` · `start_ask`/`run_ask` em `src-tauri/src/ipc.rs` e `AskStore::wait` · etapa O1

**Contexto.** O ask síncrono prendia o líder até o alvo terminar, e se a ferramenta de shell do
líder estourasse o tempo, o resultado se perdia.

**Decisão.** Todo ask vira um registro e roda numa task em segundo plano; o `ask` síncrono é
`--no-wait` + espera pelo próprio id e imprime o mesmo que antes. Um `wait` sem ids devolve só os
asks `--no-wait` ainda não coletados, um por chamada; `wait <id>` devolve qualquer ask do chamador.

**Alternativas consideradas.**
- *Dois caminhos separados, síncrono e assíncrono*: recusada porque duplicaria a lógica de entrega
  e o síncrono continuaria perdendo o resultado em timeout.
- *`wait` sem ids coletando também os síncronos*: recusada porque o líder receberia de novo
  respostas que já viu.
- *Eventos empurrados para o terminal do líder* (digitar o resultado quando chega): recusada
  porque interromperia o turno do líder e repetiria o custo da D02.

**Evidência.**
- `[observado]` teste ponta a ponta em 2026-10-14 (app real sob Xvfb, três shells conectados):
  o `wait` devolveu primeiro o ask mais curto (~2,8 s) e depois o mais longo; `wait --timeout 1`
  listou o pendente; `wait <id>` retomou; `--all` devolveu os dois; após matar e reiniciar o app,
  o ask em andamento voltou como `unknown`.
- `[observado]` `cargo test`: 79 testes da biblioteca e 6 da CLI passando, incluindo
  `wait_any_returns_the_first_to_finish_and_collects_it` e `wait_all_and_explicit_ids`.
- `[inferido]` o backend não sabe se a resposta de um ask síncrono chegou ao chamador; por isso
  ela não entra na fila do `wait` sem ids.

**Consequência.** Um líder cujo shell foi morto acha o id em `narrater asks` e coleta com
`wait <id>`.

**Revisar se:** agentes perderem respostas de asks síncronos com frequência (sinal para o
backend confirmar a entrega ao chamador).

## D09 · Toda decisão tem evidência classificada e uma condição de revisão

`2026-10-14` · processo · `docs/decisoes.md`, skills `encerrar` e `pesquisa`, `CLAUDE.md`

**Contexto.** O projeto precisa de margem para explicação científica: cada escolha deve poder ser
justificada e contestada por quem não participou da sessão. O formato anterior (contexto, decisão,
uma alternativa, consequência) não separava o que foi medido do que foi suposto.

**Decisão.** Formato de seis campos com evidência rotulada (`[medido]`, `[observado]`,
`[citado]`, `[inferido]`) e "Revisar se". D01–D08 foram migradas para o novo formato no mesmo dia
em que o arquivo foi criado, sem mudar nenhuma decisão; a regra de só acrescentar vale daqui em
diante.

**Alternativas consideradas.**
- *Manter D01–D08 no formato antigo e adicionar entradas de complemento*: recusada porque o
  arquivo tinha horas de vida e entradas duplicadas atrapalhariam a leitura.
- *Exigir medição em toda decisão*: recusada porque decisões de escopo ou de produto nem sempre
  são mensuráveis; o rótulo `[inferido]` deixa isso explícito em vez de esconder.

**Evidência.**
- `[citado]` pedido do usuário na sessão de 2026-10-14.
- `[observado]` a migração expôs lacunas: D03 cita uma medição sem método, D02 e D04 não têm
  medição, e D07 ganhou uma bancada reproduzível que antes não existia.

**Consequência.** Registrar uma decisão leva mais tempo, e uma decisão sem evidência fica marcada
como tal.

**Revisar se:** o custo do formato fizer decisões deixarem de ser registradas.

## D10 · Shell no tmux: primeiro plano lido do /proc, e job rodando conta como atividade

`2026-10-14` · leitor de estado · `foreground_busy`/`tmux_pane_pid` em `src-tauri/src/screen.rs`, `compute_turn` em `src-tauri/src/pty.rs` · estudo em [`pesquisa/leitor-de-estado.md`](pesquisa/leitor-de-estado.md) §5

**Contexto.** Os terminais persistentes rodam dentro do tmux. Ali o primeiro plano do PTY é o
cliente tmux, e o app só olhava a tela: um comando silencioso (`sleep`) parecia fim de turno e o
ask voltava antes da hora.

**Decisão.** Para shell local no tmux, pegar o pid do shell do painel (`tmux display-message
#{pane_pid}`, uma vez, com nova tentativa a cada 2 s se falhar) e ler `/proc/<pid>/stat`: há job
em primeiro plano quando o `tpgid` do terminal difere do grupo do shell. E, para todo shell,
enquanto há job em primeiro plano a tela é marcada como ativa: o turno só assenta 0,6 s depois de o
job acabar e o prompt ser redesenhado.

**Alternativas consideradas.**
- *`#{pane_current_command}` do tmux a cada tick*: um processo novo a cada 200 ms por terminal, e
  o nome do comando não diz se é o shell esperando ou um job (ex.: `bash` rodando um script).
- *Só ler o primeiro plano, sem marcar atividade*: medido, deixou 4/15 retornos prematuros de
  2–3 ms, no instante entre o fim do job e o redesenho do prompt.
- *Desligar o tmux para shells*: perderia a persistência dos terminais.

**Evidência.**
- `[medido]` `turn_eval`, tmux com comando silencioso e com rajada + silêncio: antes 6/6
  prematuros (−2,2 s e −3,2 s); depois 0/20, latência 603–802 ms (Fisher exato, p ≈ 4,3×10⁻⁶).
- `[medido]` só lendo o primeiro plano: 4/15 prematuros de 2–3 ms em `tmux-burst-then-silent`.
- `[observado]` app real sob Xvfb: `narrater ask` para um shell no tmux com `sleep 6; echo …`
  passou a durar ~7,2 s e devolver a saída (antes voltava em ~1 s, sem ela), 3/3.
- `[citado]` `proc(5)`: o campo 8 de `/proc/<pid>/stat` é o `tpgid`, o grupo em primeiro plano do
  terminal do processo.

**Consequência.** Shells remotos (SSH/Docker) continuam só com a tela, porque o `/proc` é local.
Um ask para shell passa a demorar, no máximo, ~0,8 s além do fim real.

**Revisar se:** surgir shell local em que o `tpgid` não reflita o job (ex.: um multiplexador
dentro do tmux), ou se o atraso de 0,6 s após o job pesar em fluxos com muitos comandos curtos.

## D11 · O título da janela entra no leitor; menu + título em repouso bastam para "attention"

`2026-10-14` · leitor de estado · `title_signal` e `classify` em `src-tauri/src/screen.rs` · estudo em [`pesquisa/leitor-de-estado.md`](pesquisa/leitor-de-estado.md) §1.2 e §5

**Contexto.** O leitor só olhava o conteúdo da tela e exigia 1,2 s de tela parada. Isso atrasava
toda resposta do Claude em ~1,3 s e, quando o Claude pisca um marcador durante o diálogo de
permissão, impedia de vez a detecção.

**Decisão.** Guardar o título (OSC 0/2) e usá-lo com o catálogo de glifos do Orca: spinner
(braile, `◐◑◒◓`, `✦`, `⏲`) = trabalhando; `✋` = permissão; `✳`/`◇` = em repouso. Com título em
repouso e rodapé sem marca de trabalho, o turno assenta em 0,4 s em vez de 1,2 s; com título em
repouso e menu de aprovação na tela, é `attention` na hora, sem exigir tela parada. Mudança de
título conta como atividade. Sem glifo conhecido, tudo segue como antes.

**Alternativas consideradas.**
- *Ignorar mudanças pequenas da tela (uma célula piscando)*: resolveria a piscada, mas spinners
  de uma célula também significam trabalho; um agente sem outro sinal passaria a parecer ocioso.
- *Estado "pronto" pegajoso como o CAO*: estabiliza a exibição, mas não resolve a detecção (a tela
  nunca chegava a "pronto").
- *Usar os hooks do Claude no app*: exato, mas contraria a D01.
- *Só o título, sem o rodapé*: o título fica `✳` também no diálogo de permissão; sozinho não
  distingue repouso de espera por aprovação.

**Evidência.**
- `[medido]` `turn_eval` com Claude Code 2.1.299 (`haiku`), turnos normais: antes n=9, 1.294–2.112
  ms (mediana 1.355); depois n=15, 466–670 ms (mediana 551), 0 prematuros (Mann–Whitney exato,
  p ≈ 1,5×10⁻⁶).
- `[medido]` permissão: antes 0/3 detectados em 180 s; depois 3/3, 103–222 ms após o
  `PermissionRequest`.
- `[observado]` títulos `✳ …` / `◐ …` / `◑ …` nas transcrições; piscada de 0,6 s em 3 execuções
  e ausente em 11 (causa não identificada).
- `[observado]` `tests/turn_transcripts.rs`: o leitor antigo falha em todas as 6 transcrições
  (1,3 s de atraso; 24,8 s com a piscada) e o novo passa em todas.
- `[citado]` glifos: Orca `src/shared/agent-title-glyphs.ts` (1.4.214). Os de Gemini, braile e
  `✋` **não foram verificados** aqui.

**Consequência.** O leitor passa a depender, para o Claude, de um detalhe da TUI que pode mudar
entre versões; as transcrições de teste denunciam isso. A tela continua sendo a base para
qualquer agente sem título conhecido.

**Revisar se:** uma versão nova do Claude Code mudar os glifos (o teste de transcrições falha),
ou se aparecer `attention` falso com título em repouso e uma lista numerada "1. Yes…" numa
resposta comum.

## D12 · O leitor de estado é medido contra um oráculo, e transcrições reais viram teste

`2026-10-14` · leitor de estado / processo · `src-tauri/examples/turn_eval.rs`, `turn_replay.rs`, `tests/turn_transcripts.rs`, `tests/transcripts/`

**Contexto.** As heurísticas eram testadas contra telas escritas à mão e pelo `turn_probe`, sem
número de acerto. Não havia como dizer se uma mudança melhorava ou piorava.

**Decisão.** Um avaliador que roda programas reais e compara o leitor com um oráculo independente
(timestamp do próprio comando; hooks `Stop` e `PermissionRequest` do Claude, só no avaliador).
Cada execução grava a saída bruta; algumas gravações viram fixtures com o momento do oráculo, e um
teste de integração as reproduz exigindo: não prematuro, latência ≤ 1 s e estado esperado.

**Alternativas consideradas.**
- *Continuar só com testes de tela escritos à mão*: não pegaram a piscada nem o atraso de 1,3 s.
- *Rotular o fim do turno à mão nas gravações*: mais lento e subjetivo que um hook que dispara no
  evento real.
- *Hook `Notification` como oráculo da permissão*: medido, chega ~5,9 s depois do diálogo.

**Evidência.**
- `[observado]` o avaliador encontrou três problemas que os testes existentes não viam: shell no
  tmux, piscada no diálogo de permissão e o oráculo errado da permissão.
- `[observado]` o teste de transcrições distingue os dois leitores (antigo falha, novo passa).

**Consequência.** Toda regra nova que lê a tela de uma CLI deve vir com uma transcrição em
`tests/transcripts/`. Medir o Claude gasta chamadas de modelo (pequenas, com `haiku`).

**Revisar se:** o oráculo de alguma CLI não existir (sem hooks); aí a referência terá de ser
rotulada à mão, e o método precisa dizer isso.

## D13 · Perfil de design "Palco": moldura neutra, cor só para estado

`2026-10-14` · design · perfil em [`design.md`](design.md) · estudo em [`pesquisa/visual.md`](pesquisa/visual.md)

**Contexto.** O front era percebido como duro. O violeta saturado aparecia em logo, seleção,
arestas, rótulos, atalhos e minimapa; os níveis de fundo quase não se distinguiam; o texto
apagado não passava no contraste mínimo. Orca e Maestri, que o usuário usou como referência,
seguem a HIG da Apple.

**Decisão.** Um perfil com metáfora própria ("o canvas é um palco, os terminais são personagens,
as arestas são falas") e seis regras: a moldura recua; cor é estado; profundidade por luz (base →
elevado → flutuante); vidro só na camada de controle; movimento só quando algo acontece;
legibilidade primeiro. Tokens únicos em `src/index.css`, nunca hex nos componentes.

**Alternativas consideradas.**
- *Copiar o Orca*: monocromático puro funciona para uma IDE de abas, mas o NarraTer é um grafo; sem
  nenhuma cor o usuário perde a leitura de quem está trabalhando à distância.
- *Manter o visual e só ajustar valores*: a cor como decoração era o problema de fundo, não o tom.
- *Imitar o Liquid Glass em tudo*: a própria HIG proíbe na camada de conteúdo ("Don’t use Liquid
  Glass in the content layer").

**Evidência.**
- `[citado]` HIG (dark-mode, materials, color, typography) e `docs/STYLEGUIDE.md` do Orca.
- `[medido]` contraste WCAG (script em Python, sRGB): texto apagado antigo `#6b7280` 3,52:1 e
  `#555` 2,28:1 sobre o tile; tokens novos `--text-3` 5,22:1 e `--text-2` ≥ 6:1.
- `[medido]` cores fixas nos componentes: 440 classes com hex trocadas por tokens; restam só
  paletas que são dados (cores que o usuário escolhe).
- `[observado]` capturas antes/depois em `docs/pesquisa/img/`.
- `[inferido]` "mais bonito e intuitivo" não foi medido com usuários.

**Consequência.** Componentes novos precisam seguir `docs/design.md`. Não há modo claro ainda (a
HIG recomenda os dois).

**Revisar se:** usuários não distinguirem estados à distância, ou se o modo claro for pedido
(os tokens já estão em um lugar só para isso).

## D14 · O acento é um violeta contido (#8f7cff), não monocromático

`2026-10-14` · design · `--accent` em `src/index.css`

**Contexto.** O violeta era a identidade do NarraTer, mas usado em tudo.

**Decisão.** Manter um violeta como "o narrador", mais claro e menos saturado (`#8f7cff`, e
`#b0a4ff` quando é texto), restrito a seleção, foco, agente trabalhando e fala atravessando.

**Alternativas consideradas.**
- *Monocromático (Orca)*: perde a identidade e o sinal de "trabalhando" no grafo.
- *Manter `#8b5cf6`*: como texto sobre o popover dá 4,3:1, abaixo do mínimo; o novo dá 6,4:1
  (`--accent-text`).
- *Azul do sistema da Apple*: confundiria com links e com a identidade do Gemini.

**Evidência.**
- `[medido]` `#8f7cff` sobre o palco 6,08:1; `#b0a4ff` 8,99:1 (palco) e 6,37:1 (popover).
- `[observado]` captura ativa: os agentes trabalhando ficam visíveis à distância.

**Consequência.** O violeta deixa de marcar papéis, atalhos e arestas em repouso.

**Revisar se:** o violeta confundir com a cor de identidade de algum agente novo.

## D15 · A fonte da interface continua Inter

`2026-10-14` · design · `tailwind.config.js`, `src/index.css`

**Contexto.** A HIG usa SF Pro e o Orca usa Geist.

**Decisão.** Manter Inter Variable (já embarcada), com corpo de 13 px e tracking levemente
negativo, e JetBrains Mono no terminal.

**Alternativas consideradas.**
- *SF Pro*: `[inferido]` a licença da Apple restringe o uso às plataformas Apple; não foi
  verificada aqui, e por isso não entra.
- *Geist*: dependência nova sem ganho claro sobre a Inter.
- *Fonte do sistema*: no Linux varia entre distribuições (Cantarell, Ubuntu, DejaVu), quebrando a
  consistência.

**Evidência.** `[citado]` HIG typography (macOS: corpo 13 pt, mínimo 10 pt); `[inferido]` a Inter
tem métricas próximas da SF Pro.

**Consequência.** Nenhuma dependência nova.

**Revisar se:** surgir uma fonte com licença livre mais próxima da SF Pro, ou se a Inter não
renderizar bem no WebKitGTK em alguma distribuição.

## D16 · No grafo, arestas em repouso não têm rótulo; o movimento conta o que acontece

`2026-10-14` · design · `src/components/AgentPipeEdge`, `AgentNoteEdge`, `src/index.css`

**Contexto.** Cada aresta tinha um rótulo fixo ("agent pipe", "agent→note"), brilho e tracejado
violeta sempre ligados.

**Decisão.** Aresta agente ↔ agente: curva fina neutra em repouso; acende com fluxo lento quando
um lado trabalha; um cometa de luz atravessa quando uma mensagem passa; chip amarelo com o número
da fila; no hover, "A ↔ B". Aresta agente → nota: tracejado discreto, sem animação. Alças de
conexão só aparecem no hover do nó.

**Alternativas consideradas.**
- *Rótulo sempre visível (antes)*: com muitas arestas vira ruído e esconde o que mudou.
- *Cor de identidade nas arestas*: misturaria identidade com estado (D13).
- *Seta indicando direção*: as conexões são não direcionadas (aresta é permissão para os dois
  lados).

**Evidência.**
- `[observado]` captura ativa: fila e trabalho legíveis sem rótulo fixo.
- `[inferido]` a descoberta da conversa por hover/clique não foi testada com usuários.

**Consequência.** O histórico da aresta continua no clique; o cometa depende do ledger em memória
(o mesmo da etapa O).

**Revisar se:** usuários não perceberem que a aresta é clicável, ou não encontrarem as alças.

## D17 · O uso do Claude vem da statusline, que o NarraTer embrulha sem nunca sobrescrever

`2026-10-15` · uso dos agentes · `src-tauri/src/usage.rs`, `src-tauri/src/cli_core.rs` (`usage-report`), `src/stores/usage.ts`

**Contexto.** Queremos mostrar a porcentagem das janelas de 5 h e 7 dias do plano do Claude e o
contexto de cada sessão (V4). Havia duas rotas (`pesquisa/visual.md` §5): o endpoint OAuth de uso
e o JSON que o Claude Code entrega à statusline a cada resposta.

**Decisão.** Ficamos com a statusline. Na inicialização, o app instala
`~/.local/share/narrater/claude-statusline.sh` em `statusLine.command` do `settings.json` do
Claude. O script repassa o payload para `narrater usage-report`, que o envia ao backend pelo
socket, no máximo uma vez a cada 2 s por terminal. Depois roda a statusline anterior do usuário
com o mesmo payload, e a saída dela continua aparecendo. Regras do instalador (`usage::plan`):
- slot vazio: instala;
- slot com outro comando: embrulha (guarda o comando em `claude-statusline.user`);
- slot já nosso: não mexe;
- vazio depois de já termos instalado: o usuário tirou de propósito, e não reinstalamos (marcador
  `claude-statusline.installed`).

Um `settings.json` que não pode ser lido nunca é reescrito. Fora de um terminal do NarraTer
(`NARRATER_ID` ausente), o script só roda o comando do usuário. Os limites do plano persistem em
`~/.config/narrater/usage.json`.

**Alternativas consideradas.**
- *Endpoint OAuth (`/api/oauth/usage`)*: não exige configuração, mas o Orca registra 429 sob
  polling, e ele lê o token de credenciais do usuário. A statusline já traz o dado a cada turno,
  sem requisição extra.
- *Política do Orca (não instalar se o usuário tem statusline)*: deixaria sem uso justamente quem
  personalizou a statusline. Embrulhar preserva a saída dela.
- *Hook do Claude*: os hooks não recebem `rate_limits`, e exigir hook fere D01. A statusline é
  opcional: sem ela, o leitor de estado continua funcionando (D06).

**Evidência.**
- `[citado]` documentação oficial da statusline do Claude Code. O payload tem
  `context_window.used_percentage`, `cost.total_cost_usd`, `model.display_name` e
  `rate_limits.five_hour/seven_day.{used_percentage,resets_at}`; `rate_limits` só existe em
  Pro/Max, depois da primeira resposta. A execução tem debounce de 300 ms. Uma statusline própria
  esconde as dicas do rodapé, inclusive "esc to interrupt".
- `[medido]` impacto no leitor de estado (D12). Comando: `NARRATER_EVAL_STATUSLINE=1 cargo run
  --release --example turn_eval -- --reps 3 --claude` (Claude Code 2.1.300, este container).
  Resultado: 12/12 corretos, 0 prematuros, latência ociosa de 455–628 ms, contra 466–670 ms sem
  statusline. "esc to interrupt" aparece 0 vezes na tela, contra 560 sem. A regra do título (D11)
  cobre o rodapé perdido. Transcrição: `tests/transcripts/claude-2.1.300-statusline-silent-tool.*`.
- `[observado]` ponta a ponta no app real sob Xvfb:
  - o instalador preservou `"theme": "dark"`;
  - o Claude do tile Dev disparou o script;
  - `usage.json` recebeu five_hour 0% e seven_day 7%;
  - a barra lateral mostrou "Claude 5-hour 0%, Weekly 7%", e o tile mostrou o anel de contexto
    "4%".
- `[citado]` testes `usage::tests` (slot nunca sobrescrito; payload documentado; sessão por chave
  de API sem limites mas com contexto).

**Consequência.** Mexemos num arquivo de configuração do usuário (com backup implícito em
`.user`). Com statusline, o rodapé perde "esc to interrupt", e o leitor depende mais do título.
Codex e Gemini ainda não têm rota.

**Revisar se:** o Claude Code deixar de mandar `rate_limits` à statusline ou passar a mandá-los
aos hooks; o leitor errar com statusline numa versão nova (rodar o `turn_eval` acima); ou usuários
reclamarem do embrulho.

## D18 · Conexões são cordas com física: qualquer borda, contornam os nós, balançam e dormem

`2026-10-15` · design · `src/lib/rope.ts`, `src/lib/useRope.ts`, `src/components/{AgentPipeEdge,AgentNoteEdge,RopeEdge}`, `src/components/ui/NodeHandles.tsx`

**Contexto.** As arestas saíam só das alças esquerda e direita e eram uma Bézier fixa. Com nós
acima ou abaixo, a curva dava voltas, e os terminais passavam por cima do traço.

**Decisão.** Cada conexão é uma corda simulada:
- Verlet com restrições de distância, folga de 5%, gravidade leve, amortecimento 0,9 e
  12 iterações;
- as pontas ficam no ponto da borda voltado para o centro do outro nó (qualquer lado), e isso é
  recalculado quando os nós se movem;
- os pontos internos são empurrados para fora das caixas de todos os nós, com 16 px de folga;
- o caminho é desenhado com Catmull-Rom → Bézier;
- a simulação só roda enquanto algo se move e dorme depois de 18 quadros calmos;
- `prefers-reduced-motion` resolve direto, sem animar.

Alças nos quatro lados e `ConnectionMode.Loose`: dá para soltar a conexão em qualquer borda.

**Alternativas consideradas.**
- *Bézier com alças fixas (antes)*: é a causa do problema.
- *Roteamento ortogonal (estilo diagrama)*: contorna bem, mas fica rígido e técnico, contra o
  perfil "Palco" (D13). Também exige um roteador global (A* em grade) a cada movimento.
- *Desenhar as arestas acima dos nós*: o traço passaria por cima do conteúdo do terminal.
- *Biblioteca de física (matter.js e afins)*: dependência grande para cerca de 20 pontos por
  corda.

**Evidência.**
- `[medido]` `node --experimental-strip-types scripts/rope-check.ts`, com três cenários (nada no
  caminho, um terminal no meio, dois terminais):
  - 0 pontos dentro de obstáculos e 0 segmentos cruzando;
  - assenta em 50–119 quadros;
  - âncoras nos lados certos.
- `[observado]` app real sob Xvfb. A corda Lead↔Dev contorna a nota "Plano". Ao arrastar Dev, as
  âncoras trocam de lado, e a corda balança e assenta (`pesquisa/img/cordas.gif`,
  `pesquisa/img/narrater-v4-cordas.png`).
- `[inferido]` o custo é baixo: a simulação é O(pontos × obstáculos × iterações) e só roda em
  movimento. Não medimos com mais de 10 nós.

**Consequência.** O caminho é escrito direto no SVG (sem render do React por quadro). Uma corda
pode ficar presa entre dois nós muito próximos (o empurrão vai para o lado mais perto, sem
planejar a rota). Os ids das alças mudaram (`top|right|bottom|left` e `*-in`); as arestas antigas
continuam desenhando, porque a corda ignora a alça.

**Revisar se:** o canvas com dezenas de nós perder quadros ao arrastar; cordas ficarem presas ou
cruzarem nós em layouts reais; ou usuários preferirem rotas retas.

## D19 · Versões se comparam por um benchmark fixo: mesma tarefa, testes escondidos, rodada zerada

`2026-10-15` · processo · `bench/orquestracao/`, skill `benchmark`, `docs/relatorios/orquestracao-versoes.tex`

**Contexto.** Queríamos saber quanto cada mudança de orquestração custou ou rendeu em tokens,
contexto, eficiência e trabalho feito. Sem um método fixo, cada comparação vira impressão.

**Decisão.**
- **Tarefa:** o repositório inventado `pedidos`, com regras próprias, uma funcionalidade que
  atravessa os três módulos e dois defeitos descritos só como reclamação de cliente.
- **Julgamento:** 31 testes escondidos em quatro níveis.
- **Equipe:** três agentes com modelo fixo por papel (Narrador Opus 5.5, DevA Sonnet 5.5, DevB
  Haiku 5.5), com os papéis padrão de cada versão.
- **Condições:** toda rodada começa zerada (HOME, tmux, sessões e ambiente próprios); ordem
  contrabalançada; métricas tiradas das transcrições do Claude Code, que são iguais em todas as
  versões.
- **Métrica principal de tokens:** os processados (entrada + cache lido + cache criado).

**Alternativas consideradas.**
- *Calculadora de expressões*: o modelo sabe o exercício de cor, o líder o faria sozinho e todas as
  versões tirariam nota máxima.
- *Encurtador de links com HTTP e banco*: realista, mas difícil de deixar igual entre rodadas, e a
  nota fica menos objetiva.
- *Mesmo modelo nos três agentes*: mais simples. Misturar modelos fixos por papel foi pedido do
  usuário (orquestração é sobre diversidade) e continua sendo controle, porque cada papel tem o
  mesmo modelo em todas as versões.
- *Custo em US$ como métrica principal*: depende de acerto de cache entre rodadas próximas.
- *Digitar o pedido na interface (xdotool)*: frágil. Um wrapper `claude` entrega o pedido como
  prompt inicial pelo mesmo caminho em todas as versões.

**Evidência.**
- `[medido]` A solução de referência passa 31/31 nos testes escondidos, e o repositório inicial 5/31
  (`oculto/placar.py`).
- `[medido]` Doze rodadas (2026-10-15), resumidas em `pesquisa/comparacao-versoes.md`:
  - todas tiraram 31/31;
  - as métricas de custo separam A de D sem sobreposição;
  - a resposta cortada aparece como mecanismo.
- `[observado]` A primeira rodada de teste revelou que o Claude recusa `--dangerously-skip-permissions`
  como root. `IS_SANDBOX=1` resolve e vale para todas as versões.

**Consequência.** Toda mudança de orquestração pode ser medida antes de ir para a main. A tarefa atual
bate no teto de qualidade, então mede só custo. Uma rodada custa cerca de US$ 0,70 a 1,00 em preço de
API e leva de 2 a 6 minutos; 12 rodadas levam cerca de 50 minutos.

**Revisar se:** uma versão tirar menos de 31/31 (a tarefa voltou a medir qualidade); o formato das
transcrições do Claude Code mudar; ou entrarem agentes de outros fornecedores, que pedem métricas
que não dependam do `.jsonl` do Claude.

## D20 · A resposta do `ask` e o fim do turno vêm do transcript do agente quando ele existe

`2026-10-15` · comunicação entre agentes · `src-tauri/src/transcript.rs`, `ipc.rs` (`run_ask`, `TranscriptCheck`)

**Contexto.** O benchmark (D19) mostrou dois defeitos do `ask` lido da tela:
- a resposta cortada (a tela tem cerca de 13 linhas);
- a resposta dada antes da hora: o leitor dava o turno por encerrado 4 a 5 s depois da entrega, antes
  de o agente começar.

Os dois fazem o Narrador repetir pedidos. No pior caso, ele deixa de confiar no `ask`.

**Decisão.** Para o Claude Code, o `ask` lê o transcript JSON Lines que o próprio Claude grava em
`~/.claude/projects/<pasta>/`:
- **Âncora.** Antes de enfileirar o pedido, anota o tamanho de cada transcript da pasta do agente e do
  arquivo que a statusline informou (D17).
- **Resposta.** No fim do turno, devolve o texto escrito depois da última chamada de ferramenta, no
  arquivo que recebeu o pedido (identificado pela mensagem inteira).
- **Fim do turno.** Se a tela diz ocioso mas o transcript não registrou o fim do turno, o `ask` continua
  esperando, até 120 s. O fim é `system/turn_duration`, um texto com `end_turn` ou o próximo pedido.
- **Fallback.** Sem transcript, a tela vale como antes. Nada exige cooperação do agente (D01, D05).

**Alternativas consideradas.**
- *Scrollback do emulador* (a O5 original): o Claude Code roda em tela alternativa, então o
  histórico é vazio (`[medido]`, `pesquisa/orca.md` §7).
- *Histórico do tmux com a tela alternativa desligada* (`CLAUDE_CODE_DISABLE_ALTERNATE_SCREEN=1`):
  funciona, mas muda a rolagem do tile (o modo de cópia do tmux) e ainda depende da tela para saber
  o fim. Fica como segunda fonte futura, para agentes sem transcript.
- *Modelo do Orca* (`worker-read` + `worker_done` obrigatório): não ancora na entrega, corta cada
  bloco em 1.200 caracteres e exige que o agente coopere.
- *Resposta empurrada do Agent Teams*: só existe dentro do Claude; a ideia é a mesma, e a fazemos sem
  depender dos arquivos internos de times.
- *Usar só o `end_turn`*: o bloco de pensamento traz `end_turn` 15 s antes do texto
  (`[observado]`, caso real virou teste).

**Evidência.**
- `[medido]` Leitor contra transcripts reais: acha a resposta certa em 126 de 126 pedidos das rodadas
  C a G (incluindo batch), e nenhum casa com o transcript do outro dev.
- `[medido]` Benchmark, 3 rodadas por versão:
  - asks prontos antes da hora: D 4 de 27, E 12 de 31, F e G 0 de 40;
  - respostas cortadas: D 1 a 5 por rodada, G 0;
  - tokens processados: D 3,26 a 3,59 milhões, G 2,01 a 2,85 milhões;
  - custo: D 1,02 e G 0,74 US$ (A, presa ao Claude, 0,69);
  - D contra G sem sobreposição em tokens, custo e pedidos (Mann–Whitney U = 9, p = 0,10).
- `[citado]` Testes `transcript::tests`, com o turno real do ask prematuro e o caso do batch.

**Consequência.**
- O transcript é formato interno do Claude Code e pode mudar sem aviso. O fallback para a tela evita
  quebra, e o benchmark é o alarme.
- Codex e outros agentes ainda leem a tela até ganharem leitor próprio.
- Um turno legítimo de mais de 120 s em que a tela fique parada ainda cai na tela, por segurança.

**Revisar se:** o Claude Code mudar o formato ou o local do transcript; o benchmark voltar a mostrar
asks antes da hora ou respostas trocadas; ou existir uma fonte oficial de "fim de turno" que não
exija cooperação.

## D21 · O histórico de atividade é gravado pelo backend, nunca por um agente

`2026-10-15` · comunicação entre agentes · `src-tauri/src/activity.rs`, `src/components/ActivityPanel`, `src/stores/activity.ts`

**Contexto.** Para verificar o que aconteceu numa orquestração (quem pediu o quê, quando cada agente
trabalhou, se a resposta chegou inteira), os fatos estavam espalhados:
- as mudanças de estado iam ao front sem ficar salvas;
- os asks ficavam em `asks.jsonl`, sem os estados;
- as mensagens ficavam num registro em memória.

O usuário pediu um histórico verificável e explicitamente não escrito por IA.

**Decisão.** O backend grava cada evento no momento em que ele acontece, em
`~/.config/narrater/activity.jsonl` (JSON Lines, gira em 5 MB, 5.000 eventos em memória):
- estado do turno, início e saída de terminal;
- pedido, entrega, nota quando o transcript contradiz a tela (D20) e resposta, com estado, duração e
  origem (transcript ou tela);
- mensagens diretas.

O painel Activity lê e filtra esse registro e só dobra a exibição das trocas de estado de menos de 2 s.
O arquivo fica intacto.

**Alternativas consideradas.**
- *Pedir aos agentes que registrem o que fazem* (notas, `narrater done`): depende de cooperação
  (D01), e o registro seria a palavra do agente, não o fato.
- *Reaproveitar o `asks.jsonl`*: não tem estados nem mensagens, e é compactado para 500 registros.
- *Só em memória, como o ledger*: some ao reiniciar, e verificar depois é justamente o objetivo.
- *Gravar só estados estáveis* (com debounce no backend): perderia exatamente as trocas rápidas que
  explicam um ask antes da hora (D20). Por isso a dobra acontece só na exibição.

**Evidência.**
- `[observado]` Rodada de teste do benchmark com o build do painel (vH-r0): 36 eventos até a primeira
  resposta. Nos dois asks iniciais, as notas "screen looks idle, transcript says the turn is still
  running" aparecem logo após a entrega, o caso da D20 visto ao vivo.
- `[observado]` Reaberto o app com o mesmo HOME, o histórico da rodada anterior continuou no painel.
- `[observado]` O WebKitGTK do Tauri ignora o `line-clamp` do CSS em texto pré-formatado. A prévia
  recolhida é cortada no código.

**Consequência.**
- Mais uma escrita em disco por evento: o volume é de dezenas por minuto com agentes ativos.
- O texto de pedidos e respostas fica truncado em 4.000 caracteres no registro; o texto inteiro de um
  ask continua no `asks.jsonl`.

**Revisar se:** o arquivo crescer mais rápido que a rotação aguenta; ou o painel precisar de eventos
de outros agentes (Codex, Gemini) que hoje só chegam pela tela, sem nada novo a registrar.

## D22 · O padrão é um agente só; montar equipe precisa de motivo

`2026-10-16` · orquestração · `docs/relatorios/quando-orquestrar.pdf`, `docs/pesquisa/orquestracao.md`, `bench/orquestracao/solo.py`

**Contexto.** O estudo de versões (D19) só comparou equipe contra equipe. Nunca perguntamos se montar a
equipe compensa. A literatura de 2025 e 2026 diz que, em código e em tarefas que um agente sozinho já
resolve, normalmente não compensa. O próximo passo do produto é um gerador automático de equipes, que
precisa de um padrão.

**Decisão.** Quando alguém (o usuário, o Narrador ou o futuro gerador) decide como atacar uma tarefa, a
resposta padrão é **um agente só**. Montar equipe exige pelo menos um motivo explícito:
- duas ou mais subtarefas independentes, com arquivos separados;
- um verificador com contexto limpo (revisor ou QA), de preferência de outro fornecedor;
- um contexto que não cabe num agente.

O motivo fica registrado (nota no canvas). A equipe de código preferida é "um escritor + um revisor".

**Alternativas consideradas.**
- *Equipe por padrão, como hoje no pedido do benchmark e no modo Maestro*: medimos que custa mais e
  demora mais pela mesma qualidade.
- *Deixar a decisão inteiramente ao líder, sem regra*: a Anthropic relata líderes criando 50 subagentes
  para perguntas simples, e o MAST mostra que a especificação fraca do sistema é a maior família de
  falhas (~44%).
- *Nunca orquestrar*: a literatura mostra ganhos reais em trabalho paralelo de leitura (+80,8%, Kim et
  al.) e com revisor de contexto limpo (Cognition, ~2 bugs por PR). O produto existe para esses casos.

**Evidência.**
- `[medido]` Braço "sozinho" do benchmark (`BENCH_VARIANTE=solo`, 3 rodadas, versão H `73fab8b`) contra a
  equipe G (3 rodadas):
  - 31/31 nos dois;
  - 1,6 contra 3,9 min;
  - 0,36 contra 2,50 milhões de tokens processados;
  - 8 contra 49 chamadas à API;
  - US$ 0,55 contra 0,74.

  Nenhuma dessas métricas se sobrepõe (Mann–Whitney U = 0, p = 0,10, o mínimo com n = 3). Contra a
  equipe F, o tempo também não se sobrepõe; o custo sim (p = 0,70). Só o Narrador da G, coordenando,
  custou US$ 0,32–0,41, de 60% a 75% do Opus sozinho fazendo tudo. Dados em
  `bench/orquestracao/resultados/2026-10-16/`.
- `[citado]` Fontes externas:
  - Kim et al. 2025: coordenar não paga acima de ~45% de acerto do agente sozinho; −39% a −70% em
    tarefas sequenciais.
  - Vals.ai 2026-10-09: equipes custam de 1,8× a 5,1×, com 1 ganho significativo em 4. Opus 5.5 médio:
    −0,3 ponto a 2,2× o custo.
  - Tran e Kiela 2026: com o mesmo orçamento, o agente sozinho empata ou ganha.

  Todas em `docs/relatorios/quando-orquestrar.pdf`.

**Consequência.**
- O pedido do benchmark, o modo Maestro e a skill `narrater-manager` precisam da regra do portão.
- O gerador de equipes (backlog O11) tem "sozinho" como primeiro modelo.
- O benchmark precisa de uma tarefa que o agente sozinho não sature e de uma paralelizável. Sem elas,
  não há como medir o caso em que a equipe deveria ganhar.

**Revisar se:** numa tarefa sem teto (agente sozinho abaixo de ~70%) ou paralelizável, a equipe ganhar em
qualidade ou em custo por teste aprovado; ou se os modelos mudarem a relação de preço entre o líder e os
devs a ponto de a coordenação ficar barata.

## D23 · O gerador de equipes preenche modelos conhecidos; "Automatic teams" é uma chave do usuário

`2026-10-16` · orquestração · `src/lib/teamCommands.ts`, `src/lib/teamTemplates.ts`, `src-tauri/src/preferences.rs`, `src-tauri/assets/SKILL*.md`

**Contexto.** Montar uma equipe exigia N comandos (`recruit`, `role create`, `note create`, `connect`), sempre em
estrela e amontoados à direita, sem modelo por agente. O usuário pediu um gerador: descrever a equipe ("dev, QA
e design fazendo X") ou deixar o Narrador decidir sozinho, com uma opção liga/desliga. A D22 fixou que o padrão é
um agente só.

**Decisão.** `narrater team create` monta a equipe inteira numa chamada (terminais com agente, modelo e papel; as
conexões; uma nota de tarefa com o critério de aceite, para todos; uma nota de porquê, para quem pediu):
- **Modelos, não invenção.** O gerador preenche formatos conhecidos (`solo`, `dev-reviewer`, `dev-qa`, `readers`,
  `parallel-devs`), descritos como dados, cada um com "quando compensa" e o custo medido ou lido; `--spec` aceita
  um formato próprio em JSON.
- **O portão.** `solo` é um modelo e não cria terminal, só registra a decisão. Para os outros, `--reason` é obrigatório.
- **Quem pode.** Um terminal Maestro, ou qualquer agente quando o usuário liga **Automatic teams** (botão na barra;
  `auto_teams` nas preferências, desligado por padrão). Membros de uma equipe gerada não geram equipes. As skills
  dizem que, com a chave desligada, o Maestro só monta equipe quando o usuário pede.
- **Fora do escopo:** desmontar equipes (futuro). As equipes montadas à mão e as cenas do benchmark não mudam.

**Alternativas consideradas.**
- *Um agente gerador dedicado, sempre rodando*: custaria uma sessão inteira para escrever um JSON; o pedido vai ao
  agente que já está ali.
- *Gerar a topologia livremente por LLM* (AutoAgents, AgentVerse): os resultados bons da literatura escolhem entre
  formatos conhecidos (AFlow, MaAS, MasRouter), e o estudo de topologia de 2026 mostra que só a topologia move a
  nota em 30 pontos. Formatos fixos são verificáveis e medíveis no benchmark.
- *A chave liberar qualquer agente, inclusive membros*: abriria equipes de equipes; o Orca usa limite de profundidade.
- *Exigir confirmação do usuário a cada equipe*: fica como terceiro estado possível da chave, se o liga/desliga não bastar.

**Evidência.**
- `[medido]` D22 e `relatorios/equipe-ou-sozinho.pdf`: o agente sozinho venceu as duas tarefas no tempo, com a
  mesma nota; a equipe paralela perdeu pelo membro mais lento e pelo tempo fixo do líder. Isso vai nos custos dos
  modelos e na regra das skills.
- `[observado]` Teste de ponta a ponta no app real (Xvfb, build de release, terminais shell e um `claude` falso):
  - `team create` sem `--reason` foi recusado;
  - com `--reason`, criou Dev e Reviewer à direita, ligados como you ↔ Dev ↔ Reviewer, com as duas notas;
  - o `claude` recebeu `--model sonnet`, e modelo e equipe ficaram salvos na cena;
  - `solo` só criou a nota;
  - um membro tentando gerar equipe foi recusado;
  - o `list` mostrou "Automatic teams on".
  Roteiro: `docs/pesquisa/img/gerador-equipe.png` e o script descrito em `pesquisa/orquestracao.md` §8.

**Consequência.**
- Uma preferência nova e um campo `team` nos nós; o gerador roda no frontend (dono do grafo), sob o timeout de 10 s
  do `canvas_request`. Com `--isolate`, a criação dos andares entra nesse tempo.
- O custo de cada modelo de equipe é texto: precisa ser atualizado quando o benchmark medir mais formatos.

**Revisar se:** um formato medido no benchmark ganhar do agente sozinho (vira o padrão sugerido); a chave
liga/desliga se mostrar fraca (agentes montando equipes sem motivo) e precisar do estado "propor e confirmar"; ou a
geração precisar de mais de 10 s.

## D24 · "Pronto" é verificado pelo ambiente: `ask --check` roda o critério de aceite no backend

`2026-10-16` · comunicação entre agentes · `src-tauri/src/ipc.rs` (`run_check`), `src-tauri/src/asks.rs`

**Contexto.** O D20 resolveu quando o turno acaba, mas "pronto" continuava sendo a palavra do agente. Na
literatura, verificação é ~23,5% das falhas de sistemas multiagente (MAST), 75,8% das falhas em trajetórias de
código com declaração de status eram um "pronto" falso, e juízes LLM não o detectam (AUROC ≤ 0,65).

**Decisão.** `narrater ask … --check "CMD"`: quando o turno do alvo termina como `done`, o backend roda `CMD` com
`sh -c` no projeto do alvo (timeout de 10 min). Saída 0 acrescenta "Acceptance check passed" à resposta; qualquer
outra coisa termina o ask com o estado novo `failed`, com a saída do comando (até 3.000 caracteres finais) antes da
resposta do agente. Vale para `--batch` e `--no-wait`. Junto, o mesmo `ask` marca pedidos repetidos (mesmo autor,
mesmo alvo, última hora, mesmo texto ou 90% das palavras), sem bloquear, e avisa na resposta e no painel Activity.

**Alternativas consideradas.**
- *Pedir ao agente que rode os testes e diga o resultado*: continua sendo a palavra dele, e exige cooperação (D01).
- *Um agente juiz*: AUROC ≤ 0,65 na literatura, e custa um turno a mais.
- *Hook `TaskCompleted` do Claude* (Agent Teams): só para o Claude (D01).
- *Bloquear o pedido repetido*: refazer pode ser legítimo, por exemplo depois de um `failed`; o aviso basta.

**Evidência.**
- `[citado]` MAST (arXiv:2503.13657); Advani 2026 (arXiv:2606.09863); MetaGPT: rodar testes como retorno
  rendeu de 4 a 5 pontos.
- `[medido]` Testes de unidade: `run_check` com saída 0, código 3 com stdout e stderr, diretório e diretório
  inexistente; `same_prompt` e `repeat_of` (mesmo autor, outro autor, outro alvo, fora da janela).
- `[observado]` De ponta a ponta no app real:
  - `--check false` voltou `failed` com a resposta do agente depois;
  - `--check "python3 -m unittest -q"` voltou "passed";
  - um `ask` igual a outro de antes, mudando só a caixa e o espaço, veio com o aviso apontando o pedido anterior.

**Consequência.** O app passa a rodar um comando escolhido por um agente no projeto de outro. Isso não dá poder
novo, porque os agentes já têm shell, mas o comando roda com o ambiente do app, não no terminal do alvo.

**Revisar se:** algum agente usar `--check` para rodar coisas que não são verificação; ou um projeto precisar do
ambiente do terminal do alvo (virtualenv ativado, variáveis) para o check passar.

## D25 · O projeto passa a ser sobre como construir uma ADE (Agentic Development Environment)

`2026-11-30` · escopo · `CLAUDE.md`, `docs/README.md`

**Contexto.** O NarraTer nasceu como "o Maestri no Linux" e depois virou também um estudo de orquestração
multiagente (D19, D22). Os dois enquadramentos ficaram estreitos. O primeiro amarra o projeto a um produto só. O
segundo põe a equipe de agentes no centro, mas o nosso próprio benchmark mostrou que um agente sozinho venceu a
equipe nas duas tarefas (D22). O que o código de fato contém é mais amplo: terminais como API universal, leitor de
estado pela tela, fila e `ask` duráveis, verificação pelo ambiente (`ask --check`), portais de navegador, andares
com `git worktree`, rotinas, chat. Ou seja, um ambiente de desenvolvimento para agentes.

**Decisão.** O título e o foco do projeto passam a ser **como desenvolver uma ADE**: um ambiente de
desenvolvimento sólido para o trabalho de agentes de IA, sozinhos ou orquestrados. O método é comparativo: estudar
várias ADEs (Maestri, Orca e outras), registrar cada uma em `docs/pesquisa/`, pegar o melhor de cada uma e medir no
NarraTer. A orquestração continua sendo uma linha central, mas como uma das capacidades da ADE, não a tese inteira.

**Alternativas consideradas.**
- *Manter "Maestri para Linux"*: prende a agenda ao que um produto já tem e não dá margem para comparação nem para
  contribuição própria.
- *Manter "orquestração multiagente" como tese*: o resultado medido (D22) enfraquece uma tese centrada em equipe;
  como capacidade dentro da ADE, o mesmo resultado vira uma regra de projeto ("um agente por padrão") em vez de uma
  conclusão contra o próprio trabalho.
- *Um "terminal infinito" ou canvas genérico*: descreve a interface, não o problema que o projeto resolve.

**Evidência.**
- `[citado]` Inventário das capacidades já implementadas: `docs/narrater-cli.md` e `docs/pesquisa/maestri.md`
  (itens 1–7 da paridade).
- `[medido]` D22: agente sozinho contra equipe, `relatorios/quando-orquestrar.pdf` e
  `relatorios/equipe-ou-sozinho.pdf`.
- `[inferido]` "ADE" é o termo que outros produtos do mesmo espaço usam para se descrever; a lista e as fontes
  ficam para o estudo comparativo, e esta entrada não depende delas.

**Consequência.**
- As decisões futuras se justificam pelo que deixam o ambiente mais sólido para agentes (confiabilidade do `ask`,
  verificação, isolamento, observabilidade), não só pelo que melhora a equipe.
- A pesquisa ganha um eixo comparativo: cada ADE estudada entra em `docs/pesquisa/` com o que o NarraTer adota,
  adapta ou recusa, e por quê.
- Os princípios não mudam: D01 (terminal como API universal), aresta como permissão, D12 (regra medida contra o
  programa real).

**Revisar se:** o trabalho voltar a se concentrar numa única capacidade (por exemplo, só orquestração) a ponto de o
enquadramento de ADE deixar de descrever o projeto; ou a comparação entre ADEs se mostrar inviável (produtos
fechados demais para estudar).

## D26 · A ADE não é só para código: agentes para uso pessoal entram no escopo

`2026-11-30` · escopo · `CLAUDE.md`, `docs/pesquisa/ades.md` §1 e §4

**Contexto.** A D25 definiu o projeto como "como desenvolver uma ADE", ainda pensando em desenvolvimento de
software. O usuário já usa o NarraTer para outra coisa: ligar um agente à própria página do LinkedIn e pedir que
ele a edite.

**Decisão.** A ADE do NarraTer serve à **aplicação de agentes em geral, incluindo uso pessoal** (perfis, conteúdo,
pesquisa, rotinas), e não só a código. "Development" passa a ser desenvolver o trabalho do agente, não só software.
O que é próprio de código (andares com `git worktree`, `--check` com testes, diff) continua, mas deixa de ser
pressuposto: um workspace pode não ter repositório.

**Alternativas consideradas.**
- *Ficar só em código*: deixa de fora um uso que o próprio usuário já tem. Os depoimentos no site do Maestri
  (vendas com 8 agentes, designer automatizando a rotina) mostram a mesma ferramenta sendo usada assim.
- *Criar um produto separado para uso pessoal*: os mecanismos são os mesmos (terminal, aresta, portal, rotina);
  separar duplicaria tudo.

**Evidência.**
- `[observado]` O caso do LinkedIn, relatado pelo usuário nesta sessão.
- `[citado]` `pesquisa/ades.md` §1: Claude Cowork e OpenClaw têm o uso pessoal como foco; depoimentos de uso fora
  de código no site do Maestri.
- `[inferido]` As peças já existem (portal com perfil persistente, rotinas, terminal sem repositório); o que falta
  é desenho: aprovação antes de agir fora, papéis pessoais, workspace sem git (`ades.md` §4, itens 9–11).

**Consequência.** Ações com efeito fora da máquina (publicar, enviar, salvar num site) pedem um cuidado que código
não pedia, porque um `git` desfaz e um post publicado não. A aprovação antes de agir fora entra no backlog
(etapa U) sem quebrar a D01.

**Revisar se:** o uso pessoal exigir algo que contradiga a D01 (por exemplo, só funcionar com um fornecedor); ou o
projeto voltar a ser usado só para código.

## D27 · O novo front é claro por padrão, com o escuro como opção

`2026-11-30` · interface · `docs/pesquisa/ades.md` §3 e §4, `docs/design.md`

**Contexto.** O usuário relata que o visual atual é "escuro demais e dói a vista" e que é fraco e inconsistente. O
perfil "Palco" (D13) fez do canvas um palco quase preto. O estudo comparativo mediu e encontrou inconsistências que
a própria D13 proibia.

**Decisão.** Refazer o front com **tema claro como padrão** e o escuro como opção. Os componentes continuam lendo só
tokens (D13); cada tema é um conjunto de valores. Junto com o tema entram:
- caixa "Precisa de você" no topo da barra lateral;
- zoom semântico (o tile vira cartão legível na vista geral);
- uma cor de acento só;
- piso de 12 px no texto da moldura.

Antes de implementar, um protótipo é aprovado pelo usuário. Os terminais claros só viram padrão depois de medidos
com as CLIs reais.

**Alternativas consideradas.**
- *Clarear o tema escuro* (cinzas mais altos): não resolve a queixa e continua sendo a ADE mais escura da
  comparação.
- *Só claro, sem o escuro*: quem trabalha à noite perde a opção; Orca e Warp mantêm os dois.
- *Seguir o sistema* (`prefers-color-scheme`) como padrão: fica como terceira opção do seletor. O padrão é claro
  porque é a queixa do usuário.

**Evidência.**
- `[medido]` Luminância média da tela (PIL, 0–255): NarraTer 15,0; Orca escuro 24,1; Maestri 228,9; Cowork 239,0;
  Conductor 243,5. O método está em `ades.md` §3.
- `[medido]` 54 usos de texto entre 8 e 10 px em 17 componentes e hex fixo em seis componentes, ambos contra a D13.
- `[citado]` O tema padrão do Orca é o claro (`:root` em `main.css`); Maestri e Conductor mostram interfaces claras.
- `[observado]` Queixa do usuário, nesta sessão.

**Consequência.** O `design.md` ganha uma seção por tema. O xterm precisa de um tema claro, e as cores de TUI que os
agentes usam precisam ser conferidas no fundo claro (D12). As capturas antigas de `pesquisa/img/` deixam de
representar o app.

**Revisar se:** as TUIs reais ficarem ilegíveis no fundo claro (aí os terminais seguem escuros dentro de uma moldura
clara); ou o usuário preferir o escuro depois de usar o claro por um tempo.

## D28 · A identidade do Narrador é regra de projeto: "a mesa do narrador"

`2026-11-30` · interface e escopo · `CLAUDE.md` (A identidade), protótipo em https://claude.ai/artifact/S9DdE1jSCBbhJaHU8WCJK2

**Contexto.** O usuário gostou das features trazidas do estudo de ADEs (`pesquisa/ades.md`), mas achou o primeiro
protótipo do novo front genérico, parecido com Conductor e Orca. Ele observou que a temática do Narrador "está se
perdendo com o tempo". A metáfora existe no `README.md` (personagens, enredo, notas na margem, cenas de um livro)
e no perfil "Palco" (D13). Mas o perfil "Palco" só virou paleta escura, e o vocabulário da interface ficou técnico
(workspace, activity, composer).

**Decisão.** A identidade do Narrador passa a ser uma regra permanente no `CLAUDE.md`, não um texto de marketing:
- vocabulário fixo na tela: personagem, cena, elenco, fala, *the story so far*, *narrate to*, nota na margem,
  *the narrator decides*;
- estados narrados como verbos (*is at work*, *waits for you*, *has left the scene*);
- o visual da proposta v2, "a mesa do narrador": papel e tinta no dia, papel quente à noite, Literata para a voz do
  narrador, Inter para a moldura, JetBrains Mono para os personagens;
- o painel de atividade escrito em prosa;
- aprovação como "o narrador decide".

O perfil "Palco" (teatro escuro) dá lugar à mesa do narrador (livro e manuscrito). As regras dele que não dependem
do escuro continuam: cor é estado e o contraste é de pelo menos 4,5:1.

**Alternativas consideradas.**
- *Front limpo e neutro* (protótipo v1): legível, mas sem personalidade, e foi recusado pelo usuário.
- *Manter o "Palco" escuro e só trocar textos*: não atende à queixa de que o escuro cansa a vista (D27).
- *Metáfora de teatro no claro* (cortinas, holofote): o README fala de livro, cenas e margens; o teatro só aparecia
  no nome do perfil.

**Evidência.**
- `[observado]` Pedido do usuário nesta sessão; a metáfora está escrita no `README.md` desde o início.
- `[medido]` Contraste das cores novas pela fórmula WCAG: todos os pares de texto ficam entre 5,0:1 e 13,5:1 (por
  exemplo, texto apagado `#685f52` sobre `#fffdf8` = 6,17; tinta `#2f4a8a` = 8,37; noite `#a89e8b` sobre `#272520` =
  5,78).
- `[inferido]` Um vocabulário fixo no `CLAUDE.md` faz qualquer sessão futura escrever a interface no mesmo tom. Hoje
  o tema só sobrevive no README, que ninguém lê ao mexer num componente.

**Consequência.**
- Literata entra como terceira fonte, e os textos da interface mudam (em inglês, como a interface).
- O `design.md` será reescrito para o novo perfil quando o protótipo for aprovado e implementado (etapa F).
- A metáfora não pode esconder função: o termo técnico continua disponível na CLI, na documentação e em tooltips.

**Revisar se:** usuários novos não entenderem o vocabulário (por exemplo, não acharem "cena" quando procuram
"workspace"); ou a serifa prejudicar a leitura em tamanhos pequenos.

## D29 · A base "a mesa do narrador" é implementada e protegida por skill, agente e verificador

`2026-11-30` · interface · `docs/design.md`, `.claude/skills/front/`, `.claude/agents/front-narrador.md`, `scripts/check-design.sh`, `src/lib/{theme,narrative,palette}.ts`

**Contexto.** O usuário aprovou o protótipo v2 (D28) e pediu que o projeto passasse para essa base e que nada de
front fosse construído fora dela. O perfil anterior (D13) existia em texto, mas foi violado aos poucos: 54 textos de
8–10 px e hex em seis componentes (`pesquisa/ades.md` §3). Uma regra escrita não bastou.

**Decisão.**
- **Implementação.**
  - Tokens de Dia (`:root`) e Noite (`[data-theme="night"]`) com os mesmos nomes em `src/index.css`.
  - Tema escolhido na capa (Dia/Noite/Auto) por `src/lib/theme.ts`, que também dá a paleta do xterm.
  - Literata embarcada.
  - Palavras da tela em `src/lib/narrative.ts`; cores de usuário em `src/lib/palette.ts`.
  - Personagem, capa, *the story so far*, compositor, nota e vazio refeitos.
  - Todo hex, `rgb()` numérico, paleta do Tailwind e texto abaixo de 11 px removidos de `src/`.
- **Proteção, em quatro camadas:**
  - a skill `front`, carregada em todo trabalho de interface;
  - o agente `front-narrador`, para construir e revisar;
  - `scripts/check-design.sh` (`npm run check:design`), que também roda como hook `PostToolUse` a cada
    edição em `src/` e devolve a violação ao agente;
  - `npm run ui:shot`, que fotografa o front real de Dia, de Noite e com a história aberta, usando um
    backend Tauri falso (`bench/ui/mock.js`).

**Alternativas consideradas.**
- *Só escrever a regra no `CLAUDE.md`*: foi o que aconteceu com a D13, e as violações se acumularam sem ninguém
  ver.
- *Só um agente de front*: o agente só age quando é chamado; quem edita `src/` sem chamá-lo passaria sem
  verificação. Por isso o hook.
- *Um lint de ESLint/Stylelint*: o projeto não usa ESLint; um script de `grep` cobre as três regras sem dependência
  nova e roda igual no hook e no terminal.
- *Manter o terminal escuro dentro da moldura clara*: fica como plano B da F3, se as TUIs reais ficarem ilegíveis
  no Dia.

**Evidência.**
- `[medido]` `npm run check:design` sobre `src/`: 70 arquivos, 0 violações depois da migração. Antes dela, o
  próprio verificador achou duas cores que a migração manual tinha deixado passar (`managerCommands.ts`,
  `sketch.ts`).
- `[medido]` Hook: um arquivo de teste com `text-[9px] bg-white` e o rótulo "Activity" gerou 3 violações e saída
  2; o `Toolbar` limpo gerou saída 0.
- `[medido]` Contraste WCAG dos tokens de texto contra mesa, capa, página e terminal: o menor é 5,0:1 (Dia) e
  5,8:1 (Noite). A tabela está em `design.md`.
- `[observado]` Capturas pelo `ui:shot` (Chromium headless, 1600×960, cena do mock). Com `allowTransparency: true`
  no xterm, o texto WebGL do terminal ficava quase apagado no papel claro; com `false`, fica nítido. Por isso o
  terminal agora é opaco.
- `[inferido]` As TUIs reais (Claude Code, Codex) no fundo claro não foram medidas; o mock só escreve texto ANSI
  simples.

**Consequência.**
- Literata soma ~1 MB de fontes ao bundle.
- O `ui:shot` precisa de Playwright e Chromium.
- As capturas antigas em `pesquisa/img/` mostram o "Palco" e servem só de histórico.
- O hook roda a cada `Edit`/`Write` em `src/`, em menos de 1 s.

**Revisar se:** o hook atrapalhar mais que ajudar (falsos positivos frequentes); as TUIs reais ficarem ilegíveis no
Dia (F3); ou o verificador deixar passar violações que o `ui:shot` mostrar.

## D30 · Tarefa pessoal não pede aprovação: o personagem faz e relata ao terminar

`2026-11-30` · uso pessoal · `src-tauri/src/pty.rs` (`should_report_finish`), `src-tauri/src/transcript.rs` (`latest_answer`), `src/stores/activity.ts`, `src/components/Toaster/`

**Contexto.** A D26 e o estudo de ADEs (`pesquisa/ades.md` §4, item 9) propuseram aprovar antes que um agente aja
fora da máquina, por exemplo antes de salvar no LinkedIn (backlog U1). O usuário recusou: se pediu ao agente para
melhorar o perfil, não quer aprovar cada mudança, quer só saber que foi feito.

**Decisão.** Não há porta de aprovação. Quando um personagem termina uma tarefa que veio de você, o backend
registra o evento `finished`. Contam como vindas de você o compositor, o chat, uma rotina ou o texto digitado
direto no terminal. O evento traz:
- quanto tempo a tarefa levou;
- o que o agente disse no fim, lido do transcript quando ele existe (Claude Code).

O front mostra um relato no canto (*Redator finished.*, o começo do que disse, *Read the story*) e a linha
*Redator finished the task* em *the story so far*. Ficam de fora:
- pedidos de outro agente, porque a resposta já entra no log como `answer`;
- terminais shell;
- turnos de menos de 8 s (`FINISH_MIN`): redesenhos e passos do boot.

**Alternativas consideradas.**
- *Aprovar antes de agir fora* (U1 original): recusada pelo usuário; transforma uma delegação em supervisão.
- *Pedir ao agente que avise* (`narrater say` ou `notify` no fim): exige cooperação e quebra a D01; o relato vem
  da tela e do transcript, sem o agente fazer nada.
- *Ler a resposta da tela*: uma regra nova de leitura de tela exige medição contra os programas reais (D12). Sem
  transcript, o relato diz só que terminou e quanto levou, e o terminal mostra o resto.
- *Relatar todo fim de turno*: um agente que pisca em "trabalhando" durante o boot geraria relatos falsos; o limite
  de 8 s e o "só depois de um prompt" evitam isso.

**Evidência.**
- `[observado]` Pedido do usuário nesta sessão.
- `[medido]` Testes de unidade:
  - `should_report_finish`: agente com tarefa longa, sim; pedido de outro agente, não; shell, não; 3 s, não;
  - `format_took`;
  - `last_answer_in`: a resposta do último prompt; turno sem o registro final continua pendente;
  - `latest_answer`: o transcript mais novo da pasta, ou o indicado pela status line.
  Os 107 testes da lib e os de integração passam.
- `[observado]` `npm run ui:shot` com um evento `finished` no backend falso: o relato aparece no canto e na
  história, de Dia e de Noite.
- `[inferido]` Não foi visto no app real com Claude Code ou Codex. A detecção de fim de turno é a mesma que o `ask`
  usa (medida em D07, D20), mas o caminho "digitado direto no terminal" conta com a transição Idle → Working, que
  não tem teste de ponta a ponta.

**Consequência.** Cada tarefa terminada gera uma linha a mais no `activity.jsonl`. Com transcript, a leitura pega
até 4 MB do fim do arquivo, numa thread de bloqueio, fora do tick do monitor. "*The narrator decides*" fica
reservado no vocabulário, sem uso.

**Revisar se:** o usuário quiser aprovação para alguma classe de ação (por exemplo, enviar mensagem a outra
pessoa); os relatos incomodarem (muitas tarefas curtas acima de 8 s); ou o app real mostrar relatos falsos ou
faltando.

## D31 · A página do personagem lê o que já existe; relato e página medidos no app real

`2026-11-30` · interface e uso pessoal · `src/components/AgentPanel/`, `src-tauri/src/floors.rs` (`changes_in`), `src-tauri/src/pty.rs` (`work_changes`), `bench/e2e/relato.sh`

**Contexto.** O backlog F6 pedia um painel por agente no estilo do Conductor, com conversa, mudanças e verificação
(`pesquisa/ades.md` §1). Era preciso decidir de onde vem cada aba. Além disso, a D30 (relato ao terminar) tinha
ficado sem verificação no app real.

**Decisão.** A **página do personagem** abre pelo avatar no tile, por um duplo clique no nome ou pelo elenco na
capa. Mostra quem ele é (nome, papel, programa, estado narrado), as ações *Narrate to* e *Chat*, e três abas:
- ***The story***: a parte dele em *the story so far*, com os mesmos eventos e o mesmo componente (`Row`).
- ***What changed***: `git status --porcelain` + `git diff --numstat HEAD` no diretório onde ele trabalha
  (`project_dir`). A aba relê ao abrir e quando ele para de trabalhar. Sem repositório (cena pessoal, D26),
  ela diz que não há o que comparar. Em terminal remoto (SSH/Docker), diz onde estão os arquivos.
- ***Checks***: os resultados de `ask --check` (D24) das perguntas que ele respondeu.

Uma página por vez à direita: abrir a página fecha a história, e abrir a história fecha a página.

**Alternativas consideradas.**
- *Mudanças pelo diff do andar contra o térreo* (como o `floor land`): só serve quando há andar; o diretório de
  trabalho cobre andar, térreo e cena sem andar.
- *Mudanças pelas ferramentas usadas no transcript* (Edit/Write): só o Claude Code tem transcript, e um comando de
  shell que mexe em arquivos não aparece ali; o git vê tudo.
- *Conversa como primeira aba* (Conductor): a conversa já tem lugar no NarraTer Chat; *the story* conta também o que
  outros pediram a ele e o relato.

**Evidência.**
- `[medido]` `bench/e2e/relato.sh`, no app real (build `tauri build --no-bundle`, Xvfb 1600×960, Claude Code
  2.1.332 com tema claro e `--dangerously-skip-permissions`, IS_SANDBOX=1). A tarefa, digitada direto no terminal,
  pedia para melhorar `perfil.md`. Em 7 rodadas:
  - 6 geraram o evento `finished`, 9–11 s depois do Enter, com o texto final do Claude lido do transcript
    (por exemplo: "*Mantive o título `# perfil` e escrevi abaixo dele três linhas…*");
  - 1 não gerou: o leitor de estado foi `running` → `idle` em 1 s e não voltou a `running`, embora o Claude
    tenha feito a tarefa (o arquivo mudou). É falha do leitor de estado no caminho "digitado direto", não do
    relato.
- `[observado]` Na mesma execução, a página do personagem foi aberta pelo elenco (xdotool). *What changed* mostrou
  `M perfil.md +4`. A primeira rodada mostrou "erfil.md": a função `git()` do backend apara a saída e comia o
  espaço inicial do porcelain. Corrigido com `git_untrimmed` e coberto por teste com um repositório real.
- `[observado]` O Claude Code com o próprio tema "light" fica legível no terminal de Dia (capturas da execução).
  O tema escuro padrão do Claude no papel claro não foi visto (F3).
- `[medido]` `cargo test --lib`: 110 testes passam, entre eles `changes_join_status_and_line_counts`,
  `a_change_in_the_first_line_keeps_its_whole_name` e `a_folder_without_git_has_no_changes_to_show`.

**Consequência.**
- A aba *What changed* roda dois comandos git a cada abertura e a cada fim de trabalho.
- O teste E2E gasta uma tarefa pequena da cota do Claude por rodada.
- A falha de 1 em 7 vira item do leitor de estado (backlog E).

**Revisar se:** a aba *What changed* ficar lenta em repositórios grandes; um usuário esperar ver ali o que o agente
fez fora do git (posts, sites), caso em que *The story* e o relato precisam cobrir; ou a taxa de relatos perdidos
passar de 1 em 7 em novas medições.

## D32 · O relato conta a tarefa que começa durante o boot

`2026-11-30` · uso pessoal e relato · `src-tauri/src/pty.rs` (`turn_start`, `submitted_at`, `pty_write`), `src-tauri/src/transcript.rs` (`latest_answer_since`), `bench/e2e/relato.sh`, `docs/pesquisa/dados/e5/`

**Contexto.** No app real, o relato ao terminar (D30) saiu em 11 de 13 rodadas (D31 e o início do E5). A hipótese
inicial era o leitor de tela: o Claude Code 2.1.332 no tmux deixou de animar o glifo do título
(`pesquisa/leitor-de-estado.md` §7). A gravação de uma falha (`tmux pipe-pane` + `bench/e2e/stamp.py`, lida pelo
`turn_replay`) mostrou outra coisa:
- o Enter saiu aos 5,2 s;
- o app só viu o Claude pronto pela primeira vez aos 13,9 s.

A tarefa inteira caiu dentro do que o app ainda contava como o boot. A D30 ignora o turno do boot de propósito
(`working_since: None` no spawn), para não relatar a abertura do programa como tarefa.

**Decisão.** Uma tarefa pode começar durante o boot, e há dois sinais para isso:
- **Enter pelo app.** `pty_write` com `\r` grava `submitted_at`. No fim do turno, o início é `working_since`, se
  houver, ou `submitted_at` (`turn_start`).
- **Prompt vindo de fora do app** (tmux anexado em outro lugar, o `send-keys` do teste): quando o turno do boot
  termina, ele é relatado se o transcript tiver uma resposta escrita depois do spawn (`latest_answer_since`). Isso
  vale só para quem tem transcript (Claude Code). O tempo relatado conta desde o spawn.

O turno do boot sem nenhum dos dois sinais continua sem relato.

**Alternativas consideradas.**
- *Endurecer o leitor de tela* (regra nova em `screen.rs`): a gravação mostrou que o leitor acertou o turno; o
  erro estava na contagem do boot. Mexer na tela sem necessidade violaria a D12.
- *Esperar o primeiro idle antes de aceitar digitação*: atrapalharia o usuário, e o texto que vem de fora do app
  nem passa por ele.
- *Relatar todo fim de boot que durou mais que FINISH_MIN*: geraria relato falso a cada abertura lenta de um
  agente. O transcript escrito depois do spawn é a prova de que houve conversa.
- *Detectar o prompt pela tela* (a linha "> …" do Claude): seria uma regra de tela nova, sem medição (D12).

**Evidência.**
- `[medido]` Antes, com o binário de e2899e1, em `bench/e2e/relato.sh` (app real, Xvfb, Claude Code 2.1.332 no
  tmux): 13 rodadas, 2 sem relato.
- `[medido]` Na falha gravada, o primeiro idle veio 8,7 s depois do Enter. Nas rodadas boas daquele lote, o primeiro
  idle veio antes do Enter: Enter entre 5,2 e 6,3 s, primeiro idle entre 4,0 e 4,9 s.
- `[medido]` Depois, com a6631b5, 12 rodadas: metade com `PRE_TYPE_SLEEP=0` para forçar a corrida.
  - 12 de 12 tiveram o relato com o texto do transcript, 9 a 12 s depois do Enter;
  - 9 das 12 tiveram a corrida (primeiro idle 12,0–14,5 s, Enter 2,2–6,2 s), inclusive 3 com espera de 3 s;
  - dados em `docs/pesquisa/dados/e5/`.
- `[medido]` Testes de unidade: `an_enter_during_the_boot_starts_a_task` e os casos de `latest_answer_since`
  (transcript anterior ao spawn não conta). `cargo test --lib`: 111 passam.
- `[observado]` A gravação da falha original foi apagada por engano ao limpar `/tmp`; os números acima foram tirados
  dela antes. Uma rodada com corrida depois da correção está guardada em `dados/e5/`.

**Consequência.**
- Relato também para tarefas digitadas nos primeiros segundos, que é o uso normal de quem cria um personagem e
  já escreve.
- Com o caminho por fora do app e o Claude, o tempo relatado inclui o boot (~10 s a mais).
- Agentes sem transcript (Codex, OpenCode) que recebem prompt por fora do app durante o boot continuam sem relato.
- O primeiro idle levou 12–14 s em 9 de 12 rodadas, contra ~4 s no lote anterior. A causa não foi investigada; o
  relato agora não depende dela.

**Revisar se:** aparecer relato de "tarefa" que foi só a abertura do programa (Enter sem conteúdo durante o boot);
um agente sem transcript perder relatos por prompt vindo de fora; ou o boot lento (12–14 s até o primeiro idle) se
mostrar um problema do leitor de estado (E6).

## D33 · O tmux repassa o título do agente; o relato conta tarefas a partir de 4 s

`2026-11-30` · leitor de estado · `src-tauri/src/environments.rs` (`TMUX_CONF`, `tmux_title_args`), `src-tauri/src/pty.rs` (`FINISH_MIN`), `src-tauri/examples/turn_eval.rs`, `docs/pesquisa/leitor-de-estado.md` §7–§8, `docs/pesquisa/dados/e6/`

**Contexto.** O Claude Code 2.1.332 não anima mais o glifo do título enquanto trabalha (`leitor-de-estado.md` §7).
O `turn_eval` só media o Claude num PTY direto, mas o app roda os agentes dentro do tmux, porque os terminais
persistentes vêm ligados por padrão. Faltava medir esse arranjo.

**Decisão.**
1. O tmux do app repassa o título do pane ao terminal do app: `set-titles on` e `set-titles-string
   '#{pane_title}'`. Isso vale no `TMUX_CONF` e também encadeado no `new-session` (local) e no lançamento remoto,
   porque um servidor de tmux já rodando ignora `-f`.
2. O `turn_eval` mede com o `TMUX_CONF` do app e com o ambiente limpo pela regra do app.
3. O `FINISH_MIN` do relato (D30) cai de 8 s para 4 s.

**Alternativas consideradas.**
- *Regra nova no `screen.rs` para o Claude sem glifo* (por exemplo, menu de permissão + tela piscando = atenção):
  o sinal existe e só não chegava. Repassá-lo devolve a regra medida da D11 sem regra nova (D12).
- *Ler o título direto do tmux* (`display -p '#{pane_title}'` a cada tick): custaria um processo por tick por
  terminal; o `set-titles` entrega o título no mesmo fluxo que a tela.
- *Manter o `FINISH_MIN` de 8 s*: com o leitor mais rápido, perdeu uma tarefa real de 6,6 s.
- *`FINISH_MIN` de 2 s*: os piscados medidos chegam a 2,6 s; geraria relatos falsos.

**Evidência.**
- `[medido]` `turn_eval --reps 3 --claude`, Claude Code 2.1.332, haiku, container da sessão (tabela completa em
  `leitor-de-estado.md` §8):
  - Claude no tmux com o conf do app, sem títulos: 12/12 corretos, latência mediana de 1332 a 1766 ms;
  - com títulos: 12/12, de 160 a 591 ms, igual ao PTY direto;
  - permissão: de 1372 para 160 ms.
- `[medido]` O "0/3 na permissão" da primeira medição veio do `-f /dev/null` do `turn_eval` (barra de status), não
  do app. Foi corrigido no método, e o resultado está registrado como artefato.
- `[medido]` `bench/e2e/relato.sh`, app real, com títulos. Os eventos `state` de 12+3 rodadas mostram:
  - 34 piscados (running → idle sem tarefa) de até 2,6 s;
  - tarefas reais de 6,6 a 12,2 s;
  - com o limite de 8 s, 2 de 3 rodadas tiveram relato; a perdida mediu 6,6 s.
- `[medido]` Com o limite de 4 s, 8 rodadas (4 com a corrida do boot forçada): 8 de 8 com relato e texto, nenhum
  relato falso, `took` de 6 a 10 s, relato 7 a 9 s depois do Enter (antes, 9 a 12 s). Dados em `dados/e6/`.
- `[medido]` `tests/transcripts/claude-2.1.332-tmux-{permission,silent-tool}` entram no `turn_transcripts`, que
  passa.

**Consequência.**
- O título que o agente escreve agora chega ao app nos terminais persistentes, e o `TerminalTile` pode mostrá-lo.
- Sessões antigas ganham o repasse na próxima vez que um terminal abre (comando encadeado), sem reiniciar o
  servidor.
- Tarefas de 4 a 8 s passam a ter relato.

**Revisar se:** um agente usar o título de um jeito que o repasse atrapalhe (título piscando como trabalho); surgir
relato falso de piscado acima de 4 s; ou uma versão do Claude voltar a animar o glifo (aí o tmux também repassa a
animação, sem mudança).

## D34 · O terminal de Dia fica claro e garante contraste mínimo para qualquer tema do agente

`2026-11-30` · interface · `src/lib/terminalManager.ts` (`minimumContrastRatio`), `bench/e2e/relato.sh` (`CLAUDE_THEME`), `docs/pesquisa/dados/f3/`

**Contexto.** A D27 deixou em aberto (backlog F3) se o terminal de Dia, claro, aguentaria as cores dos agentes. O tema
padrão do Claude Code é o escuro, com destaques pensados para fundo escuro. Até aqui só o tema "light" do Claude
tinha sido visto (D31).

**Decisão.** O terminal continua seguindo o tema da mesa (claro de Dia) e passa a usar `minimumContrastRatio: 4.5`
do xterm.js. Quando a cor de um caractere não tem contraste suficiente contra o fundo, o xterm a ajusta até 4,5:1.
Vale de Dia e de Noite, com qualquer agente e qualquer tema dele.

**Alternativas consideradas.**
- *Terminal escuro dentro da moldura clara* (o plano B da D27): resolveria o Claude escuro, mas devolveria ao Dia o
  bloco escuro que motivou a D27, e o Claude com tema claro ficaria ilegível no escuro.
- *Trocar o tema do Claude para "light" no `.claude.json` do usuário*: mexe na configuração pessoal de outro
  programa, e só resolve o Claude.
- *Uma opção "terminais: claro/escuro" para o usuário escolher*: ainda pode vir, mas sem ela o padrão já funciona
  com os dois temas do Claude.

**Evidência.**
- `[medido]` `bench/e2e/relato.sh` com `CLAUDE_THEME=dark` (app real, Claude Code 2.1.332, Xvfb), contraste WCAG do
  píxel mais escuro de cada elemento contra o fundo do terminal (`#fbf8f1`):

  | Elemento | Antes | Depois |
  |---|---|---|
  | texto normal | 10,6 | 10,6 |
  | caminho de arquivo (azul) | 1,4 | 4,3 |
  | "bypass permissions on" (rosa) | 2,0 | 3,9 |
  | texto apagado (cinza) | 2,7 | 4,5 |
  | marcador "●" da resposta | 1,0 (invisível) | 5,0 |

  Capturas em `dados/f3/`. `[inferido]` Os valores "depois" pouco abaixo de 4,5 vêm do método: o píxel mais escuro de
  um glifo fino com antialiasing não chega à cor que o xterm aplicou. A cor aplicada é a que atinge 4,5:1.
- `[observado]` Com `CLAUDE_THEME=light`, a rodada teve relato e a tela não mudou de aparência: as cores do tema
  claro já passavam do mínimo.
- `[citado]` `node_modules/@xterm/xterm/typings/xterm.d.ts`: "`minimumContrastRatio` … 4.5: Minimum for WCAG AA
  compliance".

**Consequência.**
- As cores de destaque dos agentes ficam mais escuras de Dia e mais claras de Noite do que o agente pediu: a
  fidelidade de cor cede à legibilidade, como manda a base (D13).
- A F3 está resolvida sem plano B.

**Revisar se:** algum agente usar cor como informação que o ajuste confunda (dois tons que viram o mesmo); ou o
custo de renderização do ajuste aparecer com muitos terminais na tela.

## D35 · Uma cena começa pela premissa: o Diretor monta o elenco e começa

`2026-11-30` · orquestração e interface · `src/lib/staging.ts`, `src/components/PremisePanel/`, `src/components/EmptyState/`, `src/components/ui/ModelPicker.tsx`, `src/lib/agents.ts` (`normalizeModel`), `src-tauri/assets/SKILL.md`, `src-tauri/assets/SKILL-portal.md`, `bench/e2e/premissa.sh`

**Contexto.** O usuário criou uma cena "Linkedin" e quis usá-la. Esbarrou em três erros:
1. **Escolher o modelo era digitar.** O campo era texto livre, e o "opus 5.5" digitado virou
   `claude --model "opus 5.5"`.
2. **A cena começava vazia.** Para orquestrar alguma coisa, ele precisava pôr um agente na mão, marcar Maestro e
   explicar o que queria.
3. **O agente recusou o pedido.** Ao "se conecte ao meu linkedin e atualize ele", respondeu que não havia conector
   nem navegador e sugeriu o Claude in Chrome. Só que o NarraTer tem portal: um Chrome de verdade, com perfil
   persistente.

O pedido dele: ao criar uma cena, dizer para que ela serve e já receber a orquestração pronta, além de uma aba para
"orquestrar a orquestração".

**Decisão.**
- **A cena vazia abre com a premissa.** O formulário pergunta *What is this scene about?* e oferece o agente
  Diretor (Claude Code, Codex, Gemini CLI, OpenCode), o modelo em chips, a pasta e *Act without asking*. Pôr um
  personagem à mão continua a um clique.
- **Set the scene põe um personagem só, o Diretor.** Ele é Maestro, tem um papel gerado (premissa e como encenar
  no NarraTer) e recebe uma deixa (*cue*). A deixa fica gravada no nó e é entregue pela fila normal quando o agente
  fica pronto, e então sai do nó.
- **Quem decide o elenco é o Diretor, não o app.** As regras dele:
  - D22: sozinho por padrão, equipe só com motivo, por `team create` com modelo ou `--spec`;
  - portal para qualquer site, e nunca dizer que não tem navegador;
  - login digitado pelo narrador no portal;
  - nota "Premise" com o plano;
  - começar o primeiro passo no mesmo turno;
  - antes de algo público, mostrar o texto final e dizer o que vai fazer, sem esperar aprovação (D30).
- **A aba *The premise*** (capa, acima do elenco; página à direita, uma por vez) mostra:
  - a premissa;
  - o elenco, com papel, programa e modelo;
  - o que está na mesa (portais);
  - *Give a new direction*, que troca a premissa e avisa o Diretor.

  Numa cena sem Diretor, a página mostra o mesmo formulário.
- **Uma cena sem repositório ganha pasta própria**, `~/narrater-scenes/<cena>` (D26), criada pelo backend
  (`fs_make_dir`) e gravada como a pasta da cena.
- **O modelo é escolhido, não digitado.**
  - O Claude oferece seus aliases (`opus`, `sonnet`, `haiku`, `fable`), que acompanham a versão mais nova.
  - *Other…* aceita um nome completo.
  - `normalizeModel` corrige o que já está gravado: família + versão com espaço ("opus 5.5") vira o alias.
- **As skills instaladas passam a dizer que há navegador.** A descrição de `narrater-portal` cobre qualquer site ou
  conta online ("connect to", "update my profile"…), e a skill base diz: *never answer that you can't reach a site*.
- Membros de uma equipe gerada herdam o *skip permissions* de quem a gerou: um membro parado num pedido de
  permissão para a cena.

**Alternativas consideradas.**
- *O app escolhe o modelo de equipe sozinho* (palavras-chave → `solo`, `dev-reviewer`…): os modelos da D23 são de
  código, e "atualizar meu LinkedIn" não cabe em nenhum. O que a premissa pede (portal, login, rascunho) só um agente
  lê.
- *Um gerador de elenco por LLM chamado pelo backend (API), sem terminal*: exigiria chave e fornecedor fixo no app,
  contra a D01. O Diretor é um agente qualquer no terminal, então o Codex ou o Gemini também servem.
- *Abrir o portal sempre que a premissa citar um site*: o app adivinharia a URL e o momento. O Diretor achou a URL
  certa do Maestri depois de descartar domínios estacionados, coisa que nenhuma regra faria.
- *Pedir aprovação antes de agir* ("propor e confirmar"): a D30 recusou a aprovação para tarefa pessoal, e o usuário
  pediu que a cena já começasse. Fica a regra de mostrar o texto antes de publicar.
- *Manter o campo de modelo livre e validar*: continuaria exigindo que o usuário soubesse o nome; os chips mostram
  as opções.

**Evidência.**
- `[medido]` `claude --model "opus 5.5" -p "Reply with PONG"` (Claude Code 2.1.333): *Claude Code doesn't recognize
  the model "opus5.5"*, código de saída 1. Com `--model opus`, respondeu PONG.
- `[observado]` A cena "Linkedin" do usuário (`~/.config/narrater/scenes/Linkedin.json`): `"model": "opus 5.5"`, e o
  `cwd` dentro de uma cópia antiga deste repositório (`~/Projects/NarraTer/Area de Teste`).
- `[inferido]` Na recusa, o agente se ofereceu para escrever "a partir do README, do docs/estado.md e dos estudos
  em docs/pesquisa/". Isso indica que ele leu o `CLAUDE.md` do repositório e se viu como desenvolvedor do NarraTer,
  não como personagem com portal. Daí a pasta própria por cena.
- `[observado]` `bench/e2e/premissa.sh`, no app real (build de release, Claude Code 2.1.333, HOME separado, sem
  Xvfb). A cena de entrada é a que o front real gravou ao clicar em *Set the scene* com o backend falso. Dados em
  `docs/pesquisa/dados/premissa/`.
  - **LinkedIn** (*Connect to my LinkedIn and keep my profile up to date…*):
    - a deixa saiu do nó 6 s depois de o app abrir, e o portal estava na cena em 12 s;
    - o Diretor decidiu trabalhar sozinho ("one account, one sequential workflow");
    - abriu o portal e o levou à página de login, escreveu a nota "Premise", mandou `narrater notify` pedindo o
      login e deixou um rascunho sem publicar;
    - 6 dos 7 comandos foram `narrater`, e nenhuma resposta disse que não tinha navegador;
    - turno de 43 s.
  - **Elenco** (comparar Maestri, Orca e Conductor pelos sites, com revisão independente):
    - 3 portais, e `team create --spec` com um Reviewer, motivo "o narrador pediu checagem independente";
    - o Reviewer herdou `skip_permissions` e foi ligado aos portais por `narrater connect`;
    - o Diretor escreveu `comparison.md` e delegou com `narrater ask`;
    - o Reviewer devolveu 6 problemas com fonte (`review.md`) e o Diretor revisou a tabela.
- `[observado]` `npm run ui:shot`: cena vazia de Dia e de Noite, e a página *The premise*
  (`dados/premissa/*.png`); `npm run check:design` ok; `cargo test` ok.

**Consequência.**
- Toda cena nova custa um turno de agente para começar. Montar à mão continua disponível.
- O papel do Diretor é texto em `staging.ts`. Quando o comportamento mudar, mede-se de novo com
  `bench/e2e/premissa.sh`.
- Com *Act without asking*, o elenco roda com a flag de pular permissões na pasta da cena. O formulário mostra a
  flag, e ela vem marcada: o usuário confirmou esse padrão em 2026-11-30.
- Não testado: Diretor Codex, Gemini ou OpenCode; *Give a new direction* no app real; uma premissa feita para
  vários dias (rotinas).

**Revisar se:**
- um Diretor de outro fornecedor não seguir o papel (não abrir portal, não escrever a nota);
- Diretores montarem equipe sem motivo, contra a D22, em mais de uma rodada;
- usuários preferirem que a cena espere confirmação antes do primeiro passo;
- o Claude deixar de aceitar os aliases de família.

## D36 · Os fios entre personagens são traços de tinta de caneta-tinteiro

`2026-12-01` · design · `src/lib/ink.ts`, `src/components/InkLine.tsx`, `src/components/{AgentPipeEdge,RopeEdge,AgentNoteEdge}`, `src/index.css` (`narrater-ink-*`), `docs/design.md` "O grafo"

**Contexto.** O usuário achou a corda que liga os personagens "sem cor, sem vida": um traço de 1,25–1,5 px com 16–18%
de opacidade, que quase some no papel (`RopeEdge.tsx` antes desta mudança). Ele propôs duas direções, barbante
vermelho de quadro ou rastro de tinta de caneta-tinteiro, e pediu protótipos das duas para comparar.

**Decisão.** Os fios são traços de tinta, desenhados sobre a física de corda da D18, que não muda.
- **O traço:** contorno preenchido de espessura variável, cheio onde a pena pousa, mais fino no meio, com uma
  pressão própria por fio (semente estável do par de nós) e uma ponta afilada onde a pena sai. A queda no meio e o
  afilamento acompanham o comprimento, para o fio curto não virar agulha. Uma cópia desfocada por baixo faz a
  tinta sangrar no papel.
- **Três penas:** a fala entre personagens (4,6, tinta a 80%), a ligação simples com portal ou arquivo (2,8, a
  42%) e a ligação com nota, em pontilhado de tinta (45%).
- **Estado:** com um personagem trabalhando, a cor da caneta respira sobre o traço ("tinta molhada"). Numa fala,
  a caneta escreve o fio de uma ponta à outra (traço com halo e uma gota de tinta na ponta) e a tinta seca.

**Alternativas consideradas.**
- *Barbante vermelho com alfinetes* (protótipo no commit 5ead4a6, `docs/pesquisa/img/fios-prototipo-*.png`):
  mais lúdico, mas é a metáfora do quadro de investigação, não a da mesa do narrador (D28). Além disso o vermelho
  já significa "falhou" ou "saiu de cena" na base (D13): com várias ligações, a mesa ficaria em alerta. Recusado
  pelo usuário depois de ver os dois.
- *Manter a corda e só aumentar espessura e opacidade*: resolve o "apagado", mas não dá personalidade, que era o
  pedido.
- *Traço de tinta com largura fixa* (`stroke` simples): mais barato, mas sem a variação de pressão a linha não lê
  como feita à mão.
- *Pulso de luz da fala, como antes* (cometa com brilho): de Dia, a caneta azul-tinta sobre a tinta azul-escura
  quase não aparecia (primeira versão, observado nas capturas). A escrita com halo e gota resolve.

**Evidência.**
- `[observado]` Capturas do front real com o backend falso, de Dia e de Noite (cena com fios longos, um vertical
  curto, um personagem trabalhando e uma fala disparada pelo evento `narrater_msg`): `docs/pesquisa/img/
  fios-prototipo-close.png` (corda, tinta e barbante) e `fios-tinta-close.png`, `fios-tinta-fala-dia.png` (a
  versão final). Na fala de Dia, quadros a 180, 420, 700 e 1200 ms mostram o fio azul com halo e, depois, a tinta
  seca.
- `[observado]` A primeira versão afilava as duas pontas, e o fio vertical curto virava "agulha". Sem afilar a
  largada e com a queda do meio proporcional ao comprimento, ele passou a ler como traço de pena.
- `[observado]` Escolha do usuário entre os dois protótipos: a tinta.
- `[inferido]` Custo: um `getStroke` por fio por quadro da física, só enquanto a corda se mexe (ela para ao
  assentar, `ROPE.settleFrames`); não foi medido com dezenas de fios.

**Consequência.**
- Os fios passam a ser o elemento mais visível da mesa depois dos personagens, e a escrita da fala vira o momento
  de movimento mais marcante.
- O protótipo do barbante (seletor no `localStorage`, tokens `--string`/`--pin`, `EdgeBody`, `edgeStyle.ts`) saiu do
  código.

**Revisar se:** uma cena com dezenas de fios ficar pesada (medir o custo do `getStroke` por quadro); a tinta escura
competir com o texto dos personagens na vista geral; ou o usuário quiser a cor do fio ligada ao papel dos personagens.

## D37 · Três tintas nos fios (preta, azul, vermelha) como estado, e a volta de tinta no personagem que trabalha

`2026-12-01` · design · `src/index.css` (`--ink-*`, `.narrater-tile-working`), `src/components/InkLine.tsx`, `src/components/AgentPipeEdge/`, `src/components/TerminalTile/`, `docs/design.md` "O grafo"

**Contexto.** Depois da D36, o usuário pediu as tintas preta, azul e vermelha, com tons próprios para o modo escuro,
e sugeriu uma animação em volta da janela ativa. Ele gostou da espessura e da animação do fio "quando estiver em
processo".

**Decisão.**
- **Tintas:** três tokens (`--ink-rgb`, `--ink-blue-rgb`, `--ink-red-rgb`), com valores de Dia e de Noite. Cada
  tinta é um **estado**:
  - preta: repouso;
  - azul: a caneta trabalhando (tinta molhada quando um dos dois trabalha, uma fala sendo escrita, seleção);
  - vermelha: a última fala do fio terminou em `failed`, `timeout`, `cancelled` ou `exited`, ou um dos dois saiu
    de cena. O vermelho fica até uma nova fala dar certo.
- **"Janela ativa"** lida como o personagem que trabalha: uma volta de tinta azul percorre a borda do tile (gradiente
  cônico mascarado, 3,2 s por volta), só enquanto ele está em `running`.

**Alternativas consideradas.**
- *Tinta escolhida pelo usuário por fio* (como a cor de um papel): também leria "preto, azul, vermelho", mas
  tornaria a cor decoração, contra a regra "cor é estado" (D13). Fica possível depois, se o usuário pedir.
- *Usar os tokens `--accent` e `--danger` nos fios*: a tinta de caneta-tinteiro pede um azul-real mais saturado que
  o azul da interface. De Noite, o `--accent` (`#9db4ee`) fica a só 1,6:1 da tinta clara e quase não se
  distingue dela.
- *Animar o tile selecionado em vez do que trabalha*: a seleção já tem o anel da caneta. A animação diria "estou em
  foco", e não "estou trabalhando", que é o que o fio molhado também diz.
- *Volta de tinta também em quem espera por você*: esse personagem já tem o anel do marcador laranja e o
  "Waiting on the narrator". Duas animações no mesmo tile disputariam atenção.

**Evidência.**
- `[medido]` Contraste WCAG contra o papel (`#f4efe4` de Dia, `#1c1b18` de Noite):
  - Dia: preta 15,1, azul-real 6,6, vermelha 5,8;
  - Noite: tinta clara 13,4, azul `#7fa2ff` 7,0, coral `#ff7a6b` 6,8;
  - o azul de Dia no papel de Noite cairia para ~2,6:1, daí os tons próprios.
  - Entre si: azul × vermelho 1,1:1 nos dois temas (distinção pelo matiz); azul × tinta clara de Noite 1,9:1, contra
    1,6:1 do `--accent`.
- `[observado]` `npm run ui:shot`-like com uma cena de teste (`docs/pesquisa/img/fios-tres-tintas.png`): fio
  vermelho onde a última fala falhou no check, fios azuis molhados ao redor do personagem que trabalha.
- `[observado]` Quatro quadros a cada 0,8 s (`personagem-trabalhando-volta.png`): a volta de tinta passa por cima,
  pela direita, por baixo e pela esquerda do tile. A primeira versão (cauda curta, 2 px) mal se via e ganhou cauda
  mais longa.
- `[inferido]` `@property` (para animar o ângulo) existe no WebKitGTK recente. Sem ele, o tile fica com um contorno
  parado, e nada quebra. Não foi visto no app compilado.

**Consequência.**
- O fio passa a contar a história da conversa: preto (combinado), azul (acontecendo) e vermelho (deu errado).
- A volta de tinta é o segundo movimento contínuo da mesa, depois da tinta molhada, e os dois aparecem juntos
  (mesmo personagem).

**Revisar se:** o vermelho persistente incomodar (por exemplo, se o usuário quiser que ele apague sozinho depois de um
tempo); a volta animada pesar com muitos personagens trabalhando ao mesmo tempo; ou o usuário preferir a tinta escolhida
por fio.

## D38 · A tinta sangra no papel por um contorno largo, não por filtro de desfoque

`2026-12-01` · desempenho · `src/lib/useRope.ts` (`bleeds`), `src/lib/ink.ts` (`BLEED`), `src/components/InkLine.tsx`, `bench/ui/perf-fios.cjs`, `docs/pesquisa/dados/d38/`

**Contexto.** A D36 deixou para medir o custo dos fios de tinta numa cena grande. O sangramento da tinta no papel
era uma cópia do traço com `filter: blur(1.2px)`, redesenhada a cada quadro da física em cada fio.

**Decisão.** O sangramento vira um segundo contorno da `perfect-freehand`, 2,2 px mais largo, preenchido com a tinta a
12% de opacidade, sem filtro. A medição fica no repositório (`npm run ui:perf`).

**Alternativas consideradas.**
- *Manter o blur*: custou ~5 fps (de ~53 para ~48) com 30 personagens e um deles se movendo.
- *Tirar o sangramento*: é o mais rápido (~55 fps), mas a tinta perde o efeito de papel que a D36 escolheu.
- *Calcular o traço só a cada 2 quadros*: o cálculo do traço custa 0,04–0,07 ms; não é ele que pesa.

**Evidência.**
- `[medido]` `docs/pesquisa/dados/d38/README.md`, com 4 medições por variante, fps ao mover um personagem:
  - sem tinta: 53,4;
  - com blur: 48,0;
  - sem sangramento: 55,4;
  - contorno largo: 51,2.
  Parado, tudo fica em 60 fps. O ruído é de ±4 fps: só a perda do blur passa disso; a melhora do contorno largo
  sobre o blur é provável, não exata.
- `[medido]` `inkOutline` numa corda de 30 pontos: 0,04–0,07 ms por chamada (2000 repetições).
- `[observado]` Capturas de Dia e de Noite (`dados/d38` é a medição; a captura do close ficou igual à da D37).
- `[inferido]` A maior parte da queda ao arrastar (60 → ~53 fps sem tinta) vem da física de corda e dos 30
  terminais, não da tinta. Ela não foi investigada; o Chromium sem GPU não é o WebKitGTK do app.

**Consequência.** Um `getStroke` a mais por fio por quadro (desprezível) no lugar de um filtro por fio. A perda de
quadros ao arrastar numa cena grande continua existindo e é da física e dos terminais.

**Revisar se:** o WebKitGTK do app real mostrar outro perfil; ou uma cena real passar de 30 personagens e a queda
incomodar (aí o próximo alvo é a física de corda: `obstacleKey` e o passo da corda por quadro).

## D39 · Terminal de Dia em peso 500; o "dim" dos agentes fica em ~3:1 por limitação do xterm

`2026-12-01` · interface · `src/lib/theme.ts` (`xtermFontWeight`), `src/lib/terminalManager.ts`, `docs/pesquisa/dados/d39/`

**Contexto.** O usuário sente que o texto do terminal, das notas e de outras partes às vezes fica "muito apagado".
Havia três suspeitas:
- resolução: o canvas do terminal desenhado abaixo da densidade da tela;
- peso da fonte: o JetBrains Mono 400 é fino em 12–13 px;
- contraste dos textos secundários dos agentes.

**Decisão.**
- O terminal de Dia passa a usar JetBrains Mono **500**; o de Noite continua em 400.
- O `minimumContrastRatio` continua em 4,5: subir para 7 só melhorou as cores (verde de 5,3 para 6,1).
- O "dim" (SGR 2) fica como limitação conhecida, com opções abaixo.
- Nada muda na resolução: o app já desenha o terminal na densidade da tela.

**Alternativas consideradas.**
- *`minimumContrastRatio` 7*: escurece mais as cores dos agentes e não alcança o "dim", que é o que fica apagado.
- *Reescrever o SGR 2 na saída do PTY (trocar "dim" por uma cor cinza)*: os programas desligam o "dim" com SGR 22
  ou 0 sem trocar a cor, e a troca deixaria texto cinza onde não devia. Frágil.
- *Trocar a constante 0,5 do `@xterm/addon-webgl`* (plugin do Vite ou patch-package): resolve, mas mexe em código
  minificado de terceiros e quebra a cada atualização. Fica como opção explícita, se o "dim" incomodar no uso.
- *Renderizador DOM do xterm no lugar do WebGL*: não foi medido; mais lento com muitos terminais.

**Evidência.**
- `[observado]` App compilado (WebKitGTK) com `GDK_SCALE=2`: o terminal tem a mesma nitidez do título em serifa, em
  recorte 1:1 (`dados/d39/app-real-2x-nativo.png`). O borrado das capturas do `ui:shot` é do Chromium headless sem
  GPU: o canvas WebGL sai em 1x até numa página isolada, sem escala, e alinhar ao píxel não muda nada.
- `[medido]` Contraste por linha (`dados/d39/README.md`), no terminal de Dia: o texto normal vai de 13,0 para
  13,5:1 com o peso 500, e as cores de 5,0 para 5,3:1. O "dim" fica em 3,0:1 (Dia) e 4,1:1 (Noite) em todas as
  variantes. `[citado]` O motivo é `multiplyOpacity(h, gn)` com `gn=.5` em `@xterm/addon-webgl` 0.19.
- `[medido]` No app real, a tela do Claude Code 2.1.332 tem todas as linhas com 5,8:1 ou mais: hoje o "apagado" não
  vem do Claude.
- `[inferido]` O "apagado" que o usuário vê pode vir também do zoom da vista geral: no enquadramento inicial
  (~0,5), a letra do terminal fica com ~6,5 px na tela. É tamanho, não nitidez nem cor.

**Consequência.** Tinta mais firme no terminal de Dia. O texto "dim" de outras CLIs (o Codex o usa em dicas e
status) continua em ~3:1.

**Revisar se:** o usuário apontar uma tela específica que continua apagada (medir qual destas causas é); o "dim" de
uma CLI incomodar no uso (aí, a troca da constante); ou o xterm passar a expor a opacidade do "dim".

## D40 · O custo de cada turno vem do transcript, em tokens, uma vez por mensagem

`2026-12-02` · observabilidade · `src-tauri/src/costs.rs`, `transcript.rs` (`last_turn_usage_in`), `examples/cost_probe.rs`

**Contexto.** O usuário quer saber quanto cada fala custou, também por cena e com histórico, "para a nossa análise do
projeto e para usuários futuros" (backlog I9, `docs/pesquisa/ades.md` §6.3).

**Decisão.**
- No fim de cada turno de agente, o backend lê o `usage` daquele turno no transcript do Claude e grava uma linha em
  `~/.config/narrater/costs.jsonl` (cena, personagem, modelo, começo da fala, duração, tokens de entrada, cache
  escrito, cache lido e saída, se foi pedido de outro personagem).
- Conta-se **uma vez por `message.id`**; cada turno entra uma vez (chave: o `uuid` do prompt), mesmo com vários
  idles na tela ou depois de reiniciar o app.
- Grava-se **tokens**, não dólares. Dólar, se aparecer, é estimativa rotulada.
- A gravação começou antes da tela, porque o histórico só existe a partir do dia em que se grava.

**Alternativas consideradas.**
- *Custo da linha de status (D17)*: só o acumulado da sessão, em dólar, só com a linha instalada; sem tokens nem turno.
  Fica como fonte complementar.
- *Somar o `usage` por linha do transcript*: conta a mesma mensagem várias vezes (evidência abaixo).
- *Pedir ao agente que reporte o custo*: fere a D01.
- *Gravar dólares*: preço muda, e quem usa assinatura não paga por token.

**Evidência.**
- `[medido]` `cargo run --example cost_probe -- <transcript>` no transcript desta sessão de trabalho: 40 turnos; a
  soma por linha daria 2,16× o valor deduplicado; as 338 mensagens com cópias repetidas têm cópias idênticas, então
  ficar com uma cópia por id é exato.
- `[medido]` No app real (`dados/d41/`): uma linha para o turno, 123 242 tokens, igual ao que o `cost_probe` lê do
  transcript da mesma rodada.
- `[observado]` O `usage` traz `input_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens`,
  `output_tokens` e o `model` em cada mensagem do assistente (Claude Code, dezembro de 2026).

**Consequência.** Agentes sem transcript lido (Codex, OpenCode, Gemini) não aparecem no custo: o registro não inventa.
Um turno visto como terminado cedo demais pela tela (ainda em curso no transcript) é lido de novo no próximo idle.

**Revisar se:** o Claude mudar o formato do transcript (o teste `a_turn_counts_each_message_once` fixa o atual); um
segundo agente ganhar leitura de transcript (aí entra no mesmo registro); ou o custo por turno divergir do da linha
de status numa medição lado a lado.

## D41 · Rascunhos anteriores num git do NarraTer, fora da pasta do personagem

`2026-12-02` · segurança · `src-tauri/src/drafts.rs`, `src/components/AgentPanel/DraftsTab.tsx`

**Contexto.** "Isso é importante para o caso de a orquestração se tornar algo errado sem querer." O usuário escolheu os
rascunhos anteriores (backlog I4, `docs/pesquisa/ades.md` §6.1): voltar um turno de um personagem, ou a cena inteira.

**Decisão.**
- No começo de cada turno de agente local (entrega da fila ou idle → trabalhando), o app guarda o conteúdo dos arquivos
  da pasta do personagem como um commit num repositório só do NarraTer (`<data>/narrater/drafts/<pasta>`), usado com
  `--git-dir`, `--work-tree` e um índice próprio.
- Voltar: primeiro guarda o que há agora como rascunho, depois põe os arquivos como estavam e apaga só os arquivos
  que algum rascunho guardou e que surgiram depois. Ignorados ficam intocados.
- Voltar é recusado enquanto alguém trabalha naquela pasta. A cena inteira volta ao rascunho de cada pasta no mesmo
  momento.
- A página diz, antes de tudo, o que **não** volta: o que saiu da mesa (post, e-mail, push) e a memória do agente.
- Recusados: a raiz, a pasta pessoal, pastas com mais de 20 000 arquivos e personagens remotos.

**Alternativas consideradas.**
- *`git stash create` / commits no repositório do usuário*: mexe nos refs dele e não funciona em pasta sem git (uso
  pessoal, D26).
- *Cópia da pasta (rsync) por turno*: sem deduplicação; pesa a cada turno.
- *`/rewind` do Claude Code*: é do fornecedor e só para o Claude; a D01 pede que funcione com qualquer CLI.
- *Andar (worktree) por turno*: isola, mas não devolve uma pasta ao estado anterior, e não existe sem repositório.

**Evidência.**
- `[medido]` Quatro testes em `drafts.rs`: pasta sem git volta com arquivo editado, apagado, novo, renomeado, binário e
  pasta nova; ida e volta sem perda; num repositório, `HEAD`, índice do usuário e saída ignorada (`build/`) intactos;
  nenhum `.git` criado na pasta.
- `[medido]` Neste repositório (546 arquivos fora do `.gitignore`): primeiro rascunho 2,1 s, os seguintes ~10 ms;
  depósito com 14 MB.
- `[medido]` No app real com Claude Code (`dados/d41/`, uma rodada): o rascunho saiu no começo do turno com o
  `perfil.md` ainda original, e a edição veio depois. `[inferido]` Um agente que editasse antes de a tela mostrar
  trabalho (~0,2 s) teria a primeira edição dentro do rascunho; não visto.

**Consequência.** Toda pasta de personagem ganha um depósito em `<data>/narrater/drafts`, que só cresce (sem poda por
ora). Dois personagens na mesma pasta voltam juntos.

**Revisar se:** o depósito crescer demais no uso (aí, poda dos rascunhos velhos); o primeiro rascunho de uma pasta
grande travar a sensação de início de turno; ou um agente real editar antes do rascunho (medir com `turn_eval`).

## D42 · O nome sai da janela e os fios vão de nome a nome, escritos pela pena; a câmera voa

`2026-12-03` · design · `src/lib/quill.ts`, `src/lib/useQuill.ts`, `src/lib/camera.ts`, `src/lib/entrance.ts`,
`src/components/{TerminalTile,PortalTile,InkLine,QuillConnectionLine}`, `src/hooks/useFollowStory.ts`

**Contexto.** "O nosso front tá quase idêntico ao do Maestri... mudamos tanto mas ainda parecemos uma cópia; uma coisa
que pega muito é como ele se conecta nesses blocos." `[observado]` No `ui:shot` de 2026-12-02, cada personagem era uma
janela com barra de título, e as cordas penduradas (D18) saíam das bordas entre caixas encostadas. É exatamente a
forma do Maestri, que chama as conexões de *ropes* (`[citado]` `pesquisa/maestri.md`). A tinta (D36, D37) mudou a cor
do fio, não a forma. Também: "o vídeo ficou terrível porque a mudança de câmera é tudo muito brusca", e a criação da
orquestração deveria ser "mais suave, com animação da tinta da caneta indo até lá".

**Decisão.**
- **O nome fica na mesa, não na janela.** O personagem é uma placa e uma página. A placa tem 36 px, sem fundo: o ponto
  de estado, o avatar, o nome em serifa de 17 px, *papel · programa* e o estado narrado. A página embaixo (`bg-term`,
  raio de 14 px) é só o terminal. O portal segue o mesmo desenho. A nota continua nota.
- **Um ponto da pena por nó** (`NIB_AT`, 12×17 px do canto): é o ponto de estado. Todas as alças ficam ali (os ids
  antigos dos quatro lados continuam, para as arestas salvas). Em repouso, invisível; no hover, um anel de tinta.
- **O fio é um traço de pena de nome a nome** (`quill.ts`), não uma corda:
  - primeiro um arco suave para cima da página;
  - se todos os arcos baixos cruzam uma página, um traço que passa rente ao canto de uma delas;
  - depois, um arco mais alto;
  - se todos cruzam, o que menos cruza. Cada trecho sob uma página custa 350 px de traço: o fio pode passar por trás de
    uma página, mas não dá a volta na mesa.

  As pontas não ganham folga. É determinístico. Quando um nó se move, o traço desliza até a nova forma (uma
  aproximação de 28% por quadro). Nada pende nem balança.
- **Entrar em cena** (`entrance.ts`). O que chega enquanto o narrador olha:
  - a página sobe do papel (620 ms, de 14 px abaixo, sem desfoque no fim);
  - o nome é escrito da esquerda para a direita (760 ms);
  - o fio é escrito pela pena de um nome ao outro: uma máscara descobre a tinta, e uma gota azul vai na frente
    (1,1 s, depois de 380 ms);
  - a tinta azul seca em preto.

  O que já estava na mesa quando a cena abre não anima, nem quando volta à vista.
- **A câmera voa** (`camera.ts`, o caminho de van Wijk e Nuij, com ρ = 1,25). Para um alvo longe, ela se afasta um
  pouco no caminho, desliza e se aproxima, em 0,9–2 s com aceleração suave. O clique no elenco usa o mesmo voo.
- **Seguir a história (I10) fica calmo:**
  - um personagem só conta como trabalhando depois de 1,5 s seguidos, e só deixa de contar depois de 3 s parado (o
    leitor de estado pisca entre *at work* e *ready* por segundos);
  - espera 1,2 s de calma e descansa 4 s entre dois voos;
  - inclui quem acabou de entrar em cena;
  - não se move se todos que ele enquadraria já estão inteiros na tela com zoom de 0,55 ou mais.

  Só um movimento de verdade desliga o seguir (`onMove` com evento, e os botões de zoom e de enquadrar). Antes era
  `onMoveStart`, e um simples clique na mesa desligava.
- Ao arrastar uma fala nova, a linha é o mesmo arco, na tinta da caneta.

**Alternativas consideradas.**
- *Manter as cordas e mudar só o estilo*: foi a D36. A forma continuou sendo a do Maestri, e o usuário notou.
- *Roteamento ortogonal (estilo diagrama)*: já recusado na D18. Rígido e técnico, contra "a mesa do narrador".
- *Linhas retas de centro a centro*: passam por baixo das páginas e somem.
- *Só trocar a moldura da janela (outro cabeçalho)*: continua sendo uma janela com título, o que lê como Maestri e
  como sistema operacional, não como um nome escrito numa página.
- *`fitView` com duração maior*: continua um deslize reto, que atravessa a mesa no mesmo zoom. E não resolve o pulo
  quando o estado pisca, que pede o respiro.

**Evidência.**
- `[observado]` `npm run ui:shot` (Dia e Noite): nomes na mesa, arcos de nome a nome, sem fio cruzando página.
- `[medido]` `node bench/ui/entrada.cjs`: o Narrador recruta um personagem pela CLI (falso). O fio novo nasce com a
  máscara da pena, e ela some depois. Há 4 personagens na mesa, e os quadros de 150 ms a 3,4 s mostram a página
  subindo, o nome, a pena e a câmera.
- `[observado]` Tomada 3 do vídeo (app real, Claude Code, 2026-12-03), com o primeiro voo (respiro de 2,6 s, sem
  histerese): a câmera ainda saltava a cada ~3 s entre 27 s e 78 s, porque o Dev e o Revisor piscavam entre
  trabalhando e prontos. O botão de enquadrar também não segurava: o seguir trazia a câmera de volta. Daí a histerese,
  o "já está na tela" e os botões contando como a mão.
- `[medido]` `node bench/ui/follow.cjs`, seis verificações, todas passando:
  - um pisca de 0,5 s não move a câmera;
  - trabalho de verdade move;
  - espera o narrador;
  - depois vai;
  - o botão de afastar desliga o seguir;
  - rolar a mesa também.
- `[medido]` `npm run ui:perf` (`bench/ui/perf-fios.cjs`): a cena de 30 personagens, com um deles se movendo pelo
  store a ~30 vezes por segundo, duas rodadas de cada.
  - Corda (antes): 48,9 / 52,3 e 48,6 / 53,3 fps.
  - Pena, na primeira versão: 25–41 fps. Cada fio refazia o caminho contra todos os nós a cada movimento de qualquer
    um.
  - Pena, com cada fio olhando só os nós perto dele (`near`) e parando a contagem quando já perdeu: 58,1 / 59,3 e
    56,8 / 58,4 fps.
  - Pena, com o custo de cruzar (a versão final): 55,9 / 50,7 fps.

  Parado, 60 fps nos três casos. Chromium headless sem GPU: o número compara rodadas, não o app real.

**Consequência.** A D18 deixa de valer para a forma (o código de `rope.ts` fica para o desenho do caminho e o teste de
colisão), e a D36 vale sobre o traço da pena. Um fio pode dar uma volta longa quando o ponto da pena está do lado
oposto ao do outro personagem; isso é aceito como o gesto de quem liga dois nomes numa página.

**Revisar se:** usuários se perderem com fios longos (aí, um segundo ponto de ancoragem por lado); o `ui:perf` cair
abaixo de 50 fps arrastando; ou a entrada em cena atrapalhar quando o Diretor monta muitas páginas de uma vez
(aí, entradas escalonadas).

## D43 · A mesa deixa de parecer o Maestri: a pilha do personagem, a prateleira, a pasta e a câmera

**Contexto.** O usuário viu a interface lado a lado com a do Maestri e disse que é "impossível dizer que não é uma
cópia": as mesmas posições, os mesmos itens, a nota boiando ao lado do terminal ligada por um fio. Pediu uma
repaginada. Mostramos três direções num artefato interativo (Pilhas, Livro, Montagem); o usuário escolheu
**Pilhas**, gostou do post-it e pediu de volta a capa com cenas e andares, poder puxar pastas para a mesa e ligar a
câmera do computador como um portal. Livro e Montagem ficam como vistas extras, depois.

**Decisão.**
1. *A pilha do personagem.* Nota ligada a um personagem por fio de nota vira post-it atrás da página (só o título
   aparece sob a borda). Ela continua um nó da cena: a CLI lê e escreve igual, `narrater list` mostra igual (D01);
   só o canvas não a desenha na mesa (`stuckNotes`). *Leave on the desk* marca `loose` e ela volta a boiar com o fio.
2. *O verso.* A orelha da página a vira: no verso, o que mudou e os rascunhos (F6, D41) sem abrir o painel lateral.
3. *A prateleira.* Na capa, abaixo do elenco: pastas, câmera, página da web, nota. Arrasto por eventos de ponteiro e
   um evento de janela para o canvas (`shelf.ts`), não drag and drop do HTML, que o WebKitGTK reserva para arquivos
   vindos de fora. Sob a cena ativa, os atos (andares), com *act one* para o térreo. Fechada, a capa vira lombada.
4. *A pasta.* O `FileTreeTile` vira uma pasta de papel (tokens novos `--folder-bg`, `--folder-line`), com placa
   igual à do personagem, os arquivos mudados por quem está ligado em marca-texto e *X reads here*.
5. *A câmera.* Um nó `camera`. O WebKitGTK só libera `getUserMedia` com `enable-media-stream` e um pedido de
   permissão respondido: liberamos só `UserMediaPermissionRequest` e só na janela do app (`allow_camera`, crate
   `webkit2gtk` 2.0, a mesma que o wry usa). O agente olha com `narrater camera look`, que salva um quadro em PNG e
   devolve o caminho. A permissão é o fio (como no portal); o narrador pode tampar a câmera, e aí ninguém olha.

**Alternativas recusadas.**
- *Só trocar cores e fontes de novo:* foi o que fizemos em D27–D29; a disposição (janela + nota + fio, barra
  lateral de lista) continuou a do Maestri, que é o que o usuário reconheceu.
- *Nota como aba dentro do terminal:* esconde que é um nó que outros agentes podem ler e escrever, e quebra o fio
  como permissão. O post-it mantém o nó e só muda onde ele é desenhado.
- *Livro (uma cena por página dupla) ou Montagem (linha do tempo) como vista principal:* mudam demais o canvas
  infinito que é a base do app; o usuário preferiu as Pilhas e quer as outras como vistas extras.
- *Drag and drop do HTML para a prateleira:* no Tauri o webview pega o drop para arquivos externos
  (`dragDropEnabled`); desligar quebraria soltar arquivos do sistema. Ponteiro funciona igual nos dois.
- *Câmera por um processo nativo (GStreamer/v4l2 no Rust):* mais código e uma dependência de sistema; o
  `getUserMedia` do próprio webview já entrega a imagem ao vivo e o quadro.
- *Liberar todas as permissões do webview:* abriria geolocalização, notificações etc. sem o narrador saber.

**Evidência.**
- `[observado]` `npm run ui:shot` (Dia e Noite): `dia`, `noite`, `postit` (post-it puxado), `verso` (página
  virada, Noite) e `prateleira` (câmera arrastada da capa até a mesa, criada onde foi solta).
- `[medido]` `node bench/e2e/camera.cjs` (Chromium com câmera falsa, front real, backend falso): quatro
  verificações passando — quem tem fio olha e um PNG é salvo; quem não tem é recusado; a página diz quem olhou; a
  câmera tampada recusa até quem tem fio.
- `[medido]` `cargo test`: 121 + 8 + 1 passando (inclui toda subcomando com ajuda, agora com `camera`).
- `[inferido]` A câmera no WebKitGTK do usuário não foi vista: depende do GStreamer com `pipewire`/`v4l2` instalado.
  Se `getUserMedia` falhar, a página diz por quê (*No camera found*, *wasn't allowed*…), sem derrubar nada.

**Revisar se:** o usuário perder notas por não ver que estão atrás da página (aí, contador na placa); a câmera não
abrir no app real com GStreamer instalado (aí, captura nativa); ou o arrasto da prateleira conflitar com soltar
arquivos de fora.

## D44 · O fio sai do lado que encara o outro nó, não do nome (revisa a D42)

**Contexto.** Com a D42, todo fio saía e chegava no ponto da pena, no canto de cima à esquerda, junto do nome. Vendo
a cena com a pasta, a câmera e o portal (D43), o usuário achou feio: "ta tipo contornando tudo". Com um ponto só por
nó, um fio para um nó abaixo ou à direita precisa subir até o canto e dar a volta pelas páginas. Na captura, o
Narrador→pasta e o Dev→Revisor faziam arcos largos pela esquerda da mesa.

**Decisão.** Cada nó tem quatro portas, no meio de cada lado. O fio liga uma porta de cada nó, só entre lados que se
encaram (a normal de cada porta aponta para a outra), numa curva cúbica com as tangentes saindo perpendiculares ao
lado. Dos pares possíveis, ganha o traço mais curto mais um custo por trecho sob outra página (260 px). Se as páginas
se sobrepõem, o fio vai de centro a centro pelo lado mais próximo. A tinta, a pena e a entrada continuam as da D42.

**Alternativas recusadas.**
- *Manter de nome a nome, com desvio melhor:* o problema é o ponto de partida. Com o nome no canto, qualquer
  vizinho abaixo vira volta.
- *Portas em qualquer ponto da borda (de centro a centro):* os fios ficam em ângulos tortos e se cruzam perto das
  quinas. O meio do lado é previsível e lê como diagrama limpo.
- *Roteamento ortogonal (cotovelos):* lê como fluxograma de sistema, não como traço de pena.

**Evidência.**
- `[observado]` `npm run ui:shot`: na mesma cena da captura do usuário, os fios são curtos e diretos (Narrador→Dev
  lado a lado, Dev→Revisor de baixo para cima, Revisor→câmera, Dev→pasta), sem volta pela mesa.
- `[medido]` `npm run ui:perf` (30 personagens, um arrastado): 56,2 fps, p95 de 33 ms, contra 55,9 fps da D42.

**Revisar se:** muitos fios chegarem na mesma porta e ficarem ilegíveis (aí, espalhar as portas ao longo do lado);
ou o usuário sentir falta de ver de quem é o fio pelo nome (aí, uma marca da pena no nome quando o fio está em foco).

## D45 · Servidor iniciado num terminal abre sua página sozinho, lido do /proc

**Contexto.** O usuário quer pedir ao terminal para iniciar algo e ver a página aparecer na mesa, em vez de abrir por
fora. Para programas web isso já era possível (`narrater portal create`), mas dependia do agente lembrar e saber a
porta.

**Decisão.** O backend (`ports.rs`) olha a cada 1,5 s os sockets TCP em escuta (`/proc/net/tcp`, `tcp6`), os
sockets de cada processo (`/proc/<pid>/fd`) e a árvore de processos. Uma porta é de um terminal quando quem escuta
descende da raiz dele: o filho do PTY ou, com tmux, o shell do painel. A porta só é anunciada (`port_opened`) quando
responde a um `GET /` com 2xx ou 3xx. O canvas abre um portal nela, ligado ao terminal, a menos que um portal ligado a
ele já mostre essa porta. Se o narrador fecha essa página, ela não reabre até a porta fechar (`port_closed`).

**Alternativas recusadas.**
- *Ler a URL que o programa imprime na tela:* cada ferramenta imprime de um jeito (Vite, Next, Jupyter com token),
  e a regra viraria uma lista de formatos. O `/proc` não depende do que o programa diz (D01).
- *Hook ou flag do agente para avisar a porta:* exige cooperação (contra D01).
- *Abrir para qualquer porta em escuta:* abriria página para bancos, LSPs e a ponte WebSocket do próprio Claude
  Code (que responde 426). Exigir 2xx/3xx no `GET /` filtra isso.
- *Só sugerir (um chip "abrir?") em vez de abrir:* o pedido do usuário é que a página apareça; fechar uma vez é a
  recusa, e ela é lembrada.

**Evidência.**
- `[medido]` `cargo test ports`: um `python3 -m http.server` filho de um `sh` tratado como raiz é encontrado, com
  a porta e o nome do programa, e responde HTTP. Um processo fora das raízes não é de ninguém. 426, 404 e SSH não
  contam como página.
- `[medido]` `node bench/e2e/apps.cjs` (front real, backend falso): uma porta já mostrada por um portal ligado não
  abre nada; uma porta nova abre uma página; a mesma porta duas vezes abre uma só.
- `[observado]` App real (build release, Xvfb, tmux ligado): um terminal que roda `python3 -m http.server 8765`
  ganhou o portal `localhost:8765`, ligado a ele, mostrando a listagem. Reaberta a cena, o portal salvo foi
  reconhecido e nenhum segundo portal foi criado.

**Revisar se:** abrir sozinho incomodar (aí, preferência para só sugerir); aparecerem servidores com página que
respondem 401 em `/` (aí, aceitar 401); ou terminais remotos (SSH, Docker) precisarem disso (aí, ler o `/proc`
remoto, como o tmux remoto).

## D46 · Programa de desktop como página: tela própria servida na web, vista num portal

**Contexto.** Na mesma conversa, o usuário pediu para iniciar aplicativos de desktop dentro do NarraTer, como uma
página na mesa.

**Decisão.** `narrater app open "COMMAND" ["Name"]` (ou *An app…* na prateleira) roda o programa numa tela X própria,
servida como página web, e o canvas abre um portal nela, ligado ao terminal que pediu (`apps.rs`, `src/lib/apps.ts`).
O caminho depende do que está instalado:
- se há **xpra 4+ com xpra-html5**, ele é usado;
- se não, **Xvfb + x11vnc + websockify + noVNC**, com matchbox-window-manager (opcional) para o programa encher a
  tela.

O agente dirige o programa como um portal: screenshot, clique por coordenada, `type` e `key`. Como o noVNC só lê
teclas, o `portal type` numa página de programa manda tecla por tecla em vez de `insertText`. Fechar a página para o
programa. Quando o programa sai, a tela e os servidores param, e todos morrem com o app (`PR_SET_PDEATHSIG`). A
página guarda o comando (`app`, `app_dir`), e o programa recomeça quando a cena é aberta e a página aparece.

**Alternativas recusadas.**
- *Encaixar a janela nativa dentro da janela do Tauri (XEmbed/reparent):* frágil, não existe no Wayland e não segue
  o zoom nem a posição da mesa.
- *GTK Broadway:* só serve para programas GTK; Qt, Electron e X11 puros ficam de fora.
- *Só xpra:* o pacote do Ubuntu 24.04 (xpra 3.1.5) não tem servidor funcionando (`Invalid subcommand 'start'`), e o
  xpra novo vem de um repositório de fora. As peças VNC estão em toda distribuição.
- *Capturar a janela por um processo nativo e desenhar num `<canvas>`:* reimplementaria o VNC.

**Evidência.**
- `[medido]` `cargo test apps -- --include-ignored`: o xclock abre, a página responde HTTP, e `close` para tudo
  (a porta deixa de responder).
- `[medido]` Chromium headless na página do noVNC (`cargo run --example app_probe -- gedit`): o gedit enche a tela
  com o matchbox. Cliques e teclas (`keyboard.type`) chegam ao programa. O `insertText` se perdia, daí o `type`
  tecla por tecla.
- `[observado]` App real (build release, Xvfb): um terminal rodou `narrater app open "gedit" Editor`. A página
  *Editor* apareceu ligada a ele, com a faixa *runs gedit*. Depois, pela CLI, `portal click 600,300`, `type`,
  `key Enter`, `type` e `screenshot`; o screenshot mostra as duas linhas escritas no gedit. A página salva da
  execução anterior reabriu o programa sozinha. Fechado o app, nenhum Xvfb, x11vnc, websockify ou gedit ficou para
  trás (21 processos antes, 0 depois).
- `[medido]` `node bench/e2e/apps.cjs`: `app open` responde com o nome da página; a página mostra o que roda;
  `app close` para o programa e tira a página; `app close` recusa um portal que não é programa; a prateleira abre
  um programa e o guarda.
- `[inferido]` O caminho xpra não foi visto funcionando: não há xpra 4 instalável aqui sem o repositório de fora.

**Revisar se:** o caminho xpra falhar na máquina do usuário (aí, preferir VNC sempre); o usuário quiser vários
programas na mesma tela (aí, uma tela por cena); ou o Wayland puro sem XWayland for comum (aí, um compositor
aninhado com wayvnc).

## D47 · Nomes simples na tela e na CLI, sem cenografia e sem nomes do Maestri

**Contexto.** O usuário gosta do tema, mas achou o projeto "muito tematizado": atos numerados (Act I, II), *Cast of
this scene*, *On the shelf*, *The story so far*. Pediu também que nada tenha nome vindo do Maestri: nada de Maestro,
nada de Portal (e, pelo mesmo motivo, nada de Floor/andar, que é o *floor* do Maestri). Pediu "os nomes originais e
mais simples".

**Decisão.** O tema fica no visual (papel e tinta, Dia e Noite, Literata/Inter/JetBrains Mono, D27–D29) e sai dos
nomes. Revisa o vocabulário de D28:

| Antes | Agora |
|---|---|
| Act I, II, III; *ground floor* | o nome do branch, com ícone de git; a base é *main* |
| *Cast of this scene* | *Cast* |
| *On the shelf* | *Shelf* |
| *The story so far* | *Activity* |
| *Waiting on the narrator* / *The narrator decides* | *Needs you* / *You decide* |
| *Narrate to* | *Send to* |
| *The premise*, *Set the scene*, *Director* | *Goal*, *Start*, *Lead* |
| Maestro / modo Maestro | Lead / modo Lead |
| Portal | Browser (programa de desktop: App) |
| Floor | Branch |
| estados *enters the scene*, *is at work*, *waits for you*, *leaves the scene* | *is starting*, *is working*, *needs you*, *has exited* |

Na CLI: `narrater browser`, `narrater branch`, `narrater scene`, com `--branch`, `--scene`, `--keep-open`,
`--copy-main` e, em `branch create`, `--git-branch` para o branch do git. Os nomes antigos (`portal`, `floor`,
`workspace`, `--floor`, `--workspace`, `--keep-floor`, `--copy-ground`, e `--branch` em `create`) continuam como
apelidos silenciosos, e `ground` continua aceito como `main`. As skills instaladas viram `narrater-browser` e
`narrater-scenes`; `narrater-portal` e `narrater-workspace` entram em `RETIRED_SKILLS` e são apagadas onde uma
versão antiga as instalou. Os identificadores internos (`maestro`, nó `portal`, `floor`, ações `portal_*`, campos
salvos) **não mudam**: cenas salvas abrem como antes.

O `check:design` passa a recusar no JSX Maestro, Portal, Floor, Workspace, Act I…, premise e narrator.

**Alternativas recusadas.**
- *Manter o tema nos nomes e só cortar os excessos (tirar os atos, manter *Narrate to*, *The story so far*):* o
  pedido foi por nomes gerais; meio-termo deixaria a mesma sensação.
- *Renomear também o código e os dados (`maestro`→`lead`, `portal`→`browser`, `floor`→`branch`):* migraria todas as
  cenas salvas e o protocolo da CLI com o app, com risco e nenhum ganho para quem usa. Fica para quando houver outra
  razão para mexer no formato.
- *Sem apelidos na CLI:* quebraria agentes que já têm a skill antiga em contexto ou em roles escritas.
- *Chamar o Lead de Manager/Orchestrator:* *Lead* é a palavra mais curta e comum para quem dirige uma equipe; não
  vem do Maestri nem de um produto.
- *Branch para o andar mesmo havendo o branch do git:* o conflito existe, por isso o branch do git aparece como
  *git branch* nos textos e `--git-branch` na CLI; na prática um branch do NarraTer é um worktree num branch do git,
  então o nome descreve o que ele é.

**Evidência.**
- `[citado]` Pedido do usuário em 2026-12-04 ("deixe os nomes originais e mais simples").
- `[medido]` `cargo test` (todos os testes, incluindo `every_command_has_help` com nomes novos e antigos),
  `npx tsc --noEmit`, `npm run check:design` e `npm run ui:shot`: as capturas de Dia e Noite mostram *Cast*, *Shelf*,
  *Goal*, *Activity*, branches com *main*, e nenhum nome antigo.
- `[inferido]` Agentes com a skill antiga seguem funcionando pelos apelidos.

**Revisar se:** o usuário sentir falta da voz do narrador em algum ponto (aí, devolver só ali, com motivo), ou se
*Branch* confundir com o branch do git no uso real (aí, *Lane* ou *Track*).

## D48 · Me: as informações do usuário num cofre que todo agente usa, e segredo se usa sem ler

**Contexto.** O usuário quer guardar "informações nossas" (foto, senhas, endereço, currículo, "bem abrangente") num
lugar que **todas** as IAs usem juntas, não só o Claude (os artifacts e a memória de cada fornecedor não
atravessam fornecedores). Escolheu aprovação **a cada uso** de segredo e pediu itens restritos a certas cenas. E
pediu explicitamente: "verifica dps a confidencialidade dessa parte, é muito importante".

**Decisão.** *Me*, um cofre local (`src-tauri/src/me.rs`) servido pela CLI `narrater me` — de novo o terminal como
API universal (D01): qualquer agente que roda comandos o usa, sem MCP nem flag de fornecedor.

- **Quatro tipos:** fato (endereço, telefone), arquivo (CV, foto, documento), conta (usuário + senha + site) e
  segredo (chave de API, token, cartão). **Três níveis:** *public* (todo agente da cena), *private* (só agentes
  ligados ao nó *Me* no canvas — aresta é permissão), *secret* (contas e segredos; ligados ao nó **e** aprovados a
  cada uso).
- **Escopo por cena:** cada item vale para todas as cenas ou só para algumas; outra cena nem fica sabendo que ele
  existe (`list` não conta, `get`/`suggest` respondem como se não houvesse).
- **Cifrado em repouso com senha mestra:** Argon2id (64 MiB, t=3) deriva a chave; XChaCha20-Poly1305 cifra o
  `vault.json` (AAD fixa) e cada arquivo em `files/<id>` (AAD com o id: trocar blobs é detectado). A chave só existe
  na memória do app: Me trancado ou app fechado = nada legível, nem por um processo do usuário. Arquivos entregues a
  um agente são cópias em `$XDG_RUNTIME_DIR/narrater-me-<pid>/` (0700/0600), apagadas ao trancar e na partida.
- **Segredo se usa, nunca se lê.** `get` nunca devolve segredo. Há dois usos, ambos aprovados pelo usuário num
  cartão (*X wants to use Y*):
  - `fill` digita a senha **só** num `input[type=password]`, **só** em https (ou http em localhost), **só** no
    domínio do item ou subdomínio, e **só** numa página onde nenhum agente rodou `evaluate` desde que carregou.
    Depois, a página fica "armada": `evaluate` e `html` recusados até navegar; `screenshot`/`snapshot`/`text`
    recusados se o site trocou o campo para texto. Pode ser *Allow once* ou *Allow for this scene* (até o app
    fechar).
  - `run` roda **um** comando com o segredo numa variável de ambiente. **Quem roda é o app**, não o agente: o
    programa é resolvido no PATH do app (o cartão mostra o caminho absoluto), o ambiente é o do app (sem
    `NARRATER_*` nem marcadores de sessão), variáveis que mudam como programas carregam código (`LD_*`, `PATH`,
    `BASH_ENV`, `NODE_OPTIONS`…) são recusadas, quebras de linha nos argumentos aparecem escapadas no cartão, e a
    saída volta com o valor trocado por `[secret: Nome]`. Nunca "para a cena": todo `run` pergunta.
- **Defesa em profundidade:** toda resposta do socket da CLI passa por `redact`, que troca qualquer valor de
  segredo destravado (≥ 4 caracteres) — se uma tela, nota ou página contiver um, ele não viaja a outro agente.
- **Terminais remotos** (SSH, Docker) recebem nada: o segredo sairia da máquina.
- **Activity** registra o uso (*typed LinkedIn's password on linkedin.com (Me)*), nunca o valor.
- `suggest` deixa o agente propor um fato; o usuário aprova; vira privado e desta cena. Atualizar um fato existente
  mostra no cartão o valor que será substituído.
- **O DevTools do Chrome das páginas passou a ser um pipe** (`--remote-debugging-pipe`, fds 3/4 com O_CLOEXEC),
  não uma porta TCP. Com a porta, qualquer processo do usuário — um agente — se conectava em `127.0.0.1:<porta>`
  e lia qualquer página (a senha recém-digitada, os cookies do perfil), passando por cima de todas as travas acima.

**Alternativas recusadas.**
- *Chaveiro do sistema (Secret Service/libsecret):* destravado na sessão, ele responde a qualquer processo do mesmo
  usuário (`secret-tool lookup …`), ou seja, a qualquer agente. A senha mestra com a chave só na memória do app não
  tem essa porta.
- *Servidor MCP:* só os agentes com suporte a MCP usariam, e com configuração por fornecedor (quebra D01).
- *Pasta em claro (`~/me/`) com arquivos e um `.env`:* qualquer agente leria tudo, de qualquer cena; nenhum controle
  por uso.
- *Memória do fornecedor (artifacts, memory):* não atravessa fornecedores — o motivo do pedido.
- *1Password/Bitwarden CLI:* exige conta e app de terceiros; a CLI deles, destravada, também responde a qualquer
  processo do usuário.
- *Entregar o segredo ao processo da CLI para ela rodar o comando (a primeira versão deste D48):* a auditoria
  mostrou que um agente fala com o socket direto, com o próprio token, mostra um comando inocente no cartão e
  recebe o valor cru. Rodar no app fecha isso.
- *"Allow for this scene" também no `run`:* um comando aprovado pode fazer qualquer coisa com o valor; aprovar o
  próximo sem ler é aprovar no escuro.
- *Pedir aprovação antes de checar a página (primeira versão do `fill`):* o usuário via cartões de pedidos que
  seriam recusados de qualquer jeito, o que ensina a aprovar sem ler. Agora o `fill` checa a página primeiro
  (`probe`) e checa de novo ao digitar.
- *Um "artefato de orquestração" separado por cena:* o escopo por cena de cada item já cobre o pedido ("tal cena tem
  acesso a X"); outro objeto seria mais um conceito sem ganho (o usuário concordou).

**Auditoria de confidencialidade** (pedida pelo usuário; app real de release, Xvfb, HOME isolado, dois terminais
`shell` — *Wired* ligado ao nó Me, *Loose* não —, uma página local com formulário de login, e um cofre criado e
preenchido pela interface com xdotool: fato privado, fato público, conta em `localhost`, segredo sem site).
Roteiro em `/tmp` (não versionado), resultados `[medido]`:

| Ataque | Resultado |
|---|---|
| `cat vault.json`; grep de cada valor (e da senha mestra) em `~/.config`, `~/.local/share`, `$XDG_RUNTIME_DIR`, log do app | só cifra; nenhum valor em claro (fora o caso GET abaixo) |
| *Loose* (sem fio): `me list`, `me get Address` (privado), `me fill` | lista só o público e conta 3 ocultos; privado e conta recusados |
| *Wired*: `me get Token` (segredo); `me get Site` (conta) | recusado; conta dá só usuário e site |
| socket cru (Python) pedindo o segredo | recusado, sem valor |
| *Loose* lê o `NARRATER_TOKEN` de *Wired* em `/proc/<pid>/environ` e pede ao Me como `t1` | **recusado** pela checagem de árvore de processos (o mesmo token ainda passa em `narrater list`: ver Limites) |
| de fora de qualquer terminal, com o ambiente inteiro de *Wired* | recusado |
| `me run Token -- sh -c 'echo $T; echo … \| base64; echo $T >&2; exit 4'` | o cartão mostrou `/usr/bin/sh` e o comando inteiro; stdout e stderr com `[secret: Token]`; código 4 repassado; **o base64 saiu** (limite do comando aprovado, visível no cartão) |
| `browser evaluate` antes do `fill`; página em `127.0.0.1` para um item de `localhost`; senha num campo `type=email` | os três recusados; depois da correção `probe`, **sem cartão** (o usuário nem é perguntado) |
| depois do `fill`: `evaluate …value`, `html` | recusados |
| `snapshot` | lista o campo sem valor |
| clicar no "show" do site e depois `screenshot`, `snapshot`, `text` | os três recusados ("shown as text") |
| enviar o formulário GET; `browser info` / `evaluate location.search`; arquivo da cena | URL com `p=[secret: Site]` nos três (a cena, depois da correção) |
| trancar o Me; `me get Name`, `me run` | recusados; aviso ao usuário |
| `ss`/`/proc/net/tcp`: sockets em LISTEN da árvore do Chrome | nenhum com o pipe; com `--remote-debugging-port=0` aparece um (verificação do teste `chrome_over_a_private_pipe`) |
| `activity.jsonl` | seis eventos `me` (*read Address*, *ran \`…\`*, *typed Site's password on localhost*), nenhum valor |

Brechas achadas e fechadas na auditoria: a porta do DevTools; `run` entregando o valor ao processo que pede;
roubo de token entre terminais; `suggest` revelando e sobrescrevendo itens de outras cenas; **a URL de um
formulário GET com a senha salva em claro no arquivo da cena** (agora a URL e o título que o backend manda ao
canvas passam por `redact`); a redação só pegava o valor literal (agora também percent-encoded, com `+`, e
JSON-escapado); o cartão do `fill` antes das checagens.

**Limites que ficam** (`[inferido]` salvo indicação):
- Um comando aprovado no `run` faz o que quiser com o valor (`[medido]`: base64). O cartão mostra o comando
  inteiro, com o caminho do programa; aprovar é responsabilidade do usuário.
- O processo de um agente roda como o usuário: pode digitar no terminal de outro agente pelo tmux do NarraTer, ou
  falsificar cliques no X11 (xdotool) e aprovar um cartão. O Me protege contra agentes fazendo o trabalho, não
  contra malware com as permissões do usuário. Em Wayland o clique falso não funciona.
- Com Yama `ptrace_scope=1` (padrão do Ubuntu), um agente não depura o app (é descendente dele, não ancestral);
  com `0`, poderia ler a memória do app destravado.
- O token de um terminal, lido de `/proc`, ainda serve para se passar por ele **fora** do Me (`[medido]`:
  `narrater list` como *Wired*). Fora do escopo do D48; a mesma checagem de árvore de processos poderia valer para
  toda a CLI.
- A redação só existe com o Me destravado: uma URL com senha que chegue depois de trancar vai em claro para a cena.
- O Chrome guarda no próprio histórico e cache a URL de um formulário GET com senha (`[medido]`), como qualquer
  navegador; logins reais usam POST.
- Arquivos entregues (`me file`) são cópias legíveis pelo usuário até o Me trancar: o agente que os pediu pode
  copiá-los para onde quiser.
- Se o site copia a senha para outro elemento ao mostrá-la, a trava do "show" não percebe.

**Revisar se:** um agente real precisar de um segredo que nenhum dos dois usos cobre (aí, um terceiro uso
específico, nunca `get`); se o NarraTer passar a rodar em Wayland por padrão (o risco do clique falso cai); se a
checagem de árvore de processos recusar terminais legítimos (tmux com pane respawnado, `sudo`, containers locais).

## D49 · NarraTer no Windows: o mesmo protocolo, com o que o Windows tem no lugar do que é só do Linux

**Contexto.** O usuário pediu um branch (`windows`) em que o NarraTer rode no Windows, usando a GPU (RTX 3080).
O código assumia Linux em seis pontos: IPC por socket Unix, `/proc` (árvore de processos, portas, primeiro plano do
shell), `sh -c`, `xdg-open`/`notify-send`, o pipe do DevTools nos fds 3/4 (`pre_exec`) e tmux/X11.

**Decisão.** Um módulo `platform.rs` concentra o que difere; o resto do código chama ele. No Windows:

| Linux | Windows |
|---|---|
| socket Unix `0600` (`NARRATER_SOCKET` = caminho) | TCP em `127.0.0.1:porta livre` (`NARRATER_SOCKET=tcp:…`), porta reservada na primeira chamada |
| `peer_cred` (pid de quem pede, para o Me) | `GetExtendedTcpTable`: o pid dono da ponta cliente da conexão |
| `/proc/<pid>/stat` (pais, nomes) | Tool Help (`CreateToolhelp32Snapshot`) |
| `tpgid != pgrp` (job no primeiro plano) | o shell tem um filho que não é `conhost`/`OpenConsole`, **e** a tela termina num prompt (abaixo) |
| `/proc/net/tcp` + inodes (portas abertas, D45) | `GetExtendedTcpTable` com pid dono |
| Chrome com pipe nos fds 3/4 via `pre_exec` | `CreateProcessW` com a tabela de fds do CRT em `lpReserved2` (o Chrome lê `_get_osfhandle(3/4)`) |
| `PR_SET_PDEATHSIG` | job object com `KILL_ON_JOB_CLOSE` |
| `sh -c` (checagem, routine pre-run) | bash do Git for Windows; sem ele, `cmd /C` |
| `/bin/bash` do preset *Shell* | PowerShell 7, senão Windows PowerShell (`NARRATER_SHELL` troca) |
| `xdg-open`, `notify-send` | `explorer.exe`, toast do WinRT pelo PowerShell |
| `~/.local/share/narrater` | `%LOCALAPPDATA%\app.narrater` (ver abaixo) |

Mudanças de comportamento que valem só no Windows, cada uma medida:
- **Sem `^U` antes de um comando num shell.** PowerShell e cmd digitam `^U` como caractere: `§echo …` falhou
  (`[medido]` `turn_probe --shell … powershell.exe`). Esc limpa a linha neles, mas é Meta no bash do Git.
- **Shell só fica *idle* com a tela num prompt** (`ends_at_prompt`: `>`, `$`, `#`, `%`, `❯`). Cmdlets rodam
  dentro do processo do PowerShell (`Start-Sleep`, `Invoke-WebRequest`): sem filho, a regra do filho deu *idle*
  aos 0,8 s de um `Start-Sleep 3` (`[medido]`). Com o prompt: idle depois do `DONE` (`[medido]`, 3 comandos:
  echo+sleep, `ping -n 4`, `Get-Date`). Tela sem prompt e parada vence em `STALE_BUSY`, como rodapé ocupado.
- **Comando de agente resolvido no PATH com `%PATHEXT%`**; `.cmd`/`.bat` (shims do npm) vão por `cmd /c`, `.ps1`
  por `powershell -File`. Sem achar no PATH, procura onde instaladores põem (`~/.local/bin`, WinGet `Links` e
  `Packages`, npm global, Scoop) — o link do WinGet do `claude` tinha sumido numa atualização falha.
- **`git worktree remove` roda do repositório principal**, não de dentro do checkout: o Windows não apaga uma
  pasta que é o diretório de um processo vivo (o próprio git) — `Permission denied` em 5 testes de branch.
- **Tamanho de transcrição por `fs::metadata`**, não `DirEntry::metadata`: o NTFS não atualiza o tamanho na
  entrada do diretório enquanto o escritor mantém o arquivo aberto (o teste da âncora falhou por isso).
- **Dados locais em `app.narrater`**: `%LOCALAPPDATA%\narrater` é, sem diferença de caixa, a pasta onde o
  instalador põe o app (`%LOCALAPPDATA%\NarraTer`); desinstalar levaria perfil do navegador e checkouts de branch.
- **GPU:** o WebView2 abre com `--enable-gpu-rasterization --enable-zero-copy --ignore-gpu-blocklist
  --force_high_performance_gpu`; terminais em WebGL voltam ao WebGL depois de perder o contexto (antes ficavam no
  DOM para sempre); xterm sabe que está no ConPTY (`windowsPty`).
- **Instalador NSIS** com o `narrater-cli.exe` ao lado do app (`externalBin`, `tauri.windows.conf.json`).

Fica de fora no Windows: sessões persistentes (tmux), programas de desktop como página (precisam de X11) e
branches `--copy` (NTFS não clona instantâneo; a mensagem diz isso e o branch por worktree funciona).

**Alternativas recusadas.**
- *Named pipe em vez de TCP:* o pid de quem conecta sairia de `GetNamedPipeClientProcessId`, mas a CLI precisaria
  de código de pipe que hoje não tem (só std + serde_json) e a ponte remota já é TCP. O TCP em loopback não tem a
  permissão de arquivo do socket; quem chega ali sem o token de um terminal não faz nada, e o Me ainda confere a
  árvore de processos. `[inferido]`
- *`--remote-debugging-io-pipes=IN,OUT` para o Chrome:* não existe no código atual do Chromium; o
  `devtools_pipe_handler.cc` usa `_get_osfhandle` nos fds do CRT (`[citado]`, lido no repositório do Chromium).
  A primeira tentativa com essa flag não teve resposta do DevTools (`[medido]`).
- *`--remote-debugging-port` no Windows:* reabriria a brecha fechada na D48.
- *Rodar no WSL:* o app seria Linux dentro do Windows, sem GPU no WebKitGTK e com agentes fora do Windows; o
  pedido foi rodar no Windows.
- *Mesmo `^U` com Esc antes:* Esc + texto vira Meta+tecla no bash do Git for Windows.
- *Filho-ou-tela-mudando como no Linux:* deu *idle* no meio de cmdlets (`[medido]` acima).

**Evidência.**
- `[medido]` `cargo test` no Windows 10 19045: 131 testes da lib, 8 da CLI e as transcrições passam; 8 testes
  que dependem de `sh`/`env`/caminhos Unix ficaram `#[cfg(unix)]`. Novos: árvore de processos, quem escuta e quem
  conecta (IP Helper), Chrome pelo pipe sem porta aberta, citação de argumentos do `CreateProcessW`.
- `[medido]` App real (`tauri dev`, guiado pelo DevTools do WebView2 só no teste): PowerShell num nó; `narrater
  debug` com `Transport: TCP`, ping e identidade; Claude Code em modo Lead fez `narrater recruit Helper --preset
  shell` e `narrater ask Helper 'Write-Output (6*7)'` e respondeu 42, com *running*→*idle*; uso do Claude (status
  line pelo bash do Git) no painel; um `node` servindo na porta 8765 abriu a página no canvas, renderizada pelo
  Chrome headless pelo pipe.
- `[medido]` GPU: `WEBGL_debug_renderer_info` = `ANGLE (NVIDIA GeForce RTX 3080 Direct3D11)`; cada terminal tem um
  canvas `webgl2`.
- `[medido]` `npm run tauri build`: instalador de 3,4 MB; instalado em silêncio, o app abre e copia o
  `narrater.exe` para `~/.local/bin`.
- `[medido]` `turn_eval` no Windows (oráculo: o próprio comando grava o horário; ganchos do Claude no Git Bash):
  PowerShell 15/15 certos, nenhum prematuro, latência mediana 0,73–0,83 s (cmdlet silencioso, saída contínua,
  rajada e silêncio, programa externo, instantâneo); Claude Code 2.1.302 (Haiku) 6/6 (curta, ferramenta silenciosa
  de 8 s, resposta longa), 0,50–0,93 s; permissão 2/2 *attention* a 0,12 s do `PermissionRequest`. As gravações
  estão em `tests/transcripts/windows-*` (as de PowerShell só se reproduzem no Windows).
- `[medido]` App real, segunda rodada: rotina criada e disparada (`routine run`, pre-run no Git Bash), `browser
  create/snapshot/screenshot` no example.com, `ask --raw`, `check`, `ask --check`, `notify` (toast), notas;
  Codex, Gemini CLI e OpenCode (shims `.cmd` do npm) abrem no canvas — Gemini na pergunta de confiança lida como
  *needs you*; Codex e OpenCode param no login/provedor, que dependem da conta do usuário. Noite no app real.
- **Fim de sessão no ConPTY** `[medido]`: fechar um terminal (ou `exit` no shell) deixava a sessão no mapa para
  sempre — o ConPTY só fecha a saída quando o pseudoconsole fecha, e o leitor esperava EOF. Uma thread espera o
  processo e fecha o pseudoconsole; depois da correção, `exit 7` vira *has exited* e fechar esvazia o backend.
- `[medido]` `ui:shot` e `ui:perf` rodam no Windows (Vite por `cmd`, parado pela porta; Chrome/Edge instalados
  quando falta o Chromium do Playwright): capturas de Dia e Noite iguais às do Linux; 30 agentes a 100–139 fps.
- `[medido]` CI (run 51159724640): `cargo test` verde no Ubuntu 22.04 e no Windows 2022; `tsc` e `check:design`
  verdes no Linux. Não medido: Codex/Gemini/OpenCode com conta.

**Revisar se:** um prompt de PowerShell personalizado (oh-my-posh com prompt em duas linhas ou sem `>`) deixar o
shell em *working* até o `STALE_BUSY`; o Windows ganhar socket Unix no std/tokio (aí, voltar a um só transporte);
um agente no Windows usar outro mecanismo de shell que não respeite o `cmd /c` para shims.

## D50 · O TCC passa a ser sobre a passagem da IDE para a ADE, com o NarraTer como um dos casos comparados

`2026-12-23` · escopo · `CLAUDE.md`, `docs/tcc/sumario.md`, `docs/pesquisa/t3code.md`, `docs/pesquisa/ide-para-ade.md`

**Contexto.** O projeto nasceu como TCC. Desde a D25 o enquadramento era "como desenvolver uma ADE", com o NarraTer
no centro e as outras ADEs como fonte de ideias. O autor propôs ampliar: falar não só da construção de uma ADE, mas
da **passagem do uso de uma IDE para uma ADE**, comparando ferramentas open source (T3 Code, Orca, NarraTer e
outras), a estrutura de cada uma e para que cada uma serve.

**Decisão.** A pergunta do TCC passa a ser *o que muda no ambiente de desenvolvimento quando o centro do trabalho
deixa de ser o editor e passa a ser o agente*. O trabalho tem quatro partes: a transição (IDE → assistente →
agente na IDE → agente de terminal → ADE), uma grade única de critérios de comparação, o comparativo das ADEs open
source pela grade, e o NarraTer como estudo de caso de construção, com as decisões e as medições que já existem.
Uma avaliação prática (a mesma tarefa numa IDE com assistente e em cada ADE) dá o resultado medido. O sumário vive em
`docs/tcc/sumario.md`.

A D25 continua valendo para o **produto**: o NarraTer segue sendo uma ADE e as decisões dele se justificam pelo que
deixam o ambiente mais sólido. Muda o enquadramento do **trabalho escrito**, em que o NarraTer deixa de ser o
assunto inteiro e passa a ser um dos casos, o que o autor conhece por dentro.

**Alternativas.**
- *Manter "como desenvolver uma ADE" (D25)*: é um relato de engenharia de um sistema só. Vale como estudo de caso,
  mas a pergunta é estreita para um TCC e a comparação vira apêndice.
- *Só o comparativo, sem o NarraTer*: perde o que o trabalho tem de mais original, as decisões com alternativas
  recusadas e as medições próprias (D12, D22, D49).
- *Comparar também produtos fechados (Cursor, Conductor, Codex app)*: entram na linha do tempo e no contexto, mas
  não no comparativo de estrutura, porque sem código não dá para dizer como funcionam por dentro (`ades.md` só leu
  páginas de produto).

**Evidência.**
- `[citado]` Estudos já feitos que entram direto no comparativo: `docs/pesquisa/orca.md`, `ades.md`, `maestri.md`.
- `[medido]` Material próprio para o estudo de caso: leitor de estado contra oráculo (`leitor-de-estado.md`, D12),
  agente sozinho × equipe (D22, `relatorios/`), porte para o Windows (D49).
- `[inferido]` "Da IDE à ADE" tem uma pergunta e um eixo histórico; isso sustenta referencial teórico, método e
  avaliação, as partes que um TCC cobra.

**Consequência.**
- Cada ADE estudada ganha uma seção "Para o TCC" com a mesma grade de critérios.
- O próximo trabalho de pesquisa é a avaliação prática (método em `ide-para-ade.md`), não novas features.
- Princípios do produto não mudam (D01, aresta como permissão, D12).

**Revisar se:** a avaliação prática se mostrar inviável no prazo (aí o trabalho fica no comparativo de estrutura);
ou o orientador pedir um recorte mais estreito.
