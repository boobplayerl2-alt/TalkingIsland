// ============================================================================
//  ПЕРСОНАЖИ, СОБРАННЫЕ КОДОМ. Каждый строится из простых форм на иерархии
//  суставов и анимируется позами: движок задаёт состояние, а суставы плавно
//  тянутся к позе этого состояния.
//   buildHumanoid — герой в латах, разбойники, лесной великан
//   buildQuadruped — волк, вепрь
//   buildWisp — блуждающий огонёк
// ============================================================================
import * as THREE from 'three';

const PI = Math.PI;
function M(mats, color, o = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...o });
  m.userData.em = m.emissive.clone();
  mats.push(m);
  return m;
}
function mesh(geo, mat, parent, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}
function pivot(parent, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
const sphere = (r, w = 12, h = 9) => new THREE.SphereGeometry(r, w, h);
const cyl = (rt, rb, h, seg = 10) => new THREE.CylinderGeometry(rt, rb, h, seg);
const capsule = (r, len) => new THREE.CapsuleGeometry(r, Math.max(len, 0.01), 4, 10);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cone = (r, h, seg = 8) => new THREE.ConeGeometry(r, h, seg);
function ring(parent, radius, tube, mat, y, flat = 1) {
  const m = mesh(new THREE.TorusGeometry(radius, tube, 6, 22), mat, parent, 0, y, 0);
  m.rotation.x = PI / 2;
  m.scale.y = flat;
  return m;
}

// Плавный переход суставов к позе. Поза: { сустав: [rx, ry, rz] }, пропущенные суставы идут к нулю.
const ZERO = [0, 0, 0];
function applyPose(J, pose, a) {
  for (const k in J) {
    const r = J[k].rotation, t = pose[k] || ZERO;
    r.x += (t[0] - r.x) * a; r.y += ((t[1] || 0) - r.y) * a; r.z += ((t[2] || 0) - r.z) * a;
  }
}

// ---------------------------------------------------------------------------
//  Оружие
// ---------------------------------------------------------------------------
function bladeShape(s) {
  const sh = new THREE.Shape();
  sh.moveTo(0.04 * s, -0.2 * s);
  sh.quadraticCurveTo(0.3 * s, -0.24 * s, 0.56 * s, -0.56 * s);
  sh.quadraticCurveTo(0.8 * s, 0, 0.56 * s, 0.56 * s);
  sh.quadraticCurveTo(0.3 * s, 0.24 * s, 0.04 * s, 0.2 * s);
  sh.closePath();
  return sh;
}
// Двуручная секира с двумя лезвиями. Возвращает материал орнамента: он светится цветом редкости.
function buildAxe(parent, mats) {
  const wood = M(mats, 0x3a2717, { roughness: 0.8 });
  const steel = M(mats, 0xc4c8d0, { metalness: 0.95, roughness: 0.22 });
  const dark = M(mats, 0x2a2c33, { metalness: 0.9, roughness: 0.35 });
  const inlay = M(mats, 0xc9a24a, { metalness: 1, roughness: 0.3 });
  mesh(cyl(0.045, 0.05, 2.4, 8), wood, parent, 0, 0.45, 0);
  for (const y of [-0.7, -0.2, 0.75, 1.05, 1.6]) mesh(cyl(0.065, 0.065, 0.07, 8), dark, parent, 0, y, 0);
  mesh(sphere(0.09, 8, 6), inlay, parent, 0, -0.78, 0);
  mesh(cone(0.07, 0.42, 6), steel, parent, 0, 1.86, 0);
  const blade = new THREE.ExtrudeGeometry(bladeShape(1), { depth: 0.05, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.03, bevelSegments: 1 });
  const orn = new THREE.ExtrudeGeometry(bladeShape(0.62), { depth: 0.11, bevelEnabled: false });
  for (const side of [1, -1]) {
    const b = mesh(blade, steel, parent, 0, 1.32, -0.025 * side);
    b.scale.x = side;
    if (side < 0) b.position.z = -0.025;
    const o = mesh(orn, inlay, parent, 0.08 * side, 1.32, -0.055);
    o.scale.x = side;
  }
  mesh(box(0.2, 0.34, 0.14), dark, parent, 0, 1.32, 0);
  return inlay;
}
function buildHammer(parent, mats) {
  const wood = M(mats, 0x3a2717, { roughness: 0.8 }), iron = M(mats, 0x5a5d66, { metalness: 0.85, roughness: 0.4 });
  const inlay = M(mats, 0xc9a24a, { metalness: 1, roughness: 0.3 });
  mesh(cyl(0.05, 0.055, 2.3, 8), wood, parent, 0, 0.45, 0);
  mesh(box(0.5, 0.5, 0.95), iron, parent, 0, 1.45, 0);
  for (const z of [-0.42, 0.42]) mesh(box(0.56, 0.56, 0.1), inlay, parent, 0, 1.45, z);
  mesh(sphere(0.09, 8, 6), inlay, parent, 0, -0.72, 0);
  return inlay;
}
function buildPick(parent, mats) {
  const wood = M(mats, 0x4a3320, { roughness: 0.85 }), iron = M(mats, 0x6a6d74, { metalness: 0.8, roughness: 0.4 });
  mesh(cyl(0.04, 0.05, 1.6, 7), wood, parent, 0, 0.4, 0);
  const head = mesh(cyl(0.02, 0.07, 1.0, 5), iron, parent, 0, 1.15, 0); head.rotation.x = PI / 2;
  return iron;
}
function buildClub(parent, mats) {
  const wood = M(mats, 0x4a3320, { roughness: 0.9 });
  const iron = M(mats, 0x55585e, { metalness: 0.7, roughness: 0.5 });
  mesh(cyl(0.1, 0.045, 1.15, 7), wood, parent, 0, 0.42, 0);
  for (const y of [0.6, 0.85]) mesh(cyl(0.11, 0.11, 0.06, 7), iron, parent, 0, y, 0);
}
function buildBow(parent, mats) {
  const wood = M(mats, 0x5a3d22, { roughness: 0.8 });
  const arc = mesh(new THREE.TorusGeometry(0.6, 0.03, 5, 14, PI), wood, parent, 0, 0, 0.1);
  arc.rotation.set(0, PI / 2, -PI / 2);
  mesh(cyl(0.008, 0.008, 1.2, 4), M(mats, 0xd8d2c0), parent, 0, 0, 0.1);
}
function buildTrunk(parent, mats, bark, moss) {
  mesh(cyl(0.2, 0.1, 2.0, 6), bark, parent, 0, 0.65, 0);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2;
    mesh(new THREE.IcosahedronGeometry(0.16, 0), i % 2 ? moss : bark, parent, Math.cos(a) * 0.2, 1.6 + (i % 2) * 0.12, Math.sin(a) * 0.2);
  }
}

