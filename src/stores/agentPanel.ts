import { create } from "zustand";
import { useActivityStore } from "@/stores/activity";

// The character's page (F6): one agent at a time, on the right. Opening it
// closes "the story so far" (one panel on the right at a time).
export type AgentPanelTab = "story" | "changes" | "drafts" | "checks";

interface AgentPanelStore {
  id: string | null;
  tab: AgentPanelTab;
  open: (id: string, tab?: AgentPanelTab) => void;
  setTab: (tab: AgentPanelTab) => void;
  close: () => void;
}

export const useAgentPanelStore = create<AgentPanelStore>((set) => ({
  id: null,
  tab: "story",
  open: (id, tab) => {
    useActivityStore.getState().setOpen(false);
    set((s) => ({ id, tab: tab ?? (s.id === id ? s.tab : "story") }));
  },
  setTab: (tab) => set({ tab }),
  close: () => set({ id: null }),
}));
