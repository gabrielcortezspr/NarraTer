# Base de design do NarraTer: "a mesa do narrador"

A regra visual e de linguagem de toda a interface. Foi aprovada pelo usuário em 2026-11-30 (D27,
D28) e substitui o perfil "Palco" (D13–D16, que era escuro). Os valores moram em `src/index.css`
(tokens dos dois temas), `tailwind.config.js` (classes), `src/lib/theme.ts` (tema e terminal),
`src/lib/narrative.ts` (palavras) e `src/lib/palette.ts` (cores que o usuário escolhe). Este arquivo
explica os **papéis e as regras**. O protótipo aprovado está em
https://claude.ai/artifact/S9DdE1jSCBbhJaHU8WCJK2.

**Como não perder esta base:**
- a skill `front` (`.claude/skills/front/`) é carregada em todo trabalho de interface;
- o agente `front-narrador` (`.claude/agents/`) constrói e revisa;
- `npm run check:design` confere cor, tamanho e vocabulário, e roda sozinho num hook a cada edição
  em `src/`;
- `npm run ui:shot` fotografa o front real de Dia e de Noite.

## A ideia

O nome é *Narrator + Terminal*. O canvas é a **mesa do narrador**: papel e tinta. Desde D47 o tema
mora no visual, não nos nomes: na tela, as palavras são simples (*agent*, *scene*, *Cast*, *Activity*,
*Lead*, *Browser*, *Branch*, *Shelf*). Daí as regras:

1. **Simples primeiro.** Toda palavra na tela é a mais comum que diz a coisa (D47). A identidade é
   tom visual, não enfeite nem cenografia: nunca à custa de legibilidade.
2. **A mesa recua, os personagens aparecem.** A moldura (capa, toolbar, minimapa) é quieta. Quem
   chama atenção é o conteúdo: os personagens e o que eles dizem.
3. **Cor é estado, não decoração.** A caneta do narrador marca seleção, trabalho e falas; o
   marcador laranja marca quem espera por você. O resto é tinta sobre papel.
4. **Três vozes.** A serifa é o narrador, a sans é a mesa, a mono são os personagens.
5. **Movimento quer dizer que algo aconteceu.** Em repouso, nada se mexe.
6. **Legível primeiro.** Moldura com 12 px ou mais (11 px só para meta), contraste de 4,5:1 ou
   mais em todo texto com informação, nos dois temas.

## Temas: Dia e Noite

- **Dia** é o padrão: papel quente e tinta azul-escura.
- **Noite** é papel quente à luz de abajur, nunca preto.
- **Auto** segue o sistema. Quem escolhe é a capa (rodapé da barra lateral), e a escolha fica no
  `localStorage` (`narrater.theme`).
- Os dois temas usam **os mesmos nomes de token**: o Dia em `:root`, a Noite em
  `:root[data-theme="night"]`. Um componente que só usa tokens funciona nos dois sem `if`.

## Cor

### Papel (do fundo para a frente)

| Token | Dia | Noite | Uso |
|---|---|---|---|
| `--bg` | `#f4efe4` | `#1c1b18` | A mesa (canvas) |
| `--side` | `#ece5d5` | `#211f1b` | A capa (barra lateral) |
| `--term` | `#fbf8f1` | `#22201c` | Corpo do terminal |
| `--surface` | `#fffdf8` | `#272520` | Páginas: personagens, painéis, compositor |
| `--surface-2` | `#f3eee3` | `#302d27` | Campos, seletores, cabeçalhos de seção |
| `--raised` | `#fffefb` | `#34312b` | Menus e popovers |
| `--hover` / `--press` | tinta a 6% / 11% | papel a 6% / 10% | Fundo em hover e pressionado |
| `--line` / `--line-strong` | tinta a 18% / 32% | papel a 11% / 20% | Bordas, divisórias |
| `--dot` | tinta a 30% | papel a 10% | Pontos de caderno no canvas (22 px) |
| `--scrim` | tinta a 32% | preto a 50% | Atrás de diálogos |

### Tinta (texto)

Contraste medido pela fórmula WCAG contra mesa, capa, página e terminal; o menor valor em cada
tema:

