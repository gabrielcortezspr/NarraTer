# Nitidez e "texto apagado" (D39), 2026-12-01

- `app-real-2x-nativo.png`: o app compilado (WebKitGTK) com `GDK_SCALE=2` em Xvfb 3200×2000, recorte 1:1. O
  terminal tem a mesma nitidez do título em serifa: o xterm desenha na resolução da tela.
- `chromium-headless-webgl-1x.png`: no Chromium headless sem GPU (o do `ui:shot`), o canvas WebGL do xterm sai em
  1x (259×150 para 259×150 CSS) numa tela 2x, e o texto borra. Isso acontece até fora do canvas da mesa (página
  isolada, sem escala), então é do ambiente de teste. Alinhar o canvas ao píxel não mudou nada.
- `peso-e-contraste.png`: terminal em ~100% de zoom, Chromium 1x, peso 400/500 × `minimumContrastRatio` 4,5/7.

Contraste máximo por linha de texto (píxel mais forte contra o fundo do terminal), cena do mock:

| Variante | Dia | Noite |
|---|---|---|
| 400 · 4,5 (antes) | 13,0 · 13,5 · 13,5 · 5,0 · **3,0** | 12,0 · 12,4 · 12,4 · 7,8 · **4,1** |
| 500 · 4,5 (agora no Dia) | 13,5 · 13,5 · 13,5 · 5,3 · **3,0** | — |
| 400 · 7 | 13,0 · 13,5 · 13,5 · 5,7 · **3,0** | 12,0 · 12,4 · 12,4 · 7,8 · **4,1** |
| 500 · 7 | 13,5 · 13,5 · 13,5 · 6,1 · **3,0** | 12,4 · 12,4 · 12,4 · 8,1 · **4,1** |

A última coluna é texto com o atributo "dim" (SGR 2). O xterm o desenha com a opacidade da cor multiplicada por
0,5 depois do ajuste de contraste (`multiplyOpacity(h, gn)` com `gn=.5` em `@xterm/addon-webgl` 0.19), e nenhuma
opção alcança isso.

No app real, a tela do Claude Code 2.1.332 (tema "light") tem todas as linhas com 5,8:1 ou mais (máximo 19,8):
ele não usa "dim" nessas telas.

**Verificação final** (`app-real-1x-dia-peso500.png`): app compilado com o peso 500, Xvfb 1600×960 (1x), Claude
Code 2.1.332 (tema "light") depois de uma tarefa real. As 12 linhas de texto do terminal medem de 5,3 a 19,8:1,
com mediana de 11,4:1. Todas passam de 4,5:1.
