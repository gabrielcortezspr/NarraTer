"""Um perfil fictício (Ana Ribeiro) para o vídeo de demonstração: GET / mostra
a página, GET/POST /profile lê e grava o título e o "Sobre" em profile.json."""
import json, sys, os
from http.server import HTTPServer, BaseHTTPRequestHandler
HERE = os.path.dirname(os.path.abspath(__file__))
STORE = sys.argv[2] if len(sys.argv) > 2 else "/tmp/perfil.json"
if not os.path.exists(STORE):
    json.dump({"headline": "Estudante de computação", "about": "Gosto de tecnologia."}, open(STORE, "w"))
class H(BaseHTTPRequestHandler):
    def _send(self, code, body, kind):
        self.send_response(code); self.send_header("Content-Type", kind); self.end_headers(); self.wfile.write(body)
    def do_GET(self):
        if self.path.startswith("/profile"): self._send(200, open(STORE, "rb").read(), "application/json")
        else: self._send(200, open(os.path.join(HERE, "perfil.html"), "rb").read(), "text/html; charset=utf-8")
    def do_POST(self):
        n = int(self.headers.get("Content-Length", 0)); data = json.loads(self.rfile.read(n) or b"{}")
        json.dump(data, open(STORE, "w"), ensure_ascii=False); self._send(200, b"{}", "application/json")
    def log_message(self, *a): pass
HTTPServer(("127.0.0.1", int(sys.argv[1]) if len(sys.argv) > 1 else 8765), H).serve_forever()
