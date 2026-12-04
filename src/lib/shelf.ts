// The shelf (D43): what the narrator keeps at hand in the sidebar — folders,
// the camera, a web page, a loose note — and pulls onto the desk. The drag is
// done with pointer events (not HTML drag and drop, which the webview can
// claim for files dropped from outside): the sidebar starts it, the canvas
// receives where it ended and places the thing there.

export type ShelfItem =
  | { kind: "folder"; path: string }
  | { kind: "camera" }
  | { kind: "page" }
  | { kind: "note" }
  /** Me (D48): the user's information, one per scene */
  | { kind: "me" }
  /** A desktop program (D46): its command */
  | { kind: "app"; command: string };

export interface ShelfDrop {
  item: ShelfItem;
  /** Where it was let go, in screen pixels; absent = "place it in view". */
  at?: { x: number; y: number };
}

const EVENT = "narrater:shelf-drop";

export function dropOnDesk(drop: ShelfDrop) {
  window.dispatchEvent(new CustomEvent<ShelfDrop>(EVENT, { detail: drop }));
}

export function onShelfDrop(f: (drop: ShelfDrop) => void): () => void {
  const h = (e: Event) => f((e as CustomEvent<ShelfDrop>).detail);
  window.addEventListener(EVENT, h);
  return () => window.removeEventListener(EVENT, h);
}

/** Pulls `item` from the shelf with the pointer. A press that doesn't move
    is a click: the thing is placed in view. `ghost` is the element that
    follows the pointer (created by the caller, removed here). */
export function pullFromShelf(e: React.PointerEvent, item: ShelfItem, ghost: HTMLElement) {
  if (e.button !== 0) return;
  e.preventDefault();
  const start = { x: e.clientX, y: e.clientY };
  let moved = false;
  const place = (x: number, y: number) => {
    ghost.style.transform = `translate(${x + 12}px, ${y + 10}px) rotate(-2deg)`;
  };
  const move = (ev: PointerEvent) => {
    if (!moved && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 4) return;
    if (!moved) {
      moved = true;
      document.body.appendChild(ghost);
      document.body.classList.add("narrater-pulling");
    }
    place(ev.clientX, ev.clientY);
  };
  const up = (ev: PointerEvent) => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", up);
    ghost.remove();
    document.body.classList.remove("narrater-pulling");
    if (ev.type === "pointercancel") return;
    if (!moved) return dropOnDesk({ item });
    // Only a drop on the desk counts (not back on the sidebar or a panel)
    const under = document.elementFromPoint(ev.clientX, ev.clientY);
    if (under?.closest(".react-flow")) dropOnDesk({ item, at: { x: ev.clientX, y: ev.clientY } });
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", up);
}

// The programs on the shelf (D46): the last ones the narrator opened
const APPS = "narrater.shelf-apps";

export function readShelfApps(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(APPS) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function writeShelfApps(commands: string[]) {
  try {
    localStorage.setItem(APPS, JSON.stringify(commands.slice(0, 8)));
  } catch {
    /* only this session keeps it */
  }
}

// The folders on the shelf: the narrator's own list, kept in this window's
// storage (a convenience: without it the shelf still has the scene's folder)
const KEY = "narrater.shelf-folders";

export function readShelfFolders(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function writeShelfFolders(paths: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(paths.slice(0, 12)));
  } catch {
    /* only this session keeps it */
  }
}
