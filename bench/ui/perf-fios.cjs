// Custo dos fios de tinta (D36, D38): `npm run ui:perf`. Mede (1) o tempo de um inkOutline
// numa corda de 30 pontos e (2) os quadros por segundo com a cena de 30 personagens parada e com
// um personagem se movendo pelo store do canvas (~30 vezes/s, 3 s), como num arrasto. Chromium
// headless sem GPU: compare rodadas entre si, não com o app real.
let chromium; try { ({ chromium } = require("playwright")); } catch { ({ chromium } = require(require("path").join(require("child_process").execSync("npm root -g").toString().trim(), "playwright"))); }
const { spawn } = require("child_process");
(async () => {
  // Windows: npx is npx.cmd (needs a shell) and has no process groups (taskkill below)
  const win = process.platform === "win32";
  const cwd = require("path").resolve(__dirname, "../..");
  const vite = win
    ? spawn("npx vite --port 5184 --strictPort", { cwd, stdio: "ignore", shell: true })
    : spawn("npx", ["vite", "--port", "5184", "--strictPort"], { cwd, stdio: "ignore", detached: true });
  for (let i = 0; i < 60; i++) { try { await fetch("http://localhost:5184/"); break; } catch { await new Promise(r => setTimeout(r, 500)); } }
  // Playwright's own Chromium; without it, the Chrome or Edge already installed
  let b;
  for (const channel of [undefined, "chrome", "msedge"]) {
    try { b = await chromium.launch({ channel }); break; } catch (e) { if (channel === "msedge") throw e; }
  }
  const p = await b.newPage({ viewport: { width: 1600, height: 960 } });
  await p.addInitScript({ path: __dirname + "/mock-30.js" });
  await p.goto("http://localhost:5184/"); await p.waitForTimeout(5000);
  // 1) Custo puro do traço: inkOutline numa corda típica (30 pontos), 2000 vezes
  const micro = await p.evaluate(async () => {
    const { inkOutline } = await import("/src/lib/ink.ts");
    const pts = Array.from({ length: 30 }, (_, i) => ({ x: i * 20, y: Math.sin(i / 5) * 40 }));
    for (let i = 0; i < 200; i++) inkOutline(pts, 0.3);
    const t0 = performance.now(); for (let i = 0; i < 2000; i++) inkOutline(pts, 0.3);
    return (performance.now() - t0) / 2000;
  });
  // 2) Quadros por segundo arrastando um personagem do meio por 3 s (cordas balançando)
  const fps = async (label, drag) => {
    await p.evaluate(() => { window.__run = (window.__run || 0) + 1; const run = window.__run; window.__frames = []; const f = (t) => { if (run !== window.__run) return; window.__frames.push(t); requestAnimationFrame(f); }; requestAnimationFrame(f); });
    const before = await p.evaluate(() => document.querySelector('.react-flow__node[data-id="T14"]').style.transform);
    if (drag) {
      // Move the middle character through the canvas store (as a drag does), ~30 times a second
      await p.evaluate(async () => {
        const { useCanvasStore } = await import("/src/stores/canvas.ts");
        const st = useCanvasStore.getState();
        const n = st.nodes.find((x) => x.id === "T14");
        const x0 = n.position.x, y0 = n.position.y;
        for (let k = 0; k < 90; k++) {
          useCanvasStore.getState().onNodesChange([{ id: "T14", type: "position", position: { x: x0 + 160 * Math.sin(k / 6), y: y0 + 120 * Math.cos(k / 6) }, dragging: true }]);
          await new Promise((r) => setTimeout(r, 33));
        }
      });
    } else await p.waitForTimeout(3000);
    const fr = await p.evaluate(() => window.__frames.slice());
    const after = await p.evaluate(() => document.querySelector('.react-flow__node[data-id="T14"]').style.transform);
    const dts = fr.slice(1).map((t, i) => t - fr[i]).sort((a, b) => a - b);
    return { label, moved: before !== after, fps: +(1000 * (fr.length - 1) / (fr[fr.length - 1] - fr[0])).toFixed(1), p95ms: +dts[Math.floor(dts.length * 0.95)].toFixed(1), maxms: +dts[dts.length - 1].toFixed(1) };
  };
  const idle = await fps("parado", false);
  const drag = await fps("arrastando", true);
  const drag2 = await fps("arrastando de novo", true);
  console.log(JSON.stringify({ inkOutline_ms: +micro.toFixed(4), idle, drag, drag2 }, null, 1));
  await b.close();
  if (!win) process.kill(-vite.pid);
  else {
    // npx → cmd → vite escape a kill of the shell: stop whoever listens on the port too
    const { spawnSync } = require("child_process");
    const netstat = spawnSync("netstat", ["-ano", "-p", "TCP"]).stdout.toString();
    const pids = netstat.split("\n").filter((l) => l.includes(":5184 ") && /LISTENING/.test(l)).map((l) => l.trim().split(/\s+/).pop());
    for (const pid of [String(vite.pid), ...pids]) spawnSync("taskkill", ["/pid", pid, "/T", "/F"]);
  }
})();
