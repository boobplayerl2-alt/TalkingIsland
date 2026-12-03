#!/usr/bin/env python3
"""Локальный сервер игры: раздаёт папку проекта и открывает игру в браузере.
Запуск: python tools/serve.py [порт]. Обычно запускается через start.bat."""
import http.server, os, socketserver, sys, threading, webbrowser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
         '.json': 'application/json', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
         '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.md': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml'}


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def guess_type(self, path):                 # в Windows тип .js иногда записан в реестре неверно, поэтому таблица своя
        return TYPES.get(os.path.splitext(path)[1].lower(), 'application/octet-stream')

    def end_headers(self):                      # без кэша: правка в файле видна после обновления страницы
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, *a):
        pass


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True


port = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
for p in range(port, port + 20):
    try:
        srv = Server(('127.0.0.1', p), Handler)
        break
    except OSError:
        continue
else:
    sys.exit('Не нашлось свободного порта')
url = 'http://localhost:%d/' % p
print('Игра открыта по адресу', url)
print('Чтобы остановить, закройте это окно.')
if '--no-open' not in sys.argv:
    threading.Timer(0.6, lambda: webbrowser.open(url)).start()
try:
    srv.serve_forever()
except KeyboardInterrupt:
    pass
