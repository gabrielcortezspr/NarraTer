import { lazy, Suspense, useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  BookOpen, Plus, Pencil, Trash2, Check, X,
  ChevronLeft, ChevronRight, Keyboard, Users, Folder, FolderOpen, Square, Server, Container, History, Feather,
  Camera, Globe, StickyNote, GitBranch, AppWindow, UserRound, Lock,
} from "lucide-react";
import { useMeStore } from "@/stores/me";
import { dropOnDesk, pullFromShelf, readShelfApps, readShelfFolders, writeShelfApps, writeShelfFolders, type ShelfItem } from "@/lib/shelf";
import { toast } from "@/stores/toasts";
import EnvironmentSheet from "@/components/EnvironmentSheet";
import BackupsSheet from "@/components/BackupsSheet";
import { describeEnvironment } from "@/lib/tauri";
import { useWorkspacesStore } from "@/stores/workspaces";
import { useCanvasStore } from "@/stores/canvas";
import { switchWorkspace as switchTo } from "@/lib/workspaceNav";
import { useRolesStore } from "@/stores/roles";
import RoutinesPanel from "@/components/RoutinesPanel";
import Kbd from "@/components/ui/Kbd";
import { UsageBar } from "@/components/UsageMeter";
import { useUsageStore } from "@/stores/usage";
import { useTerminalsStore } from "@/stores/terminals";
import { liveSlices } from "@/stores/canvas";
import type { TerminalNodeData } from "@/stores/canvas";
import { presetOf } from "@/lib/agents";
import { WORDS, NARRATED, FAILED_CHECK } from "@/lib/narrative";
import { useActivityStore } from "@/stores/activity";
import type { ActivityEvent } from "@/lib/tauri";
import { useThemeStore, type ThemeChoice } from "@/lib/theme";
import StatusDot from "@/components/ui/StatusDot";
import { useAgentPanelStore } from "@/stores/agentPanel";
import { usePremiseStore } from "@/stores/premise";
import { directorOf } from "@/lib/staging";
import Peek, { type PeekAt } from "./Peek";
import { formatTokens, totalOf, useCostsStore } from "@/stores/costs";
import { useShallow } from "zustand/react/shallow";
const RoleManager = lazy(() => import("@/components/RoleManager"));

interface ContextMenu {
  x: number;
  y: number;
  name: string;
}

interface Props {
  collapsed: boolean;
  onToggle: () => void;
}

