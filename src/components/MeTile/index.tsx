import { memo, useState } from "react";
import { NodeResizer } from "@xyflow/react";
import { FileText, KeyRound, Lock, Text, UserRound, X } from "lucide-react";
import NodeHandles from "@/components/ui/NodeHandles";
import { NIB_AT, PLATE_H } from "@/lib/quill";
import { entering } from "@/lib/entrance";
import { useCanvasStore, type MeNodeData, type TerminalNodeData } from "@/stores/canvas";
import { useMeStore } from "@/stores/me";
import { WORDS } from "@/lib/narrative";
import type { MeKind } from "@/lib/tauri";
import type { Node, NodeProps } from "@xyflow/react";

type MeNode = Node<MeNodeData, "me">;

// Me on the canvas (D48): what this scene may use from the user's own
// information. Agents connected to it may use private items and secrets
// (secrets still ask the user each time); public items are open to the whole
// scene. Values never show here, only names.

export const KIND_ICON: Record<MeKind, typeof Text> = { fact: Text, file: FileText, secret: KeyRound, account: UserRound };

function MeTile({ id, selected }: NodeProps<MeNode>) {
  const [enter] = useState(() => entering(id));
  const scene = useCanvasStore((s) => s.scene);
  const nodes = useCanvasStore((s) => s.nodes);
  const edges = useCanvasStore((s) => s.edges);
  const removeNode = useCanvasStore((s) => s.removeNode);
  const status = useMeStore((s) => s.status);
  const items = useMeStore((s) => s.items);
  const setOpen = useMeStore((s) => s.setOpen);

  const here = items.filter((i) => !i.scenes || i.scenes.includes(scene));
  const wired = edges
    .flatMap((e) => (e.source === id ? [e.target] : e.target === id ? [e.source] : []))
    .map((nid) => nodes.find((n) => n.id === nid && n.type === "terminal"))
    .filter((n): n is NonNullable<typeof n> => !!n)
    .map((n) => (n.data as TerminalNodeData).label);

  return (
    <div className={`group relative flex flex-col w-full h-full ${enter ? "narrater-enter" : ""}`}>
      <NodeResizer
        minWidth={220}
        minHeight={160}
        isVisible={selected}
        keepAspectRatio={false}
        lineStyle={{ borderColor: "transparent" }}
        handleStyle={{ width: 8, height: 8, borderRadius: 2, border: "1.5px solid var(--accent)", background: "var(--surface)" }}
      />

      <div
        className="relative flex items-center gap-2 shrink-0 cursor-grab active:cursor-grabbing select-none pr-1"
        style={{ height: PLATE_H, paddingLeft: NIB_AT.x + 10 }}
      >
        <span className="absolute -translate-x-1/2 -translate-y-1/2 flex text-ink-2" style={{ left: NIB_AT.x, top: NIB_AT.y }}>
          <UserRound size={13} />
        </span>
        <span className={`font-serif text-[17px] font-semibold truncate leading-none ${selected ? "text-accent-text" : "text-ink"}`}>
          {WORDS.me}
        </span>
        {status.exists && !status.unlocked && (
          <span className="font-serif italic text-[13px] text-ink-muted">{WORDS.meLocked}</span>
        )}
        <span className="flex-1" />
        <button
          onMouseDown={(e) => e.stopPropagation()}
          onClick={() => removeNode(id)}
          title="Take Me off this scene's canvas (nothing is deleted)"
          aria-label="Take Me off the canvas"
          className="nodrag p-1 rounded text-ink-muted hover:text-danger-text opacity-0 group-hover:opacity-100 transition-opacity"
        >
          <X size={13} />
        </button>
      </div>

      <button
        onClick={() => setOpen(true)}
        title="Open Me"
        className="nodrag relative flex-1 min-h-0 flex flex-col text-left rounded-xl overflow-hidden bg-surface border border-line"
        style={{ boxShadow: selected ? "var(--ring-accent), var(--shadow-tile)" : "var(--shadow-tile)" }}
      >
        <div className="flex-1 min-h-0 overflow-hidden px-3 py-2 flex flex-col gap-1">
          {!status.exists ? (
            <span className="font-serif italic text-[13.5px] text-ink-2">Not set up yet. Click to keep your information here.</span>
          ) : !status.unlocked ? (
            <span className="flex items-center gap-1.5 font-serif italic text-[13.5px] text-ink-2">
              <Lock size={13} /> Locked. Agents can't read anything until you unlock it.
            </span>
          ) : here.length === 0 ? (
            <span className="font-serif italic text-[13.5px] text-ink-2">Nothing in Me is open to this scene yet.</span>
          ) : (
            here.slice(0, 8).map((i) => {
              const Icon = KIND_ICON[i.kind];
              return (
                <span key={i.id} className="flex items-center gap-2 min-w-0">
                  <Icon size={12} className="shrink-0 text-ink-muted" />
                  <span className="font-serif text-[13.5px] text-ink truncate">{i.name}</span>
                  <span className={`ml-auto shrink-0 text-2xs uppercase tracking-[0.08em] ${i.level === "public" ? "text-ink-muted" : "text-warn-text"}`}>
                    {i.level}
                  </span>
                </span>
              );
            })
          )}
          {status.unlocked && here.length > 8 && <span className="text-[12px] text-ink-muted">and {here.length - 8} more</span>}
        </div>
        <div className="shrink-0 px-3 py-1.5 border-t border-line font-serif italic text-[12.5px] text-ink-muted truncate">
          {wired.length ? `${wired.join(", ")} can use private items` : "Connect an agent to share private items"}
        </div>
      </button>
      <NodeHandles />
    </div>
  );
}

export default memo(MeTile);
