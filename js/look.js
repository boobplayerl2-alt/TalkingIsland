// ============================================================================
//  ВНЕШНИЙ ВИД: то, что делает картинку живее и не меняет правил игры.
//  — дождь: идёт время от времени, кадр на это время холоднее и темнее, под ногами брызги;
//  — состояние героя: красная пульсация по краям при малом здоровье, выцветший кадр после гибели,
//    пыль из-под ног на бегу, шлейф пыли при рывке, искры отдыха у костра;
//  — лучи света сквозь кроны в лесах и садах, стелющаяся дымка у берега, в оврагах и чаще;
//  — камера отъезжает и плавно возвращается при входе в город и в подземелье;
//  — подсветка врага или жителя под курсором;
//  — враг вздрагивает от удара и плавно растворяется после гибели;
//  — экран загрузки с подсказками, плавное появление окон (css/look.css).
//
//  Модуль самостоятельный: в движке у него две строки в js/game.js (импорт и initLook(W)).
//  Он ничего не пишет в состояние игры, только читает W.G, W.P и трогает вид моделей. Свой кадр считает сам,
//  отдельным requestAnimationFrame, чтобы не править главный цикл. Если что-то здесь сломается, игра продолжит работать.
//  В консоли: __look.rain(true | false) включает и выключает дождь, __look.state показывает текущее состояние.
// ============================================================================
import * as THREE from 'three';
import { ZONES, zoneAt } from './data.js';
import { groundH } from './terrain.js';
import { initRoll } from './roll.js';

// ----- сразу при загрузке модуля: стили и экран загрузки (мир ещё не построен) ----------------------
if (!document.querySelector('link[href$="css/look.css"]')) {
  const link = document.createElement('link');
  link.rel = 'stylesheet'; link.href = 'css/look.css';
  document.head.appendChild(link);
}
const TIPS = [
  'Золотые стрелки на земле ведут к цели текущего задания.',
  'Отдых у костра восстанавливает силы и делает костёр точкой возрождения.',
  'Красный круг или конус на земле — удар босса. Выйдите из него, пока он не сработал.',
  'Пробел — рывок. Им удобно уходить из-под удара.',
  'Смотритель Прохор на площади пускает в Костяные чертоги: там на время открыты все умения класса.',
  'Трофеи можно продать кузнецу, а за материалы улучшить оружие.',
  'Клавиша M открывает карту острова с дорогами и уровнями районов.',
];
{
  const box = document.getElementById('loading');
  if (box && !box.querySelector('.load-tip')) {
    box.insertAdjacentHTML('beforeend', '<div class="load-bar" aria-hidden="true"><i></i></div><p class="load-tip"></p>');
    const tip = box.querySelector('.load-tip');
    let i = Math.floor(Math.random() * TIPS.length);
    const next = () => { tip.textContent = TIPS[i++ % TIPS.length]; };
    next();
    const timer = setInterval(() => { if (box.isConnected && !box.classList.contains('hidden')) next(); else if (window.__game) clearInterval(timer); }, 3500);
  }
}

// Свет по районам задаёт таблица GRADE в js/game/loop.js. Здесь кадр меняют только дождь и состояние героя.
const PLAIN = [[1, 1, 1], 1];
// Где сколько лучей и дымки (доля от полного числа): лучи там, где есть кроны, дымка там, где сыро или мрачно
const BEAMS = { forest: 1, thicket: 0.7, garden: 0.7, field: 0.45 };
const MIST = { coast: 0.8, ravine: 0.7, thicket: 1, forest: 0.35 };
const RAIN_GRADE = [[0.86, 0.92, 1.02], 0.8];               // во время дождя кадр холоднее и глуше
const WHITE = new THREE.Color(0xffffff);
const HOVER = new THREE.Color(0x3a2f18);                    // добавка к свечению модели под курсором

export function initLook(W) {
  try { start(W); } catch (err) { console.warn('Модуль внешнего вида не запустился:', err); }
}

