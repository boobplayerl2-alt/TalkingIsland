import * as THREE from 'three';
import { Actor, FILES, loadProp } from '../js/assets.js';
import { CLASSES, ITEMS } from '../js/data.js';
import { initGearLook } from '../js/gearlook.js';
import { loadModel, disposeModel } from '../js/kaykit-preview.js';
import { COLUMNS, KEYS, TILE } from '../js/icon-index.js';

const canvas = document.querySelector('#stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#202635');
scene.add(new THREE.HemisphereLight('#eaf3ff', '#827483', 2.15));
const key = new THREE.DirectionalLight('#fff0d6', 2.75);
key.position.set(3.5, 6, 4.5);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
key.shadow.normalBias = .017;
Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: .5, far: 18 });
key.shadow.camera.updateProjectionMatrix();
const rim = new THREE.DirectionalLight('#aaccff', 1.65);
rim.position.set(-4, 3.5, -4);
scene.add(key, rim);
const floor = new THREE.Mesh(new THREE.CircleGeometry(3.6, 48), new THREE.MeshStandardMaterial({ color: '#414758', roughness: .92 }));
floor.rotation.x = -Math.PI / 2;
floor.position.y = -.013;
floor.receiveShadow = true;
scene.add(floor);
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .05, 32);
const angles = { hero: [.58, .34], action: [.72, .49] };

function render(object, { width, height, angle = 'hero', margin = 1.25, minSpan = 0 }) {
  object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object, true);
  if (box.isEmpty()) throw Error('Кадр оказался пустым.');
  const aim = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  const span = Math.max(minSpan, size.y + Math.hypot(size.x, size.z) * .19, Math.hypot(size.x, size.z) * height / width) * margin;
  const [yaw,pitch] = angles[angle];
  camera.position.set(aim.x + 7 * Math.sin(yaw), aim.y + 7 * Math.sin(pitch), aim.z + 7 * Math.cos(yaw));
  camera.lookAt(aim);
  camera.left = -span * width / height / 2; camera.right = -camera.left;
  camera.top = span / 2; camera.bottom = -camera.top;
  camera.updateProjectionMatrix();
  if (canvas.width !== width || canvas.height !== height) renderer.setSize(width, height, false);
  renderer.render(scene, camera);
}

const waitFor = async (ready, message) => {
  const deadline = performance.now() + 20000;
  while (!ready()) {
    if (performance.now() > deadline) throw Error(message);
    await new Promise(resolve => setTimeout(resolve, 25));
  }
};

let hero, activeClass;
async function showHero(cls, gear) {
  if (activeClass === cls) return;
  if (hero) scene.remove(hero.actor.root);
  activeClass = cls;
  const actor = new Actor(CLASSES[cls].model);
  hero = { clsId: cls, actor, equip: gear };
  await waitFor(() => actor.model && actor.actions.idle, `Модель класса ${cls} не загрузилась.`);
  hero.look = initGearLook({ P: hero });
  await hero.look.apply(actor);
  scene.add(actor.root);
}

export async function gearFrame(cls, rank, gear) {
  const equip = Object.fromEntries(Object.entries(gear).map(([slot, base]) => [slot, { base, q: 0 }]));
  await showHero(cls, equip);
  const { actor } = hero;
  const weapon = ITEMS[gear.weapon], offhand = ITEMS[gear.offhand];
  const id = weapon.model;
  if (!id || !FILES[id]) throw Error(`Не найдена модель оружия ${gear.weapon}.`);
  await loadProp(FILES[id]);
  hero.equip = equip;
  const look = hero.look.looks[cls];
  const pieces = [...(look.helmet(rank).borrow ?? []), ...(look.cloak.borrow ?? [])];
  await Promise.all(pieces.map(([file]) => loadProp(FILES[file])));
  await hero.look.apply(actor);
  actor.weapon = { model: id, hands: weapon.hands ?? 'right', scale: weapon.modelScale, off: offhand?.model };
  await actor.applyWeapon();
  await waitFor(() => actor.weaponObjs.length >= (offhand?.model ? 2 : 1), `У класса ${cls} нет оружия в кадре ранга ${rank}.`);
  actor.mixer.setTime(.34);
  render(actor.root, { width: 360, height: 360, minSpan: 1.75, margin: 1.15 });
  return canvas.toDataURL('image/png');
}

const atlas = new Image();
atlas.src = '/art/icons/kaykit.png';
const atlasReady = atlas.decode();
const indices = new Map(KEYS.map((id, i) => [id, i]));
const iconCanvas = document.createElement('canvas');
iconCanvas.width = iconCanvas.height = TILE;
export async function icons(ids) {
  await atlasReady;
  const ctx = iconCanvas.getContext('2d');
  return ids.map(id => {
    const i = indices.get(id);
    if (i == null) throw Error(`Нет значка ${id}.`);
    ctx.clearRect(0,0,TILE,TILE);
    ctx.drawImage(atlas, (i % COLUMNS) * TILE, Math.floor(i / COLUMNS) * TILE, TILE, TILE, 0, 0, TILE, TILE);
    return iconCanvas.toDataURL('image/png');
  });
}

