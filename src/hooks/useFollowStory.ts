import { useEffect, useRef } from "react";
import { useReactFlow, type Node } from "@xyflow/react";
import { useFollowStore } from "@/stores/follow";
import { useTerminalsStore, type SessionStatus } from "@/stores/terminals";

// The camera follows the story (backlog I10, like Zed's agent following).
// When a character of the scene on screen starts or ends a turn, the view
// glides to the characters at work (all of them at once, so it never
// ping-pongs), or to the one that just finished when nobody is working.
//
// It never takes the camera from the narrator: not while they drag, draw,
// scroll or type (it waits until the desk has been still for a moment), and
// moving the view by hand turns following off (see `stopFollowingOnHandMove`).

const STILL_MS = 2500;

let lastInput = 0;
function markInput() {
  lastInput = Date.now();
}

/** Whether the narrator is busy at the desk right now: a key, a click or a
    scroll in the last moments. (Not "a terminal has focus": focus stays in
    the last terminal typed in, and following would never move again.) */
function narratorBusy(): boolean {
  return Date.now() - lastInput < STILL_MS;
}

/** Who the camera should frame, given the characters' states now and before. */
export function framing(visible: string[], now: Record<string, SessionStatus | undefined>, before: Record<string, SessionStatus | undefined>): string[] {
  const changed = visible.filter((id) => (now[id] === "running") !== (before[id] === "running"));
  if (changed.length === 0) return [];
  const working = visible.filter((id) => now[id] === "running");
  if (working.length > 0) return working;
  // Nobody at work any more: the one(s) that just ended
  return changed;
}

export function useFollowStory(visibleNodes: Node[]) {
  const on = useFollowStore((s) => s.on);
  const { fitView } = useReactFlow();
  const before = useRef<Record<string, SessionStatus | undefined>>({});
  const pending = useRef<string[] | null>(null);
  const timer = useRef<number>();

  // What the narrator does at the desk
  useEffect(() => {
    const opts = { capture: true, passive: true } as const;
    for (const t of ["pointerdown", "keydown", "wheel"]) window.addEventListener(t, markInput, opts);
    return () => {
      for (const t of ["pointerdown", "keydown", "wheel"]) window.removeEventListener(t, markInput, opts);
    };
  }, []);

  const ids = visibleNodes.filter((n) => n.type === "terminal").map((n) => n.id).join("|");

  useEffect(() => {
    const visible = ids ? ids.split("|") : [];
    const snapshot = () => Object.fromEntries(visible.map((id) => [id, useTerminalsStore.getState().sessions[id]?.status]));
    before.current = snapshot();

    const go = () => {
      window.clearTimeout(timer.current);
      const target = pending.current;
      if (!target || !useFollowStore.getState().on) return;
      if (narratorBusy()) {
        timer.current = window.setTimeout(go, 600);
        return;
      }
      pending.current = null;
      fitView({ nodes: target.map((id) => ({ id })), padding: 0.25, maxZoom: 1, duration: 700 });
    };

    const unsub = useTerminalsStore.subscribe(() => {
      const now = snapshot();
      const target = framing(visible, now, before.current);
      before.current = now;
      if (target.length === 0 || !useFollowStore.getState().on) return;
      pending.current = target;
      go();
    });
    return () => {
      unsub();
      window.clearTimeout(timer.current);
    };
  }, [ids, on, fitView]);
}

/** React Flow's onMoveStart: a move with an event is the narrator's hand. */
export function stopFollowingOnHandMove(event: MouseEvent | TouchEvent | null) {
  if (event && useFollowStore.getState().on) useFollowStore.getState().set(false);
}
