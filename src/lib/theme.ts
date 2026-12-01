// Tema da mesa do narrador (docs/design.md, D27/D28): Dia (padrão), Noite ou
// seguir o sistema. As cores moram em src/index.css; aqui só se escolhe qual
// conjunto vale (data-theme no <html>) e a paleta do xterm, que não lê CSS.
import { create } from "zustand";
import type { ITheme } from "@xterm/xterm";

export type ThemeChoice = "day" | "night" | "system";
export type ThemeName = "day" | "night";

const KEY = "narrater.theme";
const media = () => window.matchMedia?.("(prefers-color-scheme: dark)");

function readChoice(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "day" || v === "night" || v === "system") return v;
  } catch {
    /* armazenamento indisponível: fica o padrão */
  }
  return "day";
}

function resolve(choice: ThemeChoice): ThemeName {
  if (choice === "system") return media()?.matches ? "night" : "day";
  return choice;
}

function apply(name: ThemeName) {
  const root = document.documentElement;
  if (name === "night") root.dataset.theme = "night";
  else delete root.dataset.theme;
}

interface ThemeState {
  choice: ThemeChoice;
  name: ThemeName;
  setChoice: (c: ThemeChoice) => void;
}

export const useThemeStore = create<ThemeState>((set) => ({
  choice: "day",
  name: "day",
  setChoice: (choice) => {
    try {
      localStorage.setItem(KEY, choice);
    } catch {
      /* só nesta sessão */
    }
    const name = resolve(choice);
    apply(name);
    set({ choice, name });
  },
}));

/** Chamado uma vez no boot, antes do primeiro render. */
export function initTheme() {
  const choice = readChoice();
  const name = resolve(choice);
  apply(name);
  useThemeStore.setState({ choice, name });
  media()?.addEventListener("change", () => {
    const { choice: c } = useThemeStore.getState();
    if (c !== "system") return;
    const n = resolve(c);
    apply(n);
    useThemeStore.setState({ name: n });
  });
}

/* Paletas do terminal: o corpo é --term, o cursor é a caneta do narrador.
   As cores ANSI do Dia são escuras o bastante para o papel claro (≥ 4,5:1 sobre
   #fbf8f1, exceto yellow/brightYellow, que as TUIs usam como destaque). A
   legibilidade das TUIs reais (Claude Code, Codex, OpenCode) no Dia ainda
   precisa ser medida (backlog F3, D12). */
const XTERM_DAY: ITheme = {
  background: "#fbf8f1",
  foreground: "#262a33",
  cursor: "#2f4a8a",
  cursorAccent: "#fbf8f1",
  selectionBackground: "rgba(47,74,138,0.20)",
  black: "#262a33",
  red: "#b42318",
  green: "#2f6b3a",
  yellow: "#8a5a00",
  blue: "#2f4a8a",
  magenta: "#8e3b8c",
  cyan: "#1f6b7a",
  white: "#6e6a62",
  brightBlack: "#6e6a62",
  brightRed: "#c4321f",
  brightGreen: "#3a7d47",
  brightYellow: "#9a6700",
  brightBlue: "#3b5aa3",
  brightMagenta: "#a04a9d",
  brightCyan: "#237b8c",
  brightWhite: "#1e2433",
};

const XTERM_NIGHT: ITheme = {
  background: "#22201c",
  foreground: "#e6e1d6",
  cursor: "#9db4ee",
  cursorAccent: "#22201c",
  selectionBackground: "rgba(157,180,238,0.26)",
  black: "#302d27",
  red: "#ff8a80",
  green: "#8fd19c",
  yellow: "#ecc96a",
  blue: "#9db4ee",
  magenta: "#d7a6e0",
  cyan: "#7fcbd6",
  white: "#cfc6b3",
  brightBlack: "#8a8172",
  brightRed: "#ffa59c",
  brightGreen: "#a8e0b3",
  brightYellow: "#f3d98c",
  brightBlue: "#b8c9f3",
  brightMagenta: "#e4c0ea",
  brightCyan: "#9ad8e1",
  brightWhite: "#f5efe2",
};

export const xtermTheme = (name: ThemeName = useThemeStore.getState().name): ITheme =>
  name === "night" ? XTERM_NIGHT : XTERM_DAY;

/** Font weight of the terminal text per theme (D39): dark ink on light paper
    reads thinner than light ink on dark, so the Day uses JetBrains Mono 500. */
export const xtermFontWeight = (name: ThemeName = useThemeStore.getState().name): "normal" | "500" =>
  name === "night" ? "normal" : "500";
