import { useCanvasStore, sceneOfNode, sliceOf, type AppNode, type TerminalNodeData } from "@/stores/canvas";
import { useTerminalsStore } from "@/stores/terminals";
import { useWorkspacesStore } from "@/stores/workspaces";
import { composerSend, fsMakeDir } from "@/lib/tauri";
import { presetOf, type AgentType } from "@/lib/agents";
import { toast } from "@/stores/toasts";

// Setting the scene from a premise (D35). The narrator says what the scene is
// for; NarraTer places one character, the Director, whose role is the premise
// plus how to stage it on NarraTer (cast, portals, notes), and cues it to begin.
// The Director is an ordinary agent in a terminal: everything it does goes
// through the `narrater` CLI and the screen (D01), and a scene can still be
// built by hand. Who casts is an agent, not the app: the cast depends on the
// premise, and templates alone (D23) can't read "update my LinkedIn".

export const DIRECTOR = "Director";

/** Folder for a scene that has none: personal scenes (D26) live outside any repository. */
export function sceneFolder(scene: string): string {
  const slug = scene.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "scene";
  return `~/narrater-scenes/${slug}`;
}

/** The Director's role file (CLAUDE.md / AGENTS.md where it starts). */
export function directorRole(premise: string, scene: string, dir: string): string {
  return `# You are the Director of the scene "${scene}"

You run inside NarraTer, a canvas where each AI agent is a character in a terminal. The user is the
narrator. They wrote the premise below and expect the scene to be set up and **working** without
having to place characters, pick models or open browsers themselves. You are the one who stages it.

## The premise

${premise}

## How you stage it

1. **Decide the cast. Default: you alone.** Most premises need one character: you. Bring in more
   only for a reason you can say: two or more independent parts, a reviewer or tester with a clean
   context, or work that won't fit one context. Then use \`narrater team create\` (\`narrater team
   templates\` lists the shapes; \`--spec\` takes custom roles as JSON, e.g. a writer and a researcher).
2. **Set the props.**
   - **Any website or online account (LinkedIn, Gmail, Instagram, a bank, a dashboard…): open a
     portal.** \`narrater portal create URL "Name"\` puts a real Chrome tab on the canvas, connected to
     you, with a persistent profile; the narrator sees it and you drive it (\`narrater portal …\`, see
     the narrater-portal skill). **Never answer that you can't reach a site, that you have no browser,
     or that you need Claude in Chrome or another connector: you have the portal.**
   - If the site asks for a login, leave the portal on the login page and tell the narrator, in one
     line, to sign in there (\`narrater notify "…"\` too). Passwords are typed by the narrator, never by you.
     Once signed in, the profile remembers it for the next sessions.
   - Teammates reach a portal only through an edge: \`narrater connect "Teammate" "Portal name"\`.
3. **Write the plan in a note in the margin** named "Premise", connected to you: the premise in
   one line, the cast and why, the portals, and the first steps. Keep it current as things change.
4. **Begin.** Do the first real step in the same turn. Don't stop to ask which tool to use; ask the
   narrator only what only they can know (a goal, a preference, a login).
5. **Report** briefly when a step is done: what changed, what is next, what waits on the narrator.

## Ground rules

- Your folder for this scene is \`${dir}\`. Drafts and files you produce go there.
- Before something public or irreversible (publishing a post, sending a message, saving a profile
  section), show the final text in your answer and say what you are about to do; then do it, unless
  the premise says to wait for approval.
- When the narrator gives you a new direction, it replaces the old one: update the "Premise" note
  and the cast (\`narrater dismiss\` what is no longer needed).
`;
}

/** The first prompt the Director receives, once it is ready. */
export function directorCue(premise: string): string {
  return `Set the scene. The premise: ${premise.replace(/\s+/g, " ").trim()}\n` +
    "Follow your role (the Director): decide the cast, open what it needs (portals for any website), " +
    "write the \"Premise\" note and begin the first step now.";
}

export interface StageOptions {
  scene: string;
  premise: string;
  agentType: AgentType;
  model?: string;
  /** Folder to work in; created when missing. */
  dir: string;
  /** Run without permission prompts (the agent's own flag). */
  skipPermissions: boolean;
  position: { x: number; y: number };
}

/** Places the Director on the scene and lets the cue go once it is ready. */
export async function stageScene(o: StageOptions): Promise<string> {
  const premise = o.premise.trim();
  if (!premise) throw new Error("write the premise first");
  const dir = await fsMakeDir(o.dir);
  const ws = useWorkspacesStore.getState();
  if (!ws.dirOf(o.scene)) await ws.setDir(o.scene, dir).catch(console.error);
  const id = useCanvasStore.getState().addTerminalNode(
    {
      agentType: o.agentType,
      model: o.model || undefined,
      label: DIRECTOR,
      roleName: DIRECTOR,
      instructions: directorRole(premise, o.scene, dir),
      maestro: true,
      skipPermissions: o.skipPermissions && !!presetOf(o.agentType).skipPermissionsArgs,
      cwd: dir,
      premise,
      cue: directorCue(premise),
    },
    o.position,
    o.scene,
  );
  return id;
}

/** The scene's Director: the character that keeps the premise. */
export function directorOf(nodes: AppNode[]): AppNode | undefined {
  return nodes.find((n) => n.type === "terminal" && !!(n.data as TerminalNodeData).premise);
}

/** A new direction for the scene: the premise changes and the Director hears it. */
export async function redirectScene(directorId: string, premise: string): Promise<void> {
  const text = premise.trim();
  if (!text) return;
  useCanvasStore.getState().updateNodeData(directorId, { premise: text });
  await composerSend(directorId, `New direction from the narrator. The premise is now: ${text.replace(/\s+/g, " ")}\n` +
    "Update the \"Premise\" note and the cast to match, then carry on.");
}

// Cues wait for the agent to be ready: typed while it boots, they'd land in its
// splash screen. Delivery goes through the same queue as any prompt.
const sending = new Set<string>();

function deliverCues(): void {
  const sessions = useTerminalsStore.getState().sessions;
  const { scene, nodes, background } = useCanvasStore.getState();
  const all = [...nodes, ...Object.entries(background).filter(([s]) => s !== scene).flatMap(([, sl]) => sl.nodes)];
  for (const n of all) {
    const cue = n.type === "terminal" ? (n.data as TerminalNodeData).cue : undefined;
    if (!cue || sending.has(n.id) || sessions[n.id]?.status !== "idle") continue;
    sending.add(n.id);
    composerSend(n.id, cue)
      .then(() => {
        if (sliceOf(sceneOfNode(n.id))) useCanvasStore.getState().updateNodeData(n.id, { cue: undefined });
      })
      .catch((e) => toast.error(`Could not cue ${(n.data as TerminalNodeData).label}: ${e}`))
      .finally(() => sending.delete(n.id));
  }
}

let watching = false;
/** Starts delivering cues (once per app). */
export function watchCues(): void {
  if (watching) return;
  watching = true;
  useTerminalsStore.subscribe(deliverCues);
  useCanvasStore.subscribe(deliverCues);
}
