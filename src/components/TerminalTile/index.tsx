import { memo, useEffect, useRef, useCallback, useState } from "react";
import NodeHandles from "@/components/ui/NodeHandles";
import { NIB_AT, PLATE_H } from "@/lib/quill";
import { entering } from "@/lib/entrance";
import { NodeResizer, useStore } from "@xyflow/react";
import { X, FolderOpen, Clock, Plug, RotateCcw, Crown, MessageSquare, SquarePen } from "lucide-react";
import { useComposerStore } from "@/stores/composer";
import { useChatStore } from "@/stores/chat";
import { useAgentPanelStore } from "@/stores/agentPanel";
import { attachTerminal, detachTerminal, ensureTerminal, fitTerminal, respawnTerminal, spawnOptsFor } from "@/lib/terminalManager";
import { presetOf } from "@/lib/agents";
import { useCanvasStore } from "@/stores/canvas";
import { useTerminalsStore } from "@/stores/terminals";
import { useRoutinesStore } from "@/stores/routines";
import type { SessionStatus } from "@/stores/terminals";
import StatusDot, { STATUS_DOT } from "@/components/ui/StatusDot";
import { openInEditor, ptyQueueCancel } from "@/lib/tauri";
import type { QueueItem } from "@/lib/tauri";
import IconButton from "@/components/ui/IconButton";
import { ContextRing } from "@/components/UsageMeter";
import { useUsageStore, formatReset } from "@/stores/usage";
import { toast } from "@/stores/toasts";
import { EDITORS } from "@/lib/editors";
import type { TerminalNodeData } from "@/stores/canvas";
import type { Node, NodeProps } from "@xyflow/react";
import { DogEar, PostIts, Verso, useChangedCount } from "./Pile";
import "@xterm/xterm/css/xterm.css";

type TerminalNode = Node<TerminalNodeData, "terminal">;

const TERMINAL_BG = "var(--term)";

// Below this zoom the terminal content is unreadable — swap for a card (LOD)
const LOD_ZOOM = 0.35;

// Stable reference for the queue selector (avoids identity re-renders)
const NO_QUEUE: QueueItem[] = [];

