// Um personagem entrando em cena (D42), no front real com o backend falso.
//   node bench/ui/entrada.cjs [saida]
// O Narrador recruta "Writer" (canvas_request, como faz a CLI) com o seguir
// ligado. Grava o vídeo da tela e tira quadros durante a entrada: a página
// subindo, o nome escrito, o fio escrito pela pena e a câmera voando até lá.
// Confere que o fio novo nasce com a máscara da pena e que ela some depois.
const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");
const net = require("net");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "../..");
const out = path.resolve(process.argv[2] || "/tmp/narrater-ui/entrada");
fs.mkdirSync(out, { recursive: true });
const freePort = () => new Promise((res) => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });

(async () => {
  const port = await freePort();
  const vite = spawn("npx", ["vite", "--port", String(port), "--strictPort"], { cwd: root, stdio: "ignore", detached: true });
  const url = `http://localhost:${port}/`;
  for (let i = 0; i < 60; i++) { try { await fetch(url); break; } catch { await new Promise((r) => setTimeout(r, 500)); } }
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 960 }, recordVideo: { dir: out, size: { width: 1600, height: 960 } } });
  const page = await ctx.newPage();
  await page.addInitScript(() => { try { localStorage.setItem("narrater.follow", "1"); } catch {} });
  await page.addInitScript({ path: path.join(__dirname, "mock.js") });
  await page.goto(url);
  await page.waitForTimeout(6000);
  const results = [];

  await page.evaluate(() => window.__emit("canvas_request", {
    req_id: "r1", from: "Narrador", from_label: "Narrador", action: "recruit",
    params: { name: "Writer", preset: "claude" },
  }));
  const shots = [150, 450, 800, 1200, 1700, 2400, 3400];
  let t = 0;
  let masked = false;
  for (const at of shots) {
    await page.waitForTimeout(at - t); t = at;
    await page.screenshot({ path: path.join(out, `t${String(at).padStart(4, "0")}.png`) });
    masked = masked || (await page.evaluate(() => document.querySelectorAll("mask[id$='-pen']").length > 0));
  }
  results.push(["o fio novo nasce escrito pela pena", masked, ""]);
  await page.waitForTimeout(1500);
  const left = await page.evaluate(() => document.querySelectorAll("mask[id$='-pen']").length);
  results.push(["e a pena some depois", left === 0, `máscaras=${left}`]);
  const nodes = await page.evaluate(() => document.querySelectorAll(".react-flow__node-terminal").length);
  results.push(["o recruta está na mesa", nodes === 4, `personagens=${nodes}`]);

  for (const [what, ok, info] of results) console.log(`${ok ? "ok  " : "FALHA"} ${what} ${info}`);
  await ctx.close();
  await browser.close();
  process.kill(-vite.pid);
  console.log(`quadros e vídeo em ${out}`);
  process.exit(results.every((r) => r[1]) ? 0 : 1);
})();
