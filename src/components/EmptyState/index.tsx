import { StickyNote, TerminalSquare } from "lucide-react";
import { useCanvasStore } from "@/stores/canvas";
import { useToolStore } from "@/stores/tool";
import Kbd from "@/components/ui/Kbd";

// Empty-canvas welcome — disappears once the first node is created. Only the
// buttons capture the mouse; everything else lets the canvas pan/zoom through.
export default function EmptyState({ onTerminal }: { onTerminal: () => void }) {
  const isEmpty = useCanvasStore((s) => s.hydrated && s.nodes.length === 0);
  const setTool = useToolStore((s) => s.setTool);

  if (!isEmpty) return null;

  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none select-none">
      <div className="flex flex-col items-center gap-5 -mt-10">
        <div className="font-serif text-4xl font-semibold tracking-tight text-ink">
          Narra<span className="italic font-normal">Ter</span>
        </div>
        <p className="font-serif italic text-[17px] text-ink-2">Every story starts with a character.</p>

        <div className="flex gap-3 pointer-events-auto">
          <button
            onClick={onTerminal}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-[13px] font-medium text-on-accent bg-accent hover:bg-accent-dim transition-colors"
          >
            <TerminalSquare size={14} /> Place a character
          </button>
          <button
            onClick={() => setTool("note")}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-[13px] font-medium text-ink-2 bg-surface border border-line hover:text-ink hover:border-line-strong transition-colors"
          >
            <StickyNote size={14} /> Note in the margin
          </button>
        </div>

        <div className="flex items-center gap-4 text-2xs text-ink-muted">
          <span className="flex items-center gap-1.5"><Kbd>T</Kbd> terminal</span>
          <span className="flex items-center gap-1.5"><Kbd>N</Kbd> note</span>
          <span className="flex items-center gap-1.5"><Kbd>D</Kbd> draw</span>
          <span className="flex items-center gap-1.5"><Kbd>Ctrl+S</Kbd> save</span>
        </div>
      </div>
    </div>
  );
}
