// Локальные треки играют по кругу. Отключение ставит текущий трек на паузу.
export const MUSIC_FILES = [
  'SoundPack/Music/NT_Speaking.ogg',
  'SoundPack/Music/NT_Gludio.ogg',
  'SoundPack/Music/NT_Dion.ogg',
  'SoundPack/Music/NT_Giran.ogg',
  'SoundPack/Music/NT_Oren.ogg',
  'SoundPack/Music/NT_Heiness.ogg',
  'SoundPack/Music/NT_Aden.ogg',
];

export class Music {
  constructor(available) {
    this.available = available;
    this.enabled = false;
    this.volume = 0;
    this.index = 0;
    this.missing = new Set();
  }

  enable() {
    this.enabled = true;
    this.sync();
  }

  setVolume(volume) {
    this.volume = volume;
    this.sync();
  }

  sync() {
    if (!this.available || !this.enabled) return;
    if (!this.volume) {
      if (this.audio) { this.audio.volume = 0; this.audio.pause(); }
      return;
    }

    if (!this.audio) {
      this.audio = new Audio();
      this.audio.addEventListener('ended', () => this.next());
      this.audio.addEventListener('error', () => {
        this.missing.add(this.index);
        this.next();
      });
      this.select();
    }
    if (this.missing.size === MUSIC_FILES.length) return;
    this.audio.volume = this.volume;
    if (this.audio.paused) this.audio.play().catch(() => { /* повтор при следующем действии игрока */ });
  }

  select() {
    this.audio.src = new URL(`../${MUSIC_FILES[this.index]}`, import.meta.url).href;
  }

  next() {
    if (this.missing.size === MUSIC_FILES.length) return;
    do { this.index = (this.index + 1) % MUSIC_FILES.length; } while (this.missing.has(this.index));
    this.select();
    this.sync();
  }
}
