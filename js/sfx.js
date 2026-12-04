// ============================================================================
//  ЗВУК. Дома (локальный сервер) — записи SoundPack; на сайте — свободные звуки из audio/sfx (игра Flare, CC-BY-SA 3.0,
//  см. audio/LICENSE.md); если нет ни того ни другого — синтез Web Audio.
//  play(name) — разовый звук; ambient(kind) — фон района.
//  Звук включается после первого щелчка или нажатия клавиши: так требуют браузеры.
// ============================================================================
import { mountAudioSettings, readAudioSettings } from './audio-settings.js';
import { Music } from './music.js';

const CUES = {
  swing: { gain: 0.38, files: ['ItemSound/axe_1', 'ItemSound/axe_2'], free: ['melee_attack', 'melee_attack_2', 'melee_attack_3'] },
  hit: { gain: 0.32, files: ['ItemSound/armor_metal_weak_1', 'ItemSound/armor_metal_weak_2'], free: ['goblin_hit', 'skeleton_hit', 'zombie_hit', 'minotaur_hit'] },
  crit: { gain: 0.46, files: ['SkillSound/critical_hit', 'SkillSound/critical_hit_02'], free: ['block'] },
  shoot: { gain: 0.42, files: ['ItemSound/bow_fire_1', 'ItemSound/bow_fire_2'], free: ['shoot'] },
  cast: { gain: 0.27, files: ['SkillSound5/fire_ball_cast'], free: ['fireball'] },
  coin: { gain: 0.45, files: ['ItemSound/itemdrop_etc_money'], free: ['inventory_coins'] },
  pick: { gain: 0.42, files: ['ItemSound/itemdrop_sack'], free: ['inventory_object', 'flying_loot'] },
  drink: { gain: 0.43, files: ['SkillSound/potion'], free: ['potion'] },
  equip: { gain: 0.34, files: ['ItemSound/itemequip_armor_lightmetal'], free: ['inventory_maille', 'inventory_metal', 'inventory_leather'] },
  click: { gain: 0.30, files: ['InterfaceSound/click_01'], free: ['widget_activate'] },
  quest: { gain: 0.28, files: ['InterfaceSound/quest_accept_01'], free: ['inventory_page'] },
  level: { gain: 0.26, files: ['SkillSound/levelup'], free: ['level_up'] },
  bell: { gain: 0.26, files: ['AmbSound/ct_bell_01'], free: ['teleport'] },
  bird: { gain: 0.25, files: ['AmbSound/ad_bird_04', 'AmbSound/ad_bird_08'] },
  gull: { gain: 0.20, files: ['AmbSound/h_seagull_01'] },
  drip: { gain: 0.28, files: ['AmbSound/d_water_drop_01'] },
  // копыта, ломание бочек, появление босса, рог события, натяжение тетивы, древо талантов, молния
  hoof: { gain: 0.3, files: ['ChrSound/dirt_run_01', 'ChrSound/dirt_run_02'], free: ['step_leather1', 'step_leather2', 'step_leather3'], rate: 0.6 },
  neigh: { gain: 0.3, files: ['AmbSound/sv_horse_01', 'AmbSound/fv_horse_01'] },
  smash: { gain: 0.42, files: ['ItemSound/armor_wood_1', 'ItemSound/armor_wood_2', 'ItemSound/armor_wood_3', 'ItemSound/armor_wood_4'], free: ['wood_open', 'inventory_wood'] },
  bossintro: { gain: 0.36, files: ['ItemSound/quest_before_battle'], free: ['wyvern_ment', 'goblin_ment'] },
  bossdown: { gain: 0.34, files: ['ItemSound/siege_end'], free: ['minotaur_critdie'] },
  horn: { gain: 0.34, files: ['AmbSound/gf_horn_01', 'AmbSound/df_horn_01'], free: ['warcry'] },
  draw: { gain: 0.3, files: ['ItemSound/bowgun_draw_1', 'ItemSound/bowgun_draw_2', 'ItemSound/bowgun_draw_3'], free: ['inventory_leather'] },
  talent: { gain: 0.34, files: ['ItemSound/itemequip_etc_crystal', 'ItemSound/itemequip_etc_jewel'], free: ['inventory_gem'] },
  thunder: { gain: 0.3, files: ['AmbSound/lightning_01'], free: ['thunder'] },
};

