import { memo, useState, useCallback, useRef, useEffect } from "react";
import NodeHandles from "@/components/ui/NodeHandles";
import { NIB_AT, PLATE_H } from "@/lib/quill";
import { entering } from "@/lib/entrance";
import { NodeResizer } from "@xyflow/react";
import { X, Globe, RotateCw, ExternalLink, ArrowLeft, ArrowRight, Loader2, AppWindow } from "lucide-react";
import { appRunning, reopenApp } from "@/lib/apps";
import { useCanvasStore } from "@/stores/canvas";
import type { PortalNodeData } from "@/stores/canvas";
import { openUrl, portalAttach, portalDetach, portalHistory, portalInput, portalNavigate } from "@/lib/tauri";
import { onPortalFrame, onPortalState } from "@/lib/portalBus";
import type { Node, NodeProps } from "@xyflow/react";

type PortalNode = Node<PortalNodeData, "portal">;

// Identity of this node kind: icon and top thread only (docs/design.md)
const MOVE_THROTTLE_MS = 40;

// A real browser tab (headless Chrome driven over CDP by the backend): the
// tile paints its screencast and forwards mouse/keyboard, so it scales and
// moves with the canvas like any node — and agents connected to it automate
// the very same tab with `narrater portal …`.
type Status = "connecting" | "live" | "error";

const CDP_BUTTON: Record<number, string> = { 0: "left", 1: "middle", 2: "right" };

function modifiersOf(e: { altKey: boolean; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }): number {
  return (e.altKey ? 1 : 0) | (e.ctrlKey ? 2 : 0) | (e.metaKey ? 4 : 0) | (e.shiftKey ? 8 : 0);
}

/** Editing commands for ctrl/cmd shortcuts — headless Chrome won't run them by itself. */
const SHORTCUT_COMMANDS: Record<string, string> = { a: "selectAll", c: "copy", x: "cut", z: "undo" };

