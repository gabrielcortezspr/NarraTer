import { StickyNote, TerminalSquare } from "lucide-react";
import { useCanvasStore } from "@/stores/canvas";
import { useToolStore } from "@/stores/tool";
import Kbd from "@/components/ui/Kbd";
import StageForm from "@/components/PremisePanel/StageForm";

// Empty-canvas welcome — disappears once the first node is created. A new
// scene starts from its premise (D35): the narrator says what it is for and a
// Director casts it and begins. Placing characters by hand stays one click away.
// Only the form and buttons capture the mouse; the canvas pans/zooms through the rest.
export default function EmptyState({ onTerminal, center }: { onTerminal: () => void; center: () => { x: number; y: number } }) {
  const isEmpty = useCanvasStore((s) => s.hydrated && s.nodes.length === 0);
  const scene = useCanvasStore((s) => s.scene);
  const setTool = useToolStore((s) => s.setTool);

  if (!isEmpty) return null;

  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none select-none px-4">
      <div className="flex flex-col items-center gap-4 -mt-6 max-h-full overflow-y-auto py-6">
        <div className="font-serif text-4xl font-semibold tracking-tight text-ink">
          Narra<span className="italic font-normal">Ter</span>
        </div>
        <p className="font-serif italic text-[17px] text-ink-2">Every story starts with a premise.</p>

        <div className="pointer-events-auto select-text">
          <StageForm scene={scene} position={center} />
        </div>

        <div className="flex gap-2 pointer-events-auto">
          <button
            onClick={onTerminal}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-[13px] text-ink-2 bg-surface border border-line hover:text-ink hover:border-line-strong transition-colors"
          >
            <TerminalSquare size={14} /> Place a character yourself
          </button>
          <button
            onClick={() => setTool("note")}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-[13px] text-ink-2 bg-surface border border-line hover:text-ink hover:border-line-strong transition-colors"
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