// Сколько одинаковых звуков может звучать разом и как часто один и тот же звук может начинаться (секунды).
// Удар по площади задевает десяток врагов, и без ограничения десяток одинаковых ударов звучал одновременно: громко, с хрипом.
const VOICES = { hit: 3, crit: 2, swing: 2, shoot: 2, cast: 2, coin: 2, pick: 2, smash: 2 };
const GAP = { hit: 0.06, crit: 0.08, swing: 0.07, shoot: 0.06, cast: 0.08, coin: 0.06, pick: 0.06, smash: 0.08, hurt: 0.15, death: 0.3 };
const MAX_VOICES = 20;                                       // всего звуков разом; сверх этого новый звук пропускается

const FIELD_WIND = { file: 'AmbSound2/wind_light_loop_1', free: 'wind_ambient', gain: 0.27 };
const LOOPS = {
  field: FIELD_WIND,
  garden: { ...FIELD_WIND, free: 'bird_twitter_loop', gain: 0.22 },
  forest: { file: 'AmbSound2/wind_light_loop_2', free: 'bird_twitter_loop', gain: 0.28 },
  thicket: { free: 'forest_owl_loop', gain: 0.25 }, ravine: { free: 'raven_loop', gain: 0.22 }, hills: { free: 'wind_loop', gain: 0.24 },
  mine: { free: 'cave_droplets_loop', gain: 0.3 }, coast: { free: 'river_loop', gain: 0.18 },
};

function packPath(file) {
  if (file.startsWith('free:')) return `audio/sfx/${file.slice(5)}.ogg`;      // свободные звуки сайта
  const [folder, name] = file.split('/');
  return `SoundPack/${folder}/Sound/${name}.wav`;
}

export const SOUND_PACK_FILES = [...new Set([
  ...Object.values(CUES).flatMap(({ files }) => files),
  ...Object.values(LOOPS).map(({ file }) => file).filter(Boolean),
])].map(packPath);
// звуки, которые выбирает игра: дома записи SoundPack, на сайте свободные
const cueFiles = (cue, local) => (local ? cue.files : (cue.free ?? []).map((f) => `free:${f}`));
const loopFile = (loop, local) => (local ? loop.file : loop.free && `free:${loop.free}`);

