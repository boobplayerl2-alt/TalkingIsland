// ============================================================================
//  СЕРВЕР ИГРЫ для игры по сети. Шаг 1: раздаёт файлы игры, проверяет логины, хранит героев на сервере.
//  Шаг 2: общий мир по WebSocket (/ws): игроки видят друг друга и пишут в чат. Бой пока у каждого свой.
//  Без зависимостей: нужен только Node.js 18 или новее.
//
//  Запуск:   node server/server.mjs            (порт 8090; другой: PORT=9000 node server/server.mjs)
//            За туннелем или прокси добавьте TRUST_PROXY=1, иначе защита от подбора пароля считает всех одним адресом.
//  Игроки:   node server/users.mjs add имя     (создаёт логин и печатает пароль), list, passwd, remove
//
//  Данные лежат в server/data/ (в git не попадают): users.json — логины с хешами паролей,
//  saves/<логин>.json — список героев и их сохранения, saves/<логин>.bak.json — предыдущая запись.
//  Клиентская часть: js/net.js. Локальный запуск через start.bat этот сервер не использует и работает как раньше.
// ============================================================================
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
import { checkPassword, loadUsers, DATA } from './users.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PORT = Number(process.env.PORT) || 8090;
const SAVES = path.join(DATA, 'saves');
fs.mkdirSync(SAVES, { recursive: true });

