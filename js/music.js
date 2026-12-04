// Музыка. Дома (локальный сервер) по кругу играют треки из SoundPack/Music.
// На сайте — свободная музыка из audio/music (композиторы игры Flare, CC-BY-SA 3.0, см. audio/LICENSE.md):
// трек выбирается по месту и обстановке (город, поля, лес, пещера, подземелье, бой с боссом, осада) и сменяется плавно.
// Отключение ставит текущий трек на паузу.
export const MUSIC_FILES = [
  'SoundPack/Music/NT_Speaking.ogg',
  'SoundPack/Music/NT_Gludio.ogg',
  'SoundPack/Music/NT_Dion.ogg',
  'SoundPack/Music/NT_Giran.ogg',
  'SoundPack/Music/NT_Oren.ogg',
  'SoundPack/Music/NT_Heiness.ogg',
  'SoundPack/Music/NT_Aden.ogg',
];

// настроение → треки свободной музыки
export const MOODS = {
  town: ['town_theme'], safe: ['safe_room_theme'], field: ['overworld_theme'], forest: ['forest_theme'],
  wild: ['magical_theme', 'unrest_theme'], cave: ['cave_theme'], dungeon: ['dungeon_theme'], boss: ['boss_theme'], battle: ['battle_theme'], title: ['title_theme'],
};
const freeUrl = (name) => new URL(`../audio/music/${name}.ogg`, import.meta.url).href;

export class Music {
  constructor(local) {
    this.local = local;
    this.enabled = false;
    this.volume = 0;
    this.index = 0;
    this.missing = new Set();
    this.mood = 'field';
  }

  enable() {
    this.enabled = true;
    this.sync();
  }

  setVolume(volume) {
    this.volume = volume;
    if (this.fadeTo) this.fadeTo.target = volume;
    this.sync();
  }

  // настроение для свободной музыки (на сайте); дома не влияет. Новое настроение должно продержаться HOLD секунд:
  // на границе районов и когда босс то гонится, то отходит, оно меняется каждые полсекунды, и музыка дёргалась
  setMood(mood) {
    if (this.local || !MOODS[mood]) return;
    const now = performance.now();
    if (mood === this.mood) { this.want = null; return; }
    if (this.want !== mood) { this.want = mood; this.wantAt = now; }
    if (now - this.wantAt < (mood === 'boss' || mood === 'battle' ? 800 : 2500)) return;      // к бою быстрее, из боя медленнее
    this.want = null; this.mood = mood;
    if (this.audio) this.crossfade(this.pick());
  }
  pick() { const list = MOODS[this.mood]; return freeUrl(list[(Math.random() * list.length) | 0]); }

  // Плавная смена трека. Каждый уходящий трек затихает сам по себе (список fading): раньше новая смена посреди
  // прежней прерывала её, и недотихший трек так и играл дальше поверх нового.
  crossfade(url) {
    if (!this.enabled || !this.volume) { if (this.audio) { this.audio.src = url; } return; }
    const old = this.audio, next = this.make(url), now = performance.now();
    this.audio = next; next.volume = 0; next.play().catch(() => {});
    this.fading = (this.fading ?? []).filter((f) => f.a !== next);
    if (old) this.fading.push({ a: old, from: old.volume, t0: now });
    while (this.fading.length > 1) this.stopFade(this.fading.shift());      // затихать одновременно может только один старый трек
    this.fadeIn = { t0: now };
    clearInterval(this.fadeT);
    this.fadeT = setInterval(() => this.fadeStep(), 50);
  }
  stopFade(f) { f.a.pause(); f.a.src = ''; }
  fadeStep() {
    const now = performance.now();
    this.fading = (this.fading ?? []).filter((f) => {
      const k = Math.min(1, (now - f.t0) / 2500);
      f.a.volume = f.from * (1 - k);
      if (k >= 1) { this.stopFade(f); return false; }
      return true;
    });
    if (this.fadeIn) {
      const k = Math.min(1, (now - this.fadeIn.t0) / 2500);
      if (this.audio) this.audio.volume = this.volume * k;
      if (k >= 1) this.fadeIn = null;
    }
    if (!this.fadeIn && !this.fading.length) clearInterval(this.fadeT);
  }

  make(url) {
    const a = new Audio(url);
    a.loop = !this.local;
    a.addEventListener('ended', () => { if (this.local && a === this.audio) this.next(); });
    a.addEventListener('error', () => {
      if (a !== this.audio) return;
      if (this.local) {
        this.missing.add(this.index);
        if (this.missing.size === MUSIC_FILES.length) { this.local = false; this.audio = null; this.sync(); return; }      // своей музыки нет — играет свободная
        this.next();
      }
    });
    return a;
  }

  sync() {
    if (!this.enabled) return;
    if (!this.volume) {
      if (this.audio) { this.audio.volume = 0; this.audio.pause(); }
      for (const f of this.fading ?? []) this.stopFade(f);
      this.fading = []; this.fadeIn = null;
      return;
    }
    if (!this.audio) {
      this.audio = this.make(this.local ? new URL(`../${MUSIC_FILES[this.index]}`, import.meta.url).href : this.pick());
    }
    if (this.local && this.missing.size === MUSIC_FILES.length) return;
    this.fadeIn = null;
    for (const f of this.fading ?? []) this.stopFade(f);       // громкость сменили в настройках: старые треки сразу молчат
    this.fading = [];
    this.audio.volume = this.volume;
    if (this.audio.paused) this.audio.play().catch(() => { /* повтор при следующем действии игрока */ });
  }

  next() {
    if (this.missing.size === MUSIC_FILES.length) return;
    do { this.index = (this.index + 1) % MUSIC_FILES.length; } while (this.missing.has(this.index));
    this.audio = this.make(new URL(`../${MUSIC_FILES[this.index]}`, import.meta.url).href);
    this.sync();
  }
}
