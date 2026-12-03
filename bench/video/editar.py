"""Edita a gravação bruta do vídeo de demonstração (bench/video/README.md):
trechos com velocidade e zoom suave (zoompan sobre a imagem em 2x, para não
tremer), concatenados em 1920x1080 a 30 fps.

  python3 bench/video/editar.py BRUTO.mp4 SAIDA.mp4

Cada trecho: (início, fim, velocidade, (zoom0, cx0, cy0), (zoom1, cx1, cy1)),
centro em píxels da tela 1920x1080."""
import subprocess, sys, os, tempfile

BRUTO, SAIDA = sys.argv[1], sys.argv[2]
FULL = (1.0, 960, 540)
# Tomada 4 (2026-12-03, D42: nomes na mesa, fios de pena, câmera que voa)
CORTES = [
    # a premissa sendo digitada, de perto
    (4.7, 10.7, 1.4, (1.75, 1092, 470), (1.75, 1092, 470)),
    # modelo, pasta e "Set the scene", abrindo para a mesa
    (10.7, 16.0, 1.6, (1.75, 1000, 560), FULL),
    # o Diretor trabalha (a câmera já o segue)
    (16.5, 33.0, 4.0, FULL, (1.1, 960, 520)),
    # o elenco entra em cena e a pena escreve os fios
    (33.6, 42.0, 1.2, FULL, (1.3, 1000, 560)),
    # o Dev escreve na página
    (42.0, 56.0, 3.0, FULL, (1.15, 1000, 600)),
    # o Revisor confere
    (56.0, 76.0, 5.0, FULL, FULL),
    # a fala que falha fica vermelha; o Diretor relata
    (76.0, 90.0, 2.8, FULL, (1.1, 1100, 560)),
    # a mesa inteira e a espiada no Dev
    (105.5, 111.6, 1.5, FULL, (1.6, 420, 560)),
    # a página do Dev
    (112.0, 117.6, 1.6, FULL, (1.45, 1600, 420)),
    # the story so far
    (118.4, 123.6, 1.4, (1.3, 1500, 500), (1.3, 1500, 500)),
    # vista geral e a Noite
    (124.2, 132.0, 1.5, (1.15, 1060, 560), FULL),
]

def ease(p):
    return f"(({p})*({p})*(3-2*({p})))"

tmp = tempfile.mkdtemp()
parts = []
for i, (a, b, speed, (z0, x0, y0), (z1, x1, y1)) in enumerate(CORTES):
    n = max(1, round((b - a) / speed * 30))
    p = ease(f"min(on/{n - 1 if n > 1 else 1},1)")
    z = f"{z0}+({z1}-{z0})*{p}"
    cx = f"2*({x0}+({x1}-{x0})*{p})"
    cy = f"2*({y0}+({y1}-{y0})*{p})"
    vf = (
        f"trim=start={a}:end={b},setpts=(PTS-STARTPTS)/{speed},fps=30,"
        f"scale=3840:2160:flags=lanczos,"
        f"zoompan=z='{z}':x='max(0,min(iw-iw/zoom,{cx}-iw/zoom/2))':y='max(0,min(ih-ih/zoom,{cy}-ih/zoom/2))'"
        f":d=1:s=1920x1080:fps=30,setsar=1"
    )
    out = os.path.join(tmp, f"p{i:02d}.mp4")
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", BRUTO, "-vf", vf, "-frames:v", str(n), "-an",
                    "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", out], check=True)
    parts.append(out)
    print(f"trecho {i}: {a}-{b}s a {speed}x -> {n / 30:.1f}s", flush=True)

lista = os.path.join(tmp, "lista.txt")
open(lista, "w").write("".join(f"file '{p}'\n" for p in parts))
total = sum(max(1, round((b - a) / s * 30)) for a, b, s, *_ in CORTES) / 30
subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "concat", "-safe", "0", "-i", lista,
                "-vf", f"fade=in:st=0:d=0.4,fade=out:st={total - 0.6:.2f}:d=0.6",
                "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", SAIDA], check=True)
print(f"{SAIDA}: {total:.1f}s")