function TerminalTile({ id, data, selected }: NodeProps<TerminalNode>) {
  const termDivRef = useRef<HTMLDivElement>(null);
  const cwdRef = useRef<string>(data.cwd || "~");
  cwdRef.current = data.cwd || "~";
  // Only re-renders when crossing the threshold, not on every zoom tick
  const lod = useStore((s) => s.transform[2] < LOD_ZOOM);
  const removeNode = useCanvasStore((s) => s.removeNode);
  const updateNodeData = useCanvasStore((s) => s.updateNodeData);
  const chatUnread = useChatStore((s) => s.unread[id] ?? 0);
  const chatOpen = useChatStore((s) => s.openTerminal === id);
  const pipeCount = useCanvasStore((s) =>
    s.edges.filter((e) => (e.source === id || e.target === id) && e.type === "agent-pipe").length
  );
  const agentType = data.agentType ?? "shell";
  const preset = presetOf(agentType);
  const accentColor = preset.color;
  const sessionStatus = useTerminalsStore((s) => s.sessions[id]?.status ?? "spawning");
  const exitCode = useTerminalsStore((s) => s.sessions[id]?.exitCode);
  const statusDot = STATUS_DOT[sessionStatus];
  const queueItems = useTerminalsStore((s) => s.queues[id] ?? NO_QUEUE);
  const queuePending = queueItems.length;
  const routines = useRoutinesStore((s) => s.routines);
  const myRoutines = routines.filter((r) => r.target_id === id && r.status === "enabled");
  const sessionUsage = useUsageStore((s) => s.sessions[id]);
  const claudePlan = useUsageStore((s) => (agentType === "claude" ? s.providers.claude : undefined));
  const [showEditorMenu, setShowEditorMenu] = useState(false);
  // Entering the scene now (not already on the desk): the page rises and the
  // name is written in (D42)
  const [enter] = useState(() => entering(id));
  const [showQueueMenu, setShowQueueMenu] = useState(false);
  // The page turned over (D43): what changed and the earlier drafts on its back
  const [turned, setTurned] = useState(false);
  const [turning, setTurning] = useState(false);
  const changed = useChangedCount(id, sessionStatus);
  const turnPage = useCallback(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { setTurned((t) => !t); return; }
    setTurning(true);
    window.setTimeout(() => setTurned((t) => !t), 210);
    window.setTimeout(() => setTurning(false), 440);
  }, []);

  // Attaches the managed terminal (xterm/PTY live outside React — unmounting
  // the tile via culling/LOD doesn't kill the process or lose the scrollback)
  useEffect(() => {
    const parent = termDivRef.current;
    if (!parent) return;

    // Normally already started by the canvas store; this covers a tile
    // that mounts first (same opts, idempotent).
    ensureTerminal(id, spawnOptsFor(data));
    attachTerminal(id, parent);

    const observer = new ResizeObserver(() => fitTerminal(id));
    if (parent.parentElement) observer.observe(parent.parentElement);

    return () => {
      observer.disconnect();
      detachTerminal(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, data.sessionGen]); // opts are read per session — a swap bumps sessionGen

  const handleClose = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      removeNode(id);
    },
    [id, removeNode]
  );

  const handleOpenEditor = useCallback(
    async (editorCmd: string) => {
      setShowEditorMenu(false);
      try {
        await openInEditor(editorCmd, cwdRef.current);
      } catch (err) {
        console.warn("Failed to open editor:", err);
        toast.error(`Could not open the editor (${editorCmd})`);
      }
    },
    []
  );

  return (
    <div className={`group relative flex flex-col w-full h-full ${enter ? "narrater-enter" : ""}`}>
      <NodeResizer
        minWidth={360}
        minHeight={240}
        isVisible={selected}
        lineStyle={{ borderColor: "transparent" }}
        handleStyle={{ width: 8, height: 8, borderRadius: 2, border: "1.5px solid var(--accent)", background: "var(--surface)" }}
      />

      {/* The name plate (D42): the character's name written on the desk, above
          its page, not a window's title bar. The state dot is where the pen
          rests: lines to other characters leave from it (NodeHandles, quill.ts).
          Name in the narrator's voice, role and program in italics, the state
          narrated; actions only on hover (docs/design.md, "Personagens") */}
      <div
        className="relative flex items-center gap-2 shrink-0 cursor-grab active:cursor-grabbing select-none pr-1"
        style={{ height: PLATE_H, paddingLeft: NIB_AT.x + 9 }}
      >
        <span className="absolute -translate-x-1/2 -translate-y-1/2 flex" style={{ left: NIB_AT.x, top: NIB_AT.y }}>
          <StatusDot status={sessionStatus} />
        </span>

        {/* The avatar opens the character's page (F6); double-click on the name too */}
        <button
          title={`${data.label}'s page — ${preset.label}`}
          aria-label={`Open ${data.label}'s page`}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => { e.stopPropagation(); useAgentPanelStore.getState().open(id); }}
          className="nodrag shrink-0 flex items-center justify-center w-[22px] h-[22px] rounded-full hover:ring-2 hover:ring-accent/30 transition-shadow"
          style={{ color: accentColor, background: `color-mix(in srgb, ${accentColor} 13%, transparent)` }}
        >
          <preset.Icon size={12} />
        </button>

        <span className={`flex items-baseline gap-2 min-w-0 leading-none ${enter ? "narrater-enter-name" : ""}`}>
          <span
            className={`font-serif text-[17px] font-semibold truncate ${selected ? "text-accent-text" : "text-ink"}`}
            title={`${data.label} · ${preset.label}${data.model ? ` · ${data.model}` : ""} — double-click for the character's page`}
            onDoubleClick={(e) => { e.stopPropagation(); useAgentPanelStore.getState().open(id); }}
          >
            {data.label}
          </span>
          <span className="font-serif italic text-[13px] text-ink-muted truncate">
            {data.roleName && (
              <span
                className="inline-block w-1.5 h-1.5 rounded-full mr-1 align-middle"
                style={{ background: data.roleColor ?? "var(--text-3)" }}
              />
            )}
            {data.roleName ? `${data.roleName.toLowerCase()} · ` : ""}
            {preset.label}
            {data.model ? ` · ${data.model}` : ""}
          </span>
        </span>

        <span className="flex-1" />

        {/* The state, narrated (the dot at the pen's rest is the signal) */}
        {(sessionStatus === "running" || sessionStatus === "attention") && (
          <span
            className={`shrink-0 font-serif italic text-[13px] group-hover:hidden ${
              sessionStatus === "attention" ? "text-warn-text" : "text-accent-text"
            }`}
          >
            {statusDot.label}
          </span>
        )}

        {/* Maestro mode: this agent may recruit/dismiss teammates and manage roles */}
        {agentType !== "shell" && (
          <button
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); updateNodeData(id, { maestro: !data.maestro }); }}
            title={data.maestro
              ? "Maestro — can recruit and dismiss teammates and manage roles (click to turn off)"
              : "Turn on Maestro mode (lets this agent recruit teammates)"}
            className={`nodrag shrink-0 flex items-center gap-1 h-[18px] px-1.5 rounded-full text-2xs font-medium transition-all duration-150 ${
              data.maestro
                ? "text-queue-text bg-queue/10 border border-queue/25"
                : "text-ink-muted hover:text-ink border border-transparent opacity-0 group-hover:opacity-100"
            }`}
          >
            <Crown size={10} />
            {data.maestro && "Maestro"}
          </button>
        )}

        {/* Queued messages — click shows the queue and allows cancelling */}
        {queuePending > 0 && (
          <div className="relative nodrag shrink-0">
            <button
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => { e.stopPropagation(); setShowQueueMenu((v) => !v); }}
              title={`${queuePending} message${queuePending > 1 ? "s" : ""} awaiting delivery — click to view`}
              className="flex items-center gap-1 h-[18px] px-1.5 rounded-full text-2xs font-medium tabular-nums text-queue-text bg-queue/10 border border-queue/25"
            >
              <Clock size={10} />
              {queuePending}
            </button>
            {showQueueMenu && (
              <div
                className="absolute top-7 right-0 bg-raised border border-line rounded-lg shadow-float py-1 z-50 w-[280px]"
                onMouseDown={(e) => e.stopPropagation()}
              >
                <div className="px-3 pt-1 pb-1.5 text-2xs uppercase tracking-[0.06em] text-ink-muted select-none">
                  Lines waiting to be delivered
                </div>
                {queueItems.map((item, i) => (
                  <div
                    key={`${i}-${item.msg.slice(0, 12)}`}
                    className="flex items-start gap-2 px-3 py-1.5 text-[12px] hover:bg-hover"
                  >
                    <div className="flex-1 min-w-0">
                      <span className="text-ink font-medium">{item.from_label}</span>
                      <div className="truncate text-ink-2" title={item.msg}>{item.msg}</div>
                    </div>
                    <button
                      onClick={() => ptyQueueCancel(id, i).catch(console.error)}
                      title="Cancel message"
                      className="text-ink-muted hover:text-danger-text transition-colors shrink-0 mt-0.5"
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Routines firing into this terminal (Routines panel in the sidebar) */}
        {myRoutines.length > 0 && (
          <span
            title={myRoutines.map((r) => `${r.name} — ${r.schedule}${r.next_fire ? ` · next ${r.next_fire}` : ""}`).join("\n")}
            className="flex items-center gap-0.5 text-2xs tabular-nums text-ink-muted shrink-0"
          >
            <Clock size={11} />
            {myRoutines.length}
          </span>
        )}

        {/* Context window of this session (Claude status line → usage.rs) */}
        {sessionUsage?.context_percent != null && (
          <ContextRing
            pct={sessionUsage.context_percent}
            title={[
              `Context ${Math.round(sessionUsage.context_percent)}% used`,
              sessionUsage.model,
              sessionUsage.cost_usd != null ? `$${sessionUsage.cost_usd.toFixed(2)} this session (estimate)` : null,
              claudePlan?.five_hour
                ? `Plan · 5h ${Math.round(claudePlan.five_hour.used_percent)}%${claudePlan.five_hour.resets_at ? ` (resets ${formatReset(claudePlan.five_hour.resets_at)})` : ""}`
                : null,
              claudePlan?.seven_day ? `Plan · 7d ${Math.round(claudePlan.seven_day.used_percent)}%` : null,
            ].filter(Boolean).join("\n")}
          />
        )}

        {/* NarraTer Chat (agents answer with `narrater say`) — unread stays visible */}
        {agentType !== "shell" && (
          <button
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              const chat = useChatStore.getState();
              if (chatOpen) chat.close();
              else chat.open(id);
            }}
            title={chatUnread ? `${chatUnread} new chat repl${chatUnread === 1 ? "y" : "ies"}` : "Chat with this agent"}
            className={`relative nodrag shrink-0 p-1 rounded-md transition-all duration-150 hover:bg-hover ${
              chatOpen ? "text-accent-text" : chatUnread ? "text-ink" : "text-ink-muted hover:text-ink opacity-0 group-hover:opacity-100"
            }`}
          >
            <MessageSquare size={13} />
            {chatUnread > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-accent text-2xs leading-[15px] font-medium text-on-accent text-center tabular-nums">
                {chatUnread}
              </span>
            )}
          </button>
        )}

        {/* Actions — quiet until the tile is hovered */}
        <div className="relative nodrag flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity duration-150">
          {pipeCount > 0 && (
            <span
              title={`Connected to ${pipeCount} agent${pipeCount > 1 ? "s" : ""}`}
              className="flex items-center gap-0.5 px-1 text-2xs tabular-nums text-ink-muted"
            >
              <Plug size={11} />
              {pipeCount}
            </span>
          )}
          <IconButton
            title="Write a prompt (Ctrl+Shift+P) — @ mentions, pasted screenshots, a draft per terminal"
            onClick={() => useComposerStore.getState().open(id)}
          >
            <SquarePen size={13} />
          </IconButton>
          <IconButton title="Open in editor" onClick={() => setShowEditorMenu((v) => !v)}>
            <FolderOpen size={13} />
          </IconButton>
          {showEditorMenu && (
            <div
              className="absolute top-7 right-0 bg-raised border border-line rounded-lg shadow-float py-1 z-50 min-w-[130px]"
              onMouseDown={(e) => e.stopPropagation()}
            >
              {EDITORS.map((ed) => (
                <button
                  key={ed.cmd}
                  onClick={() => handleOpenEditor(ed.cmd)}
                  className="flex items-center gap-2 w-full px-3 py-1.5 text-[13px] text-ink-2 hover:bg-hover hover:text-ink transition-colors whitespace-nowrap"
                >
                  {ed.label}
                </button>
              ))}
            </div>
          )}
          <IconButton title="Close terminal" intent="danger" onClick={handleClose}>
            <X size={13} />
          </IconButton>
        </div>
      </div>

      {/* The character's page: its terminal (and the overview card) */}
      <div
        className={`relative flex-1 min-h-0 flex flex-col rounded-xl overflow-hidden bg-term border border-line transition-shadow duration-150 ${turning ? "narrater-turn" : ""}`}
        style={{
          // Selected: the narrator's pen; waiting on you: the bookmark
          boxShadow: selected
            ? "var(--ring-accent), var(--shadow-tile)"
            : sessionStatus === "attention"
              ? "var(--ring-warn), var(--shadow-tile)"
              : "var(--shadow-tile)",
        }}
      >
      {/* At work: a turn of blue ink runs around the page's border (D37) */}
      {sessionStatus === "running" && <div className="narrater-tile-working" aria-hidden />}

      {/* Terminal body (hidden at low zoom — LOD) */}
      <div
        ref={termDivRef}
        className="flex-1 min-h-0 nodrag nowheel"
        style={{
          padding: "8px 4px 4px 10px",
          background: TERMINAL_BG,
          display: lod ? "none" : undefined,
        }}
        onMouseDown={(e) => e.stopPropagation()}
      />

      {/* LOD: readable card in the overview (the terminal stays alive, just without visible DOM) */}
      {lod && (
        <div
          className="flex-1 min-h-0 flex flex-col items-center justify-center gap-3 select-none"
          style={{ background: TERMINAL_BG }}
        >
          <span style={{ color: accentColor }}>
            <preset.Icon size={56} />
          </span>
          <span className="font-serif text-5xl font-semibold tracking-tight text-ink truncate max-w-[90%]">{data.label}</span>
          {data.roleName && (
            <span className="font-serif italic text-2xl text-ink-muted truncate max-w-[90%]">{data.roleName.toLowerCase()}</span>
          )}
          <span className="flex items-center gap-3 font-serif italic text-3xl" style={{ color: statusDot.color }}>
            <span className="w-4 h-4 rounded-full" style={{ background: statusDot.color }} />
            {statusDot.label}
            {queuePending > 0 && <span className="not-italic font-sans text-2xl text-queue-text">· {queuePending} queued</span>}
          </span>
        </div>
      )}

      {/* The back of the page, and the corner that turns it (D43) */}
      {turned && !lod && <Verso id={id} status={sessionStatus} name={data.label} />}
      {!lod && <DogEar turned={turned} changed={changed} onTurn={turnPage} />}

      {/* Process exited: elegant overlay with in-place restart */}
      {sessionStatus === "exited" && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-bg/70 backdrop-blur-sm nodrag">
          <span className="font-serif italic text-[15px] text-ink-2">{data.label} has left the scene</span>
          <span className="text-xs text-ink-muted">
            Process exited{typeof exitCode === "number" ? ` · code ${exitCode}` : ""}
          </span>
          <button
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); respawnTerminal(id); }}
            className="flex items-center gap-1.5 h-8 px-3.5 rounded-lg text-[13px] font-medium bg-surface-2 border border-line text-ink hover:bg-raised hover:border-line-strong transition-colors"
          >
            <RotateCcw size={12} /> Bring back
          </button>
        </div>
      )}
      </div>
      {/* Its notes, stuck behind the page as post-its (D43) */}
      <PostIts id={id} />
      {/* Where the pen rests: lines start and end at the name (D42) */}
      <NodeHandles />
    </div>
  );
}

// React Flow re-renders custom nodes on every change to any node; with memo,
// dragging one tile doesn't re-render the others.
export default memo(TerminalTile);
