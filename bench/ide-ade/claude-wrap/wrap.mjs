// Chama o Claude Code de verdade com os argumentos que o NarraTer passou e o pedido da rodada como prompt inicial.
import { spawnSync } from "node:child_process";
import fs from "node:fs";

const args = process.argv.slice(2);
if (process.env.AVAL_PEDIDO) args.push(fs.readFileSync(process.env.AVAL_PEDIDO, "utf8"));
const r = spawnSync(process.env.AVAL_CLAUDE ?? "claude.exe", args, { stdio: "inherit" });
process.exit(r.status ?? 1);
