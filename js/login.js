// Локальный вход для одиночной игры. В сессии вкладки хранится только отметка о входе.
const SESSION_KEY = 'talking-island-entered';
const login = document.getElementById('login');

function hasSession() {
  try { return sessionStorage.getItem(SESSION_KEY) === '1'; }
  catch { return false; }
}

if (!hasSession()) {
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
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (name.value !== 'admin' || password.value !== 'admin') {
        error.textContent = 'Неверный логин или пароль';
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
document.getElementById('game').classList.remove('hidden');
// Зал героев открывается до загрузки движка: тот добавляет рельеф острова во все материалы (js/terrain.js)
await (await import('./lobby.js')).chooseHero();
await import('./game.js');
