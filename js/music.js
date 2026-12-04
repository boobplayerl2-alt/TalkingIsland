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

  // настроение для свободной музыки (на сайте); дома не влияет
  setMood(mood) {
    if (this.local || !MOODS[mood] || mood === this.mood) return;
    this.mood = mood;
    if (this.audio) this.crossfade(this.pick());
  }
  pick() { const list = MOODS[this.mood]; return freeUrl(list[(Math.random() * list.length) | 0]); }

  crossfade(url) {
    if (!this.enabled || !this.volume) { if (this.audio) { this.audio.src = url; } return; }
    const old = this.audio, next = this.make(url);
    this.audio = next; next.volume = 0; next.play().catch(() => {});
    const t0 = performance.now(), from = old?.volume ?? 0;
    clearInterval(this.fadeT);
    this.fadeT = setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / 2500);
      next.volume = this.volume * k;
      if (old) old.volume = from * (1 - k);
      if (k >= 1) { clearInterval(this.fadeT); if (old) { old.pause(); old.src = ''; } }
    }, 50);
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
      return;
    }
    if (!this.audio) {
      this.audio = this.make(this.local ? new URL(`../${MUSIC_FILES[this.index]}`, import.meta.url).href : this.pick());
    }
    if (this.local && this.missing.size === MUSIC_FILES.length) return;
    clearInterval(this.fadeT);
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
