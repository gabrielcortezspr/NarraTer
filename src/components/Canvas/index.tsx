import QuillConnectionLine from "@/components/QuillConnectionLine";
import { alreadyThere } from "@/lib/entrance";
import { framingOf, glide } from "@/lib/camera";
import { lazy, Suspense, useCallback, useMemo, useState, useEffect, useRef } from "react";
import { useActivityStore } from "@/stores/activity";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  useReactFlow,
  type OnConnect,
  type NodeTypes,
  type EdgeTypes,
  type Connection,
  type XYPosition,
  type Viewport,
  ConnectionMode,
  ConnectionLineType,
} from "@xyflow/react";
import RopeEdge from "@/components/RopeEdge";
import { useShallow } from "zustand/react/shallow";
import { scheduleTerminalZoomSync } from "@/lib/terminalManager";
import "@xyflow/react/dist/style.css";
import TerminalTile from "@/components/TerminalTile";
import NoteTile from "@/components/NoteTile";
import TextTile from "@/components/TextTile";
import FileTreeTile from "@/components/FileTreeTile";
import AttachmentTile from "@/components/AttachmentTile";
import PortalTile from "@/components/PortalTile";
import CameraTile from "@/components/CameraTile";
import { stuckKey } from "@/lib/postits";
import { onShelfDrop } from "@/lib/shelf";
import MeTile from "@/components/MeTile";
import { openAppPage } from "@/lib/apps";
import { useWorkspacesStore } from "@/stores/workspaces";
import AgentNoteEdge from "@/components/AgentNoteEdge";
import AgentPipeEdge from "@/components/AgentPipeEdge";
import CommandPalette from "@/components/CommandPalette";
import WorkspaceNav from "@/components/WorkspaceNav";
import EdgeHistoryPanel from "@/components/EdgeHistoryPanel";
import ChatPanel from "@/components/ChatPanel";
import Composer from "@/components/Composer";
import { useChatStore } from "@/stores/chat";
import EmptyState from "@/components/EmptyState";

const AgentPicker = lazy(() => import("@/components/AgentPicker"));
import SketchLayer from "@/components/SketchLayer";
import Toolbar from "@/components/Toolbar";
import { GROUND, floorOf, useCanvasStore } from "@/stores/canvas";
import FloorBar from "@/components/FloorBar";
import { floorDir } from "@/lib/floors";
import { useFollowStory, stopFollowingOnHandMove, narratorTookCamera } from "@/hooks/useFollowStory";
import { useLedgerStore } from "@/stores/ledger";
import { useToolStore, PLACEMENT_TOOLS } from "@/stores/tool";
import { saveNow } from "@/hooks/useAutoSave";
import { useSketchStore } from "@/stores/sketch";
import { pickFile, routineUiCreate } from "@/lib/tauri";
import { toast } from "@/stores/toasts";
import { presetOf } from "@/lib/agents";
import { printToTerminal } from "@/lib/terminalManager";
import type { AgentPickerResult } from "@/components/AgentPicker";
import type { AppEdge, TerminalNodeData } from "@/stores/canvas";
import type { Tool } from "@/stores/tool";

const nodeTypes = {
  terminal: TerminalTile,
  note: NoteTile,
  text: TextTile,
  filetree: FileTreeTile,
  attachment: AttachmentTile,
  portal: PortalTile,
  camera: CameraTile,
  me: MeTile,
} satisfies NodeTypes;

// Every connection is a rope (D18); "default" covers terminal ↔ portal/files…
const edgeTypes = {
  "agent-note": AgentNoteEdge,
  "agent-pipe": AgentPipeEdge,
  default: RopeEdge,
} satisfies EdgeTypes;

// Modifier-free tool shortcuts, Figma style.
const TOOL_SHORTCUTS: Record<string, Tool> = {
  v: "select",
  t: "terminal",
  n: "note",
  x: "text",
  f: "files",
  a: "attachment",
  w: "portal",
  d: "draw",
};

export default function Canvas() {
  return (
    <ReactFlowProvider>
      <CanvasInner />
    </ReactFlowProvider>
  );
}

