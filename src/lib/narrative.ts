// As palavras da tela (CLAUDE.md, "A identidade"; docs/design.md; simplificadas na D47).
// Um lugar só para as palavras que contam a história: componentes importam daqui
// em vez de escrever "Workspace", "Activity" ou "Needs you" soltos. O termo
// técnico continua nos tooltips e na CLI.
import type { SessionStatus } from "@/stores/terminals";

export const WORDS = {
  scene: "Scene",
  scenes: "Scenes",
  cast: "Cast",
  storySoFar: "Activity",
  waiting: "Needs you",
  decides: "You decide.",
  narrateTo: "Send to",
  margin: "Notes",
  // The agent's page (F6)
  pageStory: "Activity",
  pageChanges: "Changes",
  pageChecks: "Checks",
  // What each turn cost, in tokens (D40)
  whatItCost: "Cost",
  // The camera follows whoever starts or ends a turn (I10)
  followStory: "Follow activity",
  // The peek from the cast (I8)
  onItsPage: "Open details",
  lastSaid: "Last message",
  onItsScreen: "On screen",
  // Earlier versions (D41): the folder as it was when each turn began
  pageDrafts: "Earlier versions",
  returnToDraft: "Restore this version",
  returnScene: "Restore the whole scene to here",
  draftsLimit: "Only files are restored. Anything sent outside (a post, an e-mail, a push) and what the agent remembers stay as they are.",
  // Starting a scene from a goal (D35)
  premise: "Goal",
  setScene: "Start",
  premiseAsk: "What should this scene get done?",
  premiseHint: "Say what you want done. The Lead picks the agents, opens what it needs and starts.",
  director: "Lead",
  redirect: "Change the goal",
  // Notes behind an agent, the shelf, the branches (D43, D47)
  shelf: "Shelf",
  shelfHint: "Drag onto the canvas, or click to add",
  acts: "Branches",
  history: "history",
  turnBack: "back",
  putBack: "Close",
  leaveOnDesk: "Move to canvas",
  stickTo: "Attach to",
  newPostIt: "note",
  readsHere: "can read this",
  nobodyReads: "No agent can read this yet. Connect one.",
  watching: "live",
  covered: "covered",
  // Lead mode: an agent that builds and runs a team (D47; was "Maestro")
  lead: "Lead",
  leadMode: "Lead mode",
  browser: "Browser",
  // Me (D48): the user's own information, kept for every agent
  me: "Me",
  meHint: "Your own information — facts, files, passwords — for your agents",
  meLocked: "locked",
  meUnlock: "Unlock",
  meAsks: "wants to use",
  meAllowOnce: "Allow once",
  meAllowScene: "Allow for this scene",
  meDeny: "Deny",
} as const;

/** Estados narrados como verbos; a cor do ponto continua sendo o sinal. */
export const NARRATED: Record<SessionStatus, string> = {
  spawning: "is starting",
  running: "is working",
  idle: "is ready",
  attention: "needs you",
  exited: "has exited",
};

/** An acceptance check (`ask --check`, D24) that failed: also waits on the narrator (F4). */
export const FAILED_CHECK = "failed the check";

/** A character finished a task you gave it and reports back (D30). */
export const FINISHED = "finished";

/** Cenas numeradas como capítulos: I, II, III… */
export function sceneNumeral(n: number): string {
  if (n <= 0) return "";
  const map: Array<[number, string]> = [[10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let out = "";
  for (const [v, s] of map) while (n >= v) { out += s; n -= v; }
  return out;
}
