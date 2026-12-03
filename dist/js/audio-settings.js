const STORAGE_KEY = 'talking-island-audio-v1';
const DEFAULTS = { music: 35, effects: 100, muted: false };
const volume = (value, fallback) => Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value))) : fallback;

export function readAudioSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved) return {
      music: volume(saved.music, DEFAULTS.music),
      effects: volume(saved.effects, DEFAULTS.effects),
      muted: saved.muted === true,
    };
  } catch { /* браузер запретил хранилище или запись повреждена */ }
  return { ...DEFAULTS };
}

export function mountAudioSettings(settings, change) {
  const menu = document.getElementById('menu');
  if (!menu || document.getElementById('audio-settings')) return;

  const styles = document.createElement('link');
  styles.rel = 'stylesheet';
  styles.href = new URL('../css/audio-settings.css', import.meta.url).href;
  document.head.append(styles);

  const panel = document.createElement('details');
  panel.id = 'audio-settings';
  panel.innerHTML = `
    <summary>Звук</summary>
    <label class="volume"><span>Музыка</span><output for="volume-music"></output>
      <input id="volume-music" type="range" min="0" max="100" step="1" aria-label="Громкость музыки"></label>
    <label class="volume"><span>Эффекты и окружение</span><output for="volume-effects"></output>
      <input id="volume-effects" type="range" min="0" max="100" step="1" aria-label="Громкость эффектов и окружения"></label>
    <label class="mute"><input id="mute-audio" type="checkbox"> Выключить весь звук</label>
  `;
  const quality = menu.querySelector('#quality');
  if (quality) quality.after(panel); else menu.append(panel);

  const music = panel.querySelector('#volume-music');
  const effects = panel.querySelector('#volume-effects');
  const mute = panel.querySelector('#mute-audio');
  const paint = (value) => {
    music.value = value.music;
    effects.value = value.effects;
    mute.checked = value.muted;
    panel.querySelector('output[for="volume-music"]').value = `${value.music}%`;
    panel.querySelector('output[for="volume-effects"]').value = `${value.effects}%`;
  };
  const update = () => {
    const value = { music: music.valueAsNumber, effects: effects.valueAsNumber, muted: mute.checked };
    paint(value);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(value)); } catch { /* настройка действует до перезагрузки */ }
    change(value);
  };
  paint(settings);
  panel.addEventListener('input', update);
  panel.addEventListener('click', (event) => {
    if (event.target.tagName === 'SUMMARY') change({ music: music.valueAsNumber, effects: effects.valueAsNumber, muted: mute.checked });
  });
  panel.addEventListener('keydown', (event) => {
    if (event.code === 'Escape' && !panel.open) return;
    event.stopPropagation();
    if (event.code !== 'Escape') return;
    panel.open = false;
    panel.querySelector('summary').focus();
  });
}
