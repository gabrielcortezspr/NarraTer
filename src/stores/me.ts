import { create } from "zustand";
import { listen } from "@tauri-apps/api/event";
import { meDecide, meItems, meLock, meStatus, type MeAsk, type MeItem, type MeStatus } from "@/lib/tauri";
import { useActivityStore } from "@/stores/activity";
import { useAgentPanelStore } from "@/stores/agentPanel";
import { usePremiseStore } from "@/stores/premise";
import { toast } from "@/stores/toasts";

// Me (D48): the user's own information. The backend keeps the vault and every
// rule; this store mirrors what the panel shows (never a secret value) and the
// requests waiting for the user's answer.

interface MeStore {
  status: MeStatus;
  items: MeItem[];
  open: boolean;
  /** Agents' requests the user hasn't answered, oldest first */
  asks: MeAsk[];
  setOpen: (open: boolean) => void;
  refresh: () => Promise<void>;
  lock: () => Promise<void>;
  decide: (id: string, decision: "once" | "scene" | "deny") => Promise<void>;
}

export const useMeStore = create<MeStore>((set, get) => ({
  status: { exists: false, unlocked: false, items: 0 },
  items: [],
  open: false,
  asks: [],
  setOpen: (open) => {
    if (open) {
      useActivityStore.getState().setOpen(false);
      useAgentPanelStore.getState().close();
      usePremiseStore.getState().setOpen(false);
    }
    set({ open });
  },
  refresh: async () => {
    const status = await meStatus();
    const items = status.unlocked ? await meItems().catch(() => []) : [];
    set({ status, items });
  },
  lock: async () => {
    await meLock();
    set({ asks: [] });
    await get().refresh();
  },
  decide: async (id, decision) => {
    set((s) => ({ asks: s.asks.filter((a) => a.id !== id) }));
    await meDecide(id, decision).catch(() => toast.warning("That request had already ended."));
  },
}));

// The other pages on the right close this one
useActivityStore.subscribe((s, prev) => {
  if (s.open && !prev.open) useMeStore.setState({ open: false });
});
useAgentPanelStore.subscribe((s, prev) => {
  if (s.id && s.id !== prev.id) useMeStore.setState({ open: false });
});
usePremiseStore.subscribe((s, prev) => {
  if (s.open && !prev.open) useMeStore.setState({ open: false });
});

let started = false;

/** Listens for agents' requests; call once at startup. */
export function initMe() {
  if (started) return;
  started = true;
  void useMeStore.getState().refresh().catch(() => {});
  void listen<MeAsk>("me_ask", (e) => useMeStore.setState((s) => ({ asks: [...s.asks, e.payload] })));
  void listen<{ id: string }>("me_ask_gone", (e) =>
    useMeStore.setState((s) => ({ asks: s.asks.filter((a) => a.id !== e.payload.id) })),
  );
  void listen<{ agent: string }>("me_locked", (e) =>
    toast.story(`${e.payload.agent} asked for Me`, "Me is locked, so nothing was read. Unlock it if you want your agents to use it.", {
      label: "Open Me",
      run: () => useMeStore.getState().setOpen(true),
    }),
  );
}