// Что отдаётся наружу. Всё остальное (git, инструменты, данные сервера, купленная коллекция моделей, музыка) закрыто.
const OPEN = [/^\/index\.html$/, /^\/stream\.png$/, /^\/(js|css|models|vendor|art)\//, /^\/SoundPack\/(?!Music\/)/];
const CLOSED = [/\/\./, /^\/js\/kaykit-/, /^\/css\/kaykit-/];             // скрытые файлы и локальные каталоги коллекции
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const LONG = new Set(['.glb', '.wav', '.ogg', '.mp3', '.png', '.jpg', '.webp', '.woff2']);       // модели и звук браузер может держать у себя

// ----- сессии: живут в памяти сервера, после перезапуска игроки входят заново -----
const SESSION_MS = 12 * 3600 * 1000;
const sessions = new Map();                                  // токен → { name, until }
const boardAt = new Map();                                   // логин → время последней записи в общий рейтинг
const sessionOf = (req) => {
  const token = /^Bearer ([a-f0-9]{48})$/.exec(req.headers.authorization || '')?.[1], s = token && sessions.get(token);
  if (!s) return null;
  if (s.until < Date.now()) { sessions.delete(token); return null; }
  s.until = Date.now() + SESSION_MS;
  return { token, name: s.name };
};
// ----- защита от подбора пароля: не больше восьми попыток за пять минут с одного адреса -----
const tries = new Map();
// За туннелем или прокси все запросы приходят с одного адреса; настоящий адрес лежит в заголовке.
// Верить заголовку можно, только когда сервер недоступен снаружи напрямую: запускайте тогда с TRUST_PROXY=1.
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const ipOf = (req) => String((TRUST_PROXY && (req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'])) || req.socket.remoteAddress || '').split(',')[0].trim();
function tooMany(ip) {
  const now = Date.now(), list = (tries.get(ip) || []).filter((t) => now - t < 300000);
  list.push(now); tries.set(ip, list);
  return list.length > 8;
}
setInterval(() => {
  const now = Date.now();
  for (const [k, s] of sessions) if (s.until < now) sessions.delete(k);
  for (const [k, list] of tries) if (!list.some((t) => now - t < 300000)) tries.delete(k);
}, 60000).unref();

// ----- сохранения игрока: набор строк localStorage, разрешены только ключи списка героев и сохранений -----
const KEY_OK = /^talking-island-(roster-v1|stash-v1|save-v1(:[a-z0-9]{1,16})?)$/;
const MAX_STATE = 600 * 1024, MAX_KEYS = 12;
const saveFile = (name) => path.join(SAVES, `${name}.json`);
function readState(name) {
  try { const d = JSON.parse(fs.readFileSync(saveFile(name), 'utf8')); if (d && typeof d.keys === 'object') return d; } catch { /* файла ещё нет */ }
  return { rev: 0, keys: {} };
}
function writeState(name, keys) {
  const clean = {};
  for (const [k, v] of Object.entries(keys || {})) if (KEY_OK.test(k) && typeof v === 'string') clean[k] = v;
  if (Object.keys(clean).length > MAX_KEYS) throw new Error('слишком много записей');
  const prev = readState(name), next = { rev: prev.rev + 1, at: new Date().toISOString(), keys: clean };
  const file = saveFile(name), tmp = `${file}.${process.pid}.tmp`;
  if (fs.existsSync(file)) fs.copyFileSync(file, path.join(SAVES, `${name}.bak.json`));
  fs.writeFileSync(tmp, JSON.stringify(next));
  fs.renameSync(tmp, file);                                  // запись целиком или никак
  return next.rev;
}

// ----- общий рейтинг осады: лучшие забеги всех игроков сервера (server/data/board.json) -----
const BOARD = path.join(DATA, 'board.json'), BOARD_MAX = 300;
const TIER_IDS = new Set(['normal', 'heroic', 'nightmare']), TIER_K = { normal: 1, heroic: 1.6, nightmare: 2.4 };
function readBoard() { try { const d = JSON.parse(fs.readFileSync(BOARD, 'utf8')); return Array.isArray(d) ? d : []; } catch { return []; } }
function addBoard(login, r) {
  const tier = TIER_IDS.has(r.tier) ? r.tier : 'normal';
  const rec = {
    login, hero: String(r.hero ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16) || login,
    cls: /^[a-z_]{1,20}$/.test(r.cls || '') ? r.cls : 'berserker', tier,
    waves: Math.max(0, Math.min(10, r.waves | 0)), won: !!r.won, time: Math.max(0, Math.min(36000, r.time | 0)), kills: Math.max(0, Math.min(2000, r.kills | 0)),
    keep: Math.max(0, Math.min(1, +r.keep || 0)), gate: Math.max(0, Math.min(1, +r.gate || 0)), grade: /^[SABCD]$/.test(r.grade) ? r.grade : 'D',
    score: Math.max(0, Math.min(Math.round(2000 * TIER_K[tier]), r.score | 0)), duo: r.duo ? String(r.duo).slice(0, 16) : null, date: Date.now(),
  };
  if (!rec.waves) return { place: null };
  const list = readBoard(); list.push(rec); list.sort((a, b) => b.score - a.score || a.time - b.time);
  const top = list.slice(0, BOARD_MAX), place = top.indexOf(rec);
  const tmp = `${BOARD}.${process.pid}.tmp`; fs.writeFileSync(tmp, JSON.stringify(top)); fs.renameSync(tmp, BOARD);
  return { place: place >= 0 ? place + 1 : null, total: top.length };
}

// ----- рейтинг Бездны (js/rogue.js): сколько комнат пройдено за забег, из 18 (server/data/rogue.json) -----
const ROGUE = path.join(DATA, 'rogue.json'), rogueAt = new Map();
function readRogue() { try { const d = JSON.parse(fs.readFileSync(ROGUE, 'utf8')); return Array.isArray(d) ? d : []; } catch { return []; } }
function addRogue(login, r) {
  const rec = {
    login, hero: String(r.hero ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16) || login,
    cls: /^[a-z_]{1,20}$/.test(r.cls || '') ? r.cls : 'berserker', hlv: Math.max(1, Math.min(99, r.hlv | 0)),
    depth: Math.max(0, Math.min(18, r.depth | 0)), win: r.win && (r.depth | 0) >= 18 ? 1 : 0, time: Math.max(0, Math.min(36000, r.time | 0)), date: Date.now(),
    asc: Math.max(0, Math.min(5, r.asc | 0)), ...(/^\d{4}-W\d{2}$/.test(r.week || '') ? { week: r.week, asc: 0 } : {}),      // ступень глубины; week — «Забег недели»
  };
  if (!rec.depth) return { place: null };
  const order = (a, b) => (b.asc || 0) - (a.asc || 0) || b.depth - a.depth || a.time - b.time;
  // недельные забеги хранятся рядом с обычными; место считается среди своих (та же неделя или обычные)
  const list = readRogue(); list.push(rec); list.sort(order);
  const top = list.slice(0, BOARD_MAX * 2), place = top.filter((x) => x.week === rec.week).indexOf(rec);
  const tmp = `${ROGUE}.${process.pid}.tmp`; fs.writeFileSync(tmp, JSON.stringify(top)); fs.renameSync(tmp, ROGUE);
  return { place: place >= 0 ? place + 1 : null, total: top.length };
}

// ----- рейтинг разломов: самый глубокий пройденный уровень (server/data/rifts.json) -----
const RIFTS = path.join(DATA, 'rifts.json'), riftAt = new Map();
function readRifts() { try { const d = JSON.parse(fs.readFileSync(RIFTS, 'utf8')); return Array.isArray(d) ? d : []; } catch { return []; } }
function addRift(login, r) {
  const rec = {
    login, hero: String(r.hero ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16) || login,
    cls: /^[a-z_]{1,20}$/.test(r.cls || '') ? r.cls : 'berserker', hlv: Math.max(1, Math.min(99, r.hlv | 0)),
    level: Math.max(0, Math.min(200, r.level | 0)), time: Math.max(0, Math.min(36000, r.time | 0)), date: Date.now(),
  };
  if (!rec.level) return { place: null };
  const list = readRifts(); list.push(rec); list.sort((a, b) => b.level - a.level || a.time - b.time);
  const top = list.slice(0, BOARD_MAX), place = top.indexOf(rec);
  const tmp = `${RIFTS}.${process.pid}.tmp`; fs.writeFileSync(tmp, JSON.stringify(top)); fs.renameSync(tmp, RIFTS);
  return { place: place >= 0 ? place + 1 : null, total: top.length };
}

const send = (res, code, body) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0; const parts = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new Error('слишком большой запрос')); req.destroy(); } else parts.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(parts).toString('utf8') || '{}')); } catch { reject(new Error('не JSON')); } });
    req.on('error', reject);
  });
}

