# Vídeo de demonstração

Gravação de uso do app real (Claude Code de verdade), sem texto por cima, para divulgação.

1. `bench/video/preparar.sh`: Xvfb `:78` em 1920x1080, HOME separado em `/tmp/ntv`, o portal fictício
   `perfil.html` servido por `servidor.py` na porta 8765 e o app aberto em tela cheia.
2. Gravar com `ffmpeg -f x11grab -video_size 1920x1080 -framerate 30 -i :78` enquanto se digita a premissa
   (xdotool com `LC_ALL=C.UTF-8` para os acentos), liga "seguir a história" e espera a cena terminar.
3. `python3 bench/video/editar.py BRUTO.mp4 SAIDA.mp4`: cortes, velocidade e zoom suave (`CORTES` no topo,
   em segundos da gravação bruta).

Visto na tomada de 2026-12-02: terminais ficam em branco em zooms intermediários e a câmera pula quando o
leitor de estado pisca; os trechos foram escolhidos para evitar isso.
