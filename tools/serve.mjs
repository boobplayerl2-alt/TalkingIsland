// Локальный сервер игры на Node.js: то же, что tools/serve.py. Запуск: node tools/serve.mjs [порт]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { exec } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.md': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml' };
const args = process.argv.slice(2), noOpen = args.includes('--no-open');
let port = Number(args.find((a) => /^\d+$/.test(a))) || 8080;
const srv = http.createServer((req, res) => {
  let rel = decodeURIComponent(req.url.split('?')[0]); if (rel.endsWith('/')) rel += 'index.html';
  const file = path.join(ROOT, path.normalize(rel));
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('Нет такого файла'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(res);
});
srv.on('error', (e) => { if (e.code === 'EADDRINUSE' && port < 8100) srv.listen(++port, '127.0.0.1'); else throw e; });
srv.on('listening', () => {
  const url = `http://localhost:${port}/`;
  console.log('Игра открыта по адресу', url, '\nЧтобы остановить, закройте это окно.');
  if (!noOpen) exec(process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`);
});
srv.listen(port, '127.0.0.1');
