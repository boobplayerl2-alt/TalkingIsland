// ============================================================================
//  ВИД УМЕНИЙ ПО КЛАССАМ. У умения в data.js есть поле fx: стиль эффекта.
//  arrow, wind — лучник; fire, frost, arcane — маг; holy — паладин; nature — друид; steel — берсерк (стиль друида и берсерка
//  выбирается по классу, см. styleOf внизу). Шипы, корни и камни — настоящие меши, растут из земли и уходят обратно.
//  Сюда попадает только картинка: урон, звук и расчёт попаданий остаются в js/game/hero.js.
// ============================================================================
import * as THREE from 'three';

export function makeSkillFx({ vfx, G }) {
  const rot = (d, a) => ({ x: d.x * Math.cos(a) - d.z * Math.sin(a), z: d.x * Math.sin(a) + d.z * Math.cos(a) });
  const to = (p, d, k) => ({ x: p.x + d.x * k, z: p.z + d.z * k });
  const later = (t, fn) => G.timers.push({ t, fn });
  const rnd = Math.random;
  // ----- живые меши: шипы, корни, камни. Растут из земли, держатся и уходят обратно -----
  const grow = (k, up = 0.14, down = 0.7) => (k < up ? 1 - (1 - k / up) ** 3 : k > down ? 1 - (k - down) / (1 - down) : 1);
  const plantMat = (hex, glow = 0.25) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.7, emissive: new THREE.Color(hex).multiplyScalar(glow), flatShading: true });
  function spikes(c, n, radius, h, hex, life) {               // колючки: конусы пробивают землю
    for (let i = 0; i < n; i++) {
      const a = rnd() * 6.283, r = Math.sqrt(rnd()) * radius, hh = h * (0.6 + rnd() * 0.7);
      const geo = new THREE.ConeGeometry(0.16 + rnd() * 0.1, hh, 5); geo.translate(0, hh / 2, 0);
      const m = new THREE.Mesh(geo, plantMat(hex)); m.castShadow = true;
      m.position.set(c.x + Math.cos(a) * r, 0, c.z + Math.sin(a) * r);
      m.rotation.set((rnd() - 0.5) * 0.6, rnd() * 6, (rnd() - 0.5) * 0.6);
      const delay = rnd() * 0.12;
      later(delay, () => vfx.add(m, life, (k) => { m.scale.set(1, Math.max(0.001, grow(k)), 1); }));
    }
  }
  function root(q, yaw, len, life, hex = 0x5a3e22) {          // корень: изогнутая трубка вырастает из земли дугой
    const pts = []; for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push(new THREE.Vector3(Math.sin(t * 2.4) * 0.25, Math.sin(t * Math.PI) * len * 0.7, t * len * 0.5)); }
    const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.09, 5, false);
    const m = new THREE.Mesh(geo, plantMat(hex, 0.12)); m.castShadow = true;
    m.position.set(q.x, 0, q.z); m.rotation.y = yaw;
    vfx.add(m, life, (k) => { m.scale.setScalar(Math.max(0.001, grow(k, 0.12, 0.75))); });
  }
  function leaves(c, n, radius) {                             // листья: зелёные хлопья кружат и медленно падают
    for (let i = 0; i < n; i++) { const a = rnd() * 6.283, r = rnd() * radius; vfx.emit(c.x + Math.cos(a) * r, 0.5 + rnd() * 1.5, c.z + Math.sin(a) * r, Math.cos(a) * (1 + rnd() * 2), 1.5 + rnd() * 2, Math.sin(a) * (1 + rnd() * 2), 1 + rnd() * 0.8, 0.3, ...(rnd() < 0.6 ? [0.6, 1.5, 0.35] : [1.4, 1.5, 0.4]), 2.2); }
  }
  const rockGeo = new THREE.DodecahedronGeometry(0.28, 0), rockMat = new THREE.MeshStandardMaterial({ color: 0x7a6a58, roughness: 0.95, flatShading: true });
  function rocks(c, n, radius) {                              // камни: вылетают из раскола, падают и откатываются
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(rockGeo.clone(), rockMat.clone()); m.castShadow = true; m.material.transparent = true;
      const a = rnd() * 6.283, s = 2 + rnd() * 4, vx = Math.cos(a) * s, vz = Math.sin(a) * s, vy = 4 + rnd() * 5, sc = 0.6 + rnd() * 1.1, life = 1.6, r0 = rnd() * radius;
      m.scale.setScalar(sc);
      vfx.add(m, life, (k) => {
        const t = Math.min(k * life, 1.0); let y = 0.2 + vy * t - 11 * t * t; if (y < 0.15 * sc) y = 0.15 * sc;
        m.position.set(c.x + Math.cos(a) * r0 + vx * t * 0.7, y, c.z + Math.sin(a) * r0 + vz * t * 0.7); m.rotation.set(t * 8, a, t * 6);
        m.material.opacity = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
      });
    }
  }
  const F = {
    // ----- лучник: стрелы -----
    arrow: {
      cone(s, p, dir) {                                        // узкий конус: один выстрел; широкий: веер стрел
        const n = s.angle > 1 ? 7 : 1;
        for (let i = 0; i < n; i++) {
          const d = n > 1 ? rot(dir, (i / (n - 1) - 0.5) * s.angle * 0.9) : dir, e = to(p, d, s.range);
          vfx.streak(p, d, s.range, n > 1 ? 0.34 : 0.6, s.color, 0.28); vfx.streak(p, d, s.range, 0.13, 0xffffff, 0.2);
          vfx.burst(e, { n: 6, y: 1, color: [2, 1.7, 1], speed: 3, up: 2, life: 0.35, size: 0.25 });
        }
        vfx.kick(n > 1 ? 0.2 : 0.12);
      },
      ground(s, p) {                                           // дождь стрел: стрелы падают по всей площади одна за другой
        const c = { x: p.x, z: p.z };
        for (let i = 0; i < 18; i++) later(i * 0.03, () => {
          const a = rnd() * 6.283, r = Math.sqrt(rnd()) * s.radius, q = { x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r };
          vfx.pillar(q, 0.16, 7, s.color, 0.22); vfx.burst(q, { n: 4, y: 0.1, color: [1.6, 1.4, 0.9], speed: 2.5, up: 2.5, life: 0.35, size: 0.22 });
        });
        vfx.ring(c, s.color, s.radius * 0.4, s.radius, 0.4); vfx.kick(0.35);
      },
    },
    wind: {
      charge(s, p, dir) {
        const a = { x: p.x, z: p.z };
        vfx.streak(a, dir, s.length, s.width * 0.5, s.color, 0.3);
        for (let i = 1; i <= 4; i++) vfx.burst(to(a, dir, s.length * i / 4), { n: 4, y: 0.1, color: [1.3, 1.5, 1.7], speed: 2, up: 2, life: 0.4, size: 0.3 });
      },
      buff(s, p) {
        vfx.ring(p, s.color, 0.4, 5, 0.5); vfx.ring(p, 0xffffff, 0.2, 3, 0.35);
        vfx.burst(p, { n: 30, y: 0.4, color: [1.8, 1.7, 1.2], speed: 2, up: 6, life: 0.9, size: 0.25, grav: -1, radius: 1.2 });
      },
    },
    // ----- маг: огонь, лёд, чары -----
    fire: {
      groundcast(s, p) { if (s.delay > 0.5) vfx.pillar(p, s.radius * 0.18, 14, 0xff7a2a, s.delay); },      // метеор: огненный след с неба, пока идёт задержка
      ground(s, p) {
        const big = s.radius > 5;
        if (big) vfx.crack(p, s.radius, 0xff5a1a);
        vfx.ring(p, 0xffd27a, s.radius * 0.2, s.radius * 1.2, 0.4); vfx.pillar(p, s.radius * 0.6, big ? 14 : 6, s.color, 0.4);
        vfx.burst(p, { n: big ? 90 : 36, y: 0.3, color: [3, 1.1, 0.25], speed: big ? 10 : 6, up: big ? 12 : 6, life: 0.8, size: 0.5, grav: 14, radius: s.radius * 0.5 });
        vfx.burst(p, { n: big ? 30 : 12, y: 0.5, color: [0.5, 0.35, 0.3], speed: 2, up: 4, life: 1.3, size: 0.7, grav: -0.6, radius: s.radius * 0.4 });       // дым
        vfx.flashAt(p, 0xff6a20, big ? 90 : 45); vfx.kick(big ? 0.9 : 0.3);
      },
    },
    frost: {
      cone(s, p, dir) {
        vfx.slash(p, dir, s.range, s.angle, 0x9fd8ff, 0.45); vfx.slash(p, dir, s.range * 0.6, s.angle, 0xffffff, 0.3, 0.5);
        for (let i = 0; i < 6; i++) {                          // ледяные шипы по дуге
          const e = to(p, rot(dir, (i / 5 - 0.5) * s.angle * 0.85), s.range * (0.55 + 0.4 * ((i * 7) % 3) / 3));
          later(i * 0.03, () => { vfx.pillar(e, 0.34, 3.4, 0xd8f2ff, 0.8); vfx.burst(e, { n: 8, y: 0.3, color: [1.2, 1.8, 2.6], speed: 2, up: 3, life: 0.8, size: 0.3, grav: 3 }); });
        }
        vfx.kick(0.2);
      },
    },
    arcane: {
      charge(s, p, dir) {                                      // скачок: вспышка на месте ухода и на месте появления
        const a = { x: p.x, z: p.z }, e = to(a, dir, s.length);
        vfx.pillar(a, 0.7, 5, s.color, 0.4); vfx.pillar(e, 0.7, 5, s.color, 0.5); vfx.ring(e, s.color, 0.3, 4, 0.45); vfx.streak(a, dir, s.length, 0.5, s.color, 0.3);
        vfx.burst(a, { n: 24, y: 1, color: [1.6, 1.2, 2.6], speed: 3, up: 3, life: 0.6, size: 0.3, grav: 0, radius: 0.8 });
      },
      buff(s, p) {
        const c = { x: p.x, z: p.z };
        for (let i = 0; i < 3; i++) later(i * 0.12, () => vfx.ring(c, s.color, 0.3, 3 + i * 1.6, 0.5, 0.2 + i * 0.5, 1.2));
        vfx.pillar(c, 0.7, 5, s.color, 0.5); vfx.burst(c, { n: 40, y: 0.3, color: [1.6, 1.2, 2.8], speed: 1.5, up: 7, life: 1, size: 0.28, grav: -1, radius: 1.4 });
      },
    },
    // ----- паладин: свет -----
    holy: {
      cone(s, p, dir) {
        const e = to(p, dir, s.range * 0.7);
        vfx.slash(p, dir, s.range, s.angle, 0xffe08a, 0.32); vfx.ring(e, 0xfff4c0, 0.3, s.range * 0.6, 0.35);
        vfx.burst(e, { n: 14, y: 1, color: [2.6, 2.2, 1], speed: 4, up: 4, life: 0.5, size: 0.3 }); vfx.kick(0.2);
      },
      charge(s, p, dir) {
        const a = { x: p.x, z: p.z };
        vfx.streak(a, dir, s.length, s.width, 0xffe08a, 0.45); vfx.streak(a, dir, s.length, s.width * 0.35, 0xffffff, 0.3);
        for (let i = 1; i <= 3; i++) later(i * 0.05, () => vfx.ring(to(a, dir, s.length * i / 3), 0xfff0b0, 0.3, 2.6, 0.35));
      },
      spin(s, p) {                                             // освящение: свет расходится по земле и поднимается вверх
        vfx.ring(p, 0xffe08a, s.radius * 0.2, s.radius, 0.35, 0.14, 1.3); vfx.slash(p, null, s.radius, Math.PI * 2, 0xfff0b0, 0.3, 0.3, 1);
        vfx.burst(p, { n: 18, y: 0.2, color: [2.4, 2, 0.9], speed: 1, up: 7, life: 0.7, size: 0.28, grav: -0.5, radius: s.radius * 0.8 });
      },
      ground(s, p) {                                           // молот света: столб с неба, кольца, свет вверх
        const c = { x: p.x, z: p.z };
        vfx.pillar(c, s.radius * 0.3, 12, 0xffe08a, 0.6); vfx.crack(c, s.radius, 0xffd060);
        for (let i = 0; i < 3; i++) later(i * 0.1, () => vfx.ring(c, 0xffe08a, s.radius * 0.2, s.radius * (1 + i * 0.25), 0.45, 0.14, 1.1));
        vfx.burst(c, { n: 60, y: 0.2, color: [2.6, 2.2, 1], speed: 3, up: 10, life: 1, size: 0.35, grav: -0.5, radius: s.radius * 0.7 });
        vfx.flashAt(c, 0xfff0b0, 60); vfx.kick(0.7);
      },
      buff(s, p) {
        vfx.pillar(p, 0.7, 6, 0xffe08a, 0.6); vfx.ring(p, 0xffe08a, 0.5, 5, 0.6, 0.14, 1.1);
        vfx.burst(p, { n: 46, y: 0.2, color: [2.4, 2.1, 1], speed: 1.2, up: 8, life: 1.1, size: 0.3, grav: -1, radius: 1.5 });
      },
    },
    // ----- друид: природа. Шипы и корни вырастают из земли, вокруг кружат листья -----
    nature: {
      ground(s, p) {                                           // залп шипов: колючки пробивают землю по кругу
        const c = { x: p.x, z: p.z };
        spikes(c, 9, s.radius * 0.85, 1.5, 0x5f9a3a, 0.9);
        vfx.ring(c, 0x8fe07a, s.radius * 0.2, s.radius * 1.1, 0.4, 0.14, 1.6);
        vfx.burst(c, { n: 22, y: 0.3, color: [0.55, 0.42, 0.25], speed: 4, up: 4, life: 0.7, size: 0.45, grav: 9, radius: s.radius * 0.5 });       // комья земли
        leaves(c, 14, s.radius * 0.6); vfx.kick(0.18);
      },
      cone(s, p, dir) {                                        // хватка корней: корни выползают веером и сжимаются
        const a = { x: p.x, z: p.z };
        for (let i = 0; i < 9; i++) {
          const d = rot(dir, (i / 8 - 0.5) * s.angle * 0.9), r = s.range * (0.35 + 0.6 * ((i * 5) % 7) / 7);
          later(i * 0.025, () => { const q = to(a, d, r); root(q, Math.atan2(d.x, d.z), 1.4 + rnd() * 0.8, 1.6); vfx.burst(q, { n: 5, y: 0.2, color: [0.5, 0.4, 0.22], speed: 2, up: 2.5, life: 0.6, size: 0.35, grav: 8 }); });
        }
        vfx.slash(a, dir, s.range, s.angle, 0x6fbf5a, 0.4, 0.3); vfx.kick(0.2);
      },
      charge(s, p, dir) {                                      // звериный прыжок: след из листьев и травы, удар лапами в конце
        const a = { x: p.x, z: p.z }, e = to(a, dir, s.length);
        vfx.streak(a, dir, s.length, s.width * 0.6, 0xb8e07a, 0.35);
        for (let i = 1; i <= 5; i++) later(i * 0.035, () => leaves(to(a, dir, s.length * i / 5), 5, 0.6));
        later(0.18, () => { vfx.ring(e, 0xb8e07a, 0.3, 3.4, 0.4); spikes(e, 5, 1.6, 0.9, 0x6aa040, 0.6); vfx.kick(0.25); });
      },
      spin(s, p) {                                             // буря шипов: колючки кружат вокруг друида
        const c = { x: p.x, z: p.z }, t = G.time * 5;
        for (let i = 0; i < 10; i++) {
          const a = t + i * 0.628, r = s.radius * (0.4 + 0.5 * ((i * 3) % 5) / 5);
          vfx.emit(c.x + Math.cos(a) * r, 0.6 + rnd() * 1.2, c.z + Math.sin(a) * r, -Math.sin(a) * 6, 0.4, Math.cos(a) * 6, 0.4, 0.34, 0.9, 1.9, 0.5, 0);
        }
        vfx.slash(c, null, s.radius, Math.PI * 2, 0x8fe07a, 0.3, 0.6, 1);
        spikes(c, 3, s.radius * 0.9, 1.0, 0x5f9a3a, 0.5);
      },
      buff(s, p) {                                             // сила рощи: из земли вырастает кольцо ростков, вверх идут листья и пыльца
        const c = { x: p.x, z: p.z };
        for (let i = 0; i < 12; i++) { const a = i * 0.5236, q = { x: c.x + Math.cos(a) * 2.2, z: c.z + Math.sin(a) * 2.2 }; later(i * 0.02, () => root(q, a + Math.PI, 1.2, 1.6, 0x7fbf4a)); }
        vfx.pillar(c, 0.9, 6, 0xa8f08a, 0.7); vfx.ring(c, 0xa8f08a, 0.5, 5, 0.6, 0.14, 1.3);
        vfx.burst(c, { n: 40, y: 0.3, color: [1.2, 2.2, 0.7], speed: 1.2, up: 6, life: 1.2, size: 0.3, grav: -1, radius: 1.6 });
        leaves(c, 20, 1.4);
      },
    },
    // ----- берсерк: сталь. Тяжёлые дуги, искры, раскол земли с камнями -----
    steel: {
      cone(s, p, dir) {
        vfx.slash(p, dir, s.range, s.angle, 0xff6a3a, 0.3); vfx.slash(p, dir, s.range * 0.85, s.angle * 0.9, 0xfff0c0, 0.2, 1.4);
        for (let i = 0; i < 5; i++) { const d = rot(dir, (i / 4 - 0.5) * s.angle * 0.8); vfx.burst(to(p, d, s.range * 0.8), { n: 4, y: 1, color: [3, 1.8, 0.6], speed: 6, up: 3, life: 0.3, size: 0.22, grav: 12 }); }
        vfx.burst(to(p, dir, s.range * 0.5), { n: 8, y: 0.2, color: [0.6, 0.5, 0.4], speed: 3, up: 1.5, life: 0.6, size: 0.5, grav: -0.3, radius: 1 });      // пыль из-под замаха
        vfx.kick(0.22);
      },
      charge(s, p, dir) {
        const a = { x: p.x, z: p.z }, e = to(a, dir, s.length);
        vfx.streak(a, dir, s.length, s.width * 0.7, 0xff8a4a, 0.4); vfx.streak(a, dir, s.length, s.width * 0.25, 0xffffff, 0.25);
        for (let i = 1; i <= 6; i++) later(i * 0.03, () => vfx.burst(to(a, dir, s.length * i / 6), { n: 5, y: 0.2, color: [0.62, 0.52, 0.4], speed: 2, up: 1.4, life: 0.8, size: 0.6, grav: -0.2, radius: 0.8 }));
        later(0.2, () => { vfx.ring(e, 0xffb070, 0.4, 4.2, 0.4); vfx.crack(e, 2.2, 0xff7a3a, 1.0); vfx.kick(0.4); });
      },
      spin(s, p) {
        vfx.slash(p, null, s.radius, Math.PI * 2, 0xff7a3a, 0.28, 1.1, 1); vfx.slash(p, null, s.radius * 0.7, Math.PI * 2, 0xfff0c0, 0.25, 1.6, 1);
        const t = G.time * 9;
        for (let i = 0; i < 6; i++) { const a = t + i * 1.047; vfx.emit(p.x + Math.cos(a) * s.radius * 0.8, 1 + rnd() * 0.6, p.z + Math.sin(a) * s.radius * 0.8, -Math.sin(a) * 7, 1, Math.cos(a) * 7, 0.3, 0.24, 3, 1.8, 0.6, 10); }
        vfx.burst(p, { n: 6, y: 0.15, color: [0.6, 0.5, 0.4], speed: 4, up: 0.8, life: 0.6, size: 0.6, grav: -0.2, radius: s.radius * 0.6 });
      },
      groundcast(s, p) { vfx.ring(p, 0xff6a3a, s.radius * 0.95, s.radius, s.delay, 0.14, 1.2); },      // пока топор поднят: обод будущего раскола
      ground(s, p) {
        const c = { x: p.x, z: p.z };
        vfx.crack(c, s.radius, 0xff5a1a, 2.2); vfx.ring(c, 0xffb070, s.radius * 0.2, s.radius * 1.2, 0.45); vfx.pillar(c, s.radius * 0.5, 4, 0xff7a3a, 0.35);
        rocks(c, 12, s.radius * 0.6);
        vfx.burst(c, { n: 40, y: 0.2, color: [0.62, 0.52, 0.4], speed: 6, up: 3, life: 1.2, size: 0.8, grav: -0.3, radius: s.radius * 0.5 });
        vfx.burst(c, { n: 30, y: 0.4, color: [3, 1.6, 0.5], speed: 8, up: 8, life: 0.6, size: 0.3, grav: 14, radius: s.radius * 0.3 });
        vfx.flashAt(c, 0xff8a3a, 70); vfx.kick(0.9);
      },
      buff(s, p) {                                             // ярость: красный столб, языки пламени по кругу, жар вверх
        const c = { x: p.x, z: p.z };
        vfx.pillar(c, 1.2, 9, 0xff3a1a, 0.7); vfx.ring(c, 0xff4a2a, 0.5, 6, 0.6, 0.14, 1.6); vfx.crack(c, 2.4, 0xff3a1a, 1.2);
        for (let i = 0; i < 16; i++) { const a = i * 0.3927; later(i * 0.015, () => vfx.emit(c.x + Math.cos(a) * 1.4, 0.2, c.z + Math.sin(a) * 1.4, Math.cos(a) * 0.4, 4 + rnd() * 2, Math.sin(a) * 0.4, 0.7, 0.6, 3, 0.9, 0.3, -0.5)); }
        vfx.burst(c, { n: 40, y: 0.5, color: [3, 0.9, 0.3], speed: 2, up: 7, life: 0.9, size: 0.35, grav: -1, radius: 1.2 });
        vfx.flashAt(c, 0xff4a2a, 60); vfx.kick(0.5);
      },
    },
  };
  // Стиль умения: у друида и берсерка свой (природа и сталь), у остальных из поля fx в data.js.
  const styleOf = (s) => (s.cls === 'druid' ? 'nature' : s.cls === 'berserker' && !s.fx ? 'steel' : s.fx);
  // Возвращает true, если у умения есть свой вид для этого момента; иначе движок рисует общий.
  return (kind, s, p, dir) => { const f = F[styleOf(s)]?.[kind]; if (!f) return false; f(s, p, dir); return true; };
}