// ---------------------------------------------------------------------------
//  Облик гуманоидов
// ---------------------------------------------------------------------------
const LOOK = {
  // Коренастый воин в тёмных латах с золотой отделкой
  knight(o, J, mats) {
    const steel = M(mats, o.steel ?? 0x3c3f4a, { metalness: 0.85, roughness: 0.34 });
    const gold = M(mats, o.trim ?? 0xc9a24a, { metalness: 1, roughness: 0.28 });
    const cloth = M(mats, o.cloth ?? 0x1b1a1e, { roughness: 0.95 });
    const skin = M(mats, 0xd7a07c, { roughness: 0.6 });
    const white = M(mats, o.beard ?? 0xece9e2, { roughness: 0.95 });
    const dark = M(mats, 0x0e0e10);
    const W = o.torsoW, H = o.torsoH, A = o.armLen, L = o.legLen, r = o.headR;

    const prof = [[0.001, 0], [W * 0.82, 0], [W * 0.93, H * 0.25], [W, H * 0.6], [W * 0.9, H * 0.85], [W * 0.5, H * 0.98], [0.001, H]]
      .map((p) => new THREE.Vector2(p[0], p[1]));
    mesh(new THREE.LatheGeometry(prof, 18), steel, J.spine).scale.z = 0.8;
    ring(J.spine, W * 0.88, 0.065, gold, H * 0.12, 0.8);
    ring(J.spine, W * 0.97, 0.03, gold, H * 0.6, 0.8);
    ring(J.spine, W * 0.5, 0.06, gold, H * 0.97, 0.85);
    mesh(new THREE.TorusGeometry(0.13, 0.028, 6, 16), gold, J.spine, 0, H * 0.62, W * 0.8);       // нагрудный знак
    mesh(box(0.05, 0.2, 0.03), gold, J.spine, 0, H * 0.62, W * 0.81);
    mesh(box(0.2, 0.05, 0.03), gold, J.spine, 0, H * 0.62, W * 0.81);
    mesh(box(0.2, 0.16, 0.08), gold, J.spine, 0, H * 0.12, W * 0.72);                                // пряжка

    for (const a of [-0.5, 0.5, 1.45, -1.45, 2.65, -2.65]) {                                         // набедренные пластины
      const p = pivot(J.hips, Math.sin(a) * W * 0.8, 0.06, Math.cos(a) * W * 0.64);
      p.rotation.order = 'YXZ';
      p.rotation.set(-0.24, a, 0);
      mesh(box(0.34, 0.46, 0.05), steel, p, 0, -0.23, 0);
      mesh(box(0.35, 0.05, 0.065), gold, p, 0, -0.45, 0);
      mesh(box(0.05, 0.4, 0.06), gold, p, 0, -0.22, 0.005);
    }
    for (const [arm, fore, s] of [[J.armL, J.foreL, -1], [J.armR, J.foreR, 1]]) {
      const top = new THREE.SphereGeometry(0.37, 14, 7, 0, PI * 2, 0, PI / 2);                       // наплечник в два слоя
      const p1 = mesh(top, steel, arm, 0.05 * s, 0, 0); p1.scale.set(1, 0.8, 1.08);
      ring(arm, 0.37, 0.03, gold, 0, 1.08).position.x = 0.05 * s;
      const p2 = mesh(new THREE.SphereGeometry(0.3, 12, 6, 0, PI * 2, 0, PI / 2), steel, arm, 0.08 * s, -0.14, 0); p2.scale.set(1, 0.7, 1.05);
      ring(arm, 0.3, 0.025, gold, -0.14, 1.05).position.x = 0.08 * s;
      const spike = mesh(cone(0.07, 0.24, 6), gold, arm, 0.12 * s, 0.3, 0); spike.rotation.z = -0.4 * s;
      mesh(capsule(0.13, A / 2 - 0.2), cloth, arm, 0, -A / 4, 0);
      mesh(sphere(0.15, 8, 6), steel, fore);
      mesh(cyl(0.16, 0.125, A / 2, 10), steel, fore, 0, -A / 4, 0);
      ring(fore, 0.155, 0.02, gold, -A * 0.08); ring(fore, 0.135, 0.02, gold, -A * 0.4);
      mesh(sphere(0.155, 8, 6), steel, fore, 0, -A / 2, 0);
    }
    for (const [leg, shin] of [[J.legL, J.shinL], [J.legR, J.shinR]]) {
      mesh(capsule(0.18, L / 2 - 0.24), cloth, leg, 0, -L / 4, 0);
      mesh(sphere(0.18, 8, 6), steel, shin);
      mesh(cone(0.06, 0.16, 5), gold, shin, 0, 0.02, 0.17).rotation.x = PI / 2;
      mesh(cyl(0.19, 0.155, L / 2 - 0.04, 10), steel, shin, 0, -L / 4, 0);
      ring(shin, 0.17, 0.02, gold, -L * 0.36);
      const boot = mesh(capsule(0.15, 0.2), steel, shin, 0, -L / 2 + 0.13, 0.1); boot.rotation.x = PI / 2;
    }
    mesh(sphere(r, 14, 10), skin, J.head).scale.y = 1.06;
    for (const s of [-1, 1]) {
      mesh(sphere(0.07, 6, 5), skin, J.head, s * r * 0.98, 0, 0);
      mesh(sphere(0.035, 6, 5), dark, J.head, s * r * 0.38, r * 0.12, r * 0.9);
      const brow = mesh(box(r * 0.5, 0.05, 0.07), white, J.head, s * r * 0.38, r * 0.34, r * 0.88); brow.rotation.z = -s * 0.3;
      const mou = mesh(capsule(0.05, r * 0.5), white, J.head, s * r * 0.36, -r * 0.3, r * 0.92); mou.rotation.z = s * 1.05;
    }
    mesh(sphere(0.07, 6, 5), skin, J.head, 0, -r * 0.05, r * 0.98);
    const beard = mesh(cone(r * 0.82, r * 1.9, 10), white, J.head, 0, -r * 1.05, r * 0.5);
    beard.rotation.x = PI; beard.scale.z = 0.62;
    const chin = mesh(sphere(r * 0.8, 10, 6), white, J.head, 0, -r * 0.45, r * 0.3); chin.scale.set(1.02, 0.7, 0.9);
    if (o.helmet) {                                       // шахтёрская каска с фонарём
      const dome = mesh(new THREE.SphereGeometry(r * 1.08, 12, 6, 0, PI * 2, 0, PI / 2), steel, J.head, 0, r * 0.12, 0);
      dome.scale.y = 0.85;
      ring(J.head, r * 1.1, 0.035, gold, r * 0.14);
      mesh(sphere(0.07, 6, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd27a).multiplyScalar(3) }), J.head, 0, r * 0.55, r * 0.95).castShadow = false;
    }
    if (o.weapon === 'hammer') return { glow: buildHammer(J.weapon, mats) };
    if (o.weapon === 'pick') return { glow: buildPick(J.weapon, mats) };
    return { glow: buildAxe(J.weapon, mats) };
  },

  // Гремлин: мелкий зелёный пакостник с большими ушами
  gremlin(o, J, mats) {
    const skin = M(mats, o.skin ?? 0x6f9a3c, { roughness: 0.7 }), dark = M(mats, 0x3d5a22, { roughness: 0.8 });
    const rag = M(mats, o.cloth ?? 0x6a4a2c, { roughness: 0.95 }), bone = M(mats, 0xe6dfc8, { roughness: 0.6 });
    const eye = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe14a).multiplyScalar(2.5) });
    const W = o.torsoW, H = o.torsoH, A = o.armLen, L = o.legLen, r = o.headR;
    mesh(sphere(W, 10, 8), skin, J.spine, 0, H * 0.45, 0).scale.set(1, 1.15, 0.85);
    mesh(cyl(W * 0.9, W * 1.1, H * 0.45, 8), rag, J.hips, 0, -H * 0.05, 0);
    for (const [arm, fore] of [[J.armL, J.foreL], [J.armR, J.foreR]]) {
      mesh(capsule(0.075, A / 2 - 0.12), skin, arm, 0, -A / 4, 0);
      mesh(capsule(0.065, A / 2 - 0.1), skin, fore, 0, -A / 4, 0);
      mesh(sphere(0.11, 6, 5), dark, fore, 0, -A / 2, 0);
    }
    for (const [leg, shin] of [[J.legL, J.shinL], [J.legR, J.shinR]]) {
      mesh(capsule(0.09, L / 2 - 0.14), skin, leg, 0, -L / 4, 0);
      mesh(capsule(0.075, L / 2 - 0.12), skin, shin, 0, -L / 4, 0);
      mesh(capsule(0.08, 0.14), dark, shin, 0, -L / 2 + 0.07, 0.08).rotation.x = PI / 2;
    }
    mesh(sphere(r, 12, 9), skin, J.head).scale.set(1.1, 0.95, 1);
    mesh(cone(r * 0.25, r * 0.6, 5), skin, J.head, 0, -r * 0.1, r * 1.05).rotation.x = PI / 2;
    for (const s of [-1, 1]) {
      const ear = mesh(cone(r * 0.32, r * 1.5, 4), skin, J.head, s * r * 1.35, r * 0.25, -r * 0.1);
      ear.rotation.z = -s * 1.25; ear.scale.z = 0.35;
      mesh(sphere(r * 0.2, 6, 5), eye, J.head, s * r * 0.42, r * 0.18, r * 0.82).castShadow = false;
      mesh(cone(0.03, 0.1, 4), bone, J.head, s * r * 0.22, -r * 0.42, r * 0.8).rotation.x = PI;
    }
    if (o.crown) for (let i = 0; i < 5; i++) {
      const a = (i / 5) * PI - PI / 2;
      mesh(cone(0.05, 0.3, 4), bone, J.head, Math.sin(a) * r * 0.75, r * 0.95, Math.cos(a) * r * 0.5).rotation.z = -Math.sin(a) * 0.5;
    }
    if (o.weapon === 'sling') {
      mesh(sphere(0.1, 6, 5), M(mats, 0x77756e, { roughness: 0.9 }), J.weapon, 0, 0.05, 0);
    } else {
      const iron = M(mats, 0x6a6c70, { metalness: 0.6, roughness: 0.5 });
      mesh(cyl(0.04, 0.05, 0.9, 6), rag, J.weapon, 0, 0.3, 0);
      mesh(box(0.05, 0.5, 0.34), iron, J.weapon, 0, 0.72, 0.12);
    }
    return {};
  },

  // Разбойник в капюшоне: дубина или лук
  rogue(o, J, mats) {
    const cloth = M(mats, o.cloth), hood = M(mats, o.hood), dark = M(mats, 0x241d18, { roughness: 0.9 });
    const skin = M(mats, 0xc9946c, { roughness: 0.65 }), leather = M(mats, 0x4a3524, { roughness: 0.8 });
    const W = o.torsoW, H = o.torsoH, A = o.armLen, L = o.legLen, r = o.headR;
    mesh(cyl(W * 0.82, W, H, 10), cloth, J.spine, 0, H / 2, 0).scale.z = 0.72;
    mesh(cyl(W * 1.02, W * 1.15, H * 0.4, 10), cloth, J.hips, 0, -H * 0.12, 0).scale.z = 0.72;
    ring(J.spine, W * 0.98, 0.05, leather, H * 0.14, 0.72);
    const strap = mesh(box(0.09, H * 1.1, 0.04), leather, J.spine, 0, H * 0.52, W * 0.66); strap.rotation.z = 0.7;
    for (const [arm, fore] of [[J.armL, J.foreL], [J.armR, J.foreR]]) {
      mesh(sphere(0.14, 8, 6), cloth, arm);
      mesh(capsule(0.1, A / 2 - 0.18), cloth, arm, 0, -A / 4, 0);
      mesh(capsule(0.085, A / 2 - 0.16), leather, fore, 0, -A / 4, 0);
      mesh(sphere(0.1, 7, 5), skin, fore, 0, -A / 2, 0);
    }
    for (const [leg, shin] of [[J.legL, J.shinL], [J.legR, J.shinR]]) {
      mesh(capsule(0.13, L / 2 - 0.24), dark, leg, 0, -L / 4, 0);
      mesh(capsule(0.11, L / 2 - 0.2), leather, shin, 0, -L / 4, 0);
      mesh(capsule(0.1, 0.16), leather, shin, 0, -L / 2 + 0.09, 0.08).rotation.x = PI / 2;
    }
    mesh(sphere(r, 12, 9), skin, J.head);
    const hd = mesh(new THREE.SphereGeometry(r * 1.2, 12, 8, 0, PI * 2, 0, 2.05), hood, J.head, 0, r * 0.05, -r * 0.08); hd.rotation.x = -0.4;
    mesh(cone(r * 0.5, r * 0.9, 6), hood, J.head, 0, r * 0.75, -r * 1.0).rotation.x = -2.1;
    mesh(box(r * 1.5, r * 0.5, 0.06), dark, J.head, 0, -r * 0.35, r * 0.82);                         // платок на лице
    if (o.weapon === 'bow') {
      buildBow(J.weapon, mats);
      const q = mesh(cyl(0.09, 0.07, 0.6, 7), leather, J.spine, 0.12, H * 0.6, -W * 0.72); q.rotation.z = 0.5;
    } else buildClub(J.weapon, mats);
    return {};
  },

  // Лесной великан: кора, мох, рога, горящие глаза
  giant(o, J, mats) {
    const bark = M(mats, 0x4b3828, { roughness: 1, flatShading: true });
    const dark = M(mats, 0x2e2219, { roughness: 1, flatShading: true });
    const moss = M(mats, 0x3c5220, { roughness: 1, flatShading: true });
    const bone = M(mats, 0xd9d0b6, { roughness: 0.7 });
    const eye = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x7dff4a).multiplyScalar(3) });
    const W = o.torsoW, H = o.torsoH, A = o.armLen, L = o.legLen, r = o.headR;
    const ico = (rad) => new THREE.IcosahedronGeometry(rad, 0);
    mesh(cyl(W * 0.95, W * 0.78, H, 7), bark, J.spine, 0, H / 2, 0).scale.z = 0.8;
    mesh(ico(W * 0.72), dark, J.spine, 0, H * 0.3, W * 0.25);
    mesh(cyl(W * 0.8, W * 0.6, 0.4, 7), dark, J.hips, 0, -0.1, 0);
    for (const s of [-1, 1]) {
      mesh(ico(0.34), moss, J.spine, s * W * 0.95, H * 0.98, 0);
      mesh(ico(0.2), moss, J.spine, s * W * 0.5, H * 1.05, -0.2);
    }
    mesh(ico(0.26), moss, J.spine, 0, H * 0.9, -W * 0.7);
    for (const [arm, fore] of [[J.armL, J.foreL], [J.armR, J.foreR]]) {
      mesh(cyl(0.2, 0.16, A / 2, 6), bark, arm, 0, -A / 4, 0);
      mesh(ico(0.2), dark, fore);
      mesh(cyl(0.17, 0.21, A / 2, 6), bark, fore, 0, -A / 4, 0);
      mesh(ico(0.27), dark, fore, 0, -A / 2, 0);
    }
    for (const [leg, shin] of [[J.legL, J.shinL], [J.legR, J.shinR]]) {
      mesh(cyl(0.24, 0.2, L / 2, 6), bark, leg, 0, -L / 4, 0);
      mesh(cyl(0.2, 0.27, L / 2, 6), dark, shin, 0, -L / 4, 0);
      mesh(ico(0.22), moss, shin, 0, -L / 2 + 0.2, 0.2);
    }
    mesh(new THREE.DodecahedronGeometry(r, 0), bark, J.head).scale.set(1, 1.15, 1);
    mesh(cone(r * 0.7, r * 1.6, 5), moss, J.head, 0, -r * 0.9, r * 0.45).rotation.x = PI;
    for (const s of [-1, 1]) {
      mesh(sphere(0.055, 6, 5), eye, J.head, s * r * 0.4, r * 0.15, r * 0.82).castShadow = false;
      const base = pivot(J.head, s * r * 0.55, r * 0.8, 0);                                          // рога
      base.rotation.z = -s * 0.75;
      mesh(cyl(0.035, 0.07, 0.75, 5), bone, base, 0, 0.36, 0);
      const b1 = pivot(base, 0, 0.42, 0); b1.rotation.z = s * 0.9;
      mesh(cyl(0.02, 0.04, 0.42, 5), bone, b1, 0, 0.2, 0);
      const b2 = pivot(base, 0, 0.62, 0); b2.rotation.set(0.5, 0, -s * 0.6);
      mesh(cyl(0.015, 0.035, 0.34, 5), bone, b2, 0, 0.16, 0);
    }
    buildTrunk(J.weapon, mats, bark, moss);
    return {};
  },
};