async function api(req, res, url) {
  if (url === '/api/login' && req.method === 'POST') {
    const ip = ipOf(req);
    if (tooMany(ip)) return send(res, 429, { error: 'Слишком много попыток. Подождите пять минут.' });
    const { name, password } = await readBody(req, 2048);
    const login = String(name || '').trim().toLowerCase();
    if (!checkPassword(loadUsers(), login, String(password || ''))) { console.log(new Date().toISOString(), 'отказ во входе:', login.slice(0, 24), ip); return send(res, 401, { error: 'Неверный логин или пароль' }); }
    const token = crypto.randomBytes(24).toString('hex');
    sessions.set(token, { name: login, until: Date.now() + SESSION_MS });
    tries.delete(ip);
    console.log(new Date().toISOString(), 'вошёл:', login);
    return send(res, 200, { token, name: login });
  }
  const who = sessionOf(req);
  if (!who) return send(res, 401, { error: 'Нужно войти заново' });
  if (url === '/api/state' && req.method === 'GET') return send(res, 200, readState(who.name));
  if (url === '/api/state' && req.method === 'PUT') {
    const { keys } = await readBody(req, MAX_STATE);
    return send(res, 200, { rev: writeState(who.name, keys) });
  }
  if (url === '/api/logout' && req.method === 'POST') { sessions.delete(who.token); return send(res, 200, {}); }
  if (url === '/api/board' && req.method === 'GET') return send(res, 200, { board: readBoard().slice(0, 100).map(({ login, ...r }) => r) });
  if (url === '/api/board' && req.method === 'POST') {
    const now = Date.now(), last = boardAt.get(who.name) || 0;
    if (now - last < 20000) return send(res, 429, { error: 'Слишком часто' });          // забег длится минуты: чаще раза в 20 секунд не бывает
    boardAt.set(who.name, now);
    return send(res, 200, addBoard(who.name, await readBody(req, 4096)));
  }
  if (url === '/api/rifts' && req.method === 'GET') return send(res, 200, { board: readRifts().slice(0, 100).map(({ login, ...r }) => r) });
  if (url === '/api/rifts' && req.method === 'POST') {
    const now = Date.now(), last = riftAt.get(who.name) || 0;
    if (now - last < 20000) return send(res, 429, { error: 'Слишком часто' });
    riftAt.set(who.name, now);
    return send(res, 200, addRift(who.name, await readBody(req, 2048)));
  }
  if (url === '/api/rogue' && req.method === 'GET') return send(res, 200, { board: readRogue().slice(0, 300).map(({ login, ...r }) => r) });
  if (url === '/api/rogue' && req.method === 'POST') {
    const now = Date.now(), last = rogueAt.get(who.name) || 0;
    if (now - last < 20000) return send(res, 429, { error: 'Слишком часто' });
    rogueAt.set(who.name, now);
    return send(res, 200, addRogue(who.name, await readBody(req, 2048)));
  }
  return send(res, 404, { error: 'Нет такого запроса' });
}

