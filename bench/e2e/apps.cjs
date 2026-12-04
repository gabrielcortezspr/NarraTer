// E2E das portas detectadas (D45) e dos programas como página (D46): o front
// REAL com o backend falso (mock.js). O backend real é testado no cargo test
// (ports::tests com um servidor HTTP de verdade; apps::tests com o xclock,
// ignorado onde não há Xvfb/x11vnc/noVNC).
//
//   node bench/e2e/apps.cjs [saida.png]
const { spawn, execSync } = require("child_process");
const path = require("path");
const net = require("net");

let chromium;
try { ({ chromium } = require("playwright")); } catch {
  ({ chromium } = require(path.join(execSync("npm root -g").toString().trim(), "playwright")));
}
const root = path.resolve(__dirname, "../..");
const shot = process.argv[2];
const freePort = () => new Promise((res) => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });

(async () => {
  const port = await freePort();
  const vite = spawn("npx", ["vite", "--port", String(port), "--strictPort"], { cwd: root, stdio: "ignore", detached: true });
  const url = `http://localhost:${port}/`;
  for (let i = 0; i < 60; i++) { try { await fetch(url); break; } catch { await new Promise((r) => setTimeout(r, 500)); } }
  const browser = await chromium.launch();
  let failed = 0;
  const check = (what, ok, got) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${ok ? "" : ` — got: ${JSON.stringify(got)}`}`); if (!ok) failed++; };
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
    await page.addInitScript({ path: path.join(root, "bench/ui/mock.js") });
    await page.goto(url);
    await page.waitForTimeout(3000);
    const portals = () => page.evaluate(() => {
      const sc = window.__saves?.at(-1);
      return null;
    });
    // The store is the truth: read it through the React Flow nodes on screen
    const pageNames = () => page.$$eval(".react-flow__node-portal", (ns) => ns.map((n) => n.textContent));
    const count = async (re) => (await pageNames()).filter((t) => re.test(t)).length;
    const emit = (ev, payload) => page.evaluate(([ev, p]) => window.__emit(ev, p), [ev, payload]);

    // D45 — Dev already has a page on :5173 (the mock's "App"): nothing new
    await emit("port_opened", { id: "Dev", port: 5173, program: "node" });
    await page.waitForTimeout(600);
    check("a port already shown by a wired page opens nothing", (await pageNames()).length === 1, await pageNames());
    // A new port: its page opens, wired to Dev
    await emit("port_opened", { id: "Reviewer", port: 8888, program: "jupyter" });
    await page.waitForTimeout(800);
    check("a new port opens its page", (await count(/localhost:8888/)) === 1, await pageNames());
    await emit("port_opened", { id: "Reviewer", port: 8888, program: "jupyter" });
    await page.waitForTimeout(600);
    check("the same port twice opens one page", (await count(/localhost:8888/)) === 1, await pageNames());

    // D46 — `narrater app open "gedit"` from Dev
    const ask = async (action, params, n) => {
      await page.evaluate(([a, p, n]) => window.__emit("canvas_request", { req_id: `r${n}`, from: "Dev", from_label: "Dev", action: a, params: p }), [action, params, n]);
      for (let i = 0; i < 40; i++) {
        const r = await page.evaluate((n) => (window.__responses || []).find((x) => x.reqId === `r${n}`), n);
        if (r) return r.result;
        await page.waitForTimeout(100);
      }
      return "(no answer)";
    };
    const r1 = await ask("app_open", { command: "gedit notes.txt", name: "" }, 1);
    check("app open answers with the page's name", /^ok: 'gedit notes.txt' runs in the page 'Gedit'/.test(r1), r1);
    check("the program's page is on the desk, saying what runs", (await count(/Gedit.*runs.*gedit notes\.txt/)) === 1, await pageNames());
    const r2 = await ask("app_close", { name: "Gedit" }, 2);
    await page.waitForTimeout(300);
    const closed = await page.evaluate(() => window.__appsClosed || []);
    check("app close stops the program and takes the page away", /^ok/.test(r2) && closed.length === 1 && (await count(/Gedit/)) === 0, { r2, closed });
    const r3 = await ask("app_close", { name: "App" }, 3);
    check("app close refuses a page that isn't a program", /^Error/.test(r3), r3);

    // The shelf: "An app…", a command, Enter
    await page.getByRole("button", { name: "An app…" }).click();
    await page.getByLabel("Program to run on the canvas").fill("gimp");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(800);
    check("the shelf opens a program and keeps it on the shelf", (await count(/Gimp.*runs.*gimp/)) === 1 && (await page.locator("aside").getByText("gimp", { exact: true }).count()) > 0, await pageNames());
    if (shot) { await page.waitForTimeout(500); await page.screenshot({ path: shot }); }
  } finally {
    await browser.close();
    try { process.kill(-vite.pid); } catch { vite.kill(); }
  }
  process.exitCode = failed ? 1 : 0;
})();
