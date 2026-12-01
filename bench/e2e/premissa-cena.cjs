// Primeira metade do E2E da premissa (D35): o front REAL, com o backend falso
// (bench/ui/mock.js), recebe a premissa pelo formulário da cena vazia e clica
// em "Set the scene". Grava a cena que o front salvou com o Diretor ainda com
// a deixa (cue). A segunda metade (premissa.sh) abre essa cena no app real.
//
//   node bench/e2e/premissa-cena.cjs "PREMISSA" PASTA SAIDA.json [modelo]
const { spawn, execSync } = require("child_process");
const path = require("path");
const fs = require("fs");
const net = require("net");

let chromium;
try { ({ chromium } = require("playwright")); } catch {
  ({ chromium } = require(path.join(execSync("npm root -g").toString().trim(), "playwright")));
}
const [premise, folder, outFile, model] = process.argv.slice(2);
const root = path.resolve(__dirname, "../..");
const freePort = () => new Promise((res) => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });

(async () => {
  const port = await freePort();
  const vite = spawn("npx", ["vite", "--port", String(port), "--strictPort"], { cwd: root, stdio: "ignore", detached: true });
  const url = `http://localhost:${port}/`;
  for (let i = 0; i < 60; i++) { try { await fetch(url); break; } catch { await new Promise((r) => setTimeout(r, 500)); } }
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
    await page.addInitScript(() => { window.__MOCK_EMPTY = true; });
    await page.addInitScript({ path: path.join(root, "bench/ui/mock.js") });
    await page.goto(url);
    await page.waitForTimeout(2500);
    await page.getByPlaceholder(/LinkedIn profile/).fill(premise);
    if (model) await page.getByRole("button", { name: model, exact: true }).click();
    await page.locator("input.font-mono").last().fill(folder);
    await page.screenshot({ path: outFile.replace(/\.json$/, "-formulario.png") });
    await page.getByRole("button", { name: "Set the scene" }).click();
    await page.waitForTimeout(2500);
    const saves = await page.evaluate(() => window.__saves || []);
    const staged = saves.map((s) => s.data).find((d) => d.nodes.some((n) => n.cue));
    if (!staged) throw new Error(`nenhuma cena salva com a deixa (${saves.length} gravações)`);
    fs.writeFileSync(outFile, JSON.stringify(staged, null, 1));
    await page.screenshot({ path: outFile.replace(/\.json$/, "-diretor.png") });
    console.log(`cena com o Diretor em ${outFile}`);
  } finally {
    await browser.close();
    try { process.kill(-vite.pid); } catch { vite.kill(); }
  }
})().catch((e) => { console.error(e); process.exit(1); });
