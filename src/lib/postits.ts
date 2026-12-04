import type { AppEdge, AppNode, NoteNodeData } from "@/stores/canvas";

// The character's pile (D43, docs/design.md "A pilha do personagem"): a note
// wired to a character lives behind its page as a post-it, its title peeking
// out under the page, instead of floating on the desk at the end of a dotted
// line. The note is still a node of the scene (the CLI reads and writes it the
// same way, `narrater list` still shows it); the canvas only doesn't draw it
// on the desk. A note the narrator left on the desk (`loose`) keeps its line.

/** Which notes are stuck behind which character: note id → terminal id. A
    note wired to more than one character sticks to the first line drawn. */
export function stuckNotes(nodes: AppNode[], edges: AppEdge[]): Map<string, string> {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const out = new Map<string, string>();
  for (const e of edges) {
    if (e.type !== "agent-note") continue;
    const a = byId.get(e.source), b = byId.get(e.target);
    const note = a?.type === "note" ? a : b?.type === "note" ? b : undefined;
    const term = a?.type === "terminal" ? a : b?.type === "terminal" ? b : undefined;
    if (!note || !term || out.has(note.id)) continue;
    if ((note.data as NoteNodeData).loose) continue;
    out.set(note.id, term.id);
  }
  return out;
}

/** A key that changes only when the set of stuck notes changes (cheap selector). */
export function stuckKey(nodes: AppNode[], edges: AppEdge[]): string {
  return [...stuckNotes(nodes, edges)].map(([n, t]) => `${n}>${t}`).join("|");
}
