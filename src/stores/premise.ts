import { create } from "zustand";
import { useActivityStore } from "@/stores/activity";
import { useAgentPanelStore } from "@/stores/agentPanel";

// "The premise" page (D35): one page on the right at a time, so opening it
// closes the story so far and the character's page (and they close it).
interface PremiseStore {
  open: boolean;
  setOpen: (open: boolean) => void;
}

export const usePremiseStore = create<PremiseStore>((set) => ({
  open: false,
  setOpen: (open) => {
    if (open) {
      useActivityStore.getState().setOpen(false);
      useAgentPanelStore.getState().close();
    }
    set({ open });
  },
}));

// The other two pages close this one when they open
useActivityStore.subscribe((s, prev) => {
  if (s.open && !prev.open) usePremiseStore.setState({ open: false });
});
useAgentPanelStore.subscribe((s, prev) => {
  if (s.id && s.id !== prev.id) usePremiseStore.setState({ open: false });
});