const HOLD = {
  knight: { armR: [-0.4, 0, 0.15], foreR: [-0.9, 0, 0], weapon: [1.4, 0, 0], armL: [-0.55, 0, 0.3], foreL: [-1.25, 0, 0] },
  rogue: { armR: [-0.2, 0, 0.12], foreR: [-0.6, 0, 0], weapon: [1.25, 0, 0], armL: [0.05, 0, -0.1], foreL: [-0.25, 0, 0] },
  gremlin: { spine: [0.3, 0, 0], head: [-0.25, 0, 0], armR: [-0.3, 0, 0.25], foreR: [-0.8, 0, 0], weapon: [1.3, 0, 0], armL: [0.1, 0, -0.3], foreL: [-0.6, 0, 0] },
  giant: { spine: [0.24, 0, 0], head: [-0.2, 0, 0], armR: [-0.15, 0, 0.18], foreR: [-0.45, 0, 0], weapon: [1.15, 0, 0], armL: [0.1, 0, -0.18], foreL: [-0.35, 0, 0] },
};
const ease = (k) => k * k * (3 - 2 * k);

// Поза удара в момент k (0..1)
function attackPose(kind, k, base) {
  const p = { ...base };
  if (kind === 'slash') {                               // горизонтальный замах двумя руками
    const tw = k < 0.3 ? -1.0 * ease(k / 0.3) : -1.0 + 2.0 * ease((k - 0.3) / 0.7);
    p.spine = [0.12, tw, 0];
    p.armR = [-1.3, 0, 0.1]; p.foreR = [-0.25, 0, 0]; p.weapon = [2.55, 0, 0];
    p.armL = [-1.2, 0, 0.55]; p.foreL = [-0.6, 0, 0];
  } else if (kind === 'smash') {                        // удар сверху
    const d = k < 0.35 ? ease(k / 0.35) : 1 - ease((k - 0.35) / 0.65) * 1.5;
    p.spine = [0.25 - d * 0.45, 0, 0];
    p.armR = [-0.9 - d * 1.9, 0, 0.1]; p.foreR = [-0.3, 0, 0]; p.weapon = [1.57, 0, 0];
    p.armL = [-0.6 - d * 0.8, 0, 0]; p.foreL = [-0.5, 0, 0];
  } else {                                              // выстрел
    p.spine = [0, -0.5, 0];
    p.armR = [-1.5, 0.5, 0]; p.foreR = [0, 0, 0]; p.weapon = [0, 0, 0];
    p.armL = [-1.3 + k * 0.3, 0, 0.2]; p.foreL = [-1.6 + k * 1.2, 0, 0];
  }
  return p;
}

