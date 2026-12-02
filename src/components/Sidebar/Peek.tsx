import { useEffect, useRef, useState } from "react";
import { SquarePen } from "lucide-react";
import { useCanvasStore, type TerminalNodeData } from "@/stores/canvas";
import { useTerminalsStore } from "@/stores/terminals";
import { useActivityStore } from "@/stores/activity";
import { useAgentPanelStore } from "@/stores/agentPanel";
import { toast } from "@/stores/toasts";
import { composerSend, ptyScreenTail } from "@/lib/tauri";
import { NARRATED, WORDS } from "@/lib/narrative";
import StatusDot from "@/components/ui/StatusDot";

// The peek (backlog I8, like the agent view of Claude Code): resting the mouse
// on a character of the cast shows how it is, what it last said — or, while it
// works or waits, the bottom of its screen — and a line to narrate to it
// without leaving the desk. The line goes through the queue, like "Narrate
// to": it is typed in once the character is ready, never into a menu it is
// showing (a permission is answered on its own screen).

export interface PeekAt {
  id: string;
  /** Where the row is on screen: the card opens beside it. */
  top: number;
  left: number;
}

const WIDTH = 340;

export default function Peek({ at, onEnter, onLeave, onClose }: {
  at: PeekAt; onEnter: () => void; onLeave: () => void; onClose: () => void;
}) {
  const node = useCanvasStore((s) => s.nodes.find((n) => n.id === at.id));
  const status = useTerminalsStore((s) => s.sessions[at.id]?.status ?? "spawning");
  const last = useActivityStore((s) => {
    for (let i = s.events.length - 1; i >= 0; i--) {
      const e = s.events[i];
      if (e.terminal === at.id && (e.kind === "finished" || e.kind === "answer") && e.text) return e.text;
    }
    return null;
  });
  const [screen, setScreen] = useState("");
  const [line, setLine] = useState("");
  const [typing, setTyping] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(at.top);

  // While it works or waits, the bottom of its screen says what is going on
  const live = status === "running" || status === "attention" || !last;
  useEffect(() => {
    if (!live) return;
    let gone = false;
    const read = () => ptyScreenTail(at.id, 8).then((t) => !gone && setScreen(t)).catch(() => {});
    read();
    const timer = window.setInterval(read, 1000);
    return () => { gone = true; window.clearInterval(timer); };
  }, [at.id, live]);

  // Keep the card inside the window
  useEffect(() => {
    const h = card.current?.offsetHeight ?? 0;
    setTop(Math.max(8, Math.min(at.top - 8, window.innerHeight - h - 8)));
  }, [at.top, screen, last, status]);

  if (!node) return null;
  const d = node.data as TerminalNodeData;

  const send = async () => {
    const text = line.trim();
    if (!text) return;
    try {
      const r = await composerSend(at.id, text);
      setLine("");
      if (r.waiting || r.ahead > 0) toast.success(`${d.label} hears it once ready.`);
    } catch (e) {
      toast.error(String(e));
    }
  };

  return (
    <div
      ref={card}
      role="dialog"
      aria-label={`A look at ${d.label}`}
      onMouseEnter={onEnter}
      onMouseLeave={() => { if (!typing) onLeave(); }}
      onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}
      style={{ top, left: at.left, width: WIDTH }}
      className="fixed z-50 rounded-[14px] bg-surface border border-line shadow-float p-3.5"
    >
      <div className="flex items-center gap-2">
        <StatusDot status={status} />
        <span className="font-serif text-[16px] font-semibold text-ink truncate">{d.label}</span>
        <span
          className="font-serif italic text-[13px] truncate"
          style={{ color: status === "attention" ? "var(--warn-text)" : status === "running" ? "var(--accent-text)" : "var(--text-2)" }}
        >
          {NARRATED[status]}
        </span>
      </div>

      {live ? (
        screen && (
          <>
            <div className="mt-2.5 text-2xs uppercase tracking-[0.08em] text-ink-muted">{WORDS.onItsScreen}</div>
            <pre className="mt-1 max-h-40 overflow-hidden rounded-md bg-term px-2.5 py-2 font-mono text-[11.5px] leading-[1.45] text-ink-2 whitespace-pre-wrap break-words">
              {screen}
            </pre>
          </>
        )
      ) : (
        <>
          <div className="mt-2.5 text-2xs uppercase tracking-[0.08em] text-ink-muted">{WORDS.lastSaid}</div>
          <p className="mt-1 font-serif text-[14px] leading-snug text-ink-2 line-clamp-5 whitespace-pre-line">{last}</p>
        </>
      )}

      {status === "attention" && (
        <p className="mt-2 font-serif italic text-[13px] text-warn-text leading-snug">
          Its question is on its screen; answer it there. A line written here waits until {d.label} is ready.
        </p>
      )}

      <div className="mt-3 flex items-center gap-2">
        <input
          value={line}
          onChange={(e) => setLine(e.target.value)}
          onFocus={() => setTyping(true)}
          onBlur={() => setTyping(false)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }}
          placeholder={`${WORDS.narrateTo} ${d.label}…`}
          aria-label={`${WORDS.narrateTo} ${d.label}`}
          className="flex-1 min-w-0 h-8 px-2.5 rounded-md bg-surface-2 border border-line text-[13px] text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent"
        />
        <button
          onClick={() => void send()}
          disabled={!line.trim()}
          aria-label={`Send to ${d.label}`}
          className="h-8 w-8 flex items-center justify-center rounded-md bg-accent text-on-accent hover:bg-accent-dim disabled:opacity-50 transition-colors"
        >
          <SquarePen size={13} />
        </button>
      </div>
      <button
        onClick={() => { useAgentPanelStore.getState().open(at.id); onClose(); }}
        className="mt-2 text-[12px] text-accent-text hover:underline"
      >
        {WORDS.onItsPage}
      </button>
    </div>
  );
}
