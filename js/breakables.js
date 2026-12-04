// ============================================================================
//  ЛОМАЮЩИЕСЯ ПРЕДМЕТЫ. В стоянках врагов по острову стоят бочки, ящики, бочонки и мешки.
//  Их можно разбить: щелчком (герой подойдёт и ударит), обычным ударом рядом или любым умением, которое их задевает.
//  Предмет разлетается щепками и пылью, иногда из него выпадают монеты или зелье. Через RESPAWN секунд он появляется снова.
//  Модели: набор лагеря KayKit (models/m_camp.glb). Удары передаёт js/game/hero.js: W.breakables.hit(форма, точка, направление).
// ============================================================================
import * as THREE from 'three';
import { FILES, loadProp } from './assets.js';

const KINDS = [
  { model: 'barrel', name: 'Бочка', r: 0.7, s: 1.1, wood: [0.62, 0.42, 0.24] },
  { model: 'crate_A_big', name: 'Ящик', r: 0.8, s: 1.0, wood: [0.7, 0.52, 0.3] },
  { model: 'crate_B_small', name: 'Ящичек', r: 0.6, s: 1.1, wood: [0.72, 0.55, 0.32] },
  { model: 'keg', name: 'Бочонок', r: 0.6, s: 1.2, wood: [0.55, 0.38, 0.22] },
  { model: 'sack', name: 'Мешок', r: 0.6, s: 1.2, wood: [0.78, 0.7, 0.5] },
];
const RESPAWN = 180, SHARE = 0.3;                          // у какой доли стоянок врагов есть бочки и ящики

export function initBreakables(W) {
  const { scene, world, P, G, vfx, sfx, rand } = W;
  const items = [];
  let lib = null;

  async function build() {
    if (!FILES.m_camp) return;
    try { lib = (await loadProp(FILES.m_camp)).scene; } catch (err) { console.warn('Ломающиеся предметы не загрузились:', err); return; }
    let s = 99;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (const p of W.packs ?? []) {
      if (rnd() > SHARE) continue;
      for (let i = 0, n = rnd() < 0.4 ? 2 : 1; i < n; i++) {
        const a = rnd() * 6.283, d = 6 + rnd() * 4, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, kind = KINDS[Math.floor(rnd() * KINDS.length)];
        const src = lib.getObjectByName(kind.model); if (!src) continue;
        const obj = src.clone(true);
        obj.position.set(x, 0, z); obj.rotation.set(0, rnd() * 6.283, 0); obj.scale.multiplyScalar(kind.s);
        obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        scene.add(obj);
        const it = { kind, obj, x, z, alive: true, t: 0, ob: world.obst.add(x, z, kind.r) };
        it.target = { kind: 'breakable', x, z, reach: 2.4, item: it, get label() { return kind.name; } };
        W.clickable(it.target, x, z, kind.r + 0.3, 1.4); it.click = W.clickables[W.clickables.length - 1];      // щелчок и подсказка F
        items.push(it);
      }
    }
  }
  build();

  function smashItem(it, dir) {
    if (!it.alive) return;
    it.alive = false; it.t = RESPAWN;
    it.obj.visible = false; world.obst.remove(it.ob);
    if (it.click) { const i = W.clickables.indexOf(it.click); if (i >= 0) W.clickables.splice(i, 1); if (P.interact === it.target) P.interact = null; }
    const p = { x: it.x, z: it.z }, [r, g, b] = it.kind.wood;
    // щепки: короткие бруски разлетаются от удара
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.08 + Math.random() * 0.08, 0.06, 0.3 + Math.random() * 0.3), new THREE.MeshStandardMaterial({ color: new THREE.Color(r, g, b), roughness: 0.9, transparent: true }));
      m.castShadow = true;
      const a = Math.random() * 6.283, sp = 2 + Math.random() * 4, vx = Math.cos(a) * sp + (dir?.x ?? 0) * 2, vz = Math.sin(a) * sp + (dir?.z ?? 0) * 2, vy = 3 + Math.random() * 4, life = 1.6, rx = (Math.random() - 0.5) * 16;
      vfx.add(m, life, (k) => {
        const t = Math.min(k * life, 0.85); let y = 0.5 + vy * t - 10 * t * t; if (y < 0.04) y = 0.04;
        m.position.set(p.x + vx * t * 0.7, y, p.z + vz * t * 0.7); m.rotation.set(rx * t, a, rx * 0.6 * t);
        m.material.opacity = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
      });
    }
    vfx.burst(p, { n: 16, y: 0.4, color: [r * 1.1, g * 1.1, b * 1.1], speed: 3, up: 1.6, life: 0.9, size: 0.7, grav: -0.2, radius: 0.6 });
    vfx.kick(0.12); sfx.play('smash');
    // добыча
    const roll = Math.random();
    if (roll < 0.35) W.spawnDrop('coins', p, Math.round(rand(4, 12) * (1 + P.level * 0.3)));
    else if (roll < 0.47) W.spawnDrop('potion', p, Math.random() < 0.65 ? 'hp' : 'mp');
    W.daily?.track('smash', 1);
  }
  // Удар по области: форма умения или обычного удара (circle или cone), как в js/game/shapes.js
  function hit(shape, pos, dir) {
    if (!lib || G.dng || G.castle) return;
    for (const it of items) {
      if (!it.alive || Math.abs(it.x - pos.x) > 16 || Math.abs(it.z - pos.z) > 16) continue;
      if (W.inShape(shape, pos, dir, it, it.kind.r) && !world.obst.blocksAttack(pos, it)) smashItem(it, dir);
    }
  }
  // Щелчок по предмету: герой подошёл (js/game/hero.js) — замах и удар
  function smash(target) {
    const it = target.item; if (!it?.alive) return;
    P.actor.root.rotation.y = Math.atan2(it.x - P.pos.x, it.z - P.pos.z);
    P.actor.attack(0.2); sfx.play('swing');
    const d = Math.hypot(it.x - P.pos.x, it.z - P.pos.z) || 1;
    G.timers.push({ t: 0.2, fn: () => {
      if (!world.obst.blocksAttack(P.pos, it)) smashItem(it, { x: (it.x - P.pos.x) / d, z: (it.z - P.pos.z) / d });
    } });
  }
  // Возвращаются на место, когда герой далеко
  setInterval(() => {
    for (const it of items) {
      if (it.alive) continue;
      it.t -= 5;
      if (it.t <= 0 && Math.hypot(it.x - P.pos.x, it.z - P.pos.z) > 40) { it.alive = true; it.obj.visible = true; it.ob = world.obst.add(it.x, it.z, it.kind.r); if (it.click && !W.clickables.includes(it.click)) W.clickables.push(it.click); }
    }
  }, 5000);

  const api = { hit, smash, items };
  W.breakables = api;
  return api;
}