export function buildHumanoid(o, mats) {
  const g = new THREE.Group();
  const hips = pivot(g, 0, o.legLen, 0), spine = pivot(hips), head = pivot(spine, 0, o.torsoH + o.headR * 0.8, 0);
  const sx = o.torsoW + 0.07, sy = o.torsoH * 0.86, lx = o.torsoW * 0.5;
  const armL = pivot(spine, -sx, sy, 0), armR = pivot(spine, sx, sy, 0);
  const foreL = pivot(armL, 0, -o.armLen / 2, 0), foreR = pivot(armR, 0, -o.armLen / 2, 0);
  const legL = pivot(hips, -lx, 0, 0), legR = pivot(hips, lx, 0, 0);
  const shinL = pivot(legL, 0, -o.legLen / 2, 0), shinR = pivot(legR, 0, -o.legLen / 2, 0);
  const weapon = pivot(foreR, 0, -o.armLen / 2, 0);
  const J = { hips, spine, head, armL, armR, foreL, foreR, legL, legR, shinL, shinR, weapon };
  const extra = LOOK[o.look](o, J, mats);
  g.scale.setScalar(o.scale ?? 1);
  const hold = HOLD[o.look], stride = o.stride ?? 11;
  applyPose(J, hold, 1);

  return {
    group: g, glow: extra.glow,
    animate(A, dt) {
      const body = A.body;
      if (A.state === 'death') {
        const k = Math.min(A.t / 0.5, 1);
        body.rotation.set(-ease(k) * 1.48, 0, 0);
        body.position.set(0, ease(k) * 0.3 * (o.scale ?? 1), 0);
        applyPose(J, { armL: [0, 0, -1.2], armR: [0, 0, 1.2], legL: [0.2, 0, -0.2], legR: [-0.1, 0, 0.25], head: [-0.4, 0, 0], weapon: [1.57, 0, 0] }, 1 - Math.exp(-dt * 10));
        return;
      }
      body.rotation.set(0, A.spin, 0);
      body.position.set(0, 0, 0);
      let pose = { ...hold }, speed = 12;
      if (A.state === 'run') {
        const ph = A.t * stride, s = Math.sin(ph), c = Math.cos(ph);
        pose.legL = [-s * 0.85, 0, 0]; pose.legR = [s * 0.85, 0, 0];
        pose.shinL = [0.15 + Math.max(0, c) * 1.0, 0, 0]; pose.shinR = [0.15 + Math.max(0, -c) * 1.0, 0, 0];
        pose.spine = [(hold.spine?.[0] ?? 0) + 0.2, s * 0.12, 0];
        pose.armL = [(hold.armL?.[0] ?? 0) + s * 0.5, 0, hold.armL?.[2] ?? 0];
        hips.position.y = o.legLen + Math.abs(c) * 0.07;
        speed = 22;
      } else {
        const b = Math.sin(A.t * 2.1);
        hips.position.y = o.legLen + b * 0.012;
        pose.spine = [(hold.spine?.[0] ?? 0) + b * 0.025, 0, 0];
        pose.head = [(hold.head?.[0] ?? 0), Math.sin(A.t * 0.7) * 0.18, 0];
      }
      if (A.spin) {                                     // вихрь: оружие на вытянутых руках
        pose.armR = [0, 0, 1.45]; pose.foreR = [0, 0, 0]; pose.weapon = [0, 0, PI];
        pose.armL = [0, 0, -1.2]; pose.foreL = [0, 0, 0];
        speed = 30;
      } else if (A.attackT > 0) {
        A.attackT -= dt;
        pose = { ...pose, ...attackPose(o.attack, 1 - Math.max(A.attackT, 0) / A.attackDur, {}) };
        speed = 38;
      }
      applyPose(J, pose, 1 - Math.exp(-dt * speed));
    },
  };
}

