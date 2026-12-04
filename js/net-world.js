// ============================================================================
//  СЕТЬ, шаг 2: общий мир. Игроки видят героев друг друга и пишут в общий чат (сервер: server/server.mjs, адрес /ws).
//  Работает, только когда игра открыта через игровой сервер; локально модуль ничего не делает.
//  В движке у модуля две строки в js/game.js (импорт и initWorldNet(W)). Он читает место своего героя и рисует чужих;
//  правил игры не меняет: враги, добыча и задания пока у каждого игрока свои (общий бой — шаг 3).
//  Чужой герой — тот же Actor, что и свой, с подписью имени. Его место приходит десять раз в секунду и
//  сглаживается: герой рисуется с отставанием в 0,15 с между двумя последними известными точками.
//  В консоли: __net.list() — кто в мире, __net.state — состояние связи.
// ============================================================================
import * as THREE from 'three';
import { Actor } from './assets.js';
import { CLASSES } from './data.js';
import { online, sessionToken } from './net.js';

const DELAY = 150, NEAR = 85, FAR = 100;                    // отставание показа, мс; на каком расстоянии модель появляется и убирается
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function initWorldNet(W) {
  if (!online || !sessionToken()) return;
  try { start(W); } catch (err) { console.warn('Общий мир не запустился:', err); }
}