function CanvasInner() {
  const { nodes, edges, onNodesChange, onEdgesChange, addEdge: addStoreEdge, addTerminalNode, addNoteNode, addTextNode, addFileTreeNode, addAttachmentNode, addPortalNode } =
    useCanvasStore(
      useShallow((s) => ({
        nodes: s.nodes,
        edges: s.edges,
        onNodesChange: s.onNodesChange,
        onEdgesChange: s.onEdgesChange,
        addEdge: s.addEdge,
        addTerminalNode: s.addTerminalNode,
        addNoteNode: s.addNoteNode,
        addTextNode: s.addTextNode,
        addFileTreeNode: s.addFileTreeNode,
        addAttachmentNode: s.addAttachmentNode,
        addPortalNode: s.addPortalNode,
      }))
    );
  const hydrated = useCanvasStore((s) => s.hydrated);
  const currentFloor = useCanvasStore((s) => s.currentFloor);

  // One floor on screen at a time; every floor's terminals keep running.
  // Notes stuck behind a character are drawn by its page, not on the desk (D43)
  const stuck = useCanvasStore((s) => stuckKey(s.nodes, s.edges));
  const visibleNodes = useMemo(() => {
    const behind = new Set(stuck ? stuck.split("|").map((p) => p.split(">")[0]) : []);
    return nodes.filter((n) => floorOf(n) === currentFloor && !behind.has(n.id));
  }, [nodes, currentFloor, stuck]);
  useFollowStory(visibleNodes);
  const visibleEdges = useMemo(() => {
    if (currentFloor === GROUND && visibleNodes.length === nodes.length) return edges;
    const ids = new Set(visibleNodes.map((n) => n.id));
    return edges.filter((e) => ids.has(e.source) && ids.has(e.target));
  }, [edges, nodes.length, visibleNodes, currentFloor]);
  const { active: activeTool, setTool } = useToolStore();
  const undoSketch = useSketchStore((s) => s.undo);
  const rf = useReactFlow();
  const { screenToFlowPosition, fitView, getViewport, setViewport } = rf;

  // The sidebar ("waiting on the narrator", the cast) asks to bring a character
  // into view; the canvas owns the viewport, so it listens here.
  useEffect(() => {
    const onReveal = (e: Event) => {
      const id = (e as CustomEvent<{ id: string }>).detail?.id;
      if (!id) return;
      const { onNodesChange, nodes: all } = useCanvasStore.getState();
      if (!all.some((n) => n.id === id)) return;
      onNodesChange(all.map((n) => ({ id: n.id, type: "select" as const, selected: n.id === id })));
      // The camera flies there (D42), the same way it follows the story
      const to = framingOf(rf, [id], 0.18, 1.1);
      if (to) void glide(rf, to, { minMs: 600, maxMs: 1400 });
    };
    window.addEventListener("narrater:reveal-node", onReveal);
    return () => window.removeEventListener("narrater:reveal-node", onReveal);
  }, [rf]);

  // Something pulled from the shelf (the sidebar) onto the desk (D43)
  useEffect(
    () =>
      onShelfDrop(({ item, at }) => {
        const st = useCanvasStore.getState();
        const pos = at ? screenToFlowPosition(at) : viewportCenter();
        const p = at ? { x: pos.x - 24, y: pos.y - 18 } : pos;
        if (item.kind === "folder") st.addFileTreeNode(p, item.path);
        else if (item.kind === "camera") st.addCameraNode(p);
        else if (item.kind === "page") st.addPortalNode(p);
        else if (item.kind === "note") st.addNoteNode(p, { loose: true });
        else if (item.kind === "me") st.addMeNode(p);
        else if (item.kind === "app") {
          // A desktop program (D46): it starts in the scene's folder
          const ws = useWorkspacesStore.getState();
          const cwd = ws.layout.scenes[ws.current]?.dir ?? undefined;
          openAppPage({ command: item.command, cwd, at: p }).catch((e) => toast.error(`${item.command}: ${e}`));
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [screenToFlowPosition]
  );

  const drawMode = activeTool === "draw";
  const placementMode = PLACEMENT_TOOLS.has(activeTool);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  // Moves are undoable: snapshot the state when the drag starts
  const onNodeDragStart = useCallback(() => {
    useCanvasStore.getState().snapshot();
  }, []);

  // Frame the canvas the first time a workspace/floor shows up — a permanent
  // fitView prop would re-frame on every structural node change instead.
  // Coming back to one restores the camera where it was left (fast switching
  // between workspaces shouldn't make you look for your place again).
  const scene = useCanvasStore((s) => s.scene);
  const fitDoneFor = useRef<string | null>(null);
  const cameras = useRef(new Map<string, Viewport>());
  useEffect(() => {
    const key = `${scene}@${currentFloor}`;
    if (hydrated && fitDoneFor.current !== key) {
      if (fitDoneFor.current) cameras.current.set(fitDoneFor.current, getViewport());
      fitDoneFor.current = key;
      const saved = cameras.current.get(key);
      requestAnimationFrame(() => (saved ? setViewport(saved) : fitView({ padding: 0.2 })));
    }
  }, [hydrated, scene, currentFloor, fitView, getViewport, setViewport]);

  // What a scene has when it opens was already there: only what arrives after
  // enters the scene (written in by the pen, D42)
  useEffect(() => {
    if (!hydrated) return;
    const { nodes: ns, edges: es } = useCanvasStore.getState();
    alreadyThere([...ns.map((n) => n.id), ...es.map((e) => `edge:${e.id}`)]);
  }, [hydrated, scene, currentFloor]);

  // New nodes spawn at the center of the current viewport, slightly jittered
  // so consecutive spawns don't stack exactly.
  const viewportCenter = useCallback((): XYPosition => {
    const rect = wrapperRef.current?.getBoundingClientRect();
    const center = rect
      ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
      : { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const pos = screenToFlowPosition(center);
    return { x: pos.x + (Math.random() - 0.5) * 80, y: pos.y + (Math.random() - 0.5) * 80 };
  }, [screenToFlowPosition]);

  // Placement tools: next click on the pane creates the node there.
  const onPaneClick = useCallback(
    (e: React.MouseEvent) => {
      const tool = useToolStore.getState().active;
      if (!PLACEMENT_TOOLS.has(tool)) return;
      const position = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      switch (tool) {
        case "note":
          addNoteNode(position);
          break;
        case "text":
          addTextNode(position);
          break;
        case "files":
          addFileTreeNode(position);
          break;
        case "portal":
          addPortalNode(position);
          break;
      }
      // Shift keeps the tool active for serial creation
      if (!e.shiftKey) setTool("select");
    },
    [screenToFlowPosition, addNoteNode, addTextNode, addFileTreeNode, addPortalNode, setTool]
  );

  // Clicking an agent-pipe edge opens that conversation's history
  const onEdgeClick = useCallback((_: React.MouseEvent, edge: AppEdge) => {
    if (edge.type === "agent-pipe") {
      useChatStore.getState().close();
      useLedgerStore.getState().setOpenEdge({ source: edge.source, target: edge.target });
    }
  }, []);

  const onConnect: OnConnect = useCallback(
    (connection: Connection) => {
      // Same guards as `narrater connect`: no self-loops, and an existing
      // connection (either direction) is not duplicated.
      if (!connection.source || !connection.target || connection.source === connection.target) return;
      const { nodes: currentNodes, edges: currentEdges } = useCanvasStore.getState();
      if (currentEdges.some((e) =>
        (e.source === connection.source && e.target === connection.target) ||
        (e.source === connection.target && e.target === connection.source)
      )) return;

      const sourceNode = currentNodes.find((n) => n.id === connection.source);
      const targetNode = currentNodes.find((n) => n.id === connection.target);

      const isAgentNote =
        (sourceNode?.type === "terminal" && targetNode?.type === "note") ||
        (sourceNode?.type === "note" && targetNode?.type === "terminal");

      const isAgentPipe =
        sourceNode?.type === "terminal" && targetNode?.type === "terminal";

      let edgeType = "default";
      if (isAgentNote) edgeType = "agent-note";
      else if (isAgentPipe) edgeType = "agent-pipe";

      const newEdge: AppEdge = {
        id: `edge-${crypto.randomUUID().slice(0, 8)}`,
        source: connection.source,
        target: connection.target,
        sourceHandle: connection.sourceHandle ?? undefined,
        targetHandle: connection.targetHandle ?? undefined,
        type: edgeType,
        animated: edgeType === "default",
        style: edgeType === "default" ? { stroke: "rgb(var(--text-rgb) / 0.2)", strokeWidth: 1.5 } : undefined,
      };

      // Store is the source of truth: it mirrors the route to the backend
      addStoreEdge(newEdge);

      // Creating the connection only updates the backend table — agents are
      // not prompted (that would burn a turn on each side). They find their
      // teammates with `narrater list` when a prompt actually flows. Shells
      // get a hint on screen only (never stdin — the shell would execute it).
      if (isAgentPipe) {
        const label = (n: typeof sourceNode, fallback: string) =>
          (n?.data as TerminalNodeData | undefined)?.label ?? fallback;
        const isShell = (n: typeof sourceNode) =>
          ((n?.data as TerminalNodeData | undefined)?.agentType ?? "shell") === "shell";
        const ends: Array<[string, string]> = [
          [connection.source, label(targetNode, connection.target)],
          [connection.target, label(sourceNode, connection.source)],
        ];
        ends.forEach(([termId, peer], i) => {
          if (!isShell(i === 0 ? sourceNode : targetNode)) return;
          printToTerminal(
            termId,
            `\r\n\x1b[35m[NarraTer]\x1b[0m Connected to \x1b[1m"${peer}"\x1b[0m — ` +
              `\x1b[36mnarrater ask "${peer}" "..."\x1b[0m\r\n\r\n`
          );
        });
      }
    },
    [addStoreEdge]
  );

  const handleAgentPicked = useCallback(
    (result: AgentPickerResult) => {
      const { scheduleCommand, scheduleIntervalSecs, ...opts } = result;
      const id = addTerminalNode(opts, viewportCenter());
      // The dialog's scheduled prompt is a routine into the new terminal
      if (scheduleCommand && scheduleIntervalSecs) {
        const label = (useCanvasStore.getState().nodes.find((n) => n.id === id)?.data as TerminalNodeData).label;
        routineUiCreate("Scheduled prompt", scheduleCommand, Math.max(10, scheduleIntervalSecs), id, label)
          .catch((e) => toast.error(`Could not schedule the prompt: ${e}`));
      }
      setPickerOpen(false);
    },
    [addTerminalNode, viewportCenter]
  );

  const openTerminalPicker = useCallback(() => setPickerOpen(true), []);

  // Attachment: native file picker → node at the viewport center
  const handleAttachment = useCallback(() => {
    pickFile()
      .then((path) => {
        if (path) addAttachmentNode(viewportCenter(), path);
      })
      .catch(console.error);
  }, [addAttachmentNode, viewportCenter]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable ||
        target.closest?.(".xterm") ||
        target.closest?.(".portal-surface")
      )
        return;

      if (e.ctrlKey || e.metaKey) {
        const key = e.key.toLowerCase();
        if (key === "s") { e.preventDefault(); saveNow().catch(console.error); }
        else if (key === "k") { e.preventDefault(); setPaletteOpen((v) => !v); }
        // Ctrl+J: Activity panel (outside terminals — there it's a line feed)
        else if (key === "j") { e.preventDefault(); useActivityStore.getState().toggle(); }
        else if (key === "z" && useToolStore.getState().active === "draw") { e.preventDefault(); undoSketch(); }
        else if (key === "z" && e.shiftKey) { e.preventDefault(); useCanvasStore.getState().redo(); }
        else if (key === "z") { e.preventDefault(); useCanvasStore.getState().undo(); }
        else if (key === "y") { e.preventDefault(); useCanvasStore.getState().redo(); }
        return;
      }

      if (e.key === "Escape") {
        setTool("select");
        setPickerOpen(false);
        return;
      }

      const tool = TOOL_SHORTCUTS[e.key.toLowerCase()];
      if (!tool) return;
      e.preventDefault();
      if (tool === "terminal") setPickerOpen(true);
      else if (tool === "attachment") handleAttachment();
      else if (tool === "draw") setTool(useToolStore.getState().active === "draw" ? "select" : "draw");
      else setTool(tool);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [setTool, undoSketch, handleAttachment]);

  return (
    <div
      ref={wrapperRef}
      className={`w-full h-full relative ${placementMode ? "placement-mode" : ""}`}
    >
      <ReactFlow
        nodes={visibleNodes}
        edges={visibleEdges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onPaneClick={onPaneClick}
        onEdgeClick={onEdgeClick}
        onNodeDragStart={onNodeDragStart}
        onMove={(event, viewport) => {
          scheduleTerminalZoomSync(viewport.zoom);
          stopFollowingOnHandMove(event);
        }}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        minZoom={0.05}
        maxZoom={3}
        onlyRenderVisibleElements
        deleteKeyCode={drawMode ? null : "Delete"}
        panOnDrag={!drawMode}
        zoomOnScroll={!drawMode}
        nodesDraggable={!drawMode}
        nodesConnectable={!drawMode}
        connectionMode={ConnectionMode.Loose}
        connectionLineComponent={QuillConnectionLine}
        connectionRadius={28}
        className="bg-canvas-bg"
        proOptions={{ hideAttribution: true }}
      >
        {/* The narrator's desk: notebook dots on paper (--dot follows Day/Night) */}
        <Background variant={BackgroundVariant.Dots} gap={22} size={1.3} color="var(--dot)" />
        <Controls
          showInteractive={false}
          style={{ left: 16, bottom: 16 }}
          // The zoom and fit buttons are the narrator's hand too (D42)
          onFitView={narratorTookCamera}
          onZoomIn={narratorTookCamera}
          onZoomOut={narratorTookCamera}
        />
        {/* Minimap: nodes as quiet shapes; agents keep a hint of their identity */}
        <MiniMap
          nodeColor={(node) =>
            node.type === "terminal" || !node.type
              ? `color-mix(in srgb, ${presetOf((node.data as { agentType?: string })?.agentType).color} 28%, var(--line-strong))`
              : "var(--line-strong)"
          }
          nodeBorderRadius={6}
          nodeStrokeWidth={0}
          maskColor="var(--scrim)"
          pannable
          zoomable
          style={{ right: 16, bottom: 16, width: 180, height: 120 }}
        />

        {/* Sketch layer — inside ReactFlow context so useViewport() works */}
        <SketchLayer active={drawMode} />
      </ReactFlow>

      <Toolbar onTerminal={openTerminalPicker} onAttachment={handleAttachment} />

      {/* Conversation history for the clicked agent-pipe edge */}
      <EdgeHistoryPanel />

      {/* NarraTer Chat with the agent whose chat button was clicked */}
      <ChatPanel />
      <Composer />

      {/* Welcome screen when the canvas is empty */}
      <EmptyState onTerminal={openTerminalPicker} center={viewportCenter} />

      {/* Scene + floors */}
      <FloorBar />

      {drawMode && (
        <div className="absolute bottom-20 left-1/2 -translate-x-1/2 z-30 pointer-events-none">
          <div className="bg-surface border border-accent/25 text-accent-text text-xs px-3 py-1.5 rounded-full">
            Draw mode active — Esc to exit
          </div>
        </div>
      )}

      {placementMode && (
        <div className="absolute bottom-20 left-1/2 -translate-x-1/2 z-30 pointer-events-none">
          <div className="bg-surface border border-accent/25 text-accent-text text-xs px-3 py-1.5 rounded-full">
            Click the canvas to place — Shift keeps the tool, Esc cancels
          </div>
        </div>
      )}

      {/* Lazy modals: only enter the bundle/DOM when opened */}
      {pickerOpen && (
        <Suspense fallback={null}>
          <AgentPicker
            open={pickerOpen}
            defaultCwd={floorDir(currentFloor) ?? undefined}
            onConfirm={handleAgentPicked}
            onClose={() => setPickerOpen(false)}
          />
        </Suspense>
      )}

      <WorkspaceNav />
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onNewTerminal={() => setPickerOpen(true)}
      />
    </div>
  );
}