| Token | Dia | Noite | Menor contraste (Dia / Noite) | Uso |
|---|---|---|---|---|
| `--text` (`text-ink`) | `#1e2433` | `#eee7d8` | 12,3 / 12,4 | Nomes, títulos, conteúdo |
| `--text-2` (`text-ink-2`) | `#454b59` | `#cfc6b3` | 7,0 / 9,0 | Texto secundário |
| `--text-3` (`text-ink-muted`) | `#685f52` | `#a89e8b` | 5,0 / 5,8 | Meta, rótulos, ícones em repouso |
| `--text-4` (`text-ink-faint`) | `--text-3` a 45% | idem | abaixo de 3 | **Só** decorativo ou desabilitado |

### A caneta e os sinais (estado)

| Token | Dia | Noite | Significado |
|---|---|---|---|
| `--accent` | `#2f4a8a` | `#9db4ee` | A caneta do narrador: seleção, foco, trabalhando, fala atravessando |
| `--accent-text` | `#2f4a8a` | `#aec2f2` | Caneta como texto (6,8 / 8,6) |
| `--on-accent` | `#ffffff` | `#14182a` | Texto sobre botão de caneta (8,5) |
| `--warn` / `--warn-text` | `#d9480f` / `#9a3412` | `#f08c4a` / `#f7b27f` | O marcador: **espera por você** (5,8 / 8,5) |
| `--ok` / `--ok-text` | `#2f6b3a` | `#6fbf7f` / `#8fd19c` | Pronto, verificação passou (5,1 / 8,6) |
| `--danger` / `--danger-text` | `#b42318` | `#f04438` / `#ff8a80` | Saiu de cena, falhou, destrutivo (5,2 / 6,7) |
| `--queue` / `--queue-text` | `#b7791f` / `#7a5300` | `#e0b84a` / `#ecc96a` | Fala esperando na fila (5,5 / 9,6) |
| `--info` | `#1f6fa8` | `#7cc0ea` | Links e ações informativas |
| `--highlight` | `#fff1a8` | `#4a4320` | Marca-texto: o que um personagem mudou |

Tons translúcidos usam as classes com opacidade (`bg-accent/10`, `bg-warn/10`, `border-warn/25`),
nunca um hex novo.

### Nota na margem

`--note-bg`, `--note-line`, `--note-rule` (as pautas) e `--note-text` (rótulo, 5,7 / 8,8). É a única
superfície tingida, porque todo mundo reconhece papel de bloco.

### Cores que o usuário escolhe ("tinteiros")

A cor de um papel, de um traço de desenho ou de uma conversa do chat é **dado do usuário**, gravado
em hex. Por isso vem de `src/lib/palette.ts` (`INKS`): blue, red, green, orange, ochre, violet, teal,
rose e graphite. São tons médios, que funcionam nos dois temas, e aparecem só em ponto, traço ou
ícone, nunca como fundo de texto.

### Identidade dos agentes

Cada CLI tem uma cor de identidade (`--agent-claude`, `--agent-codex`, `--agent-gemini`,
`--agent-opencode`, `--agent-shell`, `--agent-custom`), com valor de Dia e de Noite. Ela aparece só
no ícone e no avatar do personagem, nunca em borda, fundo grande ou aresta. Identidade diz *quem é*;
estado diz *como está*.

## Tipografia: as três vozes

| Voz | Fonte | Classe | Onde |
|---|---|---|---|
| O narrador | Literata Variable (serifa de livro, com itálico) | `font-serif` | Nome de personagem e de cena, título de painel, estado narrado, a história, citações (itálico) |
| A mesa | Inter Variable | `font-sans` (padrão) | Botões, rótulos, configurações, meta, números |
| Os personagens | JetBrains Mono | `font-mono` | Terminal, comandos, caminhos, ids (`#21`) |

Escala:
- 11 px (`text-2xs`) só para meta em maiúsculas (`uppercase tracking-[0.08em]`) e números pequenos;
- 12–13 px para a moldura;
- 14–15 px para nomes em serifa;
- 19–22 px para títulos de painel e para a marca.

Números que mudam usam `tabular-nums`. **Nada abaixo de 11 px.**

## Vocabulário na tela

As palavras moram em `src/lib/narrative.ts`. O termo técnico fica no tooltip, na CLI e na
documentação.

Desde D47 as palavras são **simples e gerais**: o tema fica no visual (papel, tinta, as três vozes), não
em cenografia nos rótulos. Nada de nome emprestado do Maestri (Maestro, Portal, Floor/andar) e nada de
numeração de ato.

