// A câmera que segue a história (I10), no front real com o backend falso.
//   node bench/ui/follow.cjs
// Afasta a vista, liga o seguir e muda os estados dos personagens pelo backend
// falso, medindo o viewport:
//  1. um pisca de 0,5 s não move a câmera; trabalho de verdade, sim (D42);
//  2. logo depois de um clique do narrador, a vista espera a mesa parar (e o
//     clique não desliga o seguir);
//  3. o botão de afastar e rolar a mesa desligam o seguir.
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

  // A mesa vista de longe (personagens pequenos demais para ler): afastar à
  // mão desliga o seguir, e o botão o liga de novo
  const farAway = async () => {
    await page.mouse.move(1500, 120);
    for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, 300); await page.waitForTimeout(120); }
    await page.getByRole("button", { name: "Follow the story" }).click();
    await page.mouse.move(1500, 900);
  };
  await status("Dev", "idle"); // no mock, o Dev começa trabalhando
  await page.waitForTimeout(3500);
  await farAway();

  // 1. Mesa parada há mais de 2,5 s: a vista vai até quem começou
  await page.waitForTimeout(3000);
  let a = await view();
  // Um pisca de 0,5 s (o leitor de estado) não move a câmera (D42)
  await status("Narrador", "running");
  await page.waitForTimeout(500);
  await status("Narrador", "idle");
  await page.waitForTimeout(3500);
  let b = await view();
  results.push(["um pisca não move a câmera", a === b, ""]);
  await status("Narrador", "running");
  await page.waitForTimeout(3500);
  b = await view();
  results.push(["vai até quem começou a trabalhar", a !== b, `${a} → ${b}`]);

  // 2. O narrador acabou de clicar: a vista espera
  await status("Narrador", "idle");
  await page.waitForTimeout(3500);
  await farAway();
  await page.waitForTimeout(3000);
  await page.mouse.click(800, 940); // clique na mesa
  a = await view();
  await status("Reviewer", "running");
  await page.waitForTimeout(1000);
  b = await view();
  results.push(["espera enquanto o narrador mexe", a === b, ""]);
  await page.waitForTimeout(4500);
  const c = await view();
  results.push(["e vai depois que a mesa para", b !== c, `${b} → ${c}`]);

  // 3. Mexer na vista à mão desliga o seguir: o botão de afastar (D42)...
  await page.locator(".react-flow__controls-zoomout").click(); await page.waitForTimeout(400);
  let pressed = await page.getByRole("button", { name: "Follow the story" }).getAttribute("aria-pressed");
  results.push(["o botão de afastar desliga", pressed === "false", `aria-pressed=${pressed}`]);
  // ... e rolar sobre a mesa (longe de qualquer personagem)
  await page.getByRole("button", { name: "Follow the story" }).click();
  await page.mouse.move(380, 900); await page.mouse.wheel(0, -200); await page.waitForTimeout(400);
  pressed = await page.getByRole("button", { name: "Follow the story" }).getAttribute("aria-pressed");
  results.push(["rolar a mesa desliga", pressed === "false", `aria-pressed=${pressed}`]);
  // (o clique na mesa do passo 2 não desligou: senão o passo 3 não teria movido)

  for (const [what, ok, info] of results) console.log(`${ok ? "ok  " : "FALHA"} ${what} ${info}`);
  await browser.close();
  process.kill(-vite.pid);
  process.exit(results.every((r) => r[1]) ? 0 : 1);
})();
