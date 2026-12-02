// A câmera que segue a história (I10), no front real com o backend falso.
//   node bench/ui/follow.cjs
// Liga o seguir, faz o Narrador começar a trabalhar e mede o viewport:
//  1. com a mesa parada, a vista vai até ele;
//  2. logo depois de um clique do narrador, a vista espera a mesa parar;
//  3. mexer na vista à mão desliga o seguir.
const { spawn } = require("child_process");
const path = require("path");
const net = require("net");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "../..");
const freePort = () => new Promise((res) => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });

(async () => {
  const port = await freePort();
  const vite = spawn("npx", ["vite", "--port", String(port), "--strictPort"], { cwd: root, stdio: "ignore", detached: true });
  const url = `http://localhost:${port}/`;
  for (let i = 0; i < 60; i++) { try { await fetch(url); break; } catch { await new Promise((r) => setTimeout(r, 500)); } }
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
  await page.addInitScript(() => { try { localStorage.setItem("narrater.follow", "1"); } catch {} });
  await page.addInitScript({ path: path.join(__dirname, "mock.js") });
  await page.goto(url);
  await page.waitForTimeout(3000);
  const view = () => page.evaluate(() => document.querySelector(".react-flow__viewport").style.transform);
  const status = (id, s) => page.evaluate(([id, s]) => window.__emit("pty_status", { id, status: s }), [id, s]);
  const results = [];

  // 1. Mesa parada há mais de 2,5 s: a vista vai até quem começou
  await page.waitForTimeout(3000);
  let a = await view();
  await status("Narrador", "running");
  await page.waitForTimeout(1500);
  let b = await view();
  results.push(["vai até quem começou a trabalhar", a !== b, `${a} → ${b}`]);

  // 2. O narrador acabou de clicar: a vista espera
  await status("Narrador", "idle");
  await page.waitForTimeout(3500);
  await page.mouse.click(800, 940); // clique na mesa
  a = await view();
  await status("Reviewer", "running");
  await page.waitForTimeout(1000);
  b = await view();
  results.push(["espera enquanto o narrador mexe", a === b, ""]);
  await page.waitForTimeout(3000);
  const c = await view();
  results.push(["e vai depois que a mesa para", b !== c, `${b} → ${c}`]);

  // 3. Mexer na vista à mão (rolar para dar zoom) desliga o seguir
  await page.mouse.move(1500, 120); await page.mouse.wheel(0, -200); await page.waitForTimeout(400);
  const pressed = await page.getByRole("button", { name: "Follow the story" }).getAttribute("aria-pressed");
  results.push(["mexer na vista à mão desliga", pressed === "false", `aria-pressed=${pressed}`]);

  for (const [what, ok, info] of results) console.log(`${ok ? "ok  " : "FALHA"} ${what} ${info}`);
  await browser.close();
  process.kill(-vite.pid);
  process.exit(results.every((r) => r[1]) ? 0 : 1);
})();
