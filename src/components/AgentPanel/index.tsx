import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { MessageSquare, RotateCw, SquarePen, X } from "lucide-react";
import { useAgentPanelStore, type AgentPanelTab } from "@/stores/agentPanel";
import { useActivityStore, visibleEvents } from "@/stores/activity";
import { useCanvasStore, type TerminalNodeData } from "@/stores/canvas";
import { useTerminalsStore } from "@/stores/terminals";
import { useComposerStore } from "@/stores/composer";
import { useChatStore } from "@/stores/chat";
import { presetOf } from "@/lib/agents";
import { NARRATED, WORDS } from "@/lib/narrative";
import { workChanges, type ActivityEvent, type ChangedFile, type WorkChanges } from "@/lib/tauri";
import StatusDot, { STATUS_DOT } from "@/components/ui/StatusDot";
import { Row } from "@/components/ActivityPanel";
import DraftsTab from "./DraftsTab";
import { formatTokens, totalOf, useCostsStore } from "@/stores/costs";
import { useShallow } from "zustand/react/shallow";

// The character's page (backlog F6, docs/design.md "A página do personagem"):
// who it is and how it is, then three tabs —
//   The story     its part of "the story so far" (states, lines, reports);
//   What changed  uncommitted files in its working directory (git), the
//                 "Changes" of Conductor in the narrator's words;
//   Checks        the acceptance checks of asks it answered (`ask --check`, D24).
//   Earlier drafts  the folder as it was when each turn began, and going back (D41);
// Everything here is read from what the backend already records; the agent
// does nothing for it (D01).

const TABS: Array<{ id: AgentPanelTab; label: string }> = [
  { id: "story", label: WORDS.pageStory },
  { id: "changes", label: WORDS.pageChanges },
  { id: "drafts", label: WORDS.pageDrafts },
  { id: "checks", label: WORDS.pageChecks },
];

/** An answer that carries an acceptance check result (ask --check, D24). */
function isCheck(e: ActivityEvent, id: string): boolean {
  return e.kind === "answer" && e.terminal === id && (e.status === "failed" || /Acceptance check/i.test(e.text ?? ""));
}

