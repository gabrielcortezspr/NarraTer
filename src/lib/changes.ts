import { workChanges, type WorkChanges } from "@/lib/tauri";
import { useTerminalsStore } from "@/stores/terminals";

// What changed in an agent's folder, for the tiles. The canvas only mounts the
// tiles in view, so zooming and panning mount them again and again, and each
// read costs four runs of git: a recent answer is shared instead. A turn
// starting or ending makes it old, since the agent may have changed files.

const MAX_AGE_MS = 30_000;
const recent = new Map<string, { at: number; answer: Promise<WorkChanges> }>();

useTerminalsStore.subscribe((now, before) => {
  if (now.sessions === before.sessions) return;
  for (const id of recent.keys()) {
    if (now.sessions[id]?.status !== before.sessions[id]?.status) recent.delete(id);
  }
});

export function recentChanges(id: string): Promise<WorkChanges> {
  const known = recent.get(id);
  if (known && Date.now() - known.at < MAX_AGE_MS) return known.answer;
  const answer = workChanges(id);
  recent.set(id, { at: Date.now(), answer });
  return answer;
}
