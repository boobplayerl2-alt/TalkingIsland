// ============================================================================
//  ЗВУК. Все звуки синтезируются в браузере (Web Audio), файлов нет.
//  play(name) — разовый звук; ambient(kind) — фон района.
//  Звук включается после первого щелчка или нажатия клавиши: так требуют браузеры.
// ============================================================================
export class SFX {
  constructor() { this.ctx = null; this.amb = null; this.ambKind = ''; this.birdT = null; this.muted = false; }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate, buf = this.ctx.createBuffer(1, len, len), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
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

  play(name) {
    if (!this.ctx || this.muted) return;
    try {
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
    if (this.amb) { const old = this.amb; old.g.gain.setTargetAtTime(0, t, 0.6); setTimeout(() => { try { old.s.stop(); } catch { /* уже остановлен */ } }, 2500); }
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; s.loop = true; f.type = 'bandpass'; f.frequency.value = A.freq; f.Q.value = 0.6;
    g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(A.vol, t, 0.8);
    if (A.swell) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 0.14; lg.gain.value = A.vol * 0.7; l.connect(lg).connect(g.gain); l.start(); }
    s.connect(f).connect(g).connect(this.master); s.start();
    this.amb = { s, g };
    clearInterval(this.birdT);
    this.birdT = setInterval(() => {
      if (!this.ctx || this.muted || Math.random() > 0.45) return;
      try {
        if (A.voice === 'bird') { const b = 2200 + Math.random() * 1800; for (let i = 0; i < 3; i++) this.tone(b, 0.07, { vol: 0.05, to: b * 1.25, delay: i * 0.11 }); }
        else if (A.voice === 'gull') this.tone(1300, 0.45, { type: 'triangle', vol: 0.04, to: 800 });
        else if (A.voice === 'creak') this.tone(90 + Math.random() * 40, 0.5, { type: 'sawtooth', vol: 0.03, to: 70 });
        else if (A.voice === 'drip') this.tone(1800, 0.08, { vol: 0.06, to: 900 });
        else if (A.voice === 'town') this.tone(1900, 0.2, { vol: 0.03 });
      } catch { /* звук не критичен */ }
    }, 2600);
  }
}