function page(res) {                                         // страница игры с отметкой «игра идёт через сервер»
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').replace('<head>', '<head>\n<meta name="talking-island-online" content="1">');
  res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
  res.end(html);
}
function file(req, res, url) {
  let rel;
  try { rel = decodeURIComponent(url); } catch { rel = ''; }
  if (rel === '/' || rel === '/index.html') return page(res);
  const full = path.join(ROOT, path.normalize(rel));
  if (!rel || rel.includes('\0') || !full.startsWith(ROOT + path.sep) || !OPEN.some((r) => r.test(rel)) || CLOSED.some((r) => r.test(rel))) { res.writeHead(404); return res.end('Нет такого файла'); }
  fs.stat(full, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); return res.end('Нет такого файла'); }
    const ext = path.extname(full).toLowerCase(), tag = `"${st.size}-${Math.round(st.mtimeMs)}"`;
    const head = { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', ETag: tag, 'Cache-Control': LONG.has(ext) ? 'public, max-age=3600' : 'no-cache' };
    if (req.headers['if-none-match'] === tag) { res.writeHead(304, head); return res.end(); }
    res.writeHead(200, { ...head, 'Content-Length': st.size });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(full).on('error', () => res.destroy()).pipe(res);
  });
}

const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  if (url.startsWith('/api/')) return api(req, res, url).catch((err) => { if (!res.headersSent) send(res, 400, { error: String(err.message || err) }); });
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  file(req, res, url);
});
// ============================================================================
//  ОБЩИЙ МИР (шаг 2). Свой разбор WebSocket: только короткие текстовые сообщения в JSON.
//  От игрока:  hello { token, name, cls, level } · p { x, z, r, s, d } (место, поворот, состояние, d=1 в подземелье)
//              me { level } · chat { text }
//              room { op: create | join | leave, code } · rm { d } — комната на двоих для совместной осады: d уходит напарнику как есть
//  Игроку:     welcome { id, players } · join { player } · leave { id } · snap { p: [[id, x, z, r, s], …] } десять раз в секунду
//              chat { id, name, text } · kick (тот же логин вошёл с другого устройства)
//              room { op: created | joined | left | error, code, host, guest, text } · rm { d } — от напарника
//  Место игрока пока сообщает сам клиент; сервер проверяет только формат. Движение и бой переедут на сервер на шаге 3.
// ============================================================================
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11', MAX_FRAME = 16384;      // снимок совместной осады с сорока врагами — около 2 КБ
const players = new Map();                                   // id → игрок
let nextId = 1;
const STATES = new Set(['i', 'r', 'a', 'd']);                // стоит, бежит, бьёт, пал
const clean = (text, max) => String(text ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, max);

