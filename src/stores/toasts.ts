import { create } from "zustand";

// Visible feedback for errors that used to die in console.error (PTY spawn,
// save, editor) and warnings (agent crashed). Toasts dismiss themselves.

export type ToastKind = "error" | "warning" | "success" | "story";

export interface Toast {
  id: string;
  kind: ToastKind;
  text: string;
  /** "story" toasts: who (in the narrator's voice) and a way to read more */
  title?: string;
  /** "story" toasts: what the one in the title did (default: finished) */
  verb?: string;
  action?: { label: string; run: () => void };
}

const TTL_MS = 6000;
/** A character's report stays longer: it's the thing you were waiting for */
const STORY_TTL_MS = 14000;

interface ToastsStore {
  toasts: Toast[];
  push: (kind: ToastKind, text: string, extra?: Pick<Toast, "title" | "verb" | "action">) => void;
  dismiss: (id: string) => void;
}

export const useToastsStore = create<ToastsStore>((set) => ({
  toasts: [],

  push: (kind, text, extra) => {
    const id = crypto.randomUUID();
    set((s) => ({ toasts: [...s.toasts, { id, kind, text, ...extra }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, kind === "story" ? STORY_TTL_MS : TTL_MS);
  },

  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

/** Shortcut for use outside components (stores, hooks, listeners). */
export const toast = {
  error: (text: string) => useToastsStore.getState().push("error", text),
  warning: (text: string) => useToastsStore.getState().push("warning", text),
  success: (text: string) => useToastsStore.getState().push("success", text),
  /** A character reports back (D30): its name, what it said, a link to the story */
  story: (title: string, text: string, action?: Toast["action"], verb?: string) =>
    useToastsStore.getState().push("story", text, { title, action, verb }),
};
