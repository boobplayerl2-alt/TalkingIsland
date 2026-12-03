// ============================================================================
//  ВИД УМЕНИЙ ПО КЛАССАМ. У умения в data.js есть поле fx: стиль эффекта.
//  arrow, wind — лучник; fire, frost, arcane — маг; holy — паладин. Без поля fx остаётся общий вид (берсерк).
//  Сюда попадает только картинка: урон, звук и расчёт попаданий остаются в js/game/hero.js.
// ============================================================================
export function makeSkillFx({ vfx, G }) {
  const rot = (d, a) => ({ x: d.x * Math.cos(a) - d.z * Math.sin(a), z: d.x * Math.sin(a) + d.z * Math.cos(a) });
  const to = (p, d, k) => ({ x: p.x + d.x * k, z: p.z + d.z * k });
  const later = (t, fn) => G.timers.push({ t, fn });
  const rnd = Math.random;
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
  };
  // Возвращает true, если у умения есть свой вид для этого момента; иначе движок рисует общий.
  return (kind, s, p, dir) => { const f = F[s.fx]?.[kind]; if (!f) return false; f(s, p, dir); return true; };
}