| No código | Na tela |
|---|---|
| terminal / agente | *agent*: nome em serifa, papel e programa em itálico (*developer · Codex*) |
| workspace | *scene*, sem numeração |
| agentes da cena | *Cast* |
| `ask` | uma pergunta: *“…?”* sobre a aresta; no log, *X asked Y* |
| log de atividade | *Activity* |
| compositor de prompt | *Send to* **Nome** … *what next…* |
| nota | *note* |
| fila de atenção | *Needs you* |
| tarefa terminada | *X finished the task.* (o relato, D30) |
| aprovação (reservado, hoje sem uso) | *You decide.* |
| para que serve a cena (D35) | *Goal*; criá-la é *Start*; mudá-la é *Change the goal* |
| o agente que monta a cena | *Lead* (o modo de quem pode criar e dirigir outros agentes) |
| página web / programa no canvas (`portal`) | *Browser* / *App* |
| andar (`floor`) | *Branch*; o nível de base é *main* |
| prateleira | *Shelf* |
| informações do usuário (D48) | *Me*; níveis *public*, *private*, *secret*; pedido de uso: *X wants to use Y*, *Allow once* / *Allow for this scene* / *Deny* |
| estados | *is starting*, *is working*, *is ready*, *needs you*, *has exited* |

## Forma

- **Raio:** 6 px em chips pequenos, 8 px em botões e campos, 14 px em tiles, painéis e menus,
  cápsula em toolbar e badges. A nota na margem tem o canto superior esquerdo de 4 px (dobrado).
- **Elevação:** (1) borda `--line`; (2) `shadow-tile` (sombra quente e curta); (3) `shadow-float`
  para o que flutua. Mais os anéis `tile-active` (caneta, selecionado) e `tile-warn` (marcador,
  espera por você). Não há quarto nível.
- **Ícones:** `lucide-react`, monocromáticos, na cor do texto.

## Componentes

**Personagem (`TerminalTile`; D42).** Uma placa e uma página, não uma janela com barra de título:
- **A placa** (36 px, sem fundo, escrita direto na mesa):
  - o ponto de estado no ponto da pena (12×17 px do canto), de onde saem os fios;
  - o avatar redondo de 22 px com o ícone na cor de identidade;
  - o **nome** em serifa de 17 px (na tinta da caneta quando selecionado);
  - *papel · programa · modelo* em itálico ao lado;
  - à direita, o estado narrado (*is at work*, *waits for you*) em serifa itálica.
- **A página** embaixo (`bg-term`, raio de 14 px, `shadow-tile`) é só o terminal; os anéis e a volta de tinta ficam
  nela.
- As ações aparecem no hover.
- Quem espera por você ganha o anel `tile-warn`.
- O terminal é `--term`, com a paleta do tema (`xtermTheme()`), opaca (`allowTransparency:
  false`: com transparência, os glifos WebGL somem no papel claro). O xterm garante 4,5:1 para qualquer cor do
  agente (`minimumContrastRatio`, D34): o tema escuro padrão do Claude fica legível no terminal de Dia.
- Na vista geral (zoom < 0,35), o tile vira cartão: nome grande em serifa, papel e estado narrado
  com a fila.

**Nota na margem (`NoteTile`).** Papel de bloco com pautas a cada 24 px, texto em serifa, canto
dobrado. Rótulo em maiúsculas na cor `--note-text`. Quando um personagem escreve nela, aparece *being
written* e o anel da caneta.

**A capa (`Sidebar`, 264 px, `bg-side`).** De cima para baixo:
1. a marca (pena + *Narra*Ter);
2. **Waiting on the narrator**, que só aparece quando há algo esperando, em todas as cenas
   vivas:
   - personagens que *wait for you*; um clique leva até ele;
   - checks de aceite que falharam nas últimas 2 h e ainda não foram abertos (*Dev failed the check*, em
     `danger-text`); um clique abre a página dele na aba *Checks* e tira a linha da lista (o "visto" fica no
     `localStorage`);
3. **Scenes**, numeradas;
4. **Cast of this scene**, com o custo da cena em tokens à direita do título (D40). Repousar o mouse num
   personagem abre **a espiada** (I8): um cartão (`bg-surface`, raio de 14 px, `shadow-float`) ao lado da capa,
   com o ponto e o nome em serifa, o estado narrado, *On its screen* (o fim da tela em mono sobre `bg-term`)
   enquanto trabalha ou espera, ou *Last said* (a última resposta em serifa) quando está pronto, uma linha
   *Narrate to* **Nome**… e *Open its page*. Quando ele espera por você, uma frase no marcador avisa que a
   pergunta se responde na tela dele;
