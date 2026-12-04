// Desktop programs as pages on the desk (D46): the backend (apps.rs) starts
// the program on a screen of its own and serves it as a web page; here that
// page becomes a portal (the narrator sees and uses the program, the
// character wired to it drives it with `narrater browser`). The command is
// saved with the page, so the program starts again when the scene is opened
// and its page is seen.
import { appClose, appOpen, portalNavigate, portalOpen } from "@/lib/tauri";
import { syncPortals, useCanvasStore } from "@/stores/canvas";
import type { XYPosition } from "@xyflow/react";

/** Pages whose program runs now (by URL): the others start it again. */
const running = new Set<string>();

export const appRunning = (url: string) => running.has(url);

export function stopApp(url: string) {
  if (!running.delete(url)) return;
  appClose(url).catch(console.error);
}

/** "libreoffice --calc" → "Libreoffice" */
export function appLabel(program: string): string {
  return program ? program[0].toUpperCase() + program.slice(1) : "App";
}

/** Starts `command` and puts its page on the desk; returns the page's id and name. */
export async function openAppPage(opts: {
  command: string;
  cwd?: string;
  name?: string;
  at?: XYPosition;
  scene?: string;
}): Promise<{ id: string; label: string; url: string }> {
  const app = await appOpen(opts.command, opts.cwd);
  running.add(app.url);
  const store = useCanvasStore.getState();
  const label = opts.name?.trim() || appLabel(app.program);
  const id = store.addPortalNode(opts.at, app.url, label, opts.scene);
  store.updateNodeData(id, { app: opts.command, appDir: opts.cwd });
  await syncPortals();
  await portalOpen(id, app.url, 1280, 800).catch(console.error);
  return { id, label, url: app.url };
}

/** A saved page whose program isn't running (the app was restarted): start it again. */
export async function reopenApp(id: string, command: string, cwd?: string): Promise<string> {
  const app = await appOpen(command, cwd);
  running.add(app.url);
  useCanvasStore.getState().updateNodeData(id, { url: app.url });
  await syncPortals();
  await portalNavigate(id, app.url).catch(console.error);
  return app.url;
}
