import { useEffect, useRef } from "react";
import { useReactFlow, type Node } from "@xyflow/react";
import { useFollowStore } from "@/stores/follow";
import { useTerminalsStore, type SessionStatus } from "@/stores/terminals";
import { closeEnough, framingOf, glide, landNow } from "@/lib/camera";

// The camera follows the story (backlog I10, like Zed's agent following).
// When a character of the scene on screen starts or ends a turn, or enters the
// scene, the view flies (src/lib/camera.ts, D42) to the characters at work and
// the newcomers, all of them at once, or to the one that just finished when
// nobody is working.
//
// Calm, not twitchy (D42): it waits until the story has settled for a moment
// (SETTLE_MS: a state that flickers for a second doesn't move the camera), it
// rests between two flights (REST_MS), and it doesn't move when the view
// already shows the right characters.
//
// It never takes the camera from the narrator: not while they drag, draw,
// scroll or type (it waits until the desk has been still for a moment), and
// moving the view by hand turns following off (see `stopFollowingOnHandMove`).

const STILL_MS = 2500;
const SETTLE_MS = 1200;
const REST_MS = 2600;
/** A newcomer is framed with the others for this long after it enters. */
const NEW_MS = 5000;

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
  const rf = useReactFlow();
  const before = useRef<Record<string, SessionStatus | undefined>>({});
  const ended = useRef<string[]>([]);
  const newcomers = useRef(new Map<string, number>());
  const known = useRef<Set<string> | null>(null);
  const lastFlight = useRef(0);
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
    const status = () => useTerminalsStore.getState().sessions;
    const snapshot = () => Object.fromEntries(visible.map((id) => [id, status()[id]?.status]));
    before.current = snapshot();

    // Characters that just entered the scene (not the ones there when it opened)
    if (known.current) {
      for (const id of visible) if (!known.current.has(id)) newcomers.current.set(id, Date.now());
    }
    known.current = new Set(visible);

    const decide = () => {
      window.clearTimeout(timer.current);
      if (!useFollowStore.getState().on) return;
      const wait = Math.max(narratorBusy() ? 600 : 0, lastFlight.current + REST_MS - Date.now());
      if (wait > 0) {
        timer.current = window.setTimeout(decide, wait);
        return;
      }
      const now = Date.now();
      for (const [id, at] of newcomers.current) if (now - at > NEW_MS || !visible.includes(id)) newcomers.current.delete(id);
      const working = visible.filter((id) => status()[id]?.status === "running");
      let target = [...new Set([...working, ...newcomers.current.keys()])];
      if (target.length === 0) target = ended.current;
      ended.current = [];
      if (target.length === 0) return;
      const to = framingOf(rf, target);
      if (!to || closeEnough(rf.getViewport(), to)) return;
      lastFlight.current = Date.now();
      void glide(rf, to);
    };
    const soon = () => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(decide, SETTLE_MS);
    };

    if (newcomers.current.size > 0 && useFollowStore.getState().on) soon();

    const unsub = useTerminalsStore.subscribe(() => {
      const now = snapshot();
      const target = framing(visible, now, before.current);
      if (target.length > 0 && !visible.some((id) => now[id] === "running")) ended.current = target;
      before.current = now;
      if (target.length === 0 || !useFollowStore.getState().on) return;
      soon();
    });
    return () => {
      unsub();
      window.clearTimeout(timer.current);
    };
  }, [ids, on, rf]);
}

/** React Flow's onMoveStart: a move with an event is the narrator's hand. */
export function stopFollowingOnHandMove(event: MouseEvent | TouchEvent | null) {
  if (!event) return;
  landNow();
  if (useFollowStore.getState().on) useFollowStore.getState().set(false);
}