5. Roles;
6. Usage;
7. Routines;
8. no rodapé, **Day / Night / Auto** e a dica de atalhos.

**The story so far (`ActivityPanel`, Ctrl+J).**
- O log em prosa e em serifa: *Narrador turned to Dev #21*, *Dev failed the check (asked by
  Narrador)*.
- A fala citada aparece em itálico.
- Os filtros (*All*, *States*, *Lines*, *Messages*) e a lista de personagens ficam no topo.
- Os relatos que fecham um turno (*finished*, *answered*) trazem, junto do tempo, os tokens do turno
  (*took 3 min · 102k tokens*); a divisão vai no tooltip (D40). Tokens, nunca dólares.

**O relato (`Toaster`, tipo `story`; D30).**
- Quando um personagem termina uma tarefa que veio de você, aparece um aviso no canto: o **nome** em
  serifa, *finished.* em itálico na cor `ok`, e o começo do que ele disse em itálico.
- O botão *Read the story* abre a história filtrada nele.
- O aviso fica 14 s, contra 6 s dos avisos comuns.
- Em *the story so far*, a mesma linha: *X finished the task*, com o tempo que levou.

**A página do personagem (`AgentPanel`, 400 px à direita; F6, D31).**
- Abre pelo avatar no tile, por um duplo clique no nome ou pelo elenco na capa.
- No alto: avatar, **nome** em serifa 22 px, *papel · programa · modelo* em itálico e o estado narrado
  (*Redator is at work.*).
- Ações: *Narrate to* **Nome** (botão da caneta) e *Chat*.
- Abas, sublinhadas pela caneta:
  - *The story*: a parte dele na história;
  - *What changed*: arquivos do git, letra de estado colorida, caminho em mono com a pasta apagada, `+N` em
    `ok-text` e `−N` em `danger-text`;
  - *Earlier drafts* (D41): um rascunho por turno, do mais novo para o mais antigo. Cada um traz ***Nome* began a
    turn** em serifa, a fala que abriu o turno entre aspas em itálico (*· asked by X* em sans, quando veio de outro
    personagem) e há quanto tempo. Aberto, mostra *What this turn changed* com a mesma lista de arquivos de *What
    changed* e os botões *Return to this draft* e *Return the scene to this moment*. Voltar pede confirmação num
    quadro do marcador (`bg-warn/10`): o que volta e que o que há agora fica guardado. No alto, sempre, em itálico
    apagado: só arquivos voltam; o que saiu da mesa e a memória do personagem, não;
  - *Checks*: `ask --check`, com *Passed* ou *Failed* em serifa.
- Embaixo do estado narrado, *What it cost: 690k tokens in 2 turns* em sans 12 px apagado (D40).
- Vazio em serifa itálica ("*Nothing changed since the last commit.*").
- Uma página por vez à direita: a história ou um personagem.

**Narrate to (`Composer`).** Página flutuante com *Narrate to* em itálico e o nome do personagem
como chip da caneta. O texto vai em sans; para shell, em mono.

**Portal (`PortalTile`; D42).** O mesmo desenho do personagem: na placa, o globo no ponto da pena e o nome em
serifa; na página, a barra de endereço em sans e a aba. O que o agente mudou
numa página aparece com marca-texto (etapa U1).

**A pilha do personagem (`TerminalTile/Pile.tsx`; D43).** O personagem é uma folha com o que é dele por perto:
- *Post-its atrás da folha.* Nota ligada a um personagem por fio de nota (e não solta) não fica na mesa: vira um
  post-it atrás da página, só o título (`## Equipe`) aparecendo sob a borda de baixo, levemente torto, `bg-note`.
  Um clique puxa o post-it para ler e escrever (pautas de 24 px, Escape fecha); *Put it back* devolve; *Leave on the
  desk* solta a nota na mesa com o fio pontilhado (`loose`). Ao passar o mouse, *+ a note* cola um novo.
- *O verso.* A orelha no canto de baixo à direita vira a página (`narrater-turn`, 440 ms): no verso, *What changed*
  e *Earlier drafts*, os mesmos da página do personagem. Ao passar o mouse, *history* e o chip *N changed* em
  marca-texto.

