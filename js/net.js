// ============================================================================
//  СЕТЬ, шаг 1: вход по логину и хранение героев на сервере (server/server.mjs).
//  Когда игра открыта через игровой сервер, тот добавляет в страницу отметку <meta name="talking-island-online">.
//  Без неё (start.bat, tools/serve.*) модуль ничего не делает и игра работает как раньше, с героями в браузере.
//
//  Движок и зал героев по-прежнему читают и пишут localStorage. Этот модуль после входа кладёт туда героев
//  игрока с сервера, а потом раз в 15 секунд и при закрытии вкладки отправляет изменения обратно.
//  Одновременная игра одного логина с двух устройств не разводится: остаётся запись, пришедшая последней.
// ============================================================================
export const online = !!document.querySelector('meta[name="talking-island-online"]');

const TOKEN_KEY = 'talking-island-token', NAME_KEY = 'talking-island-login', ACCOUNT_KEY = 'talking-island-account', SENT_KEY = 'talking-island-sent';
const KEY_OK = /^talking-island-(roster-v1|stash-v1|save-v1(:[a-z0-9]{1,16})?)$/;      // те же ключи, что принимает сервер
let token = null, account = null, sent = '';
try { token = sessionStorage.getItem(TOKEN_KEY); account = sessionStorage.getItem(NAME_KEY); } catch { /* хранилище недоступно */ }
const mark = (text) => { let h = 5381; for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0; return `${text.length}:${h}`; };      // короткий отпечаток набора сохранений

const local = () => {
  const keys = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (KEY_OK.test(k)) keys[k] = localStorage.getItem(k); }
  return keys;
};
async function call(method, url, body, keepalive = false) {
  const res = await fetch(url, { method, keepalive, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let data = {};
  try { data = await res.json(); } catch { /* пустой ответ */ }
  return { ok: res.ok, status: res.status, data };
}

// Вход. Возвращает '' при успехе или текст ошибки для формы.
export async function login(name, password) {
  let r;
  try { r = await call('POST', '/api/login', { name, password }); } catch { return 'Сервер не отвечает. Попробуйте ещё раз.'; }
  if (!r.ok) return r.data.error || 'Неверный логин или пароль';
  token = r.data.token; account = r.data.name;
  try { sessionStorage.setItem(TOKEN_KEY, token); sessionStorage.setItem(NAME_KEY, account); } catch { /* вход проживёт до закрытия вкладки */ }
  return '';
}

// Забрать героев с сервера в браузер. false: вход устарел, нужна форма.
export async function pull() {
  if (!token) return false;
  let r;
  try { r = await call('GET', '/api/state'); } catch { return false; }
  if (!r.ok) { token = null; try { sessionStorage.removeItem(TOKEN_KEY); } catch { /* нечего убирать */ } return false; }
  const server = r.data.keys || {}, mine = local();
  let owner = null, sentMark = null;
  try { owner = localStorage.getItem(ACCOUNT_KEY); sentMark = localStorage.getItem(SENT_KEY); } catch { /* хранилище недоступно */ }
  const who = account ?? '';
  // Герои из браузера остаются главными в двух случаях:
  //  — первый вход: на сервере пусто, а в браузере лежат герои, созданные до сети;
  //  — у этого же игрока здесь есть прогресс, который не успел уйти на сервер (вкладку закрыли или обновили раньше отправки).
  const first = !Object.keys(server).length && Object.keys(mine).length > 0 && owner === null;
  const unsent = owner === who && Object.keys(mine).length > 0 && sentMark !== mark(JSON.stringify(mine));
  const adopt = first || unsent;
  if (!adopt) {
    for (const k of Object.keys(mine)) localStorage.removeItem(k);      // герои другого логина в этом браузере не смешиваются
    for (const [k, v] of Object.entries(server)) if (KEY_OK.test(k)) localStorage.setItem(k, v);
  }
  try { localStorage.setItem(ACCOUNT_KEY, who); } catch { /* не страшно */ }
  sent = adopt ? '' : JSON.stringify(local());
  if (!adopt) try { localStorage.setItem(SENT_KEY, mark(sent)); } catch { /* не страшно */ }
  return true;
}

// Отправить героев на сервер, если с прошлого раза что-то изменилось
export async function push(leaving = false) {
  if (!token) return;
  const keys = local(), now = JSON.stringify(keys);
  if (now === sent) return;
  try { const r = await call('PUT', '/api/state', { keys }, leaving && now.length < 60000); if (r.ok) { sent = now; try { localStorage.setItem(SENT_KEY, mark(now)); } catch { /* не страшно */ } } else if (r.status === 401) notice('Вход устарел: прогресс сохраняется только в этом браузере. Обновите страницу и войдите заново.'); }
  catch { /* сеть пропала: попробуем в следующий раз */ }
}
function notice(text) {
  if (document.getElementById('net-notice')) return;
  const el = document.createElement('div');
  el.id = 'net-notice'; el.setAttribute('role', 'alert'); el.textContent = text;
  el.style.cssText = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:99;padding:8px 14px;background:#2a1512;border:1px solid #c9614f;color:#ffd9d0;font:14px/1.3 sans-serif;';
  document.body.appendChild(el);
}
export function startSync() {
  if (!token) return;
  push();
  setInterval(() => push(), 15000);
  addEventListener('pagehide', () => push(true));
  document.addEventListener('visibilitychange', () => { if (document.hidden) push(true); });
}
export const accountName = () => account;
export const sessionToken = () => token;                    // нужен общему миру (js/net-world.js)

// Общий рейтинг осады на сервере (server/server.mjs, /api/board). Без сервера — пустой список.
export async function boardGet() {
  if (!online || !token) return null;
  try { const r = await call('GET', '/api/board'); return r.ok ? r.data.board : null; } catch { return null; }
}
export async function boardPost(rec) {
  if (!online || !token) return null;
  try { const r = await call('POST', '/api/board', rec); return r.ok ? r.data : null; } catch { return null; }
}

// Рейтинг разломов (js/rifts.js): самый глубокий уровень среди игроков сервера
export async function riftGet() {
  if (!online || !token) return null;
  try { const r = await call('GET', '/api/rifts'); return r.ok ? r.data.board : null; } catch { return null; }
}
export async function riftPost(rec) {
  if (!online || !token) return null;
  try { const r = await call('POST', '/api/rifts', rec); return r.ok ? r.data : null; } catch { return null; }
}
// Рейтинг Бездны (js/rogue.js): сколько комнат пройдено за забег
export async function rogueGet() {
  if (!online || !token) return null;
  try { const r = await call('GET', '/api/rogue'); return r.ok ? r.data.board : null; } catch { return null; }
}
export async function roguePost(rec) {
  if (!online || !token) return null;
  try { const r = await call('POST', '/api/rogue', rec); return r.ok ? r.data : null; } catch { return null; }
}