function start(W) {
  const { scene, G, P } = W;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const state = { boost: 1, rain: 0, raining: false, nextChange: 240 + Math.random() * 240, amb: '' };

  // ----- оттенок кадра: проход постобработки перед выводом -----
  let gradeU = null;
  const cur = { mul: new THREE.Vector3(1, 1, 1), sat: 1 };
  if (W.composer) {
    import('three/addons/postprocessing/ShaderPass.js').then(({ ShaderPass }) => {
      const pass = new ShaderPass({
        uniforms: { tDiffuse: { value: null }, uMul: { value: cur.mul }, uSat: { value: 1 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 uMul; uniform float uSat; varying vec2 vUv;
          void main(){
            vec4 c = texture2D(tDiffuse, vUv);
            c.rgb *= uMul;
            c.rgb = mix(vec3(dot(c.rgb, vec3(0.2126, 0.7152, 0.0722))), c.rgb, uSat);
            gl_FragColor = c;
          }`,
      });
      W.composer.insertPass(pass, Math.max(0, W.composer.passes.length - 1));      // последним стоит вывод на экран
      gradeU = pass.uniforms;
    }).catch((err) => console.warn('Оттенок кадра недоступен:', err));
  }

  // ----- дождь: короткие штрихи в объёме вокруг героя -----
  const N = 900, BOX = { x: 64, y: 30, z: 52 };
  const pos = new Float32Array(N * 6), drops = [];
  for (let i = 0; i < N; i++) drops.push({ x: (Math.random() - 0.5) * BOX.x, y: Math.random() * BOX.y, z: (Math.random() - 0.5) * BOX.z, v: 26 + Math.random() * 12, len: 0.9 + Math.random() * 0.8 });
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: 0xc8dcee, transparent: true, opacity: 0, depthWrite: false, fog: true });
  rainMat.defines = { NO_TERRAIN: '' };                     // дождь висит в воздухе, рельеф ему не нужен
  const rain = new THREE.LineSegments(rainGeo, rainMat);
  rain.frustumCulled = false; rain.renderOrder = 8; rain.visible = false;
  scene.add(rain);
  function updateRain(dt) {
    const allowed = !G.dng && W.quality > 0;
    state.nextChange -= dt;
    if (state.nextChange <= 0) { state.raining = !state.raining; state.nextChange = state.raining ? 90 + Math.random() * 90 : 300 + Math.random() * 360; }
    const want = state.raining && allowed ? 1 : 0;
    state.rain += Math.sign(want - state.rain) * Math.min(Math.abs(want - state.rain), dt / (still ? 0.01 : 10));      // набирает и стихает за десять секунд
    rain.visible = state.rain > 0.01;
    if (!rain.visible) return;
    rainMat.opacity = 0.34 * state.rain;
    const cx = P.pos.x, cz = P.pos.z, wind = 5;
    for (let i = 0; i < N; i++) {
      const d = drops[i];
      d.y -= d.v * dt; d.x += wind * dt;
      if (d.y < 0) { d.y += BOX.y; d.x = (Math.random() - 0.5) * BOX.x; d.z = (Math.random() - 0.5) * BOX.z; }
      if (d.x > BOX.x / 2) d.x -= BOX.x;
      const o = i * 6, k = d.len / d.v;
      pos[o] = cx + d.x; pos[o + 1] = d.y; pos[o + 2] = cz + d.z;
      pos[o + 3] = cx + d.x - wind * k; pos[o + 4] = d.y + d.len; pos[o + 5] = cz + d.z;
    }
    rainGeo.attributes.position.needsUpdate = true;
  }

  // ----- лучи и дымка: по нескольку полупрозрачных плоскостей вокруг героя, каждая живёт свой срок и переезжает -----
  const softTex = (draw) => { const c = document.createElement('canvas'); c.width = c.height = 128; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const beamTex = softTex((x) => {
    const across = x.createLinearGradient(0, 0, 128, 0);
    across.addColorStop(0, 'rgba(255,255,255,0)'); across.addColorStop(0.5, 'rgba(255,255,255,1)'); across.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = across; x.fillRect(0, 0, 128, 128);
    const along = x.createLinearGradient(0, 0, 0, 128);          // сверху луч теряется в кронах, у земли гаснет
    along.addColorStop(0, 'rgba(0,0,0,1)'); along.addColorStop(0.3, 'rgba(0,0,0,0)'); along.addColorStop(0.8, 'rgba(0,0,0,0)'); along.addColorStop(1, 'rgba(0,0,0,1)');
    x.globalCompositeOperation = 'destination-out'; x.fillStyle = along; x.fillRect(0, 0, 128, 128);
  });
  const mistTex = softTex((x) => {
    for (let i = 0; i < 9; i++) {
      const cx = 30 + Math.random() * 68, cy = 30 + Math.random() * 68, r = 22 + Math.random() * 26, g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, 'rgba(255,255,255,0.75)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    }
  });
  const beamGeo = new THREE.PlaneGeometry(1, 1); beamGeo.translate(0, 0.5, 0);          // основание луча в начале координат
  const mistGeo = new THREE.PlaneGeometry(1, 1, 6, 6); mistGeo.rotateX(-Math.PI / 2);   // сетка: дымка ложится по рельефу
  const puffs = [];
  const makePuff = (kind) => {
    const beam = kind === 'beam';
    const mat = new THREE.MeshBasicMaterial({ map: beam ? beamTex : mistTex, transparent: true, opacity: 0, depthWrite: false, fog: !beam, side: THREE.DoubleSide, blending: beam ? THREE.AdditiveBlending : THREE.NormalBlending });
    if (beam) mat.defines = { NO_TERRAIN: '' };              // луч стоит на точке, высоту ей даёт groundH
    const mesh = new THREE.Mesh(beam ? beamGeo : mistGeo, mat);
    mesh.frustumCulled = false; mesh.renderOrder = beam ? 7 : 6; mesh.visible = false;
    scene.add(mesh);
    puffs.push({ kind, mesh, mat, t: Math.random() * 6, life: 0, vx: 0, vz: 0, peak: 0 });
  };
  for (let i = 0; i < 8; i++) makePuff('beam');
  for (let i = 0; i < 10; i++) makePuff('mist');
  const sunDir = new THREE.Vector3(), camDir = new THREE.Vector3(), ax = new THREE.Vector3(), az = new THREE.Vector3(), basis = new THREE.Matrix4();
  function updatePuffs(dt, amb) {
    const q = W.quality > 1 ? 1 : W.quality > 0 ? 0.5 : 0;
    const night = W.sun.color.b > W.sun.color.r;             // ночью солнце в таблице суток становится холодным
    const beams = (BEAMS[amb] ?? 0) * q * (1 - state.rain) * (night ? 0.4 : 1), mist = Math.min(1, (MIST[amb] ?? 0) + state.rain * 0.5 + (night ? 0.2 : 0)) * q;
    sunDir.subVectors(W.sun.position, W.sun.target.position).normalize();
    camDir.subVectors(W.camera.position, P.pos).normalize();
    ax.crossVectors(sunDir, camDir).normalize(); az.crossVectors(ax, sunDir);
    basis.makeBasis(ax, sunDir, az);                          // луч тянется к солнцу и развёрнут плоскостью к камере
    let nb = 0, nm = 0;
    for (const p of puffs) {
      const beam = p.kind === 'beam', share = beam ? beams : mist, index = beam ? nb++ : nm++, total = beam ? 8 : 10;
      p.t += dt;
      if (p.mesh.visible && Math.abs(p.mesh.position.x - P.pos.x) + Math.abs(p.mesh.position.z - P.pos.z) > 70) p.t = p.life;      // герой ушёл или перенёсся
      if (p.t >= p.life) {                                    // срок вышел: новое место рядом с героем
        p.t = 0; p.life = (beam ? 7 : 14) + Math.random() * 8;
        const on = !G.dng && index < Math.round(total * share);
        p.peak = on ? (beam ? 0.22 + Math.random() * 0.16 : 0.34 + Math.random() * 0.2) * (still && beam ? 0.7 : 1) : 0;
        p.mesh.visible = on;
        if (!on) { p.life = 2; continue; }
        const x = P.pos.x + (Math.random() - 0.5) * 50, z = P.pos.z + (Math.random() - 0.66) * 36;      // в пределах кадра и чуть за ним
        if (beam) {
          p.mesh.position.set(x, groundH(x, z) - 0.5, z);
          p.mesh.scale.set(2.2 + Math.random() * 2.6, 17 + Math.random() * 6, 1);
          p.mat.color.copy(W.sun.color).lerp(WHITE, 0.25);
        } else {
          const size = 16 + Math.random() * 14;
          p.mesh.position.set(x, 0.55 + Math.random() * 0.5, z);
          p.mesh.scale.set(size, 1, size);
          p.mesh.rotation.y = Math.random() * 6.283;
          p.vx = (Math.random() - 0.3) * 0.5; p.vz = (Math.random() - 0.5) * 0.3;
          p.mat.color.setRGB(0.82, 0.88, 0.93).multiplyScalar(night ? 0.55 : 1);
        }
      }
      if (!p.mesh.visible) continue;
      const k = p.t / p.life;
      p.mat.opacity = Math.min(1, p.peak * state.boost) * Math.min(1, k * 5, (1 - k) * 4);      // плавно проявляется и гаснет
      if (beam) p.mesh.quaternion.setFromRotationMatrix(basis);
      else if (!still) { p.mesh.position.x += p.vx * dt; p.mesh.position.z += p.vz * dt; }
    }
  }

  // ----- камера: при входе в город и в подземелье отъезжает и плавно возвращается -----
  let zoomOff = 0, zoomT = 9, lastPlace = null;
  function updateArrival(dt, amb) {
    const place = G.dng ? 'dng' : amb === 'town' ? 'town' : 'wild';
    if (lastPlace && place !== lastPlace && place !== 'wild' && !still) zoomT = 0;
    lastPlace = place;
    zoomT += dt;
    const k = Math.min(1, zoomT / 2.6), next = zoomT < 2.6 ? 0.42 * (1 - k) * (1 - k) * Math.min(1, zoomT / 0.25) : 0;
    W.zoom += next - zoomOff;                                 // добавка поверх выбранного игроком приближения
    zoomOff = next;
  }

  // ----- состояние героя: мало здоровья, пыль на бегу, след рывка, отдых у костра, брызги дождя -----
  const danger = document.createElement('div');
  danger.id = 'look-danger'; danger.setAttribute('aria-hidden', 'true');
  const flash = document.getElementById('vignette');          // встаёт рядом со вспышкой от удара, под интерфейсом
  if (flash) flash.after(danger); else (document.getElementById('game') ?? document.body).appendChild(danger);
  let prevX = P.pos.x, prevZ = P.pos.z, dustT = 0, restT = 0;
  function updateHero(dt) {
    const max = P.stats?.maxHp || 1, part = P.dead ? 1 : Math.max(0, Math.min(1, P.hp / max));
    const hurt = P.dead ? 0 : Math.max(0, Math.min(1, (0.32 - part) / 0.22));      // начинается ниже трети здоровья
    danger.style.opacity = hurt ? (0.3 + 0.6 * hurt).toFixed(2) : '0';
    danger.classList.toggle('on', hurt > 0 && !still);
    const dx = P.pos.x - prevX, dz = P.pos.z - prevZ, speed = dt > 0 ? Math.hypot(dx, dz) / dt : 0;
    prevX = P.pos.x; prevZ = P.pos.z;
    const vfx = W.vfx, wet = state.rain > 0.5, x = P.pos.x, z = P.pos.z;
    if (still || P.dead || speed > 60) return hurt;           // перенос на другое место — не бег
    if (P.dashT > 0) {                                        // рывок: шлейф пыли по земле вдоль пути
      for (let i = 0; i < 4; i++) { const k = Math.random();
        vfx.emit(x - dx * k + (Math.random() - 0.5) * 0.7, 0.12 + Math.random() * 0.35, z - dz * k + (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.9, 0.35 + Math.random() * 0.5, (Math.random() - 0.5) * 0.9, 0.5 + Math.random() * 0.35, 0.6 + Math.random() * 0.45, 0.56, 0.5, 0.41, -0.3); }
    } else if (speed > 2.5) {
      dustT -= dt;
      if (dustT <= 0) {                                       // бег: пыль из-под ног, в дождь — брызги
        dustT = 0.16;
        const n = Math.hypot(dx, dz) || 1, bx = -dx / n, bz = -dz / n;
        if (wet) for (let i = 0; i < 3; i++) vfx.emit(x + (Math.random() - 0.5) * 0.5, 0.1, z + (Math.random() - 0.5) * 0.5, bx + (Math.random() - 0.5) * 1.6, 1.6 + Math.random() * 1.2, bz + (Math.random() - 0.5) * 1.6, 0.35, 0.11, 0.8, 0.9, 1.0, 9);
        else vfx.emit(x + (Math.random() - 0.5) * 0.4, 0.15, z + (Math.random() - 0.5) * 0.4, bx * 0.8 + (Math.random() - 0.5) * 0.6, 0.5 + Math.random() * 0.4, bz * 0.8 + (Math.random() - 0.5) * 0.6, 0.55 + Math.random() * 0.25, 0.5 + Math.random() * 0.25, 0.5, 0.45, 0.36, -0.3);
      }
    } else if (P.resting) {                                   // отдых у костра: тёплые искры поднимаются вокруг героя
      restT -= dt;
      if (restT <= 0) { restT = 0.12; const a = Math.random() * 6.283, r = 0.6 + Math.random() * 0.7; vfx.emit(x + Math.cos(a) * r, 0.2, z + Math.sin(a) * r, 0, 0.9 + Math.random() * 0.6, 0, 1.1, 0.16, 1.4, 2.2, 1.0); }
    }
    if (wet && !G.dng && W.quality > 0) for (let i = 0; i < 2; i++) vfx.emit(x + (Math.random() - 0.5) * 34, 0.08, z + (Math.random() - 0.62) * 26, 0, 1.1, 0, 0.22, 0.1, 0.8, 0.9, 1.0, 8);      // капли бьют по земле
    return hurt;
  }

  // ----- подсветка модели под курсором -----
  let lit = null;
  const glow = (actor, on) => { if (!actor?.mats || actor.flashT > 0) return; for (const m of actor.mats) { m.emissive.copy(m.userData.em); if (on) m.emissive.add(HOVER); } };
  function updateHover() {
    const t = G.hover ?? G.hoverNpc, actor = t && t.state !== 'dead' ? t.actor : null;
    if (actor === lit) { if (lit && lit.flashT <= 0) glow(lit, true); return; }      // вспышка от удара сбрасывает свечение: возвращаем
    glow(lit, false);
    lit = actor ?? null;
    glow(lit, true);
  }

  // ----- враги: вздрагивают от удара, растворяются после гибели -----
  const seen = new WeakMap();                               // враг → { hp, punch, faded }
  // Растворение без пересборки шейдера. Раньше в начале растворения материал становился прозрачным, и three.js собирал для него
  // новый вариант шейдера прямо посреди боя: 0,3–0,5 с на каждый вид материала, при гибели стаи кадр замирал на 1–2 с.
  // Теперь материал врага с самого начала рисуется со смешиванием по прозрачности (пока она равна 1, картинка та же),
  // вариант шейдера у него один на всю жизнь, и растворение только меняет opacity.
  function blendReady(m) {
    if (m.userData.lookBlend) return true;
    if (m.transparent || m.blending !== THREE.NormalBlending) return false;
    m.blending = THREE.CustomBlending; m.forceSinglePass = true; m.userData.lookBlend = true; m.needsUpdate = true;      // forceSinglePass: иначе прозрачный двусторонний материал рисуется в два прохода, и на каждый собирается ещё по шейдеру
    return true;
  }
  const prep = (actor) => actor.root.traverse((o) => { if (o.isMesh && !o.userData.enemy && !o.isSprite) for (const m of [].concat(o.material)) blendReady(m); });
  W.lookPrep = prep;                                        // тот же вид материалов заранее: зовёт прогрев на экране загрузки (js/preload.js)
  function fade(actor, k) {                                 // k: 1 — видна полностью, 0 — исчезла
    actor.root.traverse((o) => {
      if (!o.isMesh || o.userData.enemy) return;
      for (const m of [].concat(o.material)) {
        if (m.userData.lookOpacity === undefined) { m.userData.lookOpacity = m.opacity; m.userData.lookTransparent = m.transparent; }
        const clear = k < 1 ? true : m.userData.lookTransparent;
        if (m.transparent !== clear) { if (!blendReady(m)) m.needsUpdate = true; m.transparent = clear; }      // после blendReady шейдер тот же, пересборка не нужна
        m.opacity = m.userData.lookOpacity * Math.min(1, k);
      }
    });
  }
  function updateEnemies(dt) {
    for (const e of G.enemies) {
      const a = e.actor;
      if (!a) continue;
      let s = seen.get(e);
      if (!s) { s = { hp: e.hp, punch: 0, faded: false, actor: a }; seen.set(e, s); }
      if (s.actor !== a) { s.actor = a; s.faded = false; s.punch = 0; s.prepT = 0; }      // врага собрали заново
      if ((s.prepT = (s.prepT ?? 0) - dt) <= 0) { s.prepT = 0.4; prep(a); }      // не один раз: модель и оружие догружаются позже
      if (e.state === 'dead') {
        if (e.deadT > 1.3) { fade(a, Math.max(0, 1 - (e.deadT - 1.3) / 1.0)); s.faded = true; }
        a.body.scale.setScalar(1);
        s.hp = 0;
        continue;
      }
      if (s.faded) { fade(a, 1); s.faded = false; }
      if (e.hp < s.hp - 0.5 && !still) s.punch = 1;
      s.hp = e.hp;
      if (s.punch > 0) {
        s.punch = Math.max(0, s.punch - dt / 0.18);
        const k = s.punch * s.punch;
        a.body.scale.set(1 + 0.13 * k, 1 - 0.1 * k, 1 + 0.13 * k);      // короткое «сплющивание» от удара
      }
    }
  }

  // ----- кадр -----
  const target = { mul: new THREE.Vector3(), sat: 1 };
  let last = performance.now(), stopped = false;
  let roll = null; try { roll = initRoll(W); } catch (err) { console.warn('Кувырок не подключился:', err); }      // кувырок при рывке: js/roll.js
  function frame(now) {
    if (stopped) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (document.hidden) return;
    try {
      updateRain(dt);
      updateHover();
      updateEnemies(dt);
      roll?.(dt);
      const amb = G.dng ? 'thicket' : ZONES[zoneAt(P.pos.x, P.pos.z)]?.amb ?? '';
      state.amb = amb;
      updatePuffs(dt, amb);
      updateArrival(dt, amb);
      const [m, sat] = PLAIN, r = state.rain;
      target.mul.set(m[0] + (RAIN_GRADE[0][0] - 1) * r, m[1] + (RAIN_GRADE[0][1] - 1) * r, m[2] + (RAIN_GRADE[0][2] - 1) * r);
      target.sat = sat * (1 + (RAIN_GRADE[1] - 1) * r);
      const hurt = updateHero(dt);
      if (P.dead) { target.mul.multiplyScalar(0.78); target.sat = 0.12; }      // после гибели кадр выцветает до возрождения
      else target.sat *= 1 - 0.22 * hurt;
      const k = still ? 1 : 1 - Math.exp(-dt * (P.dead ? 3 : 0.9));
      cur.mul.lerp(target.mul, k);
      cur.sat += (target.sat - cur.sat) * k;
      if (gradeU) gradeU.uSat.value = cur.sat;
    } catch (err) {
      console.warn('Модуль внешнего вида остановлен:', err);
      stopped = true;
    }
  }
  state.list = puffs;
  state.puffs = () => ({ beams: puffs.filter((p) => p.kind === 'beam' && p.mesh.visible).length, mist: puffs.filter((p) => p.kind === 'mist' && p.mesh.visible).length });
  window.__look = { state, rain(on) { state.raining = !!on; state.nextChange = on ? 120 : 400; } };
  requestAnimationFrame(frame);
}