export default function Sidebar({ collapsed, onToggle }: Props) {
  const { list, current, createWorkspace, deleteWorkspace, renameWorkspace, layout, setDir } =
    useWorkspacesStore();
  const [dirValue, setDirValue] = useState<string | null>(null);
  // Workspaces running in the background (their agents keep working)
  const runningKey = useCanvasStore((s) => Object.keys(s.background).sort().join("\n"));
  const running = new Set(runningKey ? runningKey.split("\n") : []);
  const { roles, loaded, load: loadRoles } = useRolesStore();
  const [roleManagerOpen, setRoleManagerOpen] = useState(false);

  useEffect(() => {
    if (!loaded) loadRoles();
  }, [loaded, loadRoles]);

  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [contextMenu, setContextMenu] = useState<ContextMenu | null>(null);
  /** Workspace whose Environment sheet is open */
  const [envFor, setEnvFor] = useState<string | null>(null);
  /** Workspace whose Backups sheet is open */
  const [backupsFor, setBackupsFor] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState<string | null>(null);
  const createInputRef = useRef<HTMLInputElement>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (creating) createInputRef.current?.focus();
  }, [creating]);

  useEffect(() => {
    if (renaming) renameInputRef.current?.focus();
  }, [renaming]);

  // Dismiss context menu on outside click
  useEffect(() => {
    if (!contextMenu) return;
    const handler = () => {
      setContextMenu(null);
      setConfirmingDelete(null);
    };
    window.addEventListener("mousedown", handler);
    return () => window.removeEventListener("mousedown", handler);
  }, [contextMenu]);

  const switchWorkspace = useCallback(async (name: string) => {
    setContextMenu(null);
    await switchTo(name);
  }, []);

  const handleCreate = async () => {
    const trimmed = newName.trim();
    if (!trimmed) { setCreating(false); return; }
    await createWorkspace(trimmed);
    await switchWorkspace(trimmed);
    setNewName("");
    setCreating(false);
  };

  const handleRename = async () => {
    if (!renaming) return;
    await renameWorkspace(renaming, renameValue);
    setRenaming(null);
    setRenameValue("");
  };

  const handleDelete = async (name: string) => {
    setContextMenu(null);
    setConfirmingDelete(null);
    if (name === current) await switchWorkspace("default");
    await deleteWorkspace(name);
  };

  const startRename = (name: string) => {
    setContextMenu(null);
    setRenaming(name);
    setRenameValue(name);
  };

  return (
    <motion.aside
      animate={{ width: collapsed ? 52 : 264 }}
      transition={{ duration: 0.2, ease: "easeInOut" }}
      className="bg-side flex flex-col shrink-0 overflow-hidden border-r border-line"
    >
      {/* Header: the pen nib and the name in the narrator's voice */}
      <div className="flex items-center h-14 px-2.5 shrink-0">
        {!collapsed && (
          <span className="flex-1 flex items-center gap-2 px-1 select-none">
            <NibMark />
            <span className="font-serif text-[19px] font-semibold tracking-[-0.01em] text-ink">
              Narra<span className="italic font-normal">Ter</span>
            </span>
          </span>
        )}
        <button
          onClick={onToggle}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="ml-auto p-1.5 rounded-md hover:bg-hover text-ink-muted hover:text-ink transition-colors"
        >
          {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
        </button>
      </div>

      {/* Collapsed: clickable section icons */}
      {collapsed && (
        <div className="flex flex-col items-center gap-1 pt-2">
          <button
            onClick={onToggle}
            title="Scenes"
            aria-label="Scenes"
            className="p-2 rounded hover:bg-hover text-ink-muted hover:text-accent transition-colors"
          >
            <BookOpen size={14} />
          </button>
          {list.slice(0, 9).map((name, i) => (
            <button
              key={name}
              onClick={() => switchWorkspace(name)}
              title={name}
              aria-label={`Scene ${name}`}
              className={`w-8 h-7 rounded-md text-[12.5px] transition-colors ${
                name === current ? "bg-accent/10 text-accent-text font-semibold" : "text-ink-muted hover:text-ink hover:bg-hover"
              }`}
            >
              {name.slice(0, 2)}
            </button>
          ))}
          <div className="w-6 my-1 border-t border-line" />
          <ShelfSection compact />
          <div className="w-6 my-1 border-t border-line" />
          <button
            onClick={() => setRoleManagerOpen(true)}
            title="Roles"
            aria-label="Roles"
            className="p-2 rounded hover:bg-hover text-ink-muted hover:text-accent transition-colors"
          >
            <Users size={14} />
          </button>
        </div>
      )}

      {!collapsed && (
        <div className="flex flex-col flex-1 overflow-hidden">
          <WaitingSection onSwitch={switchWorkspace} />

          {/* Scenes section */}
          <div className="px-3 pt-3 pb-1">
            <div className="flex items-center justify-between mb-1">
              <span className="text-2xs text-ink-muted font-semibold uppercase tracking-[0.08em] px-1 select-none">
                {WORDS.scenes}
              </span>
              <button
                onClick={() => setCreating(true)}
                title="New scene"
                aria-label="New scene"
                className="p-1 rounded-md text-ink-muted hover:text-ink hover:bg-hover transition-colors"
              >
                <Plus size={12} />
              </button>
            </div>

            <div className="flex flex-col gap-0.5 max-h-64 overflow-y-auto">
              {(() => {
                // Sidebar hierarchy (Maestri): root workspaces, root folders,
                // then groups with their folders — filed by `narrater workspace`
                const meta = (n: string) => layout.scenes[n] ?? {};
                const at = (group: string | null, folder: string | null) =>
                  list.filter((n) => (meta(n).group ?? null) === group && (meta(n).folder ?? null) === folder);
                const renderItem = (name: string) => (
                  <div key={name}>
                  <WorkspaceItem
                    key={name}
                    name={name}
                    dir={layout.scenes[name]?.dir ?? undefined}
                    active={name === current}
                    running={running.has(name)}
                    remote={describeEnvironment(layout.scenes[name]?.environment)}
                    isRenaming={renaming === name}
                    renameValue={renameValue}
                    renameInputRef={renaming === name ? renameInputRef : undefined}
                    onRenameChange={setRenameValue}
                    onRenameSubmit={handleRename}
                    onRenameCancel={() => setRenaming(null)}
                    onClick={() => switchWorkspace(name)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setDirValue(null);
                      setContextMenu({ x: e.clientX, y: e.clientY, name });
                    }}
                  />
                  {name === current && <ActsList />}
                  </div>
                );
                const folderBlock = (f: string, group: string | null) => (
                  <div key={`f-${group}-${f}`} className="mt-1">
                    <div className="flex items-center gap-1.5 px-2 py-1 text-[12px] text-ink-muted select-none">
                      <Folder size={12} /> {f}
                    </div>
                    <div className="pl-3">{at(group, f).map(renderItem)}</div>
                  </div>
                );
                return (
                  <>
                    {at(null, null).map(renderItem)}
                    {layout.folders.filter((f) => !f.group).map((f) => folderBlock(f.name, null))}
                    {layout.groups.map((g) => (
                      <div key={`g-${g}`} className="mt-2">
                        <div className="px-2 pt-1 pb-0.5 text-2xs font-semibold text-ink-muted uppercase tracking-[0.06em] select-none">{g}</div>
                        {layout.folders.filter((f) => f.group === g).map((f) => folderBlock(f.name, g))}
                        {at(g, null).map(renderItem)}
                      </div>
                    ))}
                  </>
                );
              })()}

              {/* New workspace input */}
              <AnimatePresence>
                {creating && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="flex items-center gap-1 px-2 py-1"
                  >
                    <input
                      ref={createInputRef}
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleCreate();
                        if (e.key === "Escape") { setCreating(false); setNewName(""); }
                      }}
                      placeholder="name..."
                      className="flex-1 bg-surface-2 border border-line text-ink text-[12px] rounded-md px-2 py-1
                        focus:outline-none focus:border-accent/60"
                    />
                    <button onClick={handleCreate} className="text-ok hover:text-ink transition-colors">
                      <Check size={12} />
                    </button>
                    <button onClick={() => { setCreating(false); setNewName(""); }} className="text-ink-muted hover:text-ink transition-colors">
                      <X size={12} />
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          <CastSection />

          <MeSection />

          <ShelfSection />

          {/* Roles section */}
          <div className="px-3 pt-4 pb-1">
            <button
              onClick={() => setRoleManagerOpen(true)}
              className="flex items-center justify-between w-full group px-1"
            >
              <span className="text-2xs text-ink-muted font-semibold uppercase tracking-[0.08em] group-hover:text-ink-2 transition-colors">
                Roles
              </span>
              <span className="text-2xs tabular-nums text-ink-muted group-hover:text-ink-2 transition-colors">{roles.length}</span>
            </button>
            {roles.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-2">
                {roles.slice(0, 6).map((r) => (
                  <button
                    key={r.id}
                    onClick={() => setRoleManagerOpen(true)}
                    className="flex items-center gap-1.5 h-[22px] px-2 rounded-full bg-hover hover:bg-press text-2xs text-ink-2 hover:text-ink transition-colors"
                  >
                    <span className="w-1.5 h-1.5 rounded-full" style={{ background: r.color }} />
                    {r.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <UsageSection />

          <RoutinesPanel />

          {/* Spacer */}
          <div className="flex-1" />

          {/* Day / Night, and the shortcuts hint (shortcuts live in the palette) */}
          <div className="px-3 pb-3 pt-2 border-t border-line flex flex-col gap-2.5">
            <ThemeSwitch />
            <div className="flex items-center justify-between px-1 text-2xs text-ink-muted select-none">
              <span className="flex items-center gap-1.5">
                <Keyboard size={12} /> Shortcuts
              </span>
              <span className="flex items-center gap-1">
                <Kbd>Ctrl</Kbd>
                <Kbd>Space</Kbd>
              </span>
            </div>
          </div>
        </div>
      )}

      {envFor && <EnvironmentSheet scene={envFor} onClose={() => setEnvFor(null)} />}
      {backupsFor && <BackupsSheet scene={backupsFor} onClose={() => setBackupsFor(null)} />}

      {roleManagerOpen && (
        <Suspense fallback={null}>
          <RoleManager open={roleManagerOpen} onClose={() => setRoleManagerOpen(false)} />
        </Suspense>
      )}

      {/* Context menu */}
      {contextMenu && (
        <div
          className="fixed z-50 bg-raised border border-line rounded-lg shadow-xl py-1 min-w-[140px]"
          style={{ top: contextMenu.y, left: contextMenu.x }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          {/* Working directory: where new terminals start, and the root floors clone */}
          {dirValue === null ? (
            <button
              onClick={() => setDirValue(layout.scenes[contextMenu.name]?.dir ?? "")}
              className="flex items-center gap-2 w-full px-3 py-1.5 text-xs text-ink hover:bg-hover hover:text-ink transition-colors"
            >
              <FolderOpen size={12} /> Set directory…
            </button>
          ) : (
            <div className="px-2 py-1">
              <input
                autoFocus
                value={dirValue}
                onChange={(e) => setDirValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setDirValue(null);
                  if (e.key !== "Enter") return;
                  const name = contextMenu.name;
                  setDir(name, dirValue.trim() || null)
                    .then(() => toast.success(dirValue.trim() ? `"${name}" works in ${dirValue.trim()}` : `"${name}" has no directory now`))
                    .catch((err) => toast.error(String(err)));
                  setContextMenu(null);
                  setDirValue(null);
                }}
                placeholder="~/Projects/app (Enter)"
                className="w-[220px] bg-term border border-line-strong text-ink text-[11px] font-mono rounded px-2 py-1 focus:outline-none focus:border-accent"
              />
            </div>
          )}
          <button
            onClick={() => { setEnvFor(contextMenu.name); setContextMenu(null); }}
            title="Run this scene's agents on this machine, an SSH server or a Docker container"
            className="flex items-center gap-2 w-full px-3 py-1.5 text-xs text-ink hover:bg-hover hover:text-ink transition-colors"
          >
            <Server size={12} /> Environment…
          </button>
          <button
            onClick={() => { setBackupsFor(contextMenu.name); setContextMenu(null); }}
            title="Earlier versions of this scene's canvas"
            className="flex items-center gap-2 w-full px-3 py-1.5 text-xs text-ink hover:bg-hover hover:text-ink transition-colors"
          >
            <History size={12} /> Backups…
          </button>
          {running.has(contextMenu.name) && (
            <button
              onClick={() => {
                const name = contextMenu.name;
                setContextMenu(null);
                useCanvasStore.getState().sleepScene(name)
                  .then(() => toast.success(`'${name}' stopped — its agents start again when you open it`))
                  .catch((e) => toast.error(String(e)));
              }}
              title="This scene keeps running in the background — stop its terminals and routines"
              className="flex items-center gap-2 w-full px-3 py-1.5 text-xs text-ink hover:bg-hover hover:text-ink transition-colors"
            >
              <Square size={12} /> Stop agents
            </button>
          )}
          {contextMenu.name !== "default" && (
          <button
            onClick={() => startRename(contextMenu.name)}
            className="flex items-center gap-2 w-full px-3 py-1.5 text-xs text-ink hover:bg-hover hover:text-ink transition-colors"
          >
            <Pencil size={12} /> Rename
          </button>
          )}
          {contextMenu.name === "default" ? null : confirmingDelete === contextMenu.name ? (
            <button
              onClick={() => handleDelete(contextMenu.name)}
              className="flex items-center gap-2 w-full px-3 py-1.5 text-xs font-medium text-on-accent bg-danger/70 hover:bg-danger/80 transition-colors"
            >
              <Trash2 size={12} /> Confirm delete?
            </button>
          ) : (
            // Deleting is irreversible — the first click only arms the confirmation
            <button
              onClick={() => setConfirmingDelete(contextMenu.name)}
              className="flex items-center gap-2 w-full px-3 py-1.5 text-xs text-danger-text hover:bg-hover transition-colors"
            >
              <Trash2 size={12} /> Delete
            </button>
          )}
        </div>
      )}
    </motion.aside>
  );
}

interface WorkspaceItemProps {
  name: string;
  /** Chapter-style number of the scene (I, II, III…) */
  /** Working directory (tooltip) */
  dir?: string;
  active: boolean;
  /** Running in the background (its agents keep working) */
  running: boolean;
  /** "ssh dev@box" / "docker app" when its agents run elsewhere */
  remote: string | null;
  isRenaming: boolean;
  renameValue: string;
  renameInputRef?: React.RefObject<HTMLInputElement | null>;
  onRenameChange: (v: string) => void;
  onRenameSubmit: () => void;
  onRenameCancel: () => void;
  onClick: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
}

function WorkspaceItem({
  name, dir, active, running, remote, isRenaming, renameValue, renameInputRef,
  onRenameChange, onRenameSubmit, onRenameCancel, onClick, onContextMenu,
}: WorkspaceItemProps) {
  if (isRenaming) {
    return (
      <div className="flex items-center gap-1 px-2 py-1">
        <input
          ref={renameInputRef as React.RefObject<HTMLInputElement>}
          value={renameValue}
          onChange={(e) => onRenameChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") onRenameSubmit();
            if (e.key === "Escape") onRenameCancel();
          }}
          className="flex-1 bg-surface-2 border border-accent/60 text-ink text-[12px] rounded-md px-2 py-0.5
            focus:outline-none"
        />
        <button onClick={onRenameSubmit} className="text-ok"><Check size={11} /></button>
        <button onClick={onRenameCancel} className="text-ink-muted"><X size={11} /></button>
      </div>
    );
  }

  return (
    <button
      onClick={onClick}
      onContextMenu={onContextMenu}
      title={`${dir ? `${name} — ${dir}` : `${name} — no working directory (right-click to set one)`}${remote ? ` · runs on ${remote}` : ""}${running ? " · running in the background" : ""}`}
      className={`relative flex items-baseline gap-2.5 w-full px-2 py-1.5 rounded-md transition-colors text-left
        ${active
          ? "bg-accent/10 text-ink"
          : "text-ink-2 hover:text-ink hover:bg-hover"
        }`}
    >
      <span className={`font-serif text-[15px] truncate ${active ? "font-semibold" : ""}`}>{name}</span>
      {running && !active && (
        <span title="Running in the background" className="w-1.5 h-1.5 rounded-full shrink-0 bg-ok self-center" />
      )}
      {remote && (
        <span className="ml-auto shrink-0 text-ink-muted" title={`Runs on ${remote}`}>
          {remote.startsWith("ssh") ? <Server size={10} /> : <Container size={10} />}
        </span>
      )}
    </button>
  );
}

/** Plan limits of the agents' accounts (Claude 5 h / 7 days), from the status line. */
function UsageSection() {
  const claude = useUsageStore((s) => s.providers.claude);
  const hasClaudeSession = useUsageStore((s) => Object.keys(s.sessions).length > 0);
  if (!claude && !hasClaudeSession) return null;
  const age = claude ? Math.round((Date.now() - claude.updated) / 60000) : 0;
  return (
    <div className="px-3 pt-4 pb-1">
      <div className="flex items-center justify-between px-1">
        <span className="text-2xs text-ink-muted font-semibold uppercase tracking-[0.08em] select-none">Usage</span>
        {claude && age >= 1 && (
          <span className="text-2xs tabular-nums text-ink-muted" title="Updated on each Claude reply">
            {age < 60 ? `${age}m ago` : `${Math.round(age / 60)}h ago`}
          </span>
        )}
      </div>
      {claude ? (
        <div className="mt-2 mx-1 flex flex-col gap-2.5">
          <div className="text-[12px] text-ink font-medium">Claude</div>
          {claude.five_hour && <UsageBar label="5-hour" window={claude.five_hour} />}
          {claude.seven_day && <UsageBar label="Weekly" window={claude.seven_day} />}
        </div>
      ) : (
        <p className="text-2xs text-ink-muted mt-1.5 px-1 leading-snug">
          Plan limits show up after the first reply of a Claude Pro/Max session.
        </p>
      )}
    </div>
  );
}

/** The narrator's pen nib: the app mark (docs/design.md, "Marca"). */
function NibMark() {
  return (
    <svg width="22" height="22" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path d="M16 3 L25 14 L16 29 L7 14 Z" fill="var(--accent)" />
      <path d="M16 12 V22" stroke="var(--side)" strokeWidth="2" strokeLinecap="round" />
      <circle cx="16" cy="12" r="2.2" fill="var(--side)" />
    </svg>
  );
}

/** Asks the canvas to bring a node into view (the canvas owns the viewport). */
export function revealNode(id: string) {
  window.dispatchEvent(new CustomEvent("narrater:reveal-node", { detail: { id } }));
}

/** "Waiting on the narrator": every character, in any live scene, that waits
    for you. The first thing to answer when you come back (D27, F4). */
function WaitingSection({ onSwitch }: { onSwitch: (name: string) => Promise<void> }) {
  const sessions = useTerminalsStore((s) => s.sessions);
  const current = useWorkspacesStore((s) => s.current);
  useCanvasStore((s) => s.nodes); // re-render when the scene changes
  const waiting = liveSlices().flatMap(([scene, sl]) =>
    sl.nodes
      .filter((n) => n.type === "terminal" && sessions[n.id]?.status === "attention")
      .map((n) => ({ scene, id: n.id, data: n.data as TerminalNodeData }))
  );
  // Failed acceptance checks of the last FAILED_WINDOW_MS not yet looked at (F4):
  // an agent may retry on its own, but the narrator should know
  const events = useActivityStore((s) => s.events);
  const [seen, setSeen] = useState<Set<string>>(readSeen);
  const failures = events.filter(
    (e) => e.kind === "answer" && e.status === "failed" && Date.now() - e.ts < FAILED_WINDOW_MS && !seen.has(failureKey(e))
  );
  const markSeen = (key: string) => {
    const next = new Set(seen).add(key);
    setSeen(next);
    writeSeen(next);
  };
  const total = waiting.length + failures.length;
  if (total === 0) return null;
  return (
    <div className="mx-3 mt-1 mb-2 px-2.5 pt-2.5 pb-1.5 rounded-xl bg-warn/10 border border-warn/25">
      <div className="flex items-baseline justify-between px-1 pb-1.5">
        <span className="font-serif italic text-[14px] text-warn-text">{WORDS.waiting}</span>
        <span className="text-[12px] font-semibold tabular-nums text-warn-text">{total}</span>
      </div>
      {waiting.map((w) => (
        <button
          key={w.id}
          onClick={async () => {
            if (w.scene !== current) await onSwitch(w.scene);
            requestAnimationFrame(() => revealNode(w.id));
          }}
          className="w-full flex flex-col gap-0.5 text-left px-1.5 py-1.5 rounded-lg hover:bg-surface transition-colors"
        >
          <span className="text-[13px] text-ink-2">
            <b className="font-serif text-[14px] text-ink">{w.data.label}</b> {NARRATED.attention}
          </span>
          <span className="text-[12px] text-ink-muted">{w.scene}</span>
        </button>
      ))}
      {failures.map((e) => (
        <button
          key={failureKey(e)}
          title="Open its checks — it will leave this list"
          onClick={() => {
            markSeen(failureKey(e));
            revealNode(e.terminal);
            useAgentPanelStore.getState().open(e.terminal, "checks");
          }}
          className="w-full flex flex-col gap-0.5 text-left px-1.5 py-1.5 rounded-lg hover:bg-surface transition-colors"
        >
          <span className="text-[13px] text-ink-2">
            <b className="font-serif text-[14px] text-ink">{e.label}</b>{" "}
            <span className="text-danger-text">{FAILED_CHECK}</span>
          </span>
          <span className="text-[12px] text-ink-muted">
            asked by {e.peer_label ?? "?"} · {timeAgo(e.ts)}
          </span>
        </button>
      ))}
    </div>
  );
}

/** Failed checks older than this leave the list on their own. */
const FAILED_WINDOW_MS = 2 * 60 * 60 * 1000;
const SEEN_KEY = "narrater.seen-failures";
const failureKey = (e: ActivityEvent) => `${e.ts}-${e.ask ?? e.terminal}`;

/** Which failures the narrator already opened: a per-viewer convenience, so
    browser storage is enough; without it the list just shows them again. */
function readSeen(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}
function writeSeen(seen: Set<string>) {
  try {
    // Keep it small: only keys still inside the window matter
    const cut = Date.now() - FAILED_WINDOW_MS;
    localStorage.setItem(SEEN_KEY, JSON.stringify([...seen].filter((k) => Number(k.split("-")[0]) > cut)));
  } catch {
    /* only this session remembers */
  }
}

function timeAgo(ts: number): string {
  const m = Math.round((Date.now() - ts) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
}

/** The cast of the scene on screen: who is in it and how each one is. */
function CastSection() {
  const nodes = useCanvasStore((s) => s.nodes);
  const sessions = useTerminalsStore((s) => s.sessions);
  const cast = nodes.filter((n) => n.type === "terminal");
  const premise = (directorOf(nodes)?.data as TerminalNodeData | undefined)?.premise;
  const castIds = cast.map((n) => n.id).join("|");
  const sceneCost = useCostsStore(useShallow((s) => totalOf(s.entries, new Set(castIds.split("|")))));
  // The peek (I8): opens after a short rest on a row, stays while the mouse is on the card
  const [peek, setPeek] = useState<PeekAt | null>(null);
  const openTimer = useRef<number>();
  const closeTimer = useRef<number>();
  const hold = () => window.clearTimeout(closeTimer.current);
  const release = () => {
    window.clearTimeout(openTimer.current);
    closeTimer.current = window.setTimeout(() => setPeek(null), 220);
  };
  const rest = (id: string, el: HTMLElement) => {
    hold();
    window.clearTimeout(openTimer.current);
    const r = el.getBoundingClientRect();
    openTimer.current = window.setTimeout(() => setPeek({ id, top: r.top, left: r.right + 10 }), peek ? 0 : 380);
  };
  useEffect(() => () => { window.clearTimeout(openTimer.current); window.clearTimeout(closeTimer.current); }, []);
  if (cast.length === 0) return null;
  return (
    <div className="px-3 pt-4 pb-1">
      {/* The premise: directing the scene as a whole (D35) */}
      <button
        onClick={() => usePremiseStore.getState().setOpen(!usePremiseStore.getState().open)}
        title="What this scene should get done, and the agents the Lead picked"
        className="w-full flex items-start gap-2 px-1.5 py-1.5 mb-2 rounded-md hover:bg-hover text-left min-w-0"
      >
        <Feather size={13} className="text-ink-muted shrink-0 mt-0.5" />
        <span className="min-w-0">
          <span className="block text-[13px] text-ink font-medium">{WORDS.premise}</span>
          <span className="block font-serif italic text-[12.5px] text-ink-muted line-clamp-2">
            {premise ?? "None yet. Set one and a Lead agent takes it from there."}
          </span>
        </span>
      </button>
      <span className="flex items-baseline gap-2 text-2xs text-ink-muted font-semibold uppercase tracking-[0.08em] px-1 pb-1.5 select-none">
        {WORDS.cast}
        {sceneCost.turns > 0 && (
          <span
            className="ml-auto normal-case tracking-normal font-normal tabular-nums"
            title={`${WORDS.whatItCost}: ${sceneCost.tokens.toLocaleString()} tokens in ${sceneCost.turns} turns of this cast, read from their transcripts`}
          >
            {formatTokens(sceneCost.tokens)} tokens
          </span>
        )}
      </span>
      <div className="flex flex-col gap-0.5 max-h-48 overflow-y-auto">
        {cast.map((n) => {
          const d = n.data as TerminalNodeData;
          const status = sessions[n.id]?.status ?? "spawning";
          return (
            <button
              key={n.id}
              onClick={() => { setPeek(null); revealNode(n.id); useAgentPanelStore.getState().open(n.id); }}
              onMouseEnter={(e) => rest(n.id, e.currentTarget)}
              onMouseLeave={release}
              onFocus={(e) => rest(n.id, e.currentTarget)}
              aria-label={`${d.label} ${NARRATED[status]}: open details`}
              className="flex items-center gap-2 px-1.5 py-1 rounded-md hover:bg-hover text-left min-w-0"
            >
              <StatusDot status={status} />
              <span className="font-serif text-[14px] font-semibold text-ink truncate shrink-0 max-w-[45%]">{d.label}</span>
              <span className="font-serif italic text-[12.5px] text-ink-muted truncate">
                {d.roleName ? `${d.roleName.toLowerCase()} · ` : ""}{presetOf(d.agentType).label}
              </span>
            </button>
          );
        })}
      </div>
      {peek && <Peek at={peek} onEnter={hold} onLeave={release} onClose={() => setPeek(null)} />}
    </div>
  );
}

/** Day / Night / System. Day is the default (D27). */
function ThemeSwitch() {
  const choice = useThemeStore((s) => s.choice);
  const setChoice = useThemeStore((s) => s.setChoice);
  const options: Array<{ id: ThemeChoice; label: string; title: string }> = [
    { id: "day", label: "Day", title: "Paper and ink" },
    { id: "night", label: "Night", title: "Warm paper under a lamp" },
    { id: "system", label: "Auto", title: "Follow the system" },
  ];
  return (
    <div role="radiogroup" aria-label="Theme" className="flex p-0.5 rounded-lg bg-surface-2 border border-line">
      {options.map((o) => (
        <button
          key={o.id}
          role="radio"
          aria-checked={choice === o.id}
          title={o.title}
          onClick={() => setChoice(o.id)}
          className={`flex-1 h-7 rounded-md text-[12px] transition-colors ${
            choice === o.id ? "bg-surface text-ink font-medium shadow-tile" : "text-ink-muted hover:text-ink"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** The acts of the scene on screen (its floors): "act one" is the ground,
    the floors follow, each with its branch. A click goes to that act. */
function ActsList() {
  const floors = useCanvasStore((s) => s.floors);
  const currentFloor = useCanvasStore((s) => s.currentFloor);
  const setFloor = useCanvasStore((s) => s.setFloor);
  if (floors.length === 0) return null;
  const acts = [{ id: "ground", name: "", branch: null as string | null | undefined }, ...floors];
  return (
    <div className="ml-[22px] pl-2.5 border-l border-line my-0.5" aria-label={WORDS.acts}>
      {acts.map((f, i) => {
        const on = currentFloor === f.id;
        return (
          <button
            key={f.id}
            onClick={() => setFloor(f.id)}
            title={f.branch ? `${f.name || "Main"} — ${f.branch}` : f.name || "The scene's own folder"}
            className={`flex items-baseline gap-2 w-full px-2 py-1 rounded-md text-left transition-colors ${
              on ? "text-ink bg-hover" : "text-ink-2 hover:text-ink hover:bg-hover"
            }`}
          >
            <GitBranch size={12} className={`shrink-0 self-center ${on ? "text-accent-text" : "text-ink-muted"}`} />
            <span className="text-[13px] truncate">{i === 0 ? "main" : f.name}</span>
            {f.branch && f.branch !== f.name && (
              <span className="ml-auto min-w-0 font-mono text-[11px] text-ink-muted truncate">{f.branch}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Me (D48): the user's own information, and whether agents can read it now. */
function MeSection() {
  const status = useMeStore((s) => s.status);
  const open = useMeStore((s) => s.open);
  const asks = useMeStore((s) => s.asks.length);
  const line = !status.exists
    ? "Not set up. Keep your facts, files and passwords for every agent."
    : !status.unlocked
      ? "Locked. Agents can't read anything."
      : `${status.items} ${status.items === 1 ? "thing" : "things"} kept${asks ? ` · ${asks} waiting for you` : ""}`;
  return (
    <div className="px-3 pt-4 pb-1">
      <button
        onClick={() => useMeStore.getState().setOpen(!open)}
        title={WORDS.meHint}
        className={`w-full flex items-start gap-2 px-1.5 py-1.5 rounded-md text-left min-w-0 ${open ? "bg-accent/10" : "hover:bg-hover"}`}
      >
        {status.exists && !status.unlocked ? (
          <Lock size={13} className="text-ink-muted shrink-0 mt-0.5" />
        ) : (
          <UserRound size={13} className="text-ink-muted shrink-0 mt-0.5" />
        )}
        <span className="min-w-0">
          <span className="block text-[13px] text-ink font-medium">{WORDS.me}</span>
          <span className={`block font-serif italic text-[12.5px] line-clamp-2 ${asks ? "text-warn-text" : "text-ink-muted"}`}>{line}</span>
        </span>
      </button>
    </div>
  );
}

const SHELF_ICON = { folder: Folder, camera: Camera, page: Globe, note: StickyNote, app: AppWindow, me: UserRound } as const;

/** A ghost of the thing being pulled, that follows the pointer. */
function ghostOf(label: string): HTMLElement {
  const g = document.createElement("div");
  g.className =
    "fixed left-0 top-0 z-[100] pointer-events-none px-3 py-1.5 rounded-lg bg-raised border border-line-strong shadow-float font-serif text-[13.5px] text-ink";
  g.textContent = label;
  return g;
}

/** "On the shelf" (D43): what the narrator pulls onto the desk — the scene's
    folder and others kept here, the computer's camera, a web page, a note. */
function ShelfSection({ compact = false }: { compact?: boolean }) {
  const current = useWorkspacesStore((s) => s.current);
  const sceneDir = useWorkspacesStore((s) => s.layout.scenes[s.current]?.dir ?? null);
  const [folders, setFolders] = useState<string[]>(readShelfFolders);
  const [adding, setAdding] = useState<string | null>(null);
  const keep = (next: string[]) => { setFolders(next); writeShelfFolders(next); };
  // Programs (D46): the ones opened before, and the field to name a new one
  const [apps, setApps] = useState<string[]>(readShelfApps);
  const [naming, setNaming] = useState<string | null>(null);
  const keepApps = (next: string[]) => { setApps(next); writeShelfApps(next); };
  const runApp = (command: string) => {
    keepApps([command, ...apps.filter((a) => a !== command)]);
    dropOnDesk({ item: { kind: "app", command } });
  };

  const items: { item: ShelfItem; label: string; sub?: string; kept?: boolean }[] = [
    ...(sceneDir ? [{ item: { kind: "folder", path: sceneDir } as ShelfItem, label: baseName(sceneDir), sub: `${current}'s folder` }] : []),
    ...folders
      .filter((f) => f !== sceneDir)
      .map((f) => ({ item: { kind: "folder", path: f } as ShelfItem, label: baseName(f), sub: f, kept: true })),
    { item: { kind: "camera" }, label: "Camera", sub: "this computer's" },
    { item: { kind: "page" }, label: "A web page" },
    { item: { kind: "note" }, label: "A note" },
    { item: { kind: "me" }, label: WORDS.me, sub: "your information" },
    ...apps.map((c) => {
      const label = c.split(/\s+/)[0].split("/").pop() || c;
      return { item: { kind: "app", command: c } as ShelfItem, label, sub: c === label ? undefined : c, kept: true };
    }),
  ];
  const pull = (e: React.PointerEvent, it: (typeof items)[number]) => pullFromShelf(e, it.item, ghostOf(it.label));

  if (compact) {
    return (
      <>
        {items.filter((it) => it.item.kind !== "folder" || !it.kept).map((it) => {
          const Icon = SHELF_ICON[it.item.kind];
          return (
            <button
              key={`${it.item.kind}-${it.label}`}
              onPointerDown={(e) => pull(e, it)}
              title={`${it.label} — ${WORDS.shelfHint.toLowerCase()}`}
              aria-label={it.label}
              className="p-2 rounded hover:bg-hover text-ink-muted hover:text-ink cursor-grab active:cursor-grabbing touch-none"
            >
              <Icon size={14} />
            </button>
          );
        })}
      </>
    );
  }

  return (
    <div className="px-3 pt-4 pb-1">
      <div className="flex items-center justify-between mb-1" title={WORDS.shelfHint}>
        <span className="text-2xs text-ink-muted font-semibold uppercase tracking-[0.08em] px-1 select-none">{WORDS.shelf}</span>
        <button
          onClick={() => setAdding("")}
          title="Keep a folder on the shelf"
          aria-label="Keep a folder on the shelf"
          className="p-1 rounded-md text-ink-muted hover:text-ink hover:bg-hover transition-colors"
        >
          <Plus size={12} />
        </button>
      </div>
      <div className="flex flex-col gap-0.5">
        {items.map((it) => {
          const Icon = SHELF_ICON[it.item.kind];
          const path = it.item.kind === "folder" ? it.item.path : null;
          return (
            <div key={`${it.item.kind}-${path ?? it.sub ?? it.label}`} className="group/shelf relative">
              <button
                onPointerDown={(e) => pull(e, it)}
                title={`${path ?? it.label} — ${WORDS.shelfHint.toLowerCase()}`}
                className="flex items-center gap-2 w-full px-2 py-1 rounded-md text-left text-ink-2 hover:text-ink hover:bg-hover cursor-grab active:cursor-grabbing touch-none select-none"
              >
                <Icon size={13} className={`shrink-0 ${it.item.kind === "folder" ? "text-note-text" : "text-ink-muted"}`} />
                <span className="font-serif text-[13.5px] truncate">{it.label}</span>
                {it.sub && <span className="ml-auto min-w-0 truncate text-[11px] text-ink-muted font-mono">{it.sub}</span>}
              </button>
              {it.kept && (path || it.item.kind === "app") && (
                <button
                  onClick={() =>
                    it.item.kind === "app"
                      ? keepApps(apps.filter((a) => a !== (it.item as { command: string }).command))
                      : keep(folders.filter((f) => f !== path))
                  }
                  title="Take it off the shelf"
                  aria-label={`Take ${it.label} off the shelf`}
                  className="absolute right-1 top-1/2 -translate-y-1/2 p-1 rounded bg-side text-ink-muted hover:text-danger-text opacity-0 group-hover/shelf:opacity-100 transition-opacity"
                >
                  <X size={11} />
                </button>
              )}
            </div>
          );
        })}
        <button
          onClick={() => setNaming("")}
          title="Run a desktop program (gimp, libreoffice…) on the canvas"
          className="flex items-center gap-2 w-full px-2 py-1 rounded-md text-left text-ink-2 hover:text-ink hover:bg-hover select-none"
        >
          <AppWindow size={13} className="shrink-0 text-ink-muted" />
          <span className="font-serif text-[13.5px] truncate">An app…</span>
        </button>
        {naming !== null && (
          <input
            autoFocus
            value={naming}
            onChange={(e) => setNaming(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setNaming(null);
              if (e.key !== "Enter") return;
              const c = naming.trim();
              if (c) runApp(c);
              setNaming(null);
            }}
            onBlur={() => setNaming(null)}
            placeholder="gimp (Enter)"
            aria-label="Program to run on the canvas"
            className="mx-1 mt-0.5 bg-term border border-line text-ink text-[12px] font-mono rounded-md px-2 py-1 focus:outline-none focus:border-accent/60"
          />
        )}
        {adding !== null && (
          <input
            autoFocus
            value={adding}
            onChange={(e) => setAdding(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setAdding(null);
              if (e.key !== "Enter") return;
              const p = adding.trim().replace(/\/+$/, "");
              if (p && !folders.includes(p)) keep([p, ...folders]);
              setAdding(null);
            }}
            onBlur={() => setAdding(null)}
            placeholder="~/Documents/notes (Enter)"
            aria-label="Folder to keep on the shelf"
            className="mx-1 mt-0.5 bg-term border border-line text-ink text-[12px] font-mono rounded-md px-2 py-1 focus:outline-none focus:border-accent/60"
          />
        )}
      </div>
    </div>
  );
}

function baseName(p: string): string {
  return p.replace(/\/+$/, "").split("/").pop() || p;
}