function frame(text) {                                       // текстовый кадр от сервера: без маски
  const body = Buffer.from(text, 'utf8'), n = body.length;
  const head = n < 126 ? Buffer.from([0x81, n]) : n < 65536 ? Buffer.from([0x81, 126, n >> 8, n & 255]) : Buffer.concat([Buffer.from([0x81, 127, 0, 0, 0, 0]), Buffer.from([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255])]);
  return Buffer.concat([head, body]);
}
const sendTo = (c, msg) => { if (!c.socket.destroyed) c.socket.write(frame(JSON.stringify(msg))); };
const publicOf = (p) => ({ id: p.id, name: p.name, cls: p.cls, level: p.level });
function broadcast(msg, except) { const f = frame(JSON.stringify(msg)); for (const p of players.values()) if (p !== except && !p.conn.socket.destroyed) p.conn.socket.write(f); }
function drop(c, why) {
  if (c.closed) return;
  c.closed = true;
  if (c.player) leaveRoom(c.player);
  if (c.player && players.get(c.player.id) === c.player) { players.delete(c.player.id); broadcast({ t: 'leave', id: c.player.id }); console.log(new Date().toISOString(), 'вышел из мира:', c.player.login, why || ''); }
  c.socket.destroy();
}

// ----- комнаты на двоих: хозяин ведёт бой, сервер только пересылает сообщения напарнику -----
const rooms = new Map();                                      // код → { code, host, guest }
const ROOM_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function leaveRoom(p) {
  const r = p.room && rooms.get(p.room);
  p.room = null;
  if (!r) return;
  const mate = r.host === p ? r.guest : r.host;
  if (mate) { mate.room = null; sendTo(mate.conn, { t: 'room', op: 'left', code: r.code }); }
  rooms.delete(r.code);
}
function onRoom(p, m) {
  if (m.op === 'create') {
    leaveRoom(p);
    let code; do { code = Array.from({ length: 4 }, () => ROOM_ABC[crypto.randomInt(ROOM_ABC.length)]).join(''); } while (rooms.has(code));
    rooms.set(code, { code, host: p, guest: null }); p.room = code;
    sendTo(p.conn, { t: 'room', op: 'created', code });
  } else if (m.op === 'join') {
    const code = String(m.code || '').toUpperCase().slice(0, 6), r = rooms.get(code);
    if (!r || r.guest || r.host === p) return sendTo(p.conn, { t: 'room', op: 'error', text: !r ? 'Комнаты с таким кодом нет' : 'Комната уже занята' });
    leaveRoom(p);
    r.guest = p; p.room = code;
    const msg = { t: 'room', op: 'joined', code, host: publicOf(r.host), guest: publicOf(p) };
    sendTo(r.host.conn, { ...msg, me: 'host' }); sendTo(p.conn, { ...msg, me: 'guest' });
  } else if (m.op === 'leave') leaveRoom(p);
}

function onMessage(c, text) {
  if (++c.count > 60) return drop(c, 'слишком много сообщений');      // счётчик обнуляется раз в секунду
  let m;
  try { m = JSON.parse(text); } catch { return drop(c, 'не JSON'); }
  if (!m || typeof m !== 'object') return drop(c, 'не сообщение');
  if (!c.player) {
    if (m.t !== 'hello') return drop(c, 'нет приветствия');
    const s = /^[a-f0-9]{48}$/.test(m.token || '') && sessions.get(m.token);
    if (!s || s.until < Date.now()) return drop(c, 'вход устарел');
    for (const old of players.values()) if (old.login === s.name) { sendTo(old.conn, { t: 'kick' }); drop(old.conn, 'вошёл с другого устройства'); }
    const p = { id: nextId++, login: s.name, name: clean(m.name, 16) || s.name, cls: /^[a-z_]{1,20}$/.test(m.cls || '') ? m.cls : 'berserker', level: Math.max(1, Math.min(99, m.level | 0)), x: 0, z: 0, r: 0, s: 'i', d: 1, conn: c, chatAt: 0 };
    c.player = p;
    sendTo(c, { t: 'welcome', id: p.id, players: [...players.values()].map(publicOf) });
    players.set(p.id, p);
    broadcast({ t: 'join', player: publicOf(p) }, p);
    console.log(new Date().toISOString(), 'вошёл в мир:', p.login, `«${p.name}»`, `игроков: ${players.size}`);
    return;
  }
  const p = c.player;
  if (m.t === 'p') {
    if (![m.x, m.z, m.r].every(Number.isFinite) || Math.abs(m.x) > 5000 || Math.abs(m.z) > 5000) return;
    p.x = Math.round(m.x * 100) / 100; p.z = Math.round(m.z * 100) / 100; p.r = Math.round(m.r * 100) / 100;
    p.s = STATES.has(m.s) ? m.s : 'i'; p.d = m.d ? 1 : 0;
  } else if (m.t === 'me') {
    p.level = Math.max(1, Math.min(99, m.level | 0));
    broadcast({ t: 'join', player: publicOf(p) }, p);        // то же сообщение обновляет сведения об игроке
  } else if (m.t === 'room') onRoom(p, m);
  else if (m.t === 'rm') {
    const r = p.room && rooms.get(p.room), mate = r && (r.host === p ? r.guest : r.host);
    if (mate && m.d && typeof m.d === 'object') sendTo(mate.conn, { t: 'rm', d: m.d });
  } else if (m.t === 'chat') {
    const text = clean(m.text, 200), now = Date.now();
    if (!text || now - p.chatAt < 700) return;
    p.chatAt = now;
    broadcast({ t: 'chat', id: p.id, name: p.name, text }, p);
  }
}