let creature, mixer;
export async function showMonster(id) {
  if (hero) { scene.remove(hero.actor.root); hero = null; activeClass = null; }
  if (creature) { scene.remove(creature.group); disposeModel(creature); }
  creature = await loadModel({ filename: `${id}.glb`, url: `/models/catalog/${id}.glb`, kind: 'monster', embeddedClips: true });
  creature.model.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  mixer = new THREE.AnimationMixer(creature.model);
  for (const clip of creature.clips) {
    if (!clip.tracks.length || !clip.tracks.every(track => {
      const { nodeName } = THREE.PropertyBinding.parseTrackName(track.name);
      return THREE.PropertyBinding.findNode(creature.model, nodeName);
    })) throw Error(`Модель ${id} не воспроизводит клип ${clip.name}.`);
  }
  scene.add(creature.group);
  return creature.clips.map(c => ({ name: c.name, duration: c.duration }));
}

function start(clip) {
  mixer.stopAllAction();
  const action = mixer.clipAction(clip);
  action.setLoop(THREE.LoopOnce, 1);
  action.clampWhenFinished = true;
  action.reset().play();
  return action;
}

export function monsterIcon(pose) {
  const clip = creature.clips.find(c => c.name === pose);
  if (!clip) throw Error(`Не найдена поза для портрета: ${pose}.`);
  start(clip);
  mixer.setTime(.25);
  const background = scene.background;
  scene.background = new THREE.Color('#131923');
  render(creature.group, { width: 640, height: 512, margin: 1.24, angle: 'action' });
  const shot = canvas.toDataURL('image/png');
  scene.background = background;

  // Та же фигура с прозрачным фоном, отцентрированная внутри ячейки иконки.
  const iconRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  const old = scene.background;
  scene.background = null;
  floor.visible = false;
  render(creature.group, { width: 512, height: 512, margin: 1.11, angle: 'action' });
  iconRenderer.setSize(512, 512, false);
  iconRenderer.toneMapping = renderer.toneMapping;
  iconRenderer.toneMappingExposure = renderer.toneMappingExposure;
  iconRenderer.render(scene, camera);
  const mask = document.createElement('canvas');
  mask.width = mask.height = 512;
  const read = mask.getContext('2d');
  read.drawImage(iconRenderer.domElement, 0, 0);
  const { data } = read.getImageData(0, 0, 512, 512);
  let l = 512, t = 512, r = -1, b = -1;
  for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
    if (data[(y * 512 + x) * 4 + 3] <= 4) continue;
    l = Math.min(l,x); r = Math.max(r,x); t = Math.min(t,y); b = Math.max(b,y);
  }
  if (r < l) throw Error('Пустой силуэт иконки.');
  const w = r - l + 1, h = b - t + 1, scale = 106 / Math.max(w,h);
  const ctx = iconCanvas.getContext('2d');
  ctx.clearRect(0, 0, TILE, TILE);
  ctx.drawImage(mask, l, t, w, h, (TILE - w * scale) / 2, (TILE - h * scale) / 2, w * scale, h * scale);
  const icon = iconCanvas.toDataURL('image/png');
  iconRenderer.dispose(); iconRenderer.forceContextLoss();
  floor.visible = true; scene.background = old;
  return { shot, icon };
}

export function clipFrame(index) {
  const clip = creature.clips[index];
  start(clip);
  mixer.setTime(Math.min(clip.duration * .48, .85));
  render(creature.group, { width: 210, height: 160, margin: 1.19, angle: 'action' });
  return canvas.toDataURL('image/jpeg', .88);
}

export async function monsterReel(names) {
  const clips = names.map(name => creature.clips.find(c => c.name === name));
  if (clips.some(c => !c)) throw Error('В ролике указан неизвестный клип.');
  render(creature.group, { width: 800, height: 600, margin: 1.28, angle: 'action' });
  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8', videoBitsPerSecond: 3200000 });
  const parts = [];
  recorder.ondataavailable = ev => parts.push(ev.data);
  const result = new Promise((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(parts, { type: 'video/webm' }));
    recorder.onerror = ev => reject(ev.error);
  });
  recorder.start();
  for (const clip of clips) {
    start(clip);
    const began = performance.now(), hold = 1450;
    let ms;
    do {
      ms = await new Promise(requestAnimationFrame) - began;
      mixer.setTime(Math.min(clip.duration * .99, Math.max(0, ms / hold) * clip.duration));
      render(creature.group, { width: 800, height: 600, margin: 1.28, minSpan: 1.57, angle: 'action' });
    } while (ms < hold);
  }
  recorder.stop();
  const blob = await result;
  for (const track of stream.getTracks()) track.stop();
  return new Promise((resolve, reject) => {
    const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(blob);
  });
}
