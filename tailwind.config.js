/** @type {import('tailwindcss').Config} */
// Cores e fontes de "A mesa do narrador" (docs/design.md, D27/D28). Os valores vivem
// nas CSS variables do index.css, uma vez para o Dia e outra para a Noite; as que
// aceitam opacidade (bg-accent/15) usam os canais -rgb. Componentes usam SÓ estas
// classes: nada de hex, white/black ou paleta do Tailwind (scripts/check-design.sh).
const ch = (name) => `rgb(var(--${name}-rgb) / <alpha-value>)`;

export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: ["selector", '[data-theme="night"]'],
  theme: {
    extend: {
      colors: {
        bg: ch("bg"),
        side: ch("side"),
        term: ch("term"),
        surface: { DEFAULT: ch("surface"), 2: ch("surface-2") },
        raised: ch("raised"),
        hover: "var(--hover)",
        press: "var(--press)",
        scrim: "var(--scrim)",
        line: { DEFAULT: "var(--line)", strong: "var(--line-strong)" },
        ok: { DEFAULT: ch("ok"), text: "var(--ok-text)" },
        warn: { DEFAULT: ch("warn"), text: "var(--warn-text)" },
        queue: { DEFAULT: ch("queue"), text: "var(--queue-text)" },
        danger: { DEFAULT: ch("danger"), text: "var(--danger-text)" },
        info: ch("info"),
        highlight: "var(--highlight)",
        accent: {
          DEFAULT: ch("accent"),
          text: "var(--accent-text)",
          dim: "var(--accent-dim)",
          glow: "rgb(var(--accent-rgb) / 0.12)",
        },
        "on-accent": "var(--on-accent)",
        ink: {
          DEFAULT: ch("text"),
          2: ch("text-2"),
          muted: ch("text-3"),
          faint: "var(--text-4)",
        },
        note: {
          DEFAULT: "var(--note-bg)",
          line: "var(--note-line)",
          rule: "var(--note-rule)",
          text: "var(--note-text)",
        },
        folder: {
          DEFAULT: "var(--folder-bg)",
          line: "var(--folder-line)",
        },
        agent: {
          shell: "var(--agent-shell)",
          claude: "var(--agent-claude)",
          codex: "var(--agent-codex)",
          custom: "var(--agent-custom)",
        },
        status: {
          running: ch("accent"),
          spawning: ch("text-3"),
          idle: ch("ok"),
          exited: ch("danger"),
        },
        // Nomes antigos, apontando para os tokens novos
        canvas: {
          bg: ch("bg"),
          panel: ch("surface"),
          tile: ch("surface"),
          header: ch("surface-2"),
          border: "var(--line)",
          hover: "var(--hover)",
        },
      },
      fontFamily: {
        // As três vozes: o narrador, a mesa, os personagens
        serif: ["Literata Variable", "Georgia", "serif"],
        sans: ["Inter Variable", "-apple-system", "Segoe UI", "sans-serif"],
        mono: ["JetBrains Mono", "Cascadia Code", "Fira Code", "monospace"],
      },
      fontSize: {
        // Piso da moldura: 11 px só para meta em maiúsculas; 12 px para o resto
        "2xs": ["11px", "14px"],
      },
      borderRadius: {
        sm: "var(--radius-sm)",
        md: "var(--radius-md)",
        lg: "var(--radius-lg)",
        xl: "var(--radius-lg)",
      },
      boxShadow: {
        tile: "var(--shadow-tile)",
        "tile-active": "var(--ring-accent), var(--shadow-tile)",
        "tile-warn": "var(--ring-warn), var(--shadow-tile)",
        float: "var(--shadow-float)",
        ring: "var(--ring-accent)",
      },
      transitionTimingFunction: {
        ease: "var(--ease)",
      },
    },
  },
  plugins: [],
};