// ---------------------------------------------------------------------------
//  Четвероногие: волк и вепрь
// ---------------------------------------------------------------------------
export function buildQuadruped(o, mats) {
  const g = new THREE.Group();
  const fur = M(mats, o.color, { roughness: 0.95 }), dark = M(mats, o.dark, { roughness: 0.95 });
  const eye = new THREE.MeshBasicMaterial({ color: new THREE.Color(o.eye).multiplyScalar(2.5) });
  const H = o.legH, Ln = o.len, R = o.girth;
  const body = pivot(g, 0, H + R * 0.6, 0);
  const b = mesh(capsule(R, Ln), fur, body); b.rotation.x = PI / 2;
  const chest = mesh(sphere(R * 1.18, 10, 8), fur, body, 0, R * 0.08, Ln * 0.38); chest.scale.z = 1.2;
  const back = mesh(capsule(R * 0.7, Ln * 0.9), dark, body, 0, R * 0.5, 0); back.rotation.x = PI / 2;
  const neck = pivot(body, 0, R * 0.35, Ln * 0.5 + R * 0.6);
  const tail = pivot(body, 0, R * 0.3, -Ln * 0.5 - R * 0.8);
  if (o.kind === 'boar') {
    mesh(sphere(R * 0.95, 10, 8), fur, neck, 0, -R * 0.1, R * 0.3).scale.set(1, 1, 1.25);
    const snout = mesh(cyl(R * 0.3, R * 0.5, R * 0.9, 8), dark, neck, 0, -R * 0.3, R * 1.3); snout.rotation.x = PI / 2;
    const bone = M(mats, 0xe8e0c8, { roughness: 0.5 });
    for (const s of [-1, 1]) {
      const t = mesh(cone(0.05, 0.3, 5), bone, neck, s * R * 0.45, -R * 0.25, R * 1.25); t.rotation.set(-0.5, 0, -s * 0.6);
      mesh(cone(0.1, 0.22, 4), dark, neck, s * R * 0.6, R * 0.75, R * 0.05).rotation.z = -s * 0.5;
      mesh(sphere(0.04, 5, 4), eye, neck, s * R * 0.5, R * 0.2, R * 1.0).castShadow = false;
    }
    for (let i = 0; i < 6; i++) mesh(cone(0.09, 0.3, 4), dark, body, 0, R * 1.05 - i * 0.03, Ln * 0.5 - i * Ln * 0.22).rotation.x = -0.4;
    mesh(cone(0.04, 0.3, 4), dark, tail).rotation.x = -2.2;
  } else {
    const nk = mesh(cyl(R * 0.55, R * 0.8, R * 1.3, 8), fur, neck, 0, R * 0.25, 0); nk.rotation.x = 0.9;
    const hd = pivot(neck, 0, R * 0.75, R * 0.55);
    mesh(sphere(R * 0.68, 10, 8), fur, hd).scale.set(1, 0.95, 1.1);
    const snout = mesh(cyl(R * 0.2, R * 0.4, R * 1.1, 7), fur, hd, 0, -R * 0.15, R * 0.85); snout.rotation.x = PI / 2;
    mesh(sphere(R * 0.16, 6, 5), dark, hd, 0, -R * 0.12, R * 1.42);
    for (const s of [-1, 1]) {
      mesh(cone(R * 0.24, R * 0.6, 4), dark, hd, s * R * 0.4, R * 0.75, -R * 0.1).rotation.z = -s * 0.25;
      mesh(sphere(0.04, 5, 4), eye, hd, s * R * 0.36, R * 0.2, R * 0.55).castShadow = false;
    }
    const tl = mesh(cone(R * 0.34, Ln * 0.85, 6), dark, tail, 0, -Ln * 0.28, -Ln * 0.22); tl.rotation.x = -2.3;
  }
  if (o.horns) for (const s of [-1, 1]) {
    const h = mesh(new THREE.TorusGeometry(R * 0.38, 0.06, 5, 10, PI * 1.3), M(mats, 0xd8cfb6, { roughness: 0.6 }), neck, s * R * 0.62, R * 0.45, R * 0.35);
    h.rotation.set(0, PI / 2, 0.4);
  }
  const legs = [];
  for (const [x, z, front] of [[-1, 1, 1], [1, 1, 1], [-1, -1, 0], [1, -1, 0]]) {
    const up = pivot(body, x * R * 0.72, -R * 0.35, z * Ln * 0.48);
    const low = pivot(up, 0, -H * 0.55, 0);
    mesh(capsule(o.legR * 1.25, H * 0.35), fur, up, 0, -H * 0.27, 0);
    mesh(capsule(o.legR, H * 0.35), dark, low, 0, -H * 0.27, 0);
    legs.push({ up, low, front, side: x });
  }
  g.scale.setScalar(o.scale ?? 1);
  const baseY = body.position.y;

  return {
    group: g,
    animate(A, dt) {
      const root = A.body;
      if (A.state === 'death') {
        const k = ease(Math.min(A.t / 0.45, 1));
        root.rotation.set(0, 0, k * 1.5);
        root.position.set(0, k * R * 0.7 * (o.scale ?? 1), 0);
        return;
      }
      root.rotation.set(0, 0, 0);
      root.position.set(0, 0, 0);
      const a = 1 - Math.exp(-dt * 18);
      let pitch = 0, lunge = 0, nod = 0;
      if (A.state === 'run') {
        const ph = A.t * o.stride;
        for (const l of legs) {
          const s = Math.sin(ph + (l.front ? 0 : PI * 0.9) + (l.side > 0 ? 0.5 : 0));
          l.up.rotation.x += (-s * 0.75 - l.up.rotation.x) * a;
          l.low.rotation.x += (0.3 + Math.max(0, Math.cos(ph + (l.front ? 0 : PI * 0.9))) * 0.9 - l.low.rotation.x) * a;
        }
        pitch = Math.sin(ph) * 0.09;
        body.position.y = baseY + Math.abs(Math.cos(ph)) * 0.08;
      } else {
        for (const l of legs) { l.up.rotation.x += (0 - l.up.rotation.x) * a; l.low.rotation.x += (0.1 - l.low.rotation.x) * a; }
        body.position.y = baseY + Math.sin(A.t * 2.4) * 0.012;
        nod = Math.sin(A.t * 0.9) * 0.2;
      }
      if (A.attackT > 0) {
        A.attackT -= dt;
        const k = Math.sin((1 - Math.max(A.attackT, 0) / A.attackDur) * PI);
        lunge = k * 0.7; pitch = -k * 0.25; nod = 0;
      }
      body.position.z += (lunge - body.position.z) * a * 1.5;
      body.rotation.x += (pitch - body.rotation.x) * a;
      neck.rotation.y += (nod - neck.rotation.y) * a;
      neck.rotation.x += ((A.attackT > 0 ? -0.35 : 0) - neck.rotation.x) * a;
      tail.rotation.y = Math.sin(A.t * 5) * 0.25;
    },
  };
}