function onData(c, chunk) {
  c.buf = c.buf.length ? Buffer.concat([c.buf, chunk]) : chunk;
  while (c.buf.length >= 2) {
    const b0 = c.buf[0], b1 = c.buf[1], op = b0 & 15;
    let len = b1 & 127, at = 2;
    if (!(b1 & 128) || len === 127 || !(b0 & 128)) return drop(c, 'неподдерживаемый кадр');      // без маски, слишком длинный или разбитый на части
    if (len === 126) { if (c.buf.length < 4) return; len = c.buf.readUInt16BE(2); at = 4; }
    if (len > MAX_FRAME) return drop(c, 'слишком длинное сообщение');
    if (c.buf.length < at + 4 + len) return;
    const mask = c.buf.subarray(at, at + 4), body = Buffer.from(c.buf.subarray(at + 4, at + 4 + len));
    for (let i = 0; i < len; i++) body[i] ^= mask[i & 3];
    c.buf = c.buf.subarray(at + 4 + len);
    if (op === 1) onMessage(c, body.toString('utf8'));
    else if (op === 8) return drop(c);
    else if (op === 9) c.socket.write(Buffer.concat([Buffer.from([0x8a, body.length]), body]));      // ответ на проверку связи
    else if (op !== 10) return drop(c, 'неизвестный кадр');
    if (c.closed) return;
  }
}

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'], origin = req.headers.origin;
  let sameSite = true;
  try { if (origin) sameSite = new URL(origin).host === req.headers.host; } catch { sameSite = false; }
  if ((req.url || '').split('?')[0] !== '/ws' || String(req.headers.upgrade).toLowerCase() !== 'websocket' || !key || !sameSite || players.size >= 200) { socket.destroy(); return; }
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${crypto.createHash('sha1').update(key + WS_GUID).digest('base64')}\r\n\r\n`);
  socket.setNoDelay(true);
  const c = { socket, buf: Buffer.alloc(0), player: null, count: 0, closed: false };
  socket.on('data', (chunk) => { try { onData(c, chunk); } catch (err) { drop(c, String(err.message || err)); } });
  socket.on('close', () => drop(c));
  socket.on('error', () => drop(c));
  setTimeout(() => { if (!c.player) drop(c, 'нет приветствия'); }, 8000).unref();
});
setInterval(() => {                                          // снимок мира: каждому — все остальные, кто не в подземелье
  const out = [];
  for (const p of players.values()) if (!p.d) out.push([p.id, p.x, p.z, p.r, p.s]);
  for (const p of players.values()) sendTo(p.conn, { t: 'snap', p: out.filter((o) => o[0] !== p.id) });
}, 100).unref();
setInterval(() => { for (const p of players.values()) p.conn.count = 0; }, 1000).unref();

server.listen(PORT, () => {
  const n = Object.keys(loadUsers()).length;
  console.log(`Сервер «Говорящий Остров» слушает порт ${PORT}. Локально: http://localhost:${PORT}/`);
  console.log(n ? `Игроков с логинами: ${n}.` : 'Игроков пока нет. Добавьте: node server/users.mjs add имя');
});
