import { create } from "zustand";
import { listen } from "@tauri-apps/api/event";
import { costList, type CostEntry } from "@/lib/tauri";

// What each turn cost, in tokens (D40): recorded by the backend from the
// agent's transcript (costs.jsonl). Here for the story, the character's page
// and the cast's total. Tokens, never dollars (prices change, subscriptions
// don't pay per token).

interface CostsStore {
  entries: CostEntry[];
}

export const useCostsStore = create<CostsStore>(() => ({ entries: [] }));

export const tokensOf = (e: CostEntry) => e.tokens.input + e.tokens.cache_write + e.tokens.cache_read + e.tokens.output;

/** 950 · 48k · 1.2M */
export function formatTokens(n: number): string {
  if (n < 1000) return String(n);
  if (n < 1_000_000) return `${n < 10_000 ? (n / 1000).toFixed(1).replace(/\.0$/, "") : Math.round(n / 1000)}k`;
  return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
}

/** The turn of `terminal` that ended around `ts` (the "finished" report and
    the cost are written at the same end of turn, a moment apart). */
export function costNear(entries: CostEntry[], terminal: string, ts: number, within = 20_000): CostEntry | undefined {
  let best: CostEntry | undefined;
  for (let i = entries.length - 1; i >= 0; i--) {
    const e = entries[i];
    if (e.terminal !== terminal) continue;
    const d = Math.abs(e.ts - ts);
    if (d <= within && (!best || d < Math.abs(best.ts - ts))) best = e;
    if (e.ts < ts - within) break;
  }
  return best;
}

/** Sum of tokens and turns of the given characters. */
export function totalOf(entries: CostEntry[], terminals: Set<string>): { tokens: number; turns: number } {
  let tokens = 0;
  let turns = 0;
  for (const e of entries) {
    if (!terminals.has(e.terminal)) continue;
    tokens += tokensOf(e);
    turns++;
  }
  return { tokens, turns };
}

/** "input 1.2k · cache written 20k · cache read 310k · output 2.4k" */
export function breakdown(e: CostEntry): string {
  const t = e.tokens;
  return [
    `input ${formatTokens(t.input)}`,
    `cache written ${formatTokens(t.cache_write)}`,
    `cache read ${formatTokens(t.cache_read)}`,
    `output ${formatTokens(t.output)}`,
    `${e.calls} model call${e.calls === 1 ? "" : "s"}`,
    e.model ?? "",
  ].filter(Boolean).join(" · ");
}

/** Loads the record and follows `cost_entry`; returns the unlistener. */
export async function initCosts(): Promise<() => void> {
  try {
    useCostsStore.setState({ entries: await costList() });
  } catch (e) {
    console.warn("[NarraTer] costs unavailable:", e);
  }
  return listen<CostEntry>("cost_entry", (ev) => {
    useCostsStore.setState((s) => ({ entries: [...s.entries, ev.payload] }));
  });
}