**A prateleira (`Sidebar`, *On the shelf*; D43).** Abaixo do elenco: a pasta da cena, as pastas guardadas (*+*),
*Camera*, *A web page*, *A note*. Arrasta-se para a mesa (ponteiro, não drag and drop do HTML), ou um clique põe à
vista. Fechada, a capa vira uma lombada: numerais das cenas e os ícones da prateleira. Sob a cena ativa, os
**atos** (os andares): *act one* é o térreo, os seguintes com a branch em mono.

**Pasta (`FileTreeTile`; D43).** Placa como a do personagem (pasta no ponto da pena, nome em serifa, caminho em
mono, clique para trocar) e uma pasta de papel (`bg-folder`, aba, `border-folder-line`). Arquivo que um personagem
ligado mudou fica em marca-texto com *changed by X*. Rodapé em itálico: *X reads here*, ou o convite a ligar.

**Câmera (`CameraTile`; D43).** Placa com a câmera no ponto da pena e o estado narrado (*is watching*, *is
covered*, *can't see*); a imagem ao vivo só enquanto a página está na tela e sem LOD. Tampar a câmera recusa todo
`narrater camera look`. Quando alguém olha, uma etiqueta *Vera looked 12s ago* (`bg-scrim`).

**Programa (`PortalTile` com `app`; D46).** Um portal que mostra um programa de desktop: na placa, a janela
(`AppWindow`) no lugar do globo; no lugar da barra de endereço, *runs* em itálico e o comando em mono. Na prateleira,
*An app…* pede o comando; os programas abertos ficam guardados ali. Servidor que um personagem inicia abre sua
página sozinho, com o nome da porta (`localhost:5173`; D45).

**Vazio (`EmptyState`; D35).** *Every story starts with a premise.* Uma página (`bg-surface`, raio de 14 px,
`shadow-tile`) com:
- *What is this scene about?* em serifa e o campo da premissa;
- o Diretor em chips com o ícone do agente;
- o modelo (`ModelPicker`);
- a pasta em mono;
- *Act without asking*, mostrando a flag;
- o botão da caneta *Set the scene* (pena).

Embaixo, *Place a character yourself* e *Note in the margin*.

**Modelo (`ModelPicker`).** Chips em cápsula: *Default*, os aliases do CLI (*Opus*, *Sonnet*, *Haiku*, *Fable*) e
*Other…*, que abre o campo em mono. O escolhido fica com a caneta (`bg-accent/10`, `border-accent`). O nome técnico
(`--model opus`) vai no tooltip.

**A premissa (`PremisePanel`, 400 px à direita; D35).** Abre pela entrada *The premise* da capa, acima do elenco,
que mostra a premissa em itálico, cortada em duas linhas. Uma página por vez à direita: a premissa, a história ou um
personagem. Contém:
- no alto, *Scene · nome* em meta e *The premise* em serifa de 22 px;
- a premissa em citação com a borda da caneta;
- *Cast of this scene*, como na capa, com o modelo;
- *On the table*, os portais com a URL em mono;
- *Give a new direction*: campo, *Redirect the scene* e *Narrate to* **Diretor**.

Sem Diretor, a página mostra o formulário do vazio.

**Seguir a história (barra de ferramentas; I10).** Um botão redondo com o olho (`ScanEye`), aceso pela caneta
(`bg-accent/20`) quando ligado. A câmera voa (D42) até quem trabalha e quem acabou de entrar em cena, todos de uma
vez, ou até quem acabou; espera a história assentar e não se move se a vista já os mostra. Nunca enquanto o narrador mexe (2,5 s de calma), e mexer na vista à mão desliga.

## O grafo

As conexões são **traços de pena entre as páginas** (D44, que revisa a D42), em tinta de caneta-tinteiro (D36). O
fio sai do meio do lado de um nó que está de frente para o outro e chega no lado que olha de volta, numa curva só
(`src/lib/quill.ts`): dos pares de lados que se encaram, ganha o traço mais curto que não passa por baixo de outra
página. Um fio pode passar por trás de uma página, mas nunca contorna a mesa. O ponto da pena (`NIB_AT`, junto do
nome) continua sendo onde se começa a arrastar uma fala nova.

Nada pende nem balança: quando um nó se move, o traço desliza até a nova forma. O traço é um contorno preenchido de
espessura variável (`src/lib/ink.ts`, `perfect-freehand`): cheio onde a pena pousa, mais fino no meio, com uma leve
variação de pressão própria de cada fio e uma ponta afilada onde ela sai. Uma sombra suave por baixo é a tinta
sangrando no papel. Ao arrastar uma fala nova, a linha é o mesmo arco, na tinta da caneta.

**Três tintas, e cada uma é um estado** (D37):

| Tinta | Dia | Noite | Quando |
|---|---|---|---|
| preta (`--ink-rgb`) | `#1a1a1e`, 15,1:1 | tinta clara `#e9e2d2`, 13,4:1 | repouso |
| azul (`--ink-blue-rgb`) | azul-real `#2a4cb0`, 6,6:1 | `#7fa2ff`, 7,0:1 | a caneta trabalhando: tinta molhada, uma fala sendo escrita, seleção |
| vermelha (`--ink-red-rgb`) | `#b0261c`, 5,8:1 | coral `#ff7a6b`, 6,8:1 | a última fala daquele fio falhou (check, tempo, cortada) ou um dos dois saiu de cena, até uma nova fala dar certo |

De Noite, as tintas escuras sumiriam no papel: o azul e o vermelho ficam mais claros e luminosos.
Azul e vermelho têm quase a mesma luminosidade (1,1:1) e se distinguem pelo matiz; nunca disputam o
mesmo fio parado, porque o azul só aparece em movimento.

| Elemento | Repouso | Ativo |
|---|---|---|
| Fala (personagem ↔ personagem) | Pena média (`NIB.dialogue`, 4,6), tinta a 80% | Trabalhando: a tinta "molhada", com a cor da caneta respirando sobre o traço (2,4 s). Uma fala: a caneta escreve o fio de uma ponta à outra (traço da caneta com halo e uma gota na ponta, ~0,7 s) e a tinta seca (~0,6 s) |
| Ligação simples (personagem ↔ portal, arquivos, anexo) | Pena fina (`NIB.fine`, 2,8), tinta a 42% | Nunca anima |
| Personagem → nota | Pontilhado de tinta (pontos a cada 6 px), 45% | Escurece em hover |
| Selecionado | Tinta azul | — |
| Personagem trabalhando (o tile) | — | Uma volta de tinta azul corre pela borda (3,2 s por volta) |
| Fio com fila | — | Chip `queue` com o número de falas |
| Hover | A tinta escurece até 100% e aparece "A ↔ B" | — |
| Fio entrando em cena | — | A pena escreve de um nome ao outro: a tinta aparece atrás de uma gota azul (1,1 s), e o azul seca em preto |
| Ponto da pena (alça) | Invisível (o ponto de estado está ali) | Anel de tinta no hover do nó; cresce com o halo da caneta ao arrastar |

## Movimento

- Hover e cor: 120 ms `ease-out`.
- Painéis: 180 ms `var(--ease)`.
- Uma fala: a caneta escreve o fio em ~0,7 s e a tinta seca em ~0,6 s (1,3 s ao todo).
- Entrar em cena (D42): só o que chega enquanto o narrador olha.
  - A página sobe do papel (620 ms).
  - O nome é escrito da esquerda para a direita (760 ms).
  - O fio é escrito pela pena (1,1 s, depois de 380 ms).

  O que já estava na mesa quando a cena abre só está.
- A câmera voa (D42): ela se afasta um pouco, desliza e se aproxima, em 0,9–2 s. Ao seguir a história:
  - trabalhar conta depois de 1,5 s, e parar depois de 3 s;
  - espera 1,2 s de calma e descansa 4 s entre dois voos;
  - fica parada se todos já estão na tela.
- Ponto "trabalhando": 1,6 s de respiração.
- Espera por você: um anel que pulsa.
- Com `prefers-reduced-motion`, nada se move; só a cor muda.

## Uso dos agentes

Seção **Usage** na capa: uma barra de 3–4 px por janela do plano, com a porcentagem em
`tabular-nums`. A cor fica em `--text-3` até 60%, `--queue` até 80% e `--danger` acima. No
personagem, um anel de contexto (D17).

## Verificar uma mudança de front

1. `npx tsc --noEmit`
2. `npm run check:design`: nada de hex, `rgb()` numérico ou paleta do Tailwind fora dos arquivos de
   tema; nada abaixo de 11 px; vocabulário do Narrador.
3. `npm run ui:shot`: Dia, Noite e *the story so far*, com o backend falso `bench/ui/mock.js`.
   Olhe as imagens.
4. Legibilidade das TUIs reais no Dia é medição com os programas reais (D12, backlog F3), não com
   o mock.
