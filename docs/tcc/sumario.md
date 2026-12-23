# TCC: da IDE à ADE

> Sumário de trabalho (D50), criado em 2026-12-23. É o esqueleto do texto, não o texto: cada seção aponta para o
> material que já existe no repositório e para o que falta produzir.

**Título provisório.** *Da IDE à ADE: a passagem do ambiente de desenvolvimento integrado para o ambiente de
desenvolvimento agêntico, um estudo comparativo de ferramentas open source.*

**Pergunta de pesquisa.** O que muda no ambiente de desenvolvimento quando o centro do trabalho deixa de ser o
editor (a pessoa programa, a ferramenta ajuda) e passa a ser o agente (o agente executa, a pessoa delega,
supervisiona e aprova)?

**Perguntas específicas.**
1. Que etapas houve entre a IDE clássica e a ADE, e o que cada uma mudou no papel de quem desenvolve?
2. Como as ADEs open source atuais se estruturam por dentro, e em que cada uma aposta?
3. Que decisões de projeto uma ADE exige, e quais alternativas existem para cada uma? (estudo de caso: NarraTer)
4. Numa mesma tarefa, o que muda em tempo, intervenção humana, correção e custo entre uma IDE com assistente e as
   ADEs?

## Sumário

### 1. Introdução
- Contexto: agentes de código saíram do editor para o terminal e daí para ambientes próprios.
- Problema, objetivo geral, objetivos específicos (as quatro perguntas acima), justificativa, organização.

### 2. Referencial teórico
- 2.1 A IDE: o que integra (editor, compilador, depurador, controle de versão) e a pessoa como executora.
- 2.2 A IA dentro da IDE: autocompletar, chat, modo agente; estudos de produtividade.
- 2.3 Agentes de software: o laço agente-ferramenta, a interface agente-computador, benchmarks (SWE-bench).
- 2.4 A ADE: origem do termo, definição de trabalho usada no texto.
- 2.5 Por que a IDE com chat fica para trás: arquitetura presa ao arquivo e à janela, o agente independente da IDE, a convergência (`ide-fica-para-tras.md`).
- 2.6 Supervisão humana e orquestração: quando um agente basta e quando uma equipe compensa.
- Material: `docs/pesquisa/ide-para-ade.md` (§1–2), `docs/pesquisa/orquestracao.md`,
  `docs/relatorios/quando-orquestrar.pdf`.

### 3. Método
- 3.1 Seleção das ferramentas: open source, com código legível, ativas em 2026, que rodem localmente.
- 3.2 Grade de critérios (a mesma para todas):
  forma da interface · relação com a IDE (substitui, convive, embute) · como fala com o agente
  (tela/PTY, hooks, protocolo do fornecedor, API) · dependência de fornecedor · como mostra o estado do agente ·
  isolamento · multiagente e coordenação · supervisão e aprovação humana · extensibilidade · o que dá para medir.
- 3.3 Como cada ferramenta foi estudada: leitura do código (commit fixado) e execução local, com os rótulos
  `[medido]`, `[observado]`, `[citado]`, `[inferido]`.
- 3.4 Avaliação prática: tarefa, braços, métricas e ameaças à validade (`ide-para-ade.md` §5).

### 4. Comparativo das ADEs open source
- 4.1 T3 Code — `docs/pesquisa/t3code.md`
- 4.2 Orca — `docs/pesquisa/orca.md`
- 4.3 Outras: Claude Squad (tela, como o NarraTer), Emdash (hooks/ACP), Vibe Kanban (adaptador por fornecedor) — `ide-para-ade.md` §3
- 4.4 NarraTer (resumo; o detalhe é o capítulo 5)
- 4.5 Tabela da grade e discussão: o que as ferramentas têm em comum (o que define uma ADE) e onde divergem.

### 5. Estudo de caso: construindo o NarraTer
- 5.1 Arquitetura (Tauri 2 + Rust, canvas, PTY, IPC, CLI `narrater`).
- 5.2 O terminal como API universal e o leitor de estado pela tela (D01, D12; `leitor-de-estado.md`).
- 5.3 Aresta como permissão, `ask` durável, nunca reenviar prompt.
- 5.4 Isolamento com `git worktree` (Branch), navegador por CDP, rotinas, Me (D48).
- 5.5 Agente sozinho × equipe (D22; `relatorios/equipe-ou-sozinho.pdf`).
- 5.6 Portabilidade: o porte para o Windows (D49) como teste da arquitetura.
- 5.7 Decisões e alternativas recusadas (`docs/decisoes.md`), e o que foi trazido de outras ADEs.

### 6. Avaliação prática
- Rascunho com a primeira coleta em `docs/tcc/avaliacao.md` (2026-12-23): terminal puro, T3 Code, Orca e NarraTer na
  `armazem`, 3 rodadas cada. Correção e tempo iguais; tokens a mais vêm do contexto fixo de cada forma de rodar o Claude.
- Falta: rodadas com operador (supervisão), tarefa fora do teto e o braço IDE.

### 7. Considerações finais
- Respostas às perguntas, limitações, trabalhos futuros.

## O que já existe e o que falta

| Parte | Já existe | Falta |
|---|---|---|
| Referencial | `orquestracao.md`, `quando-orquestrar.pdf`, `ide-para-ade.md`, `ide-fica-para-tras.md` | Ler e fichar as fontes principais |
| Comparativo | `orca.md`, `ades.md`, `t3code.md` | Fechar a tabela única da grade |
| Estudo de caso | `decisoes.md` (D01–D50), `leitor-de-estado.md`, relatórios D22, D49 | Escrever o capítulo |
| Avaliação prática | `avaliacao.md` (rascunho do cap. 6), `bench/ide-ade/` (bancada e resultados de 2026-12-23) | Rodadas com operador, tarefa fora do teto, braço IDE |
| Apresentação | `apresentacao/tcc-andamento.pdf`, atualizada para o enquadramento D50 com os resultados (2026-12-23) | — |
