// Добыча
// Часть движка: запускается из js/game.js по порядку. Общие вещи лежат в объекте W:
// то, что создано раньше, часть берёт в начале; то, что создаётся позже или меняется на ходу, читается как W.имя.
import * as THREE from 'three';
import { CONFIG, MATS, QUALITY } from '../data.js';

export async function initLoot(W) {
  const { rand, scene, sfx, G, P, addMat, ui, floatAt } = W;
  Object.assign(W.impl, { spawnDrop, pickUp });

// ---------------------------------------------------------------------------
//  Добыча
// ---------------------------------------------------------------------------
function spawnDrop(kind, pos, payload) {
  const color = kind === 'coins' ? 0xe8c25a : kind === 'potion' ? (payload === 'hp' ? 0xd0453a : 0x3a7aff) : kind === 'item' ? (payload?.q > 0 ? new THREE.Color(QUALITY[payload.q][1]).getHex() : 0xff9d42) : 0x9ad0c0;      // луч вещи цвета её качества
  const g = new THREE.Group();
  const geo = kind === 'coins' ? new THREE.CylinderGeometry(0.26, 0.26, 0.08, 10) : new THREE.OctahedronGeometry(kind === 'item' ? 0.4 : 0.28);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: kind === 'item' ? 2.6 : 1.4 }));
  m.position.y = 0.6;
  g.add(m);
  if (kind === 'item') {
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 7, 6),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.2), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    beam.position.y = 3.5;
    g.add(beam);
  }
  g.position.set(pos.x + rand(-1.4, 1.4), 0, pos.z + rand(-1.4, 1.4));
  scene.add(g);
  G.drops.push({ kind, payload, obj: g, spin: m, t: 0 });
}
function pickUp(d) {
  if (d.kind === 'coins') {
    P.coins += d.payload;
    W.daily?.track('coins', d.payload);
    floatAt(P.pos, 2.8, `+${d.payload} монет`, 'gold');
    ui.showLoot('coins', 'Монеты', d.payload);
    sfx.play('coin');
  } else if (d.kind === 'potion') {
    const hp = d.payload === 'hp';
    const name = hp ? 'Зелье здоровья' : 'Зелье маны';
    if (hp) P.hpPotions++; else P.mpPotions++;
    ui.log(`Подобрано: ${name.toLowerCase()}`);
    ui.showLoot(d.payload, name, 1);
    sfx.play('pick');
  } else if (d.kind === 'mat') {
    const { id, n } = d.payload;
    const { name } = MATS[id];
    addMat(id, n);
    ui.log(`Трофей: ${name}${n > 1 ? ` ×${n}` : ''}`);
    ui.showLoot(id, name, n);
    sfx.play('pick');
  }
  else {
    const boss = d.payload.bossReward;
    if (boss && P.bossWeapons[boss]) return true;
    if (P.bag.length >= CONFIG.bagSize) {
      if (!d.warned) { d.warned = true; ui.log('<span class="bad">Сумка полна.</span> Продай лишнее кузнецу.'); }
      return false;
    }
    const { bossReward, ...item } = d.payload;
    P.bag.push(item);
    if (boss) { P.bossWeapons[boss] = true; W.save(); }
    ui.showLoot(d.payload.base, d.payload.name, 1, d.payload);
    ui.log(`Добыча: <span style="color:${d.payload.q > 0 ? QUALITY[d.payload.q][1] : '#ff9d42'}">${d.payload.name}</span>`);
    sfx.play('quest');
  }
  ui.refresh();
  return true;
}
}
