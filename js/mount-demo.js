import * as THREE from 'three';
import { loadProp } from './assets.js';
import { TRAIL } from './data.js';
import { groundH, heroU, windU } from './terrain.js';
import { buildWorld, makeSkyEnvironment } from './world.js';
import { createHeroNameplate } from './hero-nameplate.js';

const canvas = document.querySelector('canvas'), status = document.getElementById('status');
const tau = Math.PI * 2;

function makeHorse(model) {
  const body = model.getObjectByName('horse_A');
  const bones = [];
  function bone(parent, x, y, z) {
    const b = new THREE.Bone();
    b.position.set(x, y, z);
    parent?.add(b);
    bones.push(b);
    return b;
  }
  const root = bone(null, 0, 0, 0), legs = [];
  for (const front of [true, false]) for (const side of [-1, 1]) {
    const upper = bone(root, side * .086, .24, front ? .187 : -.184);
    const lower = bone(upper, 0, -.12, front ? .018 : -.019);
    legs.push({ front, side, upper, lower });
  }
  const neck = bone(root, 0, .35, .137), tail = bone(root, 0, .38, -.2);
  const geometry = body.geometry.clone(), pos = geometry.attributes.position;
  const indices = [], weights = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (y < .246 && Math.abs(z) > .117 && z > -.25) {
      const leg = legs[(z > 0 ? 0 : 2) + (x > 0 ? 1 : 0)];
      const legWeight = 1 - THREE.MathUtils.smoothstep(y, .183, .246);
      const shinWeight = 1 - THREE.MathUtils.smoothstep(y, .085, .146);
      indices.push(0, bones.indexOf(leg.upper), bones.indexOf(leg.lower), 0);
      weights.push(1 - legWeight, legWeight * (1 - shinWeight), legWeight * shinWeight, 0);
    } else {
      const blend = z < -.245 ? THREE.MathUtils.smoothstep(-z, .246, .306)
        : THREE.MathUtils.smoothstep(y, .37, .49) * THREE.MathUtils.smoothstep(z, .09, .24);
      indices.push(0, bones.indexOf(z < -.245 ? tail : neck), 0, 0);
      weights.push(1 - blend, blend, 0, 0);
    }
  }
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  const horse = new THREE.SkinnedMesh(geometry, body.material);
  horse.add(root);
  horse.updateMatrixWorld(true);
  horse.bind(new THREE.Skeleton(bones));
  horse.castShadow = horse.receiveShadow = true;
  horse.frustumCulled = false;
  const group = new THREE.Group();
  group.add(horse, model.getObjectByName('horse_saddle'));
  for (const child of group.children) child.castShadow = true;
  group.scale.setScalar(5.2);
  return {
    group, neck, animate(phase) {
      for (const { front, side, upper, lower } of legs) {
        const step = phase + (front ? 0 : 2.45) + (side < 0 ? .98 : 0);
        upper.rotation.x = Math.cos(step) * (front ? .73 : .85);
        lower.rotation.x = Math.max(0, Math.sin(step)) * (front ? 1.05 : -1.02);
      }
      neck.rotation.x = Math.sin(phase + .45) * .11;
      tail.rotation.x = -.07 + Math.sin(phase - 1) * .20;
      tail.rotation.y = Math.sin(phase / 2) * .19;
    }
  };
}

function seatRider(model) {
  model.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  model.scale.setScalar(1.13);
  function aim(name, child, x, y, z) {
    model.updateMatrixWorld(true);
    const joint = model.getObjectByName(name), end = model.getObjectByName(child);
    const at = joint.getWorldPosition(new THREE.Vector3());
    const direction = end.getWorldPosition(new THREE.Vector3()).sub(at).normalize();
    const delta = new THREE.Quaternion().setFromUnitVectors(direction, new THREE.Vector3(x, y, z).normalize());
    const orientation = joint.getWorldQuaternion(new THREE.Quaternion());
    joint.quaternion.copy(joint.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(delta).multiply(orientation));
  }
  for (const [suffix, side] of [['l', 1], ['r', -1]]) {
    aim('upperleg' + suffix, 'lowerleg' + suffix, side * .77, -.46, .44);
    aim('lowerleg' + suffix, 'foot' + suffix, side * .24, -.93, -.34);
    aim('upperarm' + suffix, 'lowerarm' + suffix, side * .02, -.84, .54);
    aim('lowerarm' + suffix, 'hand' + suffix, -side * .23, .05, .97);
  }
  model.updateMatrixWorld(true);
  model.position.set(0, 2.18 - model.getObjectByName('hips').getWorldPosition(new THREE.Vector3()).y, -.19);
}

function seeded(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}

