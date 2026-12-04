// O vocabulário do Narrador na tela (CLAUDE.md, "A identidade"; docs/design.md).
// Um lugar só para as palavras que contam a história: componentes importam daqui
// em vez de escrever "Workspace", "Activity" ou "Needs you" soltos. O termo
// técnico continua nos tooltips e na CLI.
import type { SessionStatus } from "@/stores/terminals";

export const WORDS = {
  scene: "Scene",
  scenes: "Scenes",
  cast: "Cast of this scene",
  storySoFar: "The story so far",
  waiting: "Waiting on the narrator",
  decides: "The narrator decides.",
  narrateTo: "Narrate to",
  margin: "In the margin",
  // The character's page (F6)
  pageStory: "The story",
  pageChanges: "What changed",
  pageChecks: "Checks",
  // What each turn cost, in tokens (D40)
  whatItCost: "What it cost",
  // The camera follows whoever starts or ends a turn (I10)
  followStory: "Follow the story",
  // The peek from the cast (I8)
  onItsPage: "Open its page",
  lastSaid: "Last said",
  onItsScreen: "On its screen",
  // Earlier drafts (D41): the folder as it was when each turn began
  pageDrafts: "Earlier drafts",
  returnToDraft: "Return to this draft",
  returnScene: "Return the scene to this moment",
  draftsLimit: "Only files go back. What left the desk (a post, an e-mail, a push) and what the character remembers stay as they are.",
  // Setting the scene from a premise (D35)
  premise: "The premise",
  setScene: "Set the scene",
  premiseAsk: "What is this scene about?",
  premiseHint: "Say what you want done. The Director casts the scene, opens what it needs and begins.",
  director: "Director",
  redirect: "Give a new direction",
  // A pilha do personagem, a prateleira e os atos (D43)
  shelf: "On the shelf",
  shelfHint: "Drag onto the desk, or click to place in view",
  acts: "Acts",
  history: "history",
  turnBack: "turn back",
  putBack: "Put it back",
  leaveOnDesk: "Leave on the desk",
  stickTo: "Stick behind",
  newPostIt: "a note",
  readsHere: "reads here",
  nobodyReads: "Nobody reads here yet. Draw a line to a character.",
  watching: "is watching",
  covered: "is covered",
} as const;

/** Atos de uma cena, por extenso: "act one", "act two"… (o térreo é o primeiro). */
export function actName(n: number): string {
  const words = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
  return `act ${words[n - 1] ?? n}`;
}

/** Estados narrados como verbos; a cor do ponto continua sendo o sinal. */
export const NARRATED: Record<SessionStatus, string> = {
  spawning: "enters the scene",
  running: "is at work",
  idle: "is ready",
  attention: "waits for you",
  exited: "has left the scene",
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
