import { memo, useState, useCallback, useEffect } from "react";
import NodeHandles from "@/components/ui/NodeHandles";
import { NodeResizer } from "@xyflow/react";
import {
  X, Folder, FolderOpen, File as FileIcon, RefreshCw,
  Eye, EyeOff, ChevronRight, ChevronDown, ExternalLink,
} from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { useCanvasStore } from "@/stores/canvas";
import type { FileTreeNodeData, TerminalNodeData } from "@/stores/canvas";
import { fsListDir, openInEditor, type FsEntry } from "@/lib/tauri";
import { recentChanges } from "@/lib/changes";
import { useTerminalsStore } from "@/stores/terminals";
import { NIB_AT, PLATE_H } from "@/lib/quill";
import { entering } from "@/lib/entrance";
import { WORDS } from "@/lib/narrative";
import { EDITORS } from "@/lib/editors";
import type { Node, NodeProps } from "@xyflow/react";

type FileTreeNode = Node<FileTreeNodeData, "filetree">;

// A folder on the desk (D43): a paper folder with a tab, its files inside.
// The line to a character is its permission to read here; what those
// characters changed (git) is marked like the rest of the story, in
// highlighter, with who changed it.

function FileTreeTile({ id, data, selected }: NodeProps<FileTreeNode>) {
  const updateNodeData = useCanvasStore((s) => s.updateNodeData);
  const removeNode = useCanvasStore((s) => s.removeNode);

  const [rootInput, setRootInput] = useState(data.rootPath);
  // Local (non-persisted) cache of each loaded directory's contents;
  // the expansion itself lives in data.expandedPaths and survives saves.
  const [entriesByDir, setEntriesByDir] = useState<Map<string, FsEntry[]>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  const [editorMenuFor, setEditorMenuFor] = useState<string | null>(null);
  const [enter] = useState(() => entering(id));
  const [editingPath, setEditingPath] = useState(false);

  // Who reads here: the characters wired to this folder
  const readers = useCanvasStore(
    useShallow((s) => {
      const near = new Set(s.edges.flatMap((e) => (e.source === id ? [e.target] : e.target === id ? [e.source] : [])));
      return s.nodes
        .filter((n) => n.type === "terminal" && near.has(n.id))
        .map((n) => `${n.id}\u0000${(n.data as TerminalNodeData).label}`);
    })
  );
  // Re-read what they changed when one of them ends a turn
  const busy = useTerminalsStore((s) =>
    readers.map((r) => (s.sessions[r.split("\u0000")[0]]?.status === "running" ? "1" : "0")).join("")
  );
  const [changedBy, setChangedBy] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    let live = true;
    Promise.all(
      readers.map(async (r) => {
        const [tid, label] = r.split("\u0000");
        const c = await recentChanges(tid).catch(() => null);
        return c?.repo ? c.files.map((f) => [`${c.dir.replace(/\/$/, "")}/${f.path}`, label] as [string, string]) : [];
      })
    ).then((lists) => live && setChangedBy(new Map(lists.flat())));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readers.join("|"), busy]);

  const loadDir = useCallback(async (path: string) => {
    try {
      const entries = await fsListDir(path);
      setEntriesByDir((prev) => new Map(prev).set(path, entries));
      setError(null);
    } catch (e) {
      setError(String(e));
    }
  }, []);

  // Initial load: root + directories that were expanded at save time
  useEffect(() => {
    loadDir(data.rootPath);
    data.expandedPaths.forEach((p) => loadDir(p));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleDir = useCallback(
    (path: string) => {
      if (data.expandedPaths.includes(path)) {
        updateNodeData(id, { expandedPaths: data.expandedPaths.filter((p) => p !== path) });
      } else {
        updateNodeData(id, { expandedPaths: [...data.expandedPaths, path] });
        loadDir(path);
      }
    },
    [id, data.expandedPaths, updateNodeData, loadDir]
  );

  const applyRoot = useCallback(() => {
    const root = rootInput.trim() || "~";
    updateNodeData(id, { rootPath: root, expandedPaths: [] });
    setEntriesByDir(new Map());
    loadDir(root);
  }, [id, rootInput, updateNodeData, loadDir]);

  const refresh = useCallback(() => {
    loadDir(data.rootPath);
    data.expandedPaths.forEach((p) => loadDir(p));
  }, [data.rootPath, data.expandedPaths, loadDir]);

  const renderDir = (path: string, depth: number): React.ReactNode => {
    const entries = entriesByDir.get(path);
    if (!entries) return null;
    return entries
      .filter((e) => showHidden || !e.name.startsWith("."))
      .map((e) => {
        const expanded = data.expandedPaths.includes(e.path);
        return (
          <div key={e.path}>
            <div
              className="group flex items-center gap-1 py-0.5 pr-1 rounded hover:bg-info/10 cursor-pointer relative"
              style={{ paddingLeft: depth * 12 + 6 }}
              onClick={() => e.is_dir && toggleDir(e.path)}
            >
              {e.is_dir ? (
                <>
                  {expanded ? <ChevronDown size={10} className="text-ink-muted shrink-0" /> : <ChevronRight size={10} className="text-ink-muted shrink-0" />}
                  {expanded ? <FolderOpen size={11} className="shrink-0 text-ink-2" /> : <Folder size={11} className="shrink-0 text-ink-2" />}
                </>
              ) : (
                <FileIcon size={11} className="text-ink-muted shrink-0 ml-[10px]" />
              )}
              <span className="flex-1 min-w-0 flex items-baseline gap-2">
                <span
                  className={`font-mono text-[12px] truncate ${e.is_dir ? "text-ink font-medium" : "text-ink-2"} ${changedBy.has(e.path) ? "bg-highlight text-ink rounded px-0.5" : ""}`}
                >
                  {e.name}
                </span>
                {changedBy.has(e.path) && (
                  <span className="ml-auto shrink-0 font-serif italic text-[12px] text-ink-muted">changed by {changedBy.get(e.path)}</span>
                )}
              </span>

              {!e.is_dir && (
                <button
                  onClick={(ev) => {
                    ev.stopPropagation();
                    setEditorMenuFor(editorMenuFor === e.path ? null : e.path);
                  }}
                  className="opacity-0 group-hover:opacity-100 text-ink-muted hover:text-ink transition-opacity shrink-0 p-0.5"
                  title="Open in editor"
                >
                  <ExternalLink size={10} />
                </button>
              )}

              {editorMenuFor === e.path && (
                <div
                  className="absolute right-0 top-5 z-20 bg-raised border border-line rounded-lg shadow-xl py-1 min-w-[100px]"
                  onClick={(ev) => ev.stopPropagation()}
                >
                  {EDITORS.map((ed) => (
                    <button
                      key={ed.cmd}
                      onClick={() => {
                        openInEditor(ed.cmd, e.path).catch(console.error);
                        setEditorMenuFor(null);
                      }}
                      className="block w-full text-left px-3 py-1 text-[11px] text-ink hover:bg-hover hover:text-ink"
                    >
                      {ed.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {e.is_dir && expanded && renderDir(e.path, depth + 1)}
          </div>
        );
      });
  };

  const name = data.rootPath.replace(/\/+$/, "").split("/").pop() || data.rootPath;
  const readerNames = readers.map((r) => r.split("\u0000")[1]);

  return (
    <div className={`group relative flex flex-col w-full h-full ${enter ? "narrater-enter" : ""}`}>
      <NodeResizer
        minWidth={220}
        minHeight={180}
        isVisible={selected}
        lineStyle={{ borderColor: "transparent" }}
        handleStyle={{ width: 8, height: 8, borderRadius: 2, border: "1.5px solid var(--accent)", background: "var(--surface)" }}
      />

      {/* The name plate: the folder's name, the pen resting on it */}
      <div
        className="relative flex items-center gap-2 shrink-0 cursor-grab active:cursor-grabbing select-none pr-1"
        style={{ height: PLATE_H, paddingLeft: NIB_AT.x + 10 }}
      >
        <span className="absolute -translate-x-1/2 -translate-y-1/2 flex text-ink-2" style={{ left: NIB_AT.x, top: NIB_AT.y }}>
          <Folder size={13} />
        </span>
        <span className={`font-serif text-[17px] font-semibold truncate leading-none shrink-0 max-w-[50%] ${selected ? "text-accent-text" : "text-ink"} ${enter ? "narrater-enter-name" : ""}`}>
          {name}
        </span>
        {editingPath ? (
          <input
            autoFocus
            value={rootInput}
            onChange={(e) => setRootInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") { applyRoot(); setEditingPath(false); }
              if (e.key === "Escape") { setRootInput(data.rootPath); setEditingPath(false); }
            }}
            onBlur={() => setEditingPath(false)}
            onMouseDown={(e) => e.stopPropagation()}
            spellCheck={false}
            aria-label="Folder path"
            className="flex-1 min-w-0 bg-term border border-line rounded px-1.5 py-0.5 font-mono text-[12px] text-ink outline-none focus:border-accent/60 nodrag"
          />
        ) : (
          <button
            onMouseDown={(e) => e.stopPropagation()}
            onClick={() => setEditingPath(true)}
            title="Change the folder (type a path, Enter)"
            className="nodrag min-w-0 truncate font-mono text-[12px] text-ink-muted hover:text-ink text-left"
          >
            {data.rootPath}
          </button>
        )}
        <span className="flex-1" />
        <div className="nodrag flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
          <button
            onMouseDown={(e) => e.stopPropagation()}
            onClick={() => setShowHidden((v) => !v)}
            className="text-ink-muted hover:text-ink transition-colors p-1"
            title={showHidden ? "Hide dotfiles" : "Show dotfiles"}
          >
            {showHidden ? <Eye size={12} /> : <EyeOff size={12} />}
          </button>
          <button
            onMouseDown={(e) => e.stopPropagation()}
            onClick={refresh}
            className="text-ink-muted hover:text-ink transition-colors p-1"
            title="Read the folder again"
          >
            <RefreshCw size={12} />
          </button>
          <button
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); removeNode(id); }}
            title="Remove the folder"
            className="text-ink-muted hover:text-danger-text transition-colors p-1 rounded"
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {/* The paper folder: a tab, then the files inside */}
      <div className="relative flex-1 min-h-0 flex flex-col">
        <div className="absolute left-0 -top-2.5 w-[104px] h-3 rounded-t-lg bg-folder border border-b-0 border-folder-line" />
        <div
          className="relative flex-1 min-h-0 flex flex-col rounded-xl rounded-tl-none bg-folder border border-folder-line transition-shadow duration-150"
          style={{ boxShadow: selected ? "var(--ring-accent), var(--shadow-tile)" : "var(--shadow-tile)" }}
        >
          <div className="flex-1 overflow-y-auto py-2 px-1.5 nodrag nowheel" onMouseDown={(e) => e.stopPropagation()}>
            {error ? (
              <div className="text-[12px] text-danger-text px-2 py-1 break-all">{error}</div>
            ) : (
              renderDir(data.rootPath, 0)
            )}
          </div>
          <div className="px-3 py-1.5 border-t border-folder-line font-serif italic text-[12.5px] text-ink-muted truncate select-none">
            {readerNames.length ? `${readerNames.join(", ")} ${WORDS.readsHere}` : WORDS.nobodyReads}
          </div>
        </div>
      </div>

      {/* Where the pen rests: lines start and end by the name (D42) */}
      <NodeHandles />
    </div>
  );
}

export default memo(FileTreeTile);
