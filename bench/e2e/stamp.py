#!/usr/bin/env python3
"""Grava o que um programa escreve no terminal como asciicast v2, com tempos.

    tmux pipe-pane -t SESSAO 'python3 -u bench/e2e/stamp.py LARGURA ALTURA > saida.cast'

Usado pelo bench/e2e/relato.sh para que uma falha do leitor de estado vista no
app real possa ser reproduzida depois com o `turn_replay` (D12). O tempo zero
fica em `saida.cast.t0` (epoch, segundos), para alinhar com outros eventos.
"""
import codecs, json, os, sys, time

w, h = (int(sys.argv[1]), int(sys.argv[2])) if len(sys.argv) > 2 else (120, 40)
t0 = time.time()
out = sys.stdout
try:
    name = os.readlink(f"/proc/self/fd/{out.fileno()}")
    with open(name + ".t0", "w") as f:
        f.write(f"{t0:.6f}\n")
except OSError:
    pass
out.write(json.dumps({"version": 2, "width": w, "height": h}) + "\n")
out.flush()
dec = codecs.getincrementaldecoder("utf-8")(errors="replace")
fd = sys.stdin.fileno()
while True:
    chunk = os.read(fd, 65536)
    if not chunk:
        break
    text = dec.decode(chunk)
    if text:
        out.write(json.dumps([round(time.time() - t0, 4), "o", text]) + "\n")
        out.flush()
