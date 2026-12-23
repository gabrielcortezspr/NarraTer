// Junta as rodadas da avaliação (rodar.mjs) numa tabela por braço e compara cada ADE com o terminal puro (b1).
//
// Uso: node bench/ide-ade/agregar.mjs [PASTA_DAS_RODADAS]   (padrão: AVAL_RUNS ou %TEMP%\narrater-aval)
// Rodadas r0 são piloto e ficam de fora. Saída: Markdown na saída padrão e resultados.json ao lado das rodadas.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const RUNS = process.argv[2] ?? process.env.AVAL_RUNS ?? path.join(os.tmpdir(), "narrater-aval");
const NOMES = { b1: "B1 terminal puro", b2: "B2 T3 Code", b3: "B3 Orca", b4: "B4 NarraTer" };

const rodadas = fs.readdirSync(RUNS)
  .filter((d) => /^b\d-r[1-9]\d*$/.test(d) && fs.existsSync(path.join(RUNS, d, "rodada.json")))
  .map((d) => JSON.parse(fs.readFileSync(path.join(RUNS, d, "rodada.json"), "utf8")));

const mediana = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
// Delta de Cliff: P(x > y) − P(x < y), de −1 a 1; |d| ≥ 0,474 é efeito grande (Romano et al., 2006)
const cliff = (xs, ys) => {
  let maior = 0, menor = 0;
  for (const x of xs) for (const y of ys) { if (x > y) maior++; else if (x < y) menor++; }
  return (maior - menor) / (xs.length * ys.length);
};

const metricas = {
  oculto: (r) => r.oculto_ok,
  duracao_min: (r) => r.duracao_s / 60,
  processados_mil: (r) => r.tokens.processados / 1000,
  saida_mil: (r) => r.tokens.saida / 1000,
};

const porBraco = {};
for (const r of rodadas) (porBraco[r.braco] ??= []).push(r);
const fmt = (x, c = 1) => x.toLocaleString("pt-BR", { maximumFractionDigits: c, minimumFractionDigits: c });

const linhas = ["| Braço | n | Escondidos (de 46) | Tempo (min) | Tokens processados (mil) | Saída (mil) | Concluiu |", "|---|---|---|---|---|---|---|"];
const resumo = {};
for (const b of Object.keys(NOMES).filter((b) => porBraco[b])) {
  const rs = porBraco[b];
  const med = Object.fromEntries(Object.entries(metricas).map(([k, f]) => [k, mediana(rs.map(f))]));
  const faixa = (f) => `${fmt(Math.min(...rs.map(f)))}–${fmt(Math.max(...rs.map(f)))}`;
  resumo[b] = { n: rs.length, mediana: med, rodadas: rs.map((r) => ({ rep: r.rep, motivo: r.motivo, oculto: r.oculto_ok, duracao_s: r.duracao_s, tokens: r.tokens })) };
  linhas.push(`| ${NOMES[b]} | ${rs.length} | ${fmt(med.oculto, 0)} (${faixa(metricas.oculto)}) | ${fmt(med.duracao_min)} (${faixa(metricas.duracao_min)}) | ` +
    `${fmt(med.processados_mil, 0)} (${faixa(metricas.processados_mil)}) | ${fmt(med.saida_mil)} | ${rs.filter((r) => r.motivo === "concluiu").length}/${rs.length} |`);
}
linhas.push("", "Delta de Cliff contra o B1 (positivo = maior que no terminal puro):", "",
  "| Braço | Escondidos | Tempo | Tokens processados |", "|---|---|---|---|");
for (const b of ["b2", "b3", "b4"].filter((b) => porBraco[b] && porBraco.b1)) {
  const d = (f) => fmt(cliff(porBraco[b].map(f), porBraco.b1.map(f)), 2);
  linhas.push(`| ${NOMES[b]} | ${d(metricas.oculto)} | ${d(metricas.duracao_min)} | ${d(metricas.processados_mil)} |`);
}
fs.writeFileSync(path.join(RUNS, "resultados.json"), JSON.stringify(resumo, null, 1));
// Uma linha por rodada para os gráficos (pgfplots) da apresentação e do relatório
const dados = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, "$1")), "../../docs/relatorios/dados");
const csv = ["braco,x,rep,motivo,oculto,proprios,minutos,processados_mil,saida_mil"];
for (const r of [...rodadas].sort((a, b) => a.braco.localeCompare(b.braco) || a.rep - b.rep))
  csv.push([r.braco, Number(r.braco.slice(1)) - 1, r.rep, r.motivo.replace(/ /g, "_"), r.oculto_ok, r.proprios_ok,
    (r.duracao_s / 60).toFixed(2), (r.tokens.processados / 1000).toFixed(0), (r.tokens.saida / 1000).toFixed(1)].join(","));
fs.writeFileSync(path.join(dados, "aval-ide-ade.csv"), csv.join("\n") + "\n");
console.log(linhas.join("\n"));
