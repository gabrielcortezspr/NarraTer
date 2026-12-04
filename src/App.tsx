import { initUsage } from "@/stores/usage";
import { initActivity } from "@/stores/activity";
import { initCosts } from "@/stores/costs";
import { usePreferencesStore } from "@/stores/preferences";
import ActivityPanel from "@/components/ActivityPanel";
import AgentPanel from "@/components/AgentPanel";
import PremisePanel from "@/components/PremisePanel";
import MePanel from "@/components/MePanel";
import MeAsks from "@/components/MeAsks";
import { initMe } from "@/stores/me";
import { watchCues } from "@/lib/staging";
import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import Canvas from "@/components/Canvas";
import Sidebar from "@/components/Sidebar";
import { liveSlices, useCanvasStore } from "@/stores/canvas";
import { useWorkspacesStore } from "@/stores/workspaces";
import { useRolesStore } from "@/stores/roles";
import { useTerminalsStore } from "@/stores/terminals";
import { useLedgerStore } from "@/stores/ledger";
import { toast } from "@/stores/toasts";
import Toaster from "@/components/Toaster";
import { useAutoSave } from "@/hooks/useAutoSave";
import { initCanvasBridge, initPortWatch } from "@/lib/canvasBridge";
import { onPortalState } from "@/lib/portalBus";
import { initRoutines } from "@/stores/routines";
import { initWorkspaceEvents } from "@/stores/workspaces";
import { initChat } from "@/stores/chat";
import type { LedgerEntry, QueueItem } from "@/lib/tauri";

export default function App() {
  const { loadScene } = useCanvasStore();
  const { loadList, loadLayout } = useWorkspacesStore();
  const { load: loadRoles } = useRolesStore();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  useAutoSave();
  // Staged Directors get their premise once they are ready (D35)
  useEffect(() => watchCues(), []);

  useEffect(() => {
    const init = async () => {
      await Promise.all([loadList(), loadLayout(), loadRoles(), loadScene("default")]);
    };
    init();
  }, []);

  // Global terminal status sync (backend state machine → terminals store)
  useEffect(() => {
    let cancelled = false;
    const unlisteners: Array<() => void> = [];

    listen<{ id: string; status: "running" | "idle" | "attention" }>("pty_status", (event) => {
      useTerminalsStore.getState().setStatus(event.payload.id, event.payload.status);
    }).then((fn) => (cancelled ? fn() : unlisteners.push(fn)));

    listen<{ id: string; code: number }>("pty_exit", (event) => {
      const { id, code } = event.payload;
      useTerminalsStore.getState().setExited(id, code);
      // A terminal no longer on any live scene was removed on purpose
      // (closed, dismissed): its exit isn't news
      const node = liveSlices().flatMap(([, sl]) => sl.nodes).find((n) => n.id === id);
      if (code !== 0 && node) {
        const label = (node.data as { label?: string }).label ?? id;
        toast.warning(`"${label}" exited with code ${code}`);
      }
    }).then((fn) => (cancelled ? fn() : unlisteners.push(fn)));

    listen<{ id: string; pending: number; items: QueueItem[] }>("pty_queue", (event) => {
      useTerminalsStore.getState().setQueue(event.payload.id, event.payload.items ?? []);
    }).then((fn) => (cancelled ? fn() : unlisteners.push(fn)));

    // Inter-agent message ledger → edge pulses and live history
    listen<LedgerEntry>("narrater_msg", (event) => {
      const { from, to, ts } = event.payload;
      useLedgerStore.getState().bump(from, to, ts);
    }).then((fn) => (cancelled ? fn() : unlisteners.push(fn)));

    // Portal navigations (user or agent, on screen or not) → node URL/title,
    // so the scene saves where each tab really is
    unlisteners.push(
      onPortalState("*", ({ id, url, title }) => {
        const patch: Record<string, unknown> = {};
        if (url !== undefined && url !== "about:blank") patch.url = url;
        if (title !== undefined) patch.title = title;
        if (Object.keys(patch).length) useCanvasStore.getState().updateNodeData(id, patch);
      })
    );

    // NarraTer Chat: agent replies → panel + unread badges
    initChat().then((fn) => (cancelled ? fn() : unlisteners.push(fn)));

    // Agent usage from the Claude status line → tile meters and sidebar
    initUsage().then((fn) => (cancelled ? fn() : unlisteners.push(fn)));

    // Activity log written by the backend (states, asks, messages) → Activity panel
    initActivity().then((fn) => (cancelled ? fn() : unlisteners.push(fn)));
    // What each turn cost, in tokens (D40)
    initCosts().then((fn) => (cancelled ? fn() : unlisteners.push(fn)));
    usePreferencesStore.getState().load().catch(console.error);
    // Me (D48): the user's information and the agents' requests to use it
    initMe();

    // Workspace layout changes made by agents → sidebar
    initWorkspaceEvents().then((fn) => (cancelled ? fn() : unlisteners.push(fn)));

    // Routines: backend scheduler → panel + fire toasts
    initRoutines().then((fn) => (cancelled ? fn() : unlisteners.push(fn)));

    // Agents using the canvas through the narrater CLI (canvas_request → store → respond)
    initCanvasBridge().then((fn) => (cancelled ? fn() : unlisteners.push(fn)));
    // A program a character started serves HTTP: its page opens on the desk (D45)
    initPortWatch().then((fn) => (cancelled ? fn() : unlisteners.push(fn)));

    return () => {
      cancelled = true;
      unlisteners.forEach((fn) => fn());
    };
  }, []);

  return (
    <div className="w-full h-full flex bg-canvas-bg overflow-hidden">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggle={() => setSidebarCollapsed((v) => !v)}
      />
      <div className="flex-1 min-w-0 relative">
        <Canvas />
        <ActivityPanel />
        <AgentPanel />
        <PremisePanel />
        <MePanel />
        <MeAsks />
      </div>
      <Toaster />
    </div>
  );
}
