import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { FILES, loadProp } from './assets.js';

const HOUSES = [
  // Модель, x, z, масштаб, поворот фасада.
  ['home_B', -6.1, -2.5, 6.1, 0.39, -2.9],
  ['home_A',  6.5, -2.0, 7.0, -0.5, 3.0],
  ['home_A', -6.9, -11.9, 6.3, 0.43],
  ['home_B',  7.1, -13.1, 5.2, -0.39],
  ['church',  0.1, -22.8, 6.4, 0.14],
];

const FIGURES = [
  ['Knight', -4.25, 3.3, 1.18, 0.28, ['1H_Sword_Offhand', 'Badge_Shield', 'Round_Shield', 'Spike_Shield', '2H_Sword'], -1.35, 7.2],
  ['Rogue_Hooded', -6.2, 1.1, 1.1, 0.65, ['Knife_Offhand', 'Knife', 'Throwable', '1H_Crossbow'], -3.1, 4.8],
  ['Mage', 3.95, 4.0, 1.21, -0.39, ['Spellbook', 'Spellbook_open', '1H_Wand'], 1.37, 7.2],
  ['Barbarian', 6.3, 1.7, 1.1, -0.65, ['1H_Axe', '1H_Axe_Offhand', 'Barbarian_Round_Shield', 'Mug'], 3.2, 5.2],
];

// У стёкол домов из Medieval Hexagon общая область на атласе KayKit.
function lightWindows(mesh, glass) {
  const { index, attributes: { uv } } = mesh.geometry;
  const isGlass = (vertex) => {
    const u = uv.getX(vertex), v = uv.getY(vertex);
    return u >= 0.794 && u <= 0.839 && v >= 0.29 && v <= 0.452;
  };
  const walls = [], windows = [];
  for (let i = 0; i < index.count; i += 3) {
    const triangle = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    (triangle.every(isGlass) ? windows : walls).push(...triangle);
  }
  if (!windows.length) return null;

  const geometry = mesh.geometry.clone();
  geometry.clearGroups();
  geometry.setIndex([...walls, ...windows]);
  geometry.addGroup(0, walls.length, 0);
  geometry.addGroup(walls.length, windows.length, 1);
  mesh.geometry = geometry;
  mesh.material = [mesh.material, glass];
  return geometry;
}