export default function AgentPanel() {
  const id = useAgentPanelStore((s) => s.id);
  const tab = useAgentPanelStore((s) => s.tab);
  const { setTab, close } = useAgentPanelStore.getState();
  const node = useCanvasStore((s) => (id ? s.nodes.find((n) => n.id === id && n.type === "terminal") : undefined));
  const status = useTerminalsStore((s) => (id ? s.sessions[id]?.status : undefined) ?? "spawning");
  const events = useActivityStore((s) => s.events);
  const reduceMotion = useReducedMotion();

  // The character left the canvas: nothing to show
  useEffect(() => {
    if (id && !node) close();
  }, [id, node, close]);

  const story = useMemo(
    () => (id ? visibleEvents({ events, terminal: id, ask: null, kind: "all", showFlips: false }).shown : []),
    [events, id]
  );
  const checks = useMemo(() => (id ? events.filter((e) => isCheck(e, id)).reverse() : []), [events, id]);

  const data = node?.data as TerminalNodeData | undefined;
  const preset = presetOf(data?.agentType);

  return (
    <AnimatePresence>
      {id && data && (
        <motion.aside
          key="agent-panel"
          aria-label={`${data.label}'s page`}
          initial={reduceMotion ? false : { x: 24, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={reduceMotion ? { opacity: 0, transition: { duration: 0 } } : { x: 24, opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
          className="absolute top-0 right-0 h-full w-[400px] z-30 flex flex-col bg-surface border-l border-line shadow-float"
        >
          {/* Who: avatar, name in the narrator's voice, part and program */}
          <div className="px-5 pt-5 pb-3 flex items-start gap-3 shrink-0">
            <span
              className="relative shrink-0 flex items-center justify-center w-10 h-10 rounded-full"
              style={{ color: preset.color, background: `color-mix(in srgb, ${preset.color} 13%, transparent)` }}
              title={preset.label}
            >
              <preset.Icon size={18} />
              <span className="absolute -bottom-0.5 -right-0.5 rounded-full bg-surface p-[2px] flex">
                <StatusDot status={status} />
              </span>
            </span>
            <div className="flex-1 min-w-0">
              <div className="font-serif text-[22px] font-semibold text-ink leading-tight truncate">{data.label}</div>
              <div className="font-serif italic text-[14px] text-ink-muted truncate">
                {data.roleName ? `${data.roleName.toLowerCase()} · ` : ""}
                {preset.label}
                {data.model ? ` · ${data.model}` : ""}
              </div>
              <div
                className="mt-1 font-serif italic text-[14px]"
                style={{ color: status === "attention" ? "var(--warn-text)" : status === "running" ? "var(--accent-text)" : "var(--text-2)" }}
                title={STATUS_DOT[status].tech}
              >
                {data.label} {NARRATED[status]}.
              </div>
              <WhatItCost id={id} />
            </div>
            <button
              onClick={close}
              aria-label="Close the character's page"
              className="shrink-0 p-1.5 rounded-md text-ink-muted hover:text-ink hover:bg-hover transition-colors"
            >
              <X size={15} />
            </button>
          </div>

          {/* What you can do with it */}
          <div className="px-5 pb-3 flex items-center gap-2 shrink-0">
            <button
              onClick={() => useComposerStore.getState().open(id)}
              className="flex items-center gap-1.5 h-8 px-3 rounded-md bg-accent text-on-accent text-[13px] font-medium hover:bg-accent-dim transition-colors"
            >
              <SquarePen size={13} /> {WORDS.narrateTo} {data.label}
            </button>
            {data.agentType !== "shell" && (
              <button
                onClick={() => useChatStore.getState().open(id)}
                className="flex items-center gap-1.5 h-8 px-3 rounded-md border border-line text-ink-2 text-[13px] hover:bg-hover hover:text-ink transition-colors"
              >
                <MessageSquare size={13} /> Chat
              </button>
            )}
          </div>

          <div role="tablist" className="px-4 flex gap-1 border-b border-line shrink-0">
            {TABS.map((t) => {
              const count = t.id === "checks" ? checks.length : 0;
              return (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={tab === t.id}
                  onClick={() => setTab(t.id)}
                  className={`h-9 px-2.5 -mb-px text-[13px] border-b-2 transition-colors ${
                    tab === t.id ? "border-accent text-ink font-medium" : "border-transparent text-ink-muted hover:text-ink-2"
                  }`}
                >
                  {t.label}
                  {count > 0 && <span className="ml-1.5 text-2xs tabular-nums text-ink-muted">{count}</span>}
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto">
            {tab === "story" && <StoryTab events={story} name={data.label} />}
            {tab === "changes" && <ChangesTab id={id} status={status} />}
            {tab === "drafts" && <DraftsTab id={id} status={status} name={data.label} />}
            {tab === "checks" && <ChecksTab events={checks} name={data.label} />}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="px-6 py-10 text-center font-serif italic text-[15px] text-ink-muted">{children}</p>;
}

function StoryTab({ events, name }: { events: ActivityEvent[]; name: string }) {
  const { setAsk, setOpen } = useActivityStore.getState();
  if (events.length === 0) return <Empty>{name}'s story hasn't started yet.</Empty>;
  return (
    <div className="py-1">
      {events.map((e) => (
        <Row
          key={`${e.ts}-${e.kind}-${e.terminal}-${e.ask ?? ""}-${e.status ?? ""}`}
          e={e}
          // An ask's id opens the whole story on that one line
          onAsk={(ask) => { setAsk(ask); setOpen(true); }}
          onAgent={(other) => other && useAgentPanelStore.getState().open(other)}
        />
      ))}
    </div>
  );
}

export const FILE_STATUS: Record<ChangedFile["status"], { letter: string; title: string; color: string }> = {
  modified: { letter: "M", title: "modified", color: "var(--accent-text)" },
  added: { letter: "A", title: "added", color: "var(--ok-text)" },
  untracked: { letter: "U", title: "new, not in git yet", color: "var(--ok-text)" },
  deleted: { letter: "D", title: "deleted", color: "var(--danger-text)" },
  renamed: { letter: "R", title: "renamed", color: "var(--accent-text)" },
  conflict: { letter: "!", title: "conflict", color: "var(--warn-text)" },
};

export function ChangesTab({ id, status }: { id: string; status: string }) {
  const [changes, setChanges] = useState<WorkChanges | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    workChanges(id)
      .then((c) => { setChanges(c); setError(null); })
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false));
  }, [id]);

  // On open, and again each time the character stops working (it may have changed files)
  useEffect(load, [load]);
  const [wasRunning, setWasRunning] = useState(status === "running");
  useEffect(() => {
    if (wasRunning && status !== "running") load();
    setWasRunning(status === "running");
  }, [status, wasRunning, load]);

  const totals = (changes?.files ?? []).reduce(
    (t, f) => ({ added: t.added + (f.added ?? 0), removed: t.removed + (f.removed ?? 0) }),
    { added: 0, removed: 0 }
  );

  return (
    <div className="flex flex-col">
      <div className="px-5 py-2.5 flex items-center gap-2 border-b border-line text-[12px] text-ink-muted">
        <span className="font-mono truncate flex-1" title={changes?.dir}>
          {changes?.dir ?? "…"}
          {changes?.branch ? ` · ${changes.branch}` : ""}
        </span>
        <button
          onClick={load}
          title="Read the changes again"
          aria-label="Read the changes again"
          className="p-1 rounded-md hover:bg-hover hover:text-ink transition-colors"
        >
          <RotateCw size={12} className={loading ? "animate-spin" : ""} />
        </button>
      </div>
      {error ? (
        <Empty>Can't read its files: {error}</Empty>
      ) : !changes ? null : !changes.repo ? (
        <Empty>This scene has no repository, so there is nothing to compare. Its story tells what it did.</Empty>
      ) : changes.files.length === 0 ? (
        <Empty>Nothing changed since the last commit.</Empty>
      ) : (
        <>
          <div className="px-5 pt-3 pb-1 text-[12px] text-ink-2 tabular-nums">
            {changes.files.length} file{changes.files.length > 1 ? "s" : ""}
            <span className="ml-2 text-ok-text">+{totals.added}</span>
            {totals.removed > 0 && <span className="ml-1.5 text-danger-text">−{totals.removed}</span>}
          </div>
          <FileList files={changes.files} />
        </>
      )}
    </div>
  );
}

/** Changed files, one per row: letter, folder in muted ink, name, line counts. */
export function FileList({ files }: { files: ChangedFile[] }) {
  return (
          <ul className="py-1">
            {files.map((f) => {
              const st = FILE_STATUS[f.status];
              const slash = f.path.lastIndexOf("/");
              return (
                <li key={f.path} className="flex items-center gap-2.5 px-5 py-1.5 hover:bg-hover" title={`${f.path} — ${st.title}`}>
                  <span className="w-4 shrink-0 font-mono text-[12px] font-medium text-center" style={{ color: st.color }}>
                    {st.letter}
                  </span>
                  <span className="flex-1 min-w-0 truncate font-mono text-[12.5px]">
                    <span className="text-ink-muted">{slash >= 0 ? f.path.slice(0, slash + 1) : ""}</span>
                    <span className="text-ink">{slash >= 0 ? f.path.slice(slash + 1) : f.path}</span>
                  </span>
                  {f.added != null && <span className="shrink-0 font-mono text-[12px] tabular-nums text-ok-text">+{f.added}</span>}
                  {f.removed != null && f.removed > 0 && <span className="shrink-0 font-mono text-[12px] tabular-nums text-danger-text">−{f.removed}</span>}
                </li>
              );
            })}
          </ul>
  );
}

function ChecksTab({ events, name }: { events: ActivityEvent[]; name: string }) {
  if (events.length === 0)
    return <Empty>No checks yet. When someone asks {name} with <span className="not-italic font-mono text-[13px]">--check</span>, the result shows here.</Empty>;
  return (
    <ul className="py-2">
      {events.map((e) => {
        const passed = e.status !== "failed";
        return (
          <li key={`${e.ts}-${e.ask ?? ""}`} className="px-5 py-2.5 border-b border-line last:border-b-0">
            <div className="flex items-baseline gap-2">
              <span className="w-2 h-2 rounded-full shrink-0 self-center" style={{ background: passed ? "var(--ok)" : "var(--danger)" }} />
              <span className="font-serif text-[15px]" style={{ color: passed ? "var(--ok-text)" : "var(--danger-text)" }}>
                {passed ? "Passed" : "Failed"}
              </span>
              <span className="text-[12px] text-ink-muted">
                asked by <b className="font-serif text-ink">{e.peer_label ?? "?"}</b>
              </span>
              <span className="ml-auto font-mono text-2xs text-ink-muted">{e.ask ? `#${e.ask.replace(/^ask-/, "")}` : ""}</span>
            </div>
            {e.text && (
              <pre className="mt-1.5 ml-4 max-h-40 overflow-auto font-mono text-[12px] text-ink-2 whitespace-pre-wrap break-words">
                {e.text.slice(0, 1200)}
              </pre>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** "14 turns · 1.2M tokens": what this character has cost so far (D40). */
function WhatItCost({ id }: { id: string }) {
  const total = useCostsStore(useShallow((s) => totalOf(s.entries, new Set([id]))));
  if (total.turns === 0) return null;
  return (
    <div
      className="mt-0.5 text-[12px] text-ink-muted tabular-nums"
      title="What it cost, in tokens, read from its own transcript after each turn (input, cache and output)"
    >
      {WORDS.whatItCost}: {formatTokens(total.tokens)} tokens in {total.turns} turn{total.turns === 1 ? "" : "s"}
    </div>
  );
}
