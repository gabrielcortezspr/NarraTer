// E2E da câmera na mesa (D43): o front REAL com o backend falso (mock.js) e a
// câmera falsa do Chromium. Simula `narrater camera look` chegando pelo
// canvas_request e confere as três respostas: quem tem fio vê (um PNG é
// salvo), quem não tem é recusado, e a câmera tampada recusa todo mundo.
//
//   node bench/e2e/camera.cjs
const { spawn, execSync } = require("child_process");
const path = require("path");
const net = require("net");

let chromium;
try { ({ chromium } = require("playwright")); } catch {
  ({ chromium } = require(path.join(execSync("npm root -g").toString().trim(), "playwright")));
}
const root = path.resolve(__dirname, "../..");
const freePort = () => new Promise((res) => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });

(async () => {
  const port = await freePort();
  const vite = spawn("npx", ["vite", "--port", String(port), "--strictPort"], { cwd: root, stdio: "ignore", detached: true });
  const url = `http://localhost:${port}/`;
  for (let i = 0; i < 60; i++) { try { await fetch(url); break; } catch { await new Promise((r) => setTimeout(r, 500)); } }
  const browser = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
  let failed = 0;
  const check = (what, ok, got) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${ok ? "" : ` — got: ${got}`}`); if (!ok) failed++; };
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
    await page.addInitScript({ path: path.join(root, "bench/ui/mock.js") });
    await page.goto(url);
    await page.waitForTimeout(3000);
    const ask = async (from, n) => {
      await page.evaluate(([from, n]) => window.__emit("canvas_request", { req_id: `r${n}`, from, from_label: from, action: "camera_look", params: {} }), [from, n]);
      for (let i = 0; i < 40; i++) {
        const r = await page.evaluate((n) => (window.__responses || []).find((x) => x.reqId === `r${n}`), n);
        if (r) return r.result;
        await page.waitForTimeout(100);
      }
      return "(no answer)";
    };
    const r1 = await ask("Reviewer", 1);
    const frames = await page.evaluate(() => window.__frames || []);
    check("Reviewer (wired) looks and gets a PNG path", /^ok: .*Camera\.png/.test(r1) && frames[0] > 1000, `${r1} / ${frames}`);
    const r2 = await ask("Dev", 2);
    check("Dev (not wired) is refused", /^Error/.test(r2), r2);
    const pill = await page.getByText(/Reviewer looked/).count();
    check("the camera page says who looked", pill > 0, pill);
    await page.getByRole("button", { name: "Cover the camera" }).evaluate((e) => e.click());
    await page.waitForTimeout(300);
    const r3 = await ask("Reviewer", 3);
    check("a covered camera refuses even the wired character", /^Error.*cover/i.test(r3), r3);
  } finally {
    await browser.close();
    try { process.kill(-vite.pid); } catch { vite.kill(); }
  }
  process.exitCode = failed ? 1 : 0;
})();
