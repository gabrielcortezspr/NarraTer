import { useEffect, useRef } from "react";
import { useReactFlow, type Node } from "@xyflow/react";
import { useFollowStore } from "@/stores/follow";
import { useTerminalsStore, type SessionStatus } from "@/stores/terminals";
import { allInView, closeEnough, framingOf, glide, landNow } from "@/lib/camera";

// The camera follows the story (backlog I10, like Zed's agent following).
// When a character of the scene on screen starts or ends a turn, or enters the
// scene, the view flies (src/lib/camera.ts, D42) to the characters at work and
// the newcomers, all of them at once, or to the one that just finished when
// nobody is working.
//
// Calm, not twitchy (D42):
// - a character counts as at work only after STEADY_ON of work, and stops
//   counting only after STEADY_OFF without it (the screen reader can flicker
//   between working and ready for seconds: that must not move the camera);
// - it waits for the story to settle (SETTLE_MS) and rests between two
//   flights (REST_MS);
// - it doesn't move when everyone it would frame is already on screen.
//
// It never takes the camera from the narrator: not while they drag, draw,
// scroll or type (it waits until the desk has been still for a moment), and
// moving the view by hand turns following off (see `stopFollowingOnHandMove`).

const STILL_MS = 2500;
const SETTLE_MS = 1200;
const REST_MS = 4000;
const STEADY_ON = 1500;
const STEADY_OFF = 3000;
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
  // Since when each character is (not) at work, and who counts as at work
  const since = useRef(new Map<string, { running: boolean; at: number }>());
  const steady = useRef(new Set<string>());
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
    for (const id of visible) {
      if (!since.current.has(id)) since.current.set(id, { running: before.current[id] === "running", at: Date.now() });
    }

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
      const working = [...steady.current].filter((id) => visible.includes(id));
      let target = [...new Set([...working, ...newcomers.current.keys()])];
      if (target.length === 0) target = ended.current;
      ended.current = [];
      if (target.length === 0) return;
      const to = framingOf(rf, target);
      if (!to || closeEnough(rf.getViewport(), to) || allInView(rf, target)) return;
      lastFlight.current = Date.now();
      void glide(rf, to);
    };
    const soon = () => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(decide, SETTLE_MS);
    };

    if (newcomers.current.size > 0 && useFollowStore.getState().on) soon();

    // Who is steadily at work: re-checked when a state changes and once the
    // steadiness windows have passed
    const settle = () => {
      const t = Date.now();
      let changed = false;
      const ended_: string[] = [];
      for (const id of visible) {
        const s = since.current.get(id);
        if (!s) continue;
        const on = steady.current.has(id);
        if (!on && s.running && t - s.at >= STEADY_ON) { steady.current.add(id); changed = true; }
        if (on && !s.running && t - s.at >= STEADY_OFF) { steady.current.delete(id); ended_.push(id); changed = true; }
      }
      if (ended_.length && steady.current.size === 0) ended.current = ended_;
      if (changed && useFollowStore.getState().on) soon();
    };
    let check: number | undefined;
    const first = window.setTimeout(settle, STEADY_ON + 50);
    const unsub = useTerminalsStore.subscribe(() => {
      const now = snapshot();
      const t = Date.now();
      for (const id of visible) {
        const running = now[id] === "running";
        const s = since.current.get(id);
        if (!s || s.running !== running) since.current.set(id, { running, at: t });
      }
      if (framing(visible, now, before.current).length === 0) { before.current = now; return; }
      before.current = now;
      window.clearTimeout(check);
      check = window.setTimeout(settle, STEADY_OFF + 50);
      window.setTimeout(settle, STEADY_ON + 50);
    });
    return () => {
      unsub();
      window.clearTimeout(timer.current);
      window.clearTimeout(check);
      window.clearTimeout(first);
    };
  }, [ids, on, rf]);
}

/** The narrator took the camera (their hand, or the zoom and fit buttons):
    any flight stops and following turns off. */
export function narratorTookCamera() {
  landNow();
  if (useFollowStore.getState().on) useFollowStore.getState().set(false);
}

/** React Flow's onMove: a move with an event is the narrator's hand. (Not
    onMoveStart: a plain click on the desk starts a "move" that goes nowhere,
    and it turned following off.) */
export function stopFollowingOnHandMove(event: MouseEvent | TouchEvent | null) {
  if (event) narratorTookCamera();
}