export class SFX {
  constructor() {
    this.ctx = null; this.amb = null; this.ambKind = ''; this.birdT = null;
    this.buffers = new Map();
    this.lastAt = new Map(); this.voices = new Map(); this.voiceN = 0;      // ограничение одинаковых звуков (VOICES, GAP)
    this.loads = new Map();
    this.localPack = !document.querySelector('meta[name="talking-island-static-build"]') &&
      (['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) || /^(192\.168|10)\./.test(location.hostname));
    this.settings = readAudioSettings();
    this.music = new Music(this.localPack);      // дома своя музыка из SoundPack, на сайте свободная по настроению (js/music.js)
    this.applyVolume();
    mountAudioSettings(this.settings, (settings) => {
      this.settings = settings;
      this.applyVolume();
      this.unlock();
    });
  }

  applyVolume() {
    const { music, effects, muted } = this.settings;
    this.music.setVolume(muted ? 0 : music * 0.0048);
    if (this.master) this.master.gain.setTargetAtTime(muted ? 0 : effects * 0.005, this.ctx.currentTime, 0.025);
  }

  unlock() {
    this.music.enable();
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.settings.muted ? 0 : this.settings.effects * 0.005;
      // сжатие на выходе: когда звуков много, общий уровень мягко прижимается, а не хрипит
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 6; comp.attack.value = 0.004; comp.release.value = 0.2;
      this.master.connect(comp).connect(this.ctx.destination);
      const len = this.ctx.sampleRate, buf = this.ctx.createBuffer(1, len, len), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
      for (const cue of Object.values(CUES)) for (const file of cueFiles(cue, this.localPack)) this.loadSample(file);
      if (this.ambKind) { const k = this.ambKind; this.ambKind = ''; this.ambient(k); }
    } catch { this.ctx = null; }
  }

  tone(freq, dur, { type = 'sine', vol = 0.3, to = null, delay = 0 } = {}) {
    const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  noise(dur, { freq = 1000, q = 1, vol = 0.3, to = null, type = 'bandpass', delay = 0 } = {}) {
    const c = this.ctx, t = c.currentTime + delay, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(this.master); s.start(t, Math.random() * 0.5, dur + 0.05);
  }

  loadSample(file) {
    if (!file) return Promise.resolve(null);
    if (!this.loads.has(file)) {
      const request = fetch(new URL(`../${packPath(file)}`, import.meta.url))
        .then((response) => response.ok ? response.arrayBuffer() : null)
        .then((bytes) => bytes ? this.ctx.decodeAudioData(bytes) : null)
        .then((buffer) => {
          if (buffer) this.buffers.set(file, buffer);
          return buffer;
        })
        .catch(() => null);
      this.loads.set(file, request);
    }
    return this.loads.get(file);
  }

  playSample(name) {
    const cue = CUES[name];
    if (!cue) return false;
    const ready = cueFiles(cue, this.localPack).filter((file) => this.buffers.has(file));
    if (!ready.length) return false;
    const c = this.ctx, source = c.createBufferSource(), gain = c.createGain();
    source.buffer = this.buffers.get(ready[Math.floor(Math.random() * ready.length)]);
    gain.gain.value = cue.gain;
    if (cue.rate) source.playbackRate.value = cue.rate * (0.94 + Math.random() * 0.12);      // копыта: шаг ниже и тяжелее
    source.connect(gain).connect(this.master);
    this.voices.set(name, (this.voices.get(name) ?? 0) + 1); this.voiceN++;
    source.onended = () => { this.voices.set(name, this.voices.get(name) - 1); this.voiceN--; source.disconnect(); gain.disconnect(); };
    source.start();
    return true;
  }

  play(name) {
    if (!this.ctx && navigator.userActivation?.isActive) this.unlock();
    if (!this.ctx || this.settings.muted || !this.settings.effects) return;
    const now = this.ctx.currentTime;
    if (now - (this.lastAt.get(name) ?? -9) < (GAP[name] ?? 0.04)) return;      // тот же звук только что начался
    if ((this.voices.get(name) ?? 0) >= (VOICES[name] ?? 3) || this.voiceN >= MAX_VOICES) return;
    this.lastAt.set(name, now);
    try {
      if (this.playSample(name)) return;
      switch (name) {
        case 'swing': this.noise(0.22, { freq: 500, to: 2400, q: 1.2, vol: 0.28 }); break;
        case 'hit': this.noise(0.1, { freq: 1600, q: 0.8, vol: 0.4 }); this.tone(150, 0.14, { type: 'triangle', vol: 0.5, to: 60 }); break;
        case 'crit': this.noise(0.14, { freq: 2600, q: 0.7, vol: 0.5 }); this.tone(190, 0.2, { type: 'square', vol: 0.3, to: 55 }); this.tone(1320, 0.15, { vol: 0.15 }); break;
        case 'hurt': this.tone(220, 0.2, { type: 'sawtooth', vol: 0.25, to: 90 }); break;
        case 'dash': this.noise(0.25, { freq: 2600, to: 500, q: 0.9, vol: 0.25 }); break;
        case 'boom': this.tone(90, 0.5, { type: 'sine', vol: 0.7, to: 30 }); this.noise(0.45, { freq: 400, to: 80, q: 0.6, vol: 0.5, type: 'lowpass' }); break;
        case 'roar': this.tone(110, 0.6, { type: 'sawtooth', vol: 0.3, to: 55 }); this.noise(0.5, { freq: 300, q: 2, vol: 0.2 }); break;
        case 'shoot': this.noise(0.12, { freq: 3200, to: 900, q: 2, vol: 0.2 }); break;
        case 'cast': this.tone(520, 0.3, { type: 'triangle', vol: 0.15, to: 980 }); break;
        case 'web': this.noise(0.4, { freq: 3500, to: 6000, q: 3, vol: 0.2 }); break;
        case 'coin': this.tone(1568, 0.09, { vol: 0.18 }); this.tone(2093, 0.14, { vol: 0.16, delay: 0.06 }); break;
        case 'pick': this.tone(784, 0.1, { type: 'triangle', vol: 0.18 }); break;
        case 'drink': for (let i = 0; i < 3; i++) this.tone(300 + i * 90, 0.09, { vol: 0.2, delay: i * 0.09, to: 420 + i * 90 }); break;
        case 'equip': this.noise(0.12, { freq: 4200, q: 3, vol: 0.2 }); this.tone(330, 0.1, { type: 'triangle', vol: 0.2 }); break;
        case 'forge': for (let i = 0; i < 3; i++) { this.tone(1900, 0.25, { vol: 0.2, delay: i * 0.22 }); this.noise(0.05, { freq: 5000, vol: 0.3, delay: i * 0.22 }); } break;
        case 'click': this.tone(660, 0.05, { type: 'triangle', vol: 0.12 }); break;
        case 'level': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.35, { type: 'triangle', vol: 0.22, delay: i * 0.1 })); break;
        case 'quest': [659, 880, 1175].forEach((f, i) => this.tone(f, 0.3, { vol: 0.18, delay: i * 0.09 })); break;
        case 'bell': this.tone(523, 1.6, { vol: 0.25 }); this.tone(1046, 1.2, { vol: 0.1 }); this.tone(784, 1.4, { vol: 0.08 }); break;
        case 'death': this.tone(196, 0.9, { type: 'sawtooth', vol: 0.25, to: 49 }); break;
        case 'hoof': this.noise(0.07, { freq: 260, q: 1.4, vol: 0.32, type: 'lowpass' }); this.tone(85, 0.08, { type: 'triangle', vol: 0.28, to: 55 }); break;
        case 'neigh': this.tone(680, 0.55, { type: 'sawtooth', vol: 0.08, to: 980 }); this.tone(900, 0.4, { type: 'triangle', vol: 0.06, to: 520, delay: 0.25 }); break;
        case 'smash': this.noise(0.3, { freq: 900, to: 250, q: 0.8, vol: 0.45 }); this.tone(120, 0.2, { type: 'triangle', vol: 0.35, to: 60 }); for (let i = 0; i < 4; i++) this.noise(0.05, { freq: 2400, q: 2, vol: 0.18, delay: 0.06 + i * 0.05 }); break;
        case 'bossintro': for (let i = 0; i < 8; i++) this.tone(70, 0.18, { type: 'sine', vol: 0.35 + i * 0.04, to: 45, delay: i * 0.11 }); this.tone(147, 1.4, { type: 'sawtooth', vol: 0.1, delay: 0.9 }); this.tone(220, 1.2, { type: 'sawtooth', vol: 0.07, delay: 0.9 }); break;
        case 'horn': this.tone(220, 0.9, { type: 'sawtooth', vol: 0.12, to: 330 }); this.tone(330, 0.7, { type: 'triangle', vol: 0.08, delay: 0.5 }); break;
        case 'draw': this.noise(0.28, { freq: 600, to: 1800, q: 6, vol: 0.12 }); break;
        case 'talent': [880, 1175, 1568].forEach((f, i) => this.tone(f, 0.45, { vol: 0.12, delay: i * 0.05 })); this.noise(0.4, { freq: 6000, q: 4, vol: 0.06 }); break;
        case 'thunder': this.noise(0.9, { freq: 700, to: 90, q: 0.5, vol: 0.5, type: 'lowpass' }); this.tone(55, 0.8, { vol: 0.4, to: 30 }); break;
        case 'bossdown': [392, 494, 587, 784].forEach((f, i) => this.tone(f, 0.6, { type: 'triangle', vol: 0.22, delay: i * 0.14 })); this.tone(60, 1, { vol: 0.5, to: 30 }); break;
      }
    } catch { /* звук не критичен */ }
  }

