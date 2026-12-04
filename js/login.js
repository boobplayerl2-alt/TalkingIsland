// Вход. Локально (start.bat) это прежний вход для одиночной игры: в сессии вкладки хранится только отметка.
// Через игровой сервер (server/server.mjs) логин и пароль проверяет сервер, герои приходят с него (js/net.js).
import * as net from './net.js';
const SESSION_KEY = 'talking-island-entered';
const login = document.getElementById('login');

function hasSession() {
  try { return sessionStorage.getItem(SESSION_KEY) === '1'; }
  catch { return false; }
}

if (net.online ? !(await net.pull()) : !hasSession()) {
  const form = document.getElementById('login-form');
  const name = document.getElementById('login-name');
  const password = document.getElementById('login-password');
  const error = document.getElementById('login-error');
  const canvas = document.getElementById('login-scene');
  const scene = new AbortController();

  import('./login-scene.js')
    .then(({ showLoginScene }) => {
      if (!scene.signal.aborted) showLoginScene(canvas, scene.signal);
    })
    .catch((err) => console.warn('Вечерняя сцена недоступна:', err));

  await new Promise((resolve) => {
    form.addEventListener('input', () => {
      error.textContent = '';
      password.removeAttribute('aria-invalid');
    });
    let busy = false;
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (busy) return;
      busy = true;
      const failed = net.online ? (await net.login(name.value, password.value)) || ((await net.pull()) ? '' : 'Сервер не отвечает. Попробуйте ещё раз.') : name.value !== 'admin' || password.value !== 'admin' ? 'Неверный логин или пароль' : '';
      busy = false;
      if (failed) {
        error.textContent = failed;
        password.setAttribute('aria-invalid', 'true');
        password.focus();
        password.select();
        return;
      }

      try { sessionStorage.setItem(SESSION_KEY, '1'); } catch { /* Хранилище недоступно */ }
      form.reset();
      scene.abort();
      resolve();
    });
    form.querySelector('button').disabled = false;
  });
}

login.remove();
net.startSync();
document.getElementById('game').classList.remove('hidden');
// Экран загрузки сразу: на сайте модули игры качаются несколько секунд, и без него под залом героев и после него
// виднелся пустой интерфейс (рамки здоровья, мини-карта). Зал героев ложится поверх, а снимает экран прогрев (js/preload.js).
document.getElementById('loading')?.classList.remove('hidden');
// Зал героев открывается до загрузки движка: тот добавляет рельеф острова во все материалы (js/terrain.js)
await (await import('./lobby.js')).chooseHero();
await import('./game.js');