// ---------------------------------------------------------------------------
//  Блуждающий огонёк
// ---------------------------------------------------------------------------
let haloTex = null;
function halo() {
  if (haloTex) return haloTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  haloTex = new THREE.CanvasTexture(c);
  return haloTex;
}
export function buildWisp(o, mats) {
  const g = new THREE.Group();
  const col = new THREE.Color(o.color);
  const core = M(mats, 0x0a1a1a, { emissive: col, emissiveIntensity: 1.7 });
  core.userData.em = col.clone();
  const c = pivot(g, 0, 1.5, 0);
  mesh(sphere(0.3, 14, 10), core, c).castShadow = false;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo(), color: col.clone().multiplyScalar(0.55), blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.scale.setScalar(2.6);
  c.add(glow);
  const orbit = pivot(c);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * PI * 2;
    mesh(sphere(0.07, 6, 5), core, orbit, Math.cos(a) * 0.62, Math.sin(a * 2) * 0.15, Math.sin(a) * 0.62).castShadow = false;
  }
  const shadow = mesh(new THREE.CircleGeometry(0.4, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false }), g, 0, 0.05, 0);
  shadow.rotation.x = -PI / 2; shadow.castShadow = false;
  return {
    group: g,
    animate(A, dt) {
      if (A.state === 'death') { c.scale.setScalar(Math.max(0.001, 1 - A.t / 0.35)); shadow.visible = false; return; }
      shadow.visible = true;
      c.position.y = 1.5 + Math.sin(A.t * 2.3) * 0.18;
      orbit.rotation.y += dt * 3;
      orbit.rotation.x = Math.sin(A.t) * 0.4;
      let s = 1 + Math.sin(A.t * 6) * 0.05;
      if (A.attackT > 0) { A.attackT -= dt; s += Math.sin((1 - Math.max(A.attackT, 0) / A.attackDur) * PI) * 0.6; }
      c.scale.setScalar(s);
    },
  };
}

