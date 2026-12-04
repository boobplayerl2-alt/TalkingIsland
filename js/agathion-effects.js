// Вид призванной феи на карте. Частицы используют общий игровой пул.
import * as THREE from 'three';
import { Actor } from './assets.js';

export function agathionEffects(W) {
  const { P, scene, vfx } = W;
  const actors = new Map(), anchor = new THREE.Vector3(), rockGeo = new THREE.DodecahedronGeometry(1);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x829789, roughness: .88 });
  const stones = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const piece = new THREE.Mesh(rockGeo, rockMat);
    piece.scale.set(.12, .17, .11);
    stones.add(piece);
  }
  scene.add(stones);
  stones.visible = false;
  let actor, elapsed = 0, emitAfter = 0, positioned = false;

  function show(form) {
    if (actor) actor.root.removeFromParent();
    actor = null;
    positioned = false;
    if (!form) { stones.visible = false; return; }
    if (!actors.has(form)) actors.set(form, new Actor('agathion_' + form));
    actor = actors.get(form);
    scene.add(actor.root);
    actor.root.visible = false;
  }

  function update(dt, form, fusion, effects) {
    if (!actor) return;
    actor.root.visible = !P.dead;
    stones.visible = !P.dead && effects && form === 'stone';
    if (P.dead) return;
    elapsed += dt;
    const yaw = P.actor.root.rotation.y, side = yaw + Math.PI * .72;
    anchor.set(P.pos.x + Math.sin(side) * 1.65, P.pos.y + P.actor.body.position.y + 1.5, P.pos.z + Math.cos(side) * 1.65);
    const pos = actor.root.position;
    if (!positioned || Math.hypot(pos.x - anchor.x, pos.z - anchor.z) > 18) pos.copy(anchor);
    else pos.lerp(anchor, 1 - Math.exp(-dt * 8));
    positioned = true;
    actor.root.rotation.y = yaw;
    actor.update(dt);
    if (!effects) return;
    if (stones.visible) {
      stones.position.copy(fusion ? P.pos : pos);
      if (fusion) stones.position.y += P.actor.body.position.y + 1;
      stones.children.forEach((stone, i) => {
        stone.visible = fusion || i < 3;
        const angle = elapsed * 1.8 + i * Math.PI * 2 / (fusion ? 5 : 3), radius = fusion ? 1.4 : .61;
        stone.position.set(Math.cos(angle) * radius, (fusion ? 0 : .29) + Math.sin(angle * 2) * .17, Math.sin(angle) * radius);
        stone.rotation.set(angle, angle + i, .3);
      });
    }
    emitAfter -= dt;
    if (emitAfter > 0) return;
    emitAfter = fusion ? .09 : .21;
    if (form === 'spark') {
      const base = fusion ? P.pos : pos, spread = fusion ? 2 : .8;
      vfx.emit(base.x + (Math.random() - .5) * spread, base.y + .44, base.z + (Math.random() - .5) * spread,
        .18, 1.4, .14, .48, .17, 2.4, 1.02, .24);
    }
    if (form === 'dew') {
      const base = fusion ? P.pos : pos, spread = fusion ? 2.5 : .82;
      vfx.emit(base.x + (Math.random() - .5) * spread, base.y + (fusion ? 2.7 : .29), base.z + (Math.random() - .5) * spread,
        -.14, -3.1, 0, .48, .12, .42, 1.46, 2);
    }
  }

  function cast(form, color) {
    vfx.ring(P.pos, color, .28, 3.3, .46);
    vfx.burst(P.pos, { n: 16, y: 1, color: form === 'spark' ? [2.4, 1.15, .24] : [.55, 1.72, 1.6],
      speed: 3, up: 3, life: .65, size: .22, grav: 5 });
  }
  return { show, update, cast };
}
