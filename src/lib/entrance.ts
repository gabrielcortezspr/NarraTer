// Who is entering the scene right now (D42): a character, a note or a line
// that appears while the narrator watches is written in (the card rises from
// the paper, the name and the line are written by the pen). What was already
// on the desk when a scene opens just is there: no animation on load, nor
// when a node scrolls back into view (the canvas unmounts what is off screen).

const seen = new Set<string>();
let quietUntil = Date.now() + 2500;

/** A scene is being opened: what mounts in the next moments was already there. */
export function sceneOpening(ms = 1500) {
  quietUntil = Date.now() + ms;
}

/** Called once when a node or an edge mounts: is it entering now? */
export function entering(id: string): boolean {
  if (seen.has(id)) return false;
  seen.add(id);
  if (Date.now() < quietUntil) return false;
  return !(typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
}

/** What is on the desk when a scene opens (including what is off screen and
    mounts later, when the view reaches it) was already there. */
export function alreadyThere(ids: Iterable<string>) {
  for (const id of ids) seen.add(id);
}
