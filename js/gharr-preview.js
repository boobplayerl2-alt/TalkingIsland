import { AnimationMixer, Box3, Vector3 } from 'three';
import { createView, loadModel } from './kaykit-preview.js';

const canvas = document.getElementById('model');
const status = document.getElementById('status');
const select = document.getElementById('clip');
const play = document.getElementById('play');
const labels = {
  Idle: 'Стойка', Run: 'Бег', Gharr_Slash: 'Рубящий удар', Gharr_Slam: 'Удар по земле',
  Gharr_Roar: 'Рёв вождя', Death: 'Гибель',
};

async function openPreview() {
  const view = createView(canvas, true);
  const loaded = await loadModel({
    kind: 'monster', filename: 'm_orc_warlord.glb', url: './models/m_orc_warlord.glb',
  });
  const { group, model, clips } = loaded;
  const mixer = new AnimationMixer(model);
  const idle = clips.find(clip => clip.name === 'Idle');
  mixer.clipAction(idle).play();
  group.scale.setScalar(1);
  group.position.set(0, 0, 0);
  group.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(model, true);
  const size = bounds.getSize(new Vector3());
  const center = bounds.getCenter(new Vector3());
  const scale = 1.82 / Math.max(size.x, size.y, size.z);
  group.scale.setScalar(scale);
  group.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
  view.scene.add(group);

  function reset() {
    view.frame({ flat: false, focusY: size.y * scale * .53 });
    view.zoom(.81);
  }
  reset();

  let paused = false;
  select.replaceChildren(...clips.map((clip, index) => new Option(labels[clip.name] ?? clip.name, index)));
  select.addEventListener('change', () => {
    mixer.stopAllAction();
    mixer.clipAction(clips[Number(select.value)]).reset().play();
    mixer.update(0);
  });
  play.addEventListener('click', () => {
    paused = !paused;
    play.textContent = paused ? 'Воспроизвести' : 'Пауза';
  });
  const shortcuts = {
    reset, left: () => view.orbit(-.48, 0), right: () => view.orbit(.48, 0),
    in: () => view.zoom(.84), out: () => view.zoom(1.19),
  };
  for (const [id, handler] of Object.entries(shortcuts)) {
    const button = document.getElementById(id);
    button.addEventListener('click', handler);
    button.disabled = false;
  }
  select.disabled = play.disabled = false;
  status.hidden = true;

  let pointer;
  canvas.addEventListener('pointerdown', event => {
    canvas.setPointerCapture(event.pointerId);
    pointer = { x: event.clientX, y: event.clientY };
  });
  canvas.addEventListener('pointermove', event => {
    if (!pointer || !canvas.hasPointerCapture(event.pointerId)) return;
    view.orbit((pointer.x - event.clientX) * .012, (event.clientY - pointer.y) * .012);
    pointer = { x: event.clientX, y: event.clientY };
  });
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    view.zoom(event.deltaY > 0 ? 1.13 : .89);
  }, { passive: false });
  new ResizeObserver(() => view.resize(canvas.clientWidth, canvas.clientHeight)).observe(canvas);

  let previous = performance.now();
  function draw(now) {
    if (!paused) mixer.update(Math.min(.05, (now - previous) / 1000));
    previous = now;
    view.render();
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
}

openPreview().catch(error => {
  console.error(error);
  status.textContent = 'Модель не загрузилась. Обновите страницу или откройте её в браузере с WebGL.';
});
