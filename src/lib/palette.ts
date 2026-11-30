// Os "tinteiros" do narrador: as únicas cores que o USUÁRIO escolhe (cor de um
// papel, de um traço de desenho, de uma conversa do chat). São dados gravados em
// cena e em roles.json como hex, e precisam valer no Dia e na Noite; por isso são
// tons médios, e só aparecem em ponto, traço ou ícone, nunca como fundo de texto.
// Componentes importam daqui; cor de interface vem dos tokens (docs/design.md).
export const INKS: Record<string, string> & {
  blue: string; red: string; green: string; orange: string; ochre: string;
  violet: string; teal: string; rose: string; graphite: string;
} = {
  blue: "#3b5bb5",
  red: "#c0392b",
  green: "#2e8b57",
  orange: "#c8551f",
  ochre: "#b08400",
  violet: "#7b4fb8",
  teal: "#1f8a99",
  rose: "#c2407e",
  graphite: "#7a7266",
};

export type InkName = "blue" | "red" | "green" | "orange" | "ochre" | "violet" | "teal" | "rose" | "graphite";

/** Ordem dos seletores (papéis, caneta de desenho). */
export const INK_ORDER: InkName[] = ["blue", "red", "green", "orange", "ochre", "violet", "teal", "rose", "graphite"];
export const INK_LIST: string[] = INK_ORDER.map((n) => INKS[n]);