function start(W) {
  const { scene, P, G } = W;
  const others = new Map();                                  // id → { info, actor, tag, a, b } (a и b — две последние точки)
  const state = { connected: false, id: 0, tries: 0, kicked: false };
  let ws = null, sentAt = 0, sentKey = '', sentLevel = 0;
  const say = (html) => { try { W.ui.log(html); } catch { /* журнал ещё не готов */ } };

  // ----- подпись над чужим героем -----
  function makeTag(info) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const x = c.getContext('2d');
    x.textAlign = 'center'; x.lineJoin = 'round';
    x.font = '600 26px "Sofia Sans Semi Condensed", sans-serif'; x.lineWidth = 5; x.strokeStyle = 'rgba(0,0,0,0.85)';
    x.strokeText(info.name, 128, 28); x.fillStyle = '#bfe3ff'; x.fillText(info.name, 128, 28);
    x.font = '500 18px "Sofia Sans Semi Condensed", sans-serif'; x.lineWidth = 4;
    const sub = `${CLASSES[info.cls]?.name ?? ''} · ${info.level} ур.`;
    x.strokeText(sub, 128, 52); x.fillStyle = '#d9d2c0'; x.fillText(sub, 128, 52);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false }));
    tag.scale.set(4.2, 1.05, 1); tag.position.y = 3.3; tag.renderOrder = 12;
    return tag;
  }
  function show(o) {
    if (o.actor) return;
    o.actor = new Actor((CLASSES[o.info.cls] ?? Object.values(CLASSES)[0]).model);
    o.tag = makeTag(o.info);
    o.actor.root.add(o.tag);
    o.actor.root.position.set(o.x, 0, o.z);
    scene.add(o.actor.root);
  }
  function hide(o) {
    if (!o.actor) return;
    scene.remove(o.actor.root);
    o.actor.root.traverse((m) => { if (m.isMesh) for (const mat of [].concat(m.material)) mat.dispose(); });
    o.tag.material.map.dispose(); o.tag.material.dispose();
    o.actor = o.tag = null;
  }
  function upsert(info) {
    let o = others.get(info.id);
    if (!o) { o = { info, actor: null, tag: null, a: null, b: null, x: 0, z: 0, r: 0, s: 'i', seen: false }; others.set(info.id, o); return o; }
    const changed = o.info.name !== info.name || o.info.level !== info.level || o.info.cls !== info.cls;
    o.info = info;
    if (changed && o.actor) { hide(o); }                     // подпись и модель соберутся заново
    return o;
  }

  // ----- связь -----
  function connect() {
    if (state.kicked) return;
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    ws.onopen = () => { state.tries = 0; sentLevel = P.level; ws.send(JSON.stringify({ t: 'hello', token: sessionToken(), name: P.name, cls: P.clsId, level: P.level })); };
    ws.onmessage = (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.t === 'snap') {
        const now = performance.now();
        const here = new Set();
        for (const [id, x, z, r, s] of m.p) {
          const o = others.get(id); if (!o) continue;
          here.add(id);
          o.a = o.b ?? { t: now - 100, x, z, r, s }; o.b = { t: now, x, z, r, s };
          if (!o.seen) { o.seen = true; o.x = x; o.z = z; o.r = r; }
        }
        for (const [id, o] of others) if (!here.has(id)) { o.seen = false; o.a = o.b = null; hide(o); }      // ушёл в подземелье
      } else if (m.t === 'welcome') {
        state.connected = true; state.id = m.id;
        for (const o of others.values()) hide(o);
        others.clear();
        for (const info of m.players) upsert(info);
        say(m.players.length ? `<span class="good">Вы в общем мире.</span> Игроков рядом с вами на острове: ${m.players.length}.` : '<span class="good">Вы в общем мире.</span> Других игроков пока нет.');
      } else if (m.t === 'join') {
        const fresh = !others.has(m.player.id);
        upsert(m.player);
        if (fresh) say(`<span class="who">${esc(m.player.name)}</span> входит в мир.`);
      } else if (m.t === 'leave') {
        const o = others.get(m.id);
        if (o) { say(`<span class="who">${esc(o.info.name)}</span> покидает мир.`); hide(o); others.delete(m.id); }
      } else if (m.t === 'chat') say(`<span class="who">${esc(m.name)}:</span> ${esc(m.text)}`);
      else if (m.t === 'room' || m.t === 'rm') W.coop?.onNet(m);      // совместная осада: js/coop.js
      else if (m.t === 'kick') { state.kicked = true; say('<span class="bad">Этот логин вошёл в игру с другого устройства. Общий мир здесь отключён.</span>'); }
    };
    ws.onclose = () => {
      if (state.connected) say('Связь с общим миром потеряна. Пробую подключиться снова.');
      state.connected = false;
      for (const o of others.values()) hide(o);
      others.clear();
      if (!state.kicked) setTimeout(connect, Math.min(15000, 2000 * 2 ** state.tries++));
    };
    ws.onerror = () => { /* за ошибкой придёт onclose */ };
  }
  connect();
  W.net = { send: (msg) => { if (ws?.readyState === 1 && state.connected) { ws.send(JSON.stringify(msg)); return true; } return false; }, get connected() { return state.connected; }, others, myId: () => state.id };

  // ----- своё место: десять раз в секунду, пока что-то меняется; иначе раз в секунду -----
  let px = P.pos.x, pz = P.pos.z;
  setInterval(() => {
    if (!ws || ws.readyState !== 1 || !state.connected) return;
    const moved = Math.hypot(P.pos.x - px, P.pos.z - pz) > 0.03;
    px = P.pos.x; pz = P.pos.z;
    const s = P.dead ? 'd' : P.actor.attackT > 0 ? 'a' : moved ? 'r' : 'i';
    const msg = { t: 'p', x: +P.pos.x.toFixed(2), z: +P.pos.z.toFixed(2), r: +P.actor.root.rotation.y.toFixed(2), s, d: G.dng ? 1 : 0 };
    const key = JSON.stringify(msg), now = performance.now();
    if (key === sentKey && now - sentAt < 1000) return;
    sentKey = key; sentAt = now;
    ws.send(key);
    if (P.level !== sentLevel) { sentLevel = P.level; ws.send(JSON.stringify({ t: 'me', level: P.level })); }
  }, 100);

  // ----- чат: строка, которую игрок отправил в окне чата, уходит и остальным -----
  document.addEventListener('submit', (ev) => {
    if (ev.target?.id !== 'chatform') return;
    const text = document.getElementById('chatinput')?.value.trim();
    if (text && ws?.readyState === 1 && state.connected) ws.send(JSON.stringify({ t: 'chat', text: text.slice(0, 200) }));
  }, true);                                                  // раньше обработчика интерфейса: тот очищает поле

  // ----- кадр: сглаженное движение чужих героев -----
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (document.hidden) return;
    for (const o of others.values()) {
      if (!o.seen || !o.b) continue;
      const a = o.a, b = o.b, k = Math.max(0, Math.min(1.25, (now - DELAY - a.t) / Math.max(1, b.t - a.t)));
      o.x = a.x + (b.x - a.x) * k; o.z = a.z + (b.z - a.z) * k;
      let dr = b.r - a.r; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
      o.r = a.r + dr * Math.min(1, k);
      const d = Math.hypot(o.x - P.pos.x, o.z - P.pos.z), inside = !G.dng && d < (o.actor ? FAR : NEAR);
      if (!inside) { hide(o); continue; }
      show(o);
      o.actor.root.position.set(o.x, 0, o.z);
      o.actor.root.rotation.y = o.r;
      const s = k >= 1 ? b.s : a.s;
      if (s !== o.s) { if (s === 'a') o.actor.attack(0.45); o.actor.setState(s === 'd' ? 'death' : s === 'r' || (s === 'a' && o.s === 'r') ? 'run' : 'idle'); if (o.s === 'd' && s !== 'd') o.actor.revive(); o.s = s; }
      o.actor.update(dt);
    }
  }
  requestAnimationFrame(frame);
  window.__net = { state, list: () => [...others.values()].map((o) => ({ ...o.info, x: +o.x.toFixed(1), z: +o.z.toFixed(1), state: o.s, shown: !!o.actor, seen: o.seen })) };
}
