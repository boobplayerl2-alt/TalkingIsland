// Порталы острова: каменная арка на постаменте со светящимся проёмом. Закрытый портал тусклый, открытый горит голубым.
// Часть сборки мира: вызывается из js/world.js. Места берутся из js/portals-data.js, открытием и переходом управляет js/game/portals.js.
import * as THREE from 'three';
import { PORTALS } from '../portals-data.js';
import { canvasTex, PI } from './paint.js';

export function buildPortals(W) {
  const { scene, obst, std, KK, kprop } = W;
  const stone = std({ color: 0x8c8a86, flatShading: true }), dark = std({ color: 0x5c5a60, flatShading: true }), rune = new THREE.MeshBasicMaterial({ color: 0x6fd6ff });
  const swirl = canvasTex(128, 128, (x, S) => {                // завихрение в проёме: светлые дуги на прозрачном
    const g = x.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S / 2); g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.55, 'rgba(255,255,255,0.38)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, S, S);
    x.strokeStyle = 'rgba(255,255,255,0.85)'; x.lineCap = 'round';
    for (let i = 0; i < 5; i++) { x.lineWidth = 2 + i % 3; x.beginPath(); x.arc(S / 2, S / 2, 12 + i * 9, i * 1.3, i * 1.3 + 2.1); x.stroke(); }
  }, [1, 1]);
  swirl.center.set(0.5, 0.5);
  const pillarGeo = new THREE.BoxGeometry(0.62, 3.1, 0.62), capGeo = new THREE.BoxGeometry(0.86, 0.26, 0.86), archGeo = new THREE.TorusGeometry(1.3, 0.3, 6, 10, PI);
  const baseGeo = new THREE.CylinderGeometry(2.3, 2.55, 0.34, 10), stepGeo = new THREE.CylinderGeometry(2.9, 3.1, 0.16, 10), gemGeo = new THREE.OctahedronGeometry(0.2);
  const veilGeo = new THREE.CircleGeometry(1.42, 28);
  const portals = PORTALS.map((site) => {
    const g = new THREE.Group(); g.position.set(site.x, 0, site.z); g.rotation.y = site.ry;
    const put = (geo, mat, x, y, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
    put(stepGeo, dark, 0, 0.08); put(baseGeo, stone, 0, 0.3);
    for (const s of [-1, 1]) { put(pillarGeo, stone, s * 1.3, 2.0); put(capGeo, dark, s * 1.3, 0.6); put(capGeo, dark, s * 1.3, 3.6); put(gemGeo, rune, s * 1.3, 3.95).castShadow = false; }
    put(archGeo, stone, 0, 3.55);
    const glow = new THREE.MeshBasicMaterial({ map: swirl, color: 0x55607a, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const veil = put(veilGeo, glow, 0, 2.5); veil.scale.set(0.82, 1.3, 1); veil.castShadow = veil.receiveShadow = false; veil.renderOrder = 6;
    scene.add(g);
    for (const s of [-1, 1]) obst.add(site.x + Math.cos(site.ry) * 1.3 * s, site.z - Math.sin(site.ry) * 1.3 * s, 0.6);      // столбы мешают, в проём можно зайти
    if (KK) { kprop('barrel', site.x + Math.cos(site.ry) * 2.9, site.z - Math.sin(site.ry) * 2.9, 1, 4.6); kprop('Rock_2_C', site.x - Math.cos(site.ry) * 2.8 + 0.4, site.z + Math.sin(site.ry) * 2.8, 2, 0.8); }
    return { ...site, open: false, glow, veil };
  });
  Object.assign(W, { portals, portalSwirl: swirl });
}