async function playDemo() {
  const [horseAsset, riderAsset] = await Promise.all([
    loadProp('./art/mount-demo/horse.glb'), loadProp('./models/k_Knight.glb')
  ]);
  const horse = makeHorse(horseAsset.scene), rider = riderAsset.scene;
  seatRider(rider);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.13;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xc5d8e6);
  scene.fog = new THREE.Fog(0xc5d8e6, 48, 132);
  scene.environment = makeSkyEnvironment(renderer);
  scene.add(new THREE.HemisphereLight(0xfff0d7, 0x7d8956, 1.22));
  const sun = new THREE.DirectionalLight(0xffecbd, 2.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = .018;
  Object.assign(sun.shadow.camera, { left: -21, right: 21, top: 21, bottom: -21, near: .5, far: 100 });
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun, sun.target);
  buildWorld(scene, seeded(1337), []);

  const traveller = new THREE.Group(), saddle = new THREE.Group();
  traveller.add(saddle);
  saddle.add(horse.group, rider);
  scene.add(traveller);
  const reins = [];
  for (const side of [-1, 1]) {
    const line = new THREE.Mesh(new THREE.CylinderGeometry(.021, .021, 1, 5), new THREE.MeshStandardMaterial({ color: 0x34221a }));
    saddle.add(line);
    reins.push({ side, line, hand: rider.getObjectByName(side > 0 ? 'handl' : 'handr') });
  }
  const camera = new THREE.PerspectiveCamera(33, 1, .2, 180);
  const updateNameplate = createHeroNameplate(canvas, camera);
  const route = new THREE.CatmullRomCurve3(TRAIL.slice(4, 16).map(([x, z]) => new THREE.Vector3(x, 0, z)));
  const point = new THREE.Vector3(), ahead = new THREE.Vector3(), view = new THREE.Vector3();
  const grip = new THREE.Vector3(), bit = new THREE.Vector3(), diff = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const duration = route.getLength() / 10.3;
  const angle = document.getElementById('angle'), slow = document.getElementById('slow'), pause = document.getElementById('pause');
  let time = 0, previous = performance.now(), running = true, wide = false, half = false;
  const resize = () => {
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    camera.aspect = canvas.clientWidth / canvas.clientHeight;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);
  resize();
  document.getElementById('replay').onclick = () => { time = 0; running = true; pause.textContent = 'Пауза'; };
  pause.onclick = () => { running = !running; pause.textContent = running ? 'Пауза' : 'Продолжить'; };
  angle.onclick = () => { wide = !wide; angle.setAttribute('aria-pressed', wide); angle.textContent = wide ? 'Сбоку' : 'Ракурс игры'; };
  slow.onclick = () => { half = !half; slow.setAttribute('aria-pressed', half); slow.textContent = half ? '×1' : '×0,5'; };

  renderer.setAnimationLoop(now => {
    if (running) time = (time + THREE.MathUtils.clamp((now - previous) / 1000, 0, .09) * (half ? .5 : 1)) % duration;
    previous = now;
    const progress = time / duration, phase = time * tau * 1.92;
    route.getPointAt(progress, point);
    route.getTangentAt(progress, ahead);
    const yaw = Math.atan2(ahead.x, ahead.z), y = groundH(point.x, point.z);
    traveller.position.copy(point);
    traveller.rotation.y = yaw;
    saddle.position.y = .16 + Math.sin(phase - .5) * .15;
    saddle.rotation.x = Math.sin(phase + .12) * .093;
    rider.rotation.x = .18 - Math.sin(phase) * .073;
    horse.animate(phase);
    traveller.updateMatrixWorld(true);
    for (const { side, line, hand } of reins) {
      saddle.worldToLocal(hand.getWorldPosition(grip));
      bit.set(side * .22, (1.97 - .35 * 5.2) / 5.2, (1.95 - .137 * 5.2) / 5.2);
      horse.neck.localToWorld(bit);
      saddle.worldToLocal(bit);
      diff.subVectors(bit, grip);
      line.position.lerpVectors(grip, bit, .5);
      line.quaternion.setFromUnitVectors(up, diff.clone().normalize());
      line.scale.y = diff.length();
    }
    const zoom = Math.max(1, .91 / camera.aspect);
    view.set(wide ? 10 : 9.5 * zoom, wide ? 15 : 4.1 * zoom, wide ? 12 : 6 * zoom).applyAxisAngle(up, yaw);
    camera.position.copy(point).add(view);
    camera.position.y += y;
    camera.lookAt(point.x, y + (wide ? 1 : 2.25), point.z + .16);
    sun.position.set(point.x + 14, y + 22, point.z + 11);
    sun.target.position.set(point.x, y, point.z);
    heroU.value.set(point.x, y, point.z);
    windU.value = time;
    renderer.render(scene, camera);
    updateNameplate({ body: saddle, figure: rider, nickname: 'Дозорный', profession: 'Берсерк', level: 3, headroom: 1.55 });
    if (!status.hidden) { canvas.dataset.ready = 'true'; status.hidden = true; }
  });
}

playDemo().catch(error => { status.textContent = 'Не удалось загрузить тестовую сцену'; console.error(error); });