export function showLoginScene(canvas, signal) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x655467, 17, 58);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const owned = [], mixers = [], placements = [], pending = [];
  const own = (resource) => { owned.push(resource); return resource; };
  const random = (() => {
    let seed = 193;
    return () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
  })();

  scene.add(new THREE.HemisphereLight(0xb9cafa, 0x58526a, 1.52));
  const dusk = new THREE.DirectionalLight(0xffb48a, 2.45);
  dusk.position.set(-11, 6, -10);
  scene.add(dusk);
  const fill = new THREE.DirectionalLight(0xb8ccff, 0.7);
  fill.position.set(1, 4, 11);
  scene.add(fill);

  const ground = new THREE.Mesh(own(new THREE.PlaneGeometry(155, 110)),
    own(new THREE.MeshStandardMaterial({ color: 0x35463c, roughness: 1 })));
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = -26;
  scene.add(ground);

  const stone = own(new THREE.DodecahedronGeometry(1));
  const cobbles = new THREE.InstancedMesh(stone,
    own(new THREE.MeshStandardMaterial({ color: 0x88808d, roughness: 1 })), 1056);
  const marker = new THREE.Object3D();
  const color = new THREE.Color();
  let count = 0;
  for (let row = 0; row < 48; row++) {
    for (let col = -11; col < 11; col++) {
      if (Math.abs(col + 0.5) > (row < 23 ? 10.1 : 5.9) + random() * 1.5) continue;
      marker.position.set((col + 0.5 * (row % 2)) * 0.49 + (random() - 0.5) * 0.16,
        0.008, 10.4 - row * 0.58 + (random() - 0.5) * 0.17);
      marker.rotation.y = random() * Math.PI;
      marker.scale.set(0.23 + random() * 0.13, 0.035 + random() * 0.016, 0.23 + random() * 0.15);
      marker.updateMatrix();
      cobbles.setMatrixAt(count, marker.matrix);
      cobbles.setColorAt(count++, color.setHSL(0.1 + random() * 0.05, 0.19, 0.30 + random() * 0.30));
    }
  }
  cobbles.count = count;
  scene.add(own(cobbles));

  // Мягкие контактные тени удерживают фигуры и домики на земле.
  const shade = document.createElement('canvas');
  shade.width = shade.height = 64;
  const ctx = shade.getContext('2d');
  const radial = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  radial.addColorStop(0, '#111422b9');
  radial.addColorStop(1, '#11142200');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, 64, 64);
  const shadowGeometry = own(new THREE.PlaneGeometry(1, 1));
  const shadowMaterial = own(new THREE.MeshBasicMaterial({
    map: own(new THREE.CanvasTexture(shade)), transparent: true, depthWrite: false,
  }));
  function shadow(width, length) {
    const patch = new THREE.Mesh(shadowGeometry, shadowMaterial);
    patch.position.y = 0.06;
    patch.rotation.x = -Math.PI / 2;
    patch.scale.set(width, length, 1);
    return patch;
  }

  const glass = own(new THREE.MeshBasicMaterial({ color: 0xffc06d }));
  let portrait = 0;
  function place(group, x, z, narrowX = x, narrowZ = z) {
    const position = () => group.position.set(
      THREE.MathUtils.lerp(x, narrowX, portrait), 0, THREE.MathUtils.lerp(z, narrowZ, portrait),
    );
    placements.push(position);
    position();
    scene.add(group);
  }

  function render() {
    renderer.render(scene, camera);
  }
  function resize() {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    camera.aspect = width / height;
    portrait = 1 - THREE.MathUtils.smoothstep(camera.aspect, 0.5, 1.18);
    camera.position.set(0, 4.35, 17 + portrait);
    camera.lookAt(0, 3.45 + portrait * 0.52, -2.5);
    for (const position of placements) position();
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    render();
  }

  function load(key, addModel) {
    pending.push(loadProp(FILES[key]).then((gltf) => {
      if (signal.aborted) return;
      addModel(gltf);
    }).catch((err) => console.warn(`Модель сцены входа ${key} недоступна:`, err)));
  }

  for (const [key, x, z, scale, angle, narrowX] of HOUSES) {
    load(key, ({ scene: model }) => {
      const group = new THREE.Group();
      const house = model.clone();
      house.scale.setScalar(scale);
      house.rotation.y = angle;
      house.traverse((part) => {
        if (!part.isMesh) return;
        const geometry = lightWindows(part, glass);
        if (geometry) own(geometry);
      });
      const light = new THREE.PointLight(0xffad59, 33, 7, 2);
      light.position.set(Math.sin(angle) * 2.5, 1.55, Math.cos(angle) * 2.5);
      group.add(house, light, shadow(scale * 1.3, scale * 1.4));
      place(group, x, z, narrowX);
    });
  }

  for (const [key, x, z, scale, angle, hidden, narrowX, narrowZ] of FIGURES) {
    load(key, ({ scene: source, animations }) => {
      const model = clone(source);
      const group = new THREE.Group();
      const holder = new THREE.Group();
      holder.position.y = 0.04;
      holder.scale.setScalar(scale);
      holder.rotation.y = angle;
      model.traverse((part) => {
        if (hidden.includes(part.name)) part.visible = false;
      });
      holder.add(model);
      group.add(holder, shadow(2.3, 1.9));
      place(group, x, z, narrowX, narrowZ);
      const clip = THREE.AnimationClip.findByName(animations, key === 'Barbarian' ? '2H_Melee_Idle' : 'Idle');
      if (clip) {
        const mixer = new THREE.AnimationMixer(model);
        mixer.clipAction(clip).play();
        mixer.update(Math.abs(x) * 0.23);
        mixers.push(mixer);
      }
    });
  }

  const props = [
    ['well', -1.7, -8.7, 4.1, 0.25],
    ['barrel', -7.0, 0.0, 2.8, -0.25],
    ['crate', 6.6, 0.2, 2.6, 0.3],
  ];
  for (const [key, x, z, scale, angle] of props) {
    load(key, ({ scene: model }) => {
      const prop = model.clone();
      prop.position.set(x, 0, z);
      prop.scale.setScalar(scale);
      prop.rotation.y = angle;
      scene.add(prop);
    });
  }

  load('m_kaykit', ({ scene: library }) => {
    const trees = [
      ['Tree_1_B', -12.7, -1.8, 2.2],
      ['Tree_3_A', 13.5, -3.2, 2.5],
      ['Tree_2_B', -11.5, -8.4, 1.4],
      ['Tree_2_D', 10.8, -9.3, 1.5],
      ['Tree_1_C', -7.8, -20.0, 1.6],
      ['Tree_2_C', 6.3, -21.2, 1.7],
    ];
    for (let i = -11; i <= 11; i++) {
      trees.push(['Tree_2_B', i * 2.65, -28 - random() * 9, 0.85 + random() * 1.0]);
    }
    for (const [key, x, z, scale] of trees) {
      const tree = library.getObjectByName(key)?.clone();
      if (!tree) continue;
      tree.position.set(x, 0, z);
      tree.scale.setScalar(scale);
      tree.rotation.y = random() * Math.PI * 2;
      scene.add(tree);
    }
  });

  resize();
  Promise.all(pending).then(() => {
    if (signal.aborted) return;
    render();
    canvas.dataset.ready = 'true';
  });
  window.addEventListener('resize', resize, { signal });
  let lastFrame = 0;
  if (!still) renderer.setAnimationLoop((now) => {
    if (now - lastFrame < 32) return;
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    for (const mixer of mixers) mixer.update(dt);
    render();
  });

  signal.addEventListener('abort', () => {
    renderer.setAnimationLoop(null);
    for (const mixer of mixers) mixer.uncacheRoot(mixer.getRoot());
    for (const resource of owned) resource.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }, { once: true });
}