// ---------------------------------------------------------------------------
//  Пауки: брюшко, головогрудь и восемь суставчатых лап
// ---------------------------------------------------------------------------
export function buildSpider(o, mats) {
  const g = new THREE.Group();
  const shell = M(mats, o.color, { roughness: 0.55 }), dark = M(mats, o.dark, { roughness: 0.6 });
  const mark = M(mats, o.mark ?? 0xb02a1a, { roughness: 0.5 });
  const eye = new THREE.MeshBasicMaterial({ color: new THREE.Color(o.eye ?? 0xff3a2a).multiplyScalar(2.6) });
  const body = pivot(g, 0, 0.44, 0);
  mesh(sphere(0.62, 12, 9), shell, body, 0, 0.12, -0.72).scale.set(1, 0.85, 1.25);
  mesh(sphere(0.22, 8, 6), mark, body, 0, 0.56, -0.8).scale.set(1.2, 0.4, 1.6);
  mesh(sphere(0.4, 10, 8), dark, body, 0, 0, 0.1).scale.set(1.05, 0.75, 1.1);
  for (const s of [-1, 1]) {
    mesh(sphere(0.06, 5, 4), eye, body, s * 0.13, 0.14, 0.46).castShadow = false;
    mesh(sphere(0.04, 5, 4), eye, body, s * 0.25, 0.1, 0.38).castShadow = false;
    const fang = mesh(cone(0.05, 0.3, 5), M(mats, 0x1a1210), body, s * 0.12, -0.16, 0.5); fang.rotation.x = PI * 0.9;
  }
  const legs = [];
  for (let i = 0; i < 8; i++) {
    const side = i < 4 ? -1 : 1, k = i % 4, yaw = (0.95 - k * 0.62) * 1;
    const root = pivot(body, side * 0.3, 0, 0.15 - k * 0.14);
    root.rotation.y = side > 0 ? -yaw : PI + yaw;                 // корень смотрит наружу вдоль +X своей системы
    const up = pivot(root); up.rotation.z = 0.75;
    mesh(cyl(0.05, 0.065, 0.95, 5), dark, up, 0.47, 0, 0).rotation.z = PI / 2;
    const low = pivot(up, 0.94, 0, 0); low.rotation.z = -1.75;
    mesh(cyl(0.02, 0.05, 1.25, 5), shell, low, 0.62, 0, 0).rotation.z = PI / 2;
    legs.push({ root, up, low, base: root.rotation.y, phase: (i % 2 ? PI : 0) + (side > 0 ? PI : 0) });
  }
  g.scale.setScalar(o.scale ?? 1);
  return {
    group: g,
    animate(A, dt) {
      const root = A.body;
      if (A.state === 'death') {
        const k = ease(Math.min(A.t / 0.5, 1));
        root.rotation.set(0, 0, k * PI);
        root.position.set(0, k * 0.9 * (o.scale ?? 1), 0);
        for (const l of legs) { l.up.rotation.z = 0.75 + k * 0.7; l.low.rotation.z = -1.75 - k * 0.8; }
        return;
      }
      root.rotation.set(0, 0, 0); root.position.set(0, 0, 0);
      const run = A.state === 'run', ph = A.t * (o.stride ?? 15);
      let lunge = 0, rear = 0;
      if (A.attackT > 0) { A.attackT -= dt; const k = Math.sin((1 - Math.max(A.attackT, 0) / A.attackDur) * PI); lunge = k * 0.6; rear = k; }
      for (let i = 0; i < 8; i++) {
        const l = legs[i], s = run ? Math.sin(ph + l.phase) : Math.sin(A.t * 1.5 + i) * 0.08;
        l.root.rotation.y = l.base + s * (run ? 0.32 : 0.1);
        const lift = run ? Math.max(0, Math.cos(ph + l.phase)) * 0.3 : 0;
        const front = i % 4 === 0 ? rear * 0.8 : 0;
        l.up.rotation.z = 0.75 + lift + front;
        l.low.rotation.z = -1.75 + front * 0.6;
      }
      body.position.z = lunge;
      body.position.y = 0.44 + (run ? Math.abs(Math.sin(ph)) * 0.04 : Math.sin(A.t * 2) * 0.02);
      body.rotation.x = -rear * 0.25;
    },
  };
}