  // Фон района: окрашенный шум (ветер, прибой, гул) и редкие голоса места
  ambient(kind) {
    if (kind === this.ambKind) return;
    this.ambKind = kind;
    if (!this.ctx) return;
    const A = {
      town: { freq: 500, vol: 0.05, voice: 'town' }, field: { freq: 700, vol: 0.06, voice: 'bird' }, garden: { freq: 900, vol: 0.05, voice: 'bird' },
      forest: { freq: 1400, vol: 0.07, voice: 'bird' }, thicket: { freq: 260, vol: 0.09, voice: 'creak' }, coast: { freq: 420, vol: 0.12, voice: 'gull', swell: true },
      ravine: { freq: 320, vol: 0.09, voice: 'creak' }, hills: { freq: 600, vol: 0.09, voice: 'none' }, mine: { freq: 180, vol: 0.1, voice: 'drip' },
    }[kind] ?? { freq: 600, vol: 0.05, voice: 'none' };
    const c = this.ctx, t = c.currentTime;
    // прежний фон затихает за 2,5 с; если район сменился ещё раз раньше (герой стоит на границе), тот, что уже затихал,
    // гасится сразу — иначе фоны копились слоями
    if (this.ambOld) { this.ambOld.gain.gain.cancelScheduledValues(t); this.ambOld.gain.gain.setTargetAtTime(0, t, 0.05); for (const source of this.ambOld.sources) { try { source.stop(t + 0.3); } catch { /* уже остановлен */ } } }
    this.ambOld = null;
    if (this.amb) {
      const old = this.amb;
      old.gain.gain.setTargetAtTime(0, t, 0.6);
      for (const source of old.sources) source.stop(t + 2.5);
      this.ambOld = old;
    }
    const s = c.createBufferSource(), f = c.createBiquadFilter(), bed = c.createGain(), gain = c.createGain();
    s.buffer = this.noiseBuf; s.loop = true; f.type = 'bandpass'; f.frequency.value = A.freq; f.Q.value = 0.6;
    bed.gain.value = A.vol;
    gain.gain.setValueAtTime(0, t); gain.gain.setTargetAtTime(1, t, 0.8);
    const channel = { gain, sources: [s] };
    if (A.swell) {
      const l = c.createOscillator(), lg = c.createGain();
      l.frequency.value = 0.14; lg.gain.value = A.vol * 0.7;
      l.connect(lg).connect(bed.gain); l.start();
      channel.sources.push(l);
    }
    s.connect(f).connect(bed).connect(gain).connect(this.master); s.start();
    this.amb = channel;

    const loop = LOOPS[kind];
    if (loop) this.loadSample(loopFile(loop, this.localPack)).then((buffer) => {
      if (!buffer || this.amb !== channel) return;
      const source = c.createBufferSource(), wind = c.createGain(), now = c.currentTime;
      source.buffer = buffer; source.loop = true;
      wind.gain.setValueAtTime(0, now); wind.gain.setTargetAtTime(loop.gain, now, 0.65);
      bed.gain.setTargetAtTime(0, now, 0.65);
      source.connect(wind).connect(gain); source.start();
      channel.sources.push(source);
    });

    clearInterval(this.birdT);
    this.birdT = setInterval(() => {
      if (!this.ctx || this.settings.muted || !this.settings.effects || Math.random() > 0.45) return;
      try {
        if (this.playSample(A.voice)) return;
        if (A.voice === 'bird') { const b = 2200 + Math.random() * 1800; for (let i = 0; i < 3; i++) this.tone(b, 0.07, { vol: 0.05, to: b * 1.25, delay: i * 0.11 }); }
        else if (A.voice === 'gull') this.tone(1300, 0.45, { type: 'triangle', vol: 0.04, to: 800 });
        else if (A.voice === 'creak') this.tone(90 + Math.random() * 40, 0.5, { type: 'sawtooth', vol: 0.03, to: 70 });
        else if (A.voice === 'drip') this.tone(1800, 0.08, { vol: 0.06, to: 900 });
        else if (A.voice === 'town') this.tone(1900, 0.2, { vol: 0.03 });
      } catch { /* звук не критичен */ }
    }, 2600);
  }
}