function PortalTile({ id, data, selected }: NodeProps<PortalNode>) {
  const updateNodeData = useCanvasStore((s) => s.updateNodeData);
  const removeNode = useCanvasStore((s) => s.removeNode);

  const [urlInput, setUrlInput] = useState(data.url ?? "");
  const [status, setStatus] = useState<Status>("connecting");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  // Entering the scene now: the page rises and its name is written in (D42)
  const [enter] = useState(() => entering(id));
  const inputRef = useRef<HTMLInputElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const frameSize = useRef({ width: 1280, height: 800 });
  const lastMove = useRef(0);

  // Address bar follows navigations (clicks, agents) unless the user is typing
  useEffect(() => {
    if (document.activeElement !== inputRef.current) setUrlInput(data.url ?? "");
  }, [data.url]);

  // Stream the tab while the tile is mounted (culling/LOD unmounts it)
  useEffect(() => {
    if (!data.url) inputRef.current?.focus();
    const offFrame = onPortalFrame(id, (f) => {
      if (imgRef.current) imgRef.current.src = `data:image/jpeg;base64,${f.data}`;
      if (f.width && f.height) frameSize.current = { width: f.width, height: f.height };
      setStatus("live");
    });
    const offState = onPortalState(id, (s) => {
      if (s.loading !== undefined) setLoading(s.loading);
      if (s.error) { setStatus("error"); setError(s.error); }
    });
    // A page that shows a program (D46) whose program isn't running (the app
    // restarted): start it again first
    const url = data.app && !appRunning(data.url) ? reopenApp(id, data.app, data.appDir) : Promise.resolve(data.url);
    url
      .then((u) => portalAttach(id, u || undefined))
      .catch((e) => { setStatus("error"); setError(String(e)); });
    return () => {
      offFrame();
      offState();
      portalDetach(id).catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const navigate = useCallback(() => {
    const url = urlInput.trim();
    if (!url) return;
    setStatus((s) => (s === "error" ? "connecting" : s));
    portalNavigate(id, url).catch((e) => setError(String(e)));
    surfaceRef.current?.focus();
  }, [id, urlInput]);

  /** Tile coordinates → page CSS px (the frame is letterboxed with object-contain). */
  const toPage = useCallback((clientX: number, clientY: number) => {
    const rect = surfaceRef.current!.getBoundingClientRect();
    const { width, height } = frameSize.current;
    const scale = Math.min(rect.width / width, rect.height / height);
    const ox = (rect.width - width * scale) / 2;
    const oy = (rect.height - height * scale) / 2;
    return {
      x: Math.max(0, Math.min(width, (clientX - rect.left - ox) / scale)),
      y: Math.max(0, Math.min(height, (clientY - rect.top - oy) / scale)),
    };
  }, []);

  const sendMouse = useCallback(
    (type: string, e: React.MouseEvent, extra: Record<string, unknown> = {}) => {
      const { x, y } = toPage(e.clientX, e.clientY);
      portalInput(id, "Input.dispatchMouseEvent", {
        type, x, y, modifiers: modifiersOf(e), buttons: e.buttons,
        button: type === "mouseMoved" ? (e.buttons & 1 ? "left" : "none") : CDP_BUTTON[e.button] ?? "left",
        ...extra,
      }).catch(() => {});
    },
    [id, toPage]
  );

  const onKey = useCallback(
    (e: React.KeyboardEvent, down: boolean) => {
      const shortcut = e.ctrlKey || e.metaKey;
      // Paste goes through the paste event (the page can't read our clipboard)
      if (shortcut && e.key.toLowerCase() === "v") return;
      e.preventDefault();
      e.stopPropagation(); // canvas shortcuts (Delete, tools) must not fire
      const printable = e.key.length === 1 && !shortcut;
      const text = e.key === "Enter" ? "\r" : printable ? e.key : undefined;
      const params: Record<string, unknown> = {
        type: down ? (text ? "keyDown" : "rawKeyDown") : "keyUp",
        key: e.key,
        code: e.code,
        windowsVirtualKeyCode: e.keyCode,
        nativeVirtualKeyCode: e.keyCode,
        modifiers: modifiersOf(e),
      };
      if (down && text) Object.assign(params, { text, unmodifiedText: text });
      const command = shortcut && down ? SHORTCUT_COMMANDS[e.key.toLowerCase()] : undefined;
      if (command) params.commands = [e.shiftKey && command === "undo" ? "redo" : command];
      portalInput(id, "Input.dispatchKeyEvent", params).catch(() => {});
    },
    [id]
  );

  return (
    <div className={`group relative flex flex-col w-full h-full ${enter ? "narrater-enter" : ""}`}>
      <NodeResizer
        minWidth={320}
        minHeight={240}
        isVisible={selected}
        lineStyle={{ borderColor: "transparent" }}
        handleStyle={{ width: 8, height: 8, borderRadius: 2, border: "1.5px solid var(--accent)", background: "var(--surface)" }}
      />

      {/* The name plate (D42): the page's name written on the desk, the pen
          resting on the globe (lines leave from there) */}
      <div
        className="relative flex items-center gap-2 shrink-0 cursor-grab active:cursor-grabbing select-none pr-1"
        style={{ height: PLATE_H, paddingLeft: NIB_AT.x + 10 }}
        title={data.title}
      >
        <span className="absolute -translate-x-1/2 -translate-y-1/2 flex text-ink-2" style={{ left: NIB_AT.x, top: NIB_AT.y }}>
          {loading ? <Loader2 size={13} className="animate-spin" /> : data.app ? <AppWindow size={13} /> : <Globe size={13} />}
        </span>
        <span className={`font-serif text-[17px] font-semibold truncate leading-none ${selected ? "text-accent-text" : "text-ink"} ${enter ? "narrater-enter-name" : ""}`}>
          {data.label}
        </span>
        <span className="flex-1" />
        <button
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => { e.stopPropagation(); removeNode(id); }}
          className="text-ink-muted hover:text-danger-text transition-colors p-1 rounded nodrag shrink-0 opacity-0 group-hover:opacity-100"
          title={data.app ? "Close the program and take its page off the desk" : "Close portal"}
        >
          <X size={13} />
        </button>
      </div>

      {/* The page itself: address bar and the tab */}
      <div
        className="relative flex-1 min-h-0 flex flex-col rounded-xl overflow-hidden bg-surface border border-line transition-shadow duration-150"
        style={{ boxShadow: selected ? "var(--ring-accent), var(--shadow-tile)" : "var(--shadow-tile)" }}
      >
      {data.app ? (
        // A program, not a site: what runs instead of an address
        <div className="flex items-center gap-2 px-3 py-1.5 shrink-0 border-b border-line" title={data.appDir ? `in ${data.appDir}` : undefined}>
          <span className="font-serif italic text-[12.5px] text-ink-muted shrink-0">runs</span>
          <span className="font-mono text-[12px] text-ink-2 truncate">{data.app}</span>
        </div>
      ) : (
      <div className="flex items-center gap-1.5 px-2.5 py-1.5 shrink-0 border-b border-line">
        {[
          { icon: <ArrowLeft size={11} />, title: "Back", run: () => portalHistory(id, -1) },
          { icon: <ArrowRight size={11} />, title: "Forward", run: () => portalHistory(id, 1) },
          { icon: <RotateCw size={11} />, title: "Reload", run: () => portalHistory(id, 0) },
        ].map((b) => (
          <button
            key={b.title}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={() => b.run().catch(console.error)}
            className="text-ink-muted hover:text-ink transition-colors p-0.5 nodrag shrink-0"
            title={b.title}
          >
            {b.icon}
          </button>
        ))}
        <input
          ref={inputRef}
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && navigate()}
          onMouseDown={(e) => e.stopPropagation()}
          placeholder="example.com"
          spellCheck={false}
          className="flex-1 min-w-0 bg-term border border-line rounded px-2 py-0.5
            text-[11px] text-info placeholder-ink-faint outline-none focus:border-accent/60 nodrag"
        />
        <button
          onMouseDown={(e) => e.stopPropagation()}
          onClick={() => data.url && openUrl(data.url).catch(console.error)}
          className="text-ink-muted hover:text-ink transition-colors p-0.5 nodrag shrink-0"
          title="Open in external browser"
        >
          <ExternalLink size={11} />
        </button>
      </div>
      )}

      {/* Page: screencast of the tab, input forwarded to it */}
      <div
        ref={surfaceRef}
        tabIndex={0}
        className="portal-surface flex-1 min-h-0 relative nodrag nowheel nopan nokey outline-none bg-term"
        onMouseDown={(e) => {
          e.stopPropagation();
          surfaceRef.current?.focus();
          sendMouse("mousePressed", e, { clickCount: e.detail || 1 });
        }}
        onMouseUp={(e) => sendMouse("mouseReleased", e, { clickCount: e.detail || 1 })}
        onMouseMove={(e) => {
          const now = performance.now();
          if (now - lastMove.current < MOVE_THROTTLE_MS) return;
          lastMove.current = now;
          sendMouse("mouseMoved", e);
        }}
        onWheel={(e) => {
          const { x, y } = toPage(e.clientX, e.clientY);
          portalInput(id, "Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: e.deltaX, deltaY: e.deltaY }).catch(() => {});
        }}
        onKeyDown={(e) => onKey(e, true)}
        onKeyUp={(e) => onKey(e, false)}
        onPaste={(e) => {
          const text = e.clipboardData.getData("text");
          if (text) portalInput(id, "Input.insertText", { text }).catch(() => {});
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <img ref={imgRef} alt="" draggable={false} className="w-full h-full object-contain select-none pointer-events-none" />
        {status !== "live" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center">
            {status === "connecting" ? (
              <span className="flex items-center gap-2 text-[11px] text-ink-faint">
                <Loader2 size={12} className="animate-spin" /> {data.app ? `Starting ${data.label}…` : data.url ? "Starting the browser…" : "Type a URL above"}
              </span>
            ) : (
              <>
                <span className="text-[11px] text-danger-text">{error}</span>
                {data.url && (
                  <button
                    onClick={() => openUrl(data.url).catch(console.error)}
                    className="text-2xs text-ink-muted hover:text-ink underline"
                  >
                    Open in the external browser
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>

      </div>
      {/* Where the pen rests: lines start and end by the name (D42) */}
      <NodeHandles />
    </div>
  );
}

export default memo(PortalTile);
