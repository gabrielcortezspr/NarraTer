---
name: front
description: Base de design do NarraTer, "a mesa do narrador". Use SEMPRE antes de criar ou mudar qualquer coisa no front (src/components, src/index.css, tailwind.config.js, textos da interface, novos painéis, tiles, menus, cores, fontes, ícones), e quando o usuário pedir algo visual, de UI, de layout, de tema (Dia/Noite) ou de texto na tela. Garante tokens, tipografia, vocabulário do Narrador e a verificação no navegador.
---

# Front do NarraTer: a mesa do narrador

Tudo que aparece na tela segue esta base. Ela foi aprovada pelo usuário (D27, D28) e **não se
reinventa por tarefa**: se algo novo não cabe nela, a base muda primeiro em `docs/design.md`, com
uma decisão, e só depois o componente.

## Antes de escrever

1. Leia `docs/design.md`, inteiro na primeira vez da sessão. É a fonte: papéis, tokens, tipos,
   componentes e estados.
2. Leia `src/lib/narrative.ts`, que tem as palavras da tela, e `src/lib/palette.ts`, que tem as
   únicas cores que o usuário escolhe.
3. Ache um componente parecido e copie o padrão dele. Os de referência: `TerminalTile`
   (personagem), `ActivityPanel` (*the story so far*), `Sidebar` (capa, *waiting on the narrator*,
   elenco), `NoteTile` (nota na margem), `Composer` (*narrate to*).

## As regras

**A pergunta de toda tela: isso conta a história?** O usuário é o narrador, cada agente é um
personagem, o workspace é uma cena, o canvas é a mesa. A identidade é tom, não enfeite: nunca à
custa de legibilidade.

**Cor só por token.**
- Use classes (`bg-surface`, `bg-side`, `text-ink`, `text-ink-2`, `text-ink-muted`,
  `bg-accent/10`, `text-accent-text`, `text-warn-text`, `bg-note`, `bg-scrim`, `text-on-accent`)
  ou `var(--x)`.
- Nada de hex, `rgb(…)` com números, `bg-white`, `text-black` ou `amber-400` fora de
  `src/index.css`, `src/lib/theme.ts` e `src/lib/palette.ts`.
- Os dois temas usam os MESMOS nomes de token. Se o componente só usa tokens, ele funciona de Dia
  e de Noite sem `if`.

**Cor é estado, não decoração.**
- Caneta (`accent`): seleção, trabalhando, uma fala atravessando.
- Marcador (`warn`): espera por você.
- `ok`: pronto.
- `danger`: saiu, falhou.
- `queue`: na fila.
- Marca-texto (`highlight`): o que mudou.
- O resto é tinta e papel.

**As três vozes.**
- `font-serif` (Literata): o narrador. Nomes de personagens, cenas, títulos de painel, estados
  narrados, a história, citações (itálico).
- `font-sans` (Inter): a mesa. Botões, rótulos, configurações, meta.
- `font-mono` (JetBrains Mono): os personagens. Terminal, comandos, caminhos, ids.

**Tamanhos.** Moldura com 12 px ou mais. 11 px (`text-2xs`) só para meta em maiúsculas
(`uppercase tracking-[0.08em]`) e números pequenos. Nunca abaixo de 11 px. Contraste do texto com
informação: 4,5:1 ou mais, nos dois temas.

**Vocabulário.** As palavras vêm de `src/lib/narrative.ts` (`WORDS`, `NARRATED`):

| Termo técnico | Na tela |
|---|---|
| terminal | character |
| workspace | scene (I, II, III) |
| agentes da cena | cast |
| ask | line |
| Activity | *The story so far* |
| composer | *Narrate to* |
| note | note in the margin |
| needs you | *waiting on the narrator* |
| aprovação | *The narrator decides.* |

O termo técnico fica no `title` (tooltip), na CLI e na documentação. Palavra nova da história
entra primeiro em `narrative.ts`.

**Estados narrados.** Personagens *enter the scene*, *are at work*, *are ready*, *wait for you*,
*leave the scene*. O ponto colorido é o sinal; a frase em serifa itálica é a narração.

**Forma.** Raio de 14 px nos tiles e painéis, 8 px nos botões e campos, cápsula nos chips. Três
níveis de sombra (`shadow-tile`, `shadow-float`, anéis `tile-active`/`tile-warn`), e nenhum
quarto. Ícones `lucide-react`, monocromáticos.

## Depois de escrever

1. `npx tsc --noEmit`.
2. `npm run check:design`, que confere cor, tamanho e vocabulário. O hook `PostToolUse` já roda o
   mesmo verificador a cada edição em `src/`. Se ele reclamar, corrija; não contorne.
3. `npm run ui:shot`: o front real com o backend falso (`bench/ui/mock.js`), de Dia, de Noite e
   com *the story so far* aberta. **Olhe as três imagens** antes de dizer que está pronto. Se a
   tela nova não aparece na cena do mock, acrescente o que for preciso em `bench/ui/mock.js`.
4. Regra de legibilidade de TUI (cores do terminal) não se mede no mock: é D12, com as CLIs reais.

## Quando a base precisa mudar

Mudança de token, fonte, vocabulário ou regra é decisão de projeto:
1. `docs/decisoes.md`, com alternativas e evidência;
2. `docs/design.md`;
3. `src/index.css`, `narrative.ts` e `palette.ts`;
4. os componentes.

Nunca o contrário.
