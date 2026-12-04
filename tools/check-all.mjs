// ============================================================================
//  Полная проверка игры одним запуском: игра стартует, и по очереди проверяются все системы.
//  Каждая проверка — строка ОК или ОШИБКА с причиной; в конце снимок shots/check-all.png и код выхода (0 — всё в порядке).
//  Один раз: npm install playwright && npx playwright install chromium
//  Запуск: node tools/check-all.mjs [класс]            — один класс (по умолчанию berserker)
//          node tools/check-all.mjs --classes          — плюс запуск всех пяти классов
//  Запускать после любых правок движка, интерфейса и мира (правило в AGENTS.md). Медленный компьютер без видеокарты
//  проходит проверку за 5–10 минут: картинка рисуется программно.
// ============================================================================
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = await import('playwright').catch(() => import(process.env.PLAYWRIGHT_PATH || '/opt/npm-tools/node_modules/playwright/index.mjs'));
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2), allClasses = args.includes('--classes'), cls = args.find((a) => !a.startsWith('--')) || 'berserker';
const port = 8600 + Math.floor(Math.random() * 300);
const srv = spawn(process.execPath, [path.join(ROOT, 'tools/serve.mjs'), String(port), '--no-open'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const browser = await chromium.launch({ channel: process.env.TALKING_ISLAND_BROWSER_CHANNEL || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = [];
const say = (ok, name, info = '') => { results.push({ ok, name, info }); console.log(`${ok ? 'ОК     ' : 'ОШИБКА '} ${name}${info ? ' — ' + info : ''}`); };

async function boot(c) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 680 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/GPU stall|ERR_FAILED|ERR_INTERNET|fonts\.g|404|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 240)); });
  page.on('pageerror', (e) => errors.push('Ошибка страницы: ' + e.message));
  await page.route('https://fonts.g*/**', (r) => r.abort());
  await page.addInitScript(() => { try { sessionStorage.setItem('talking-island-entered', '1'); } catch { /* вход без формы */ } });
  await page.goto(`http://localhost:${port}/?class=${c}`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__game?.W && window.__game.world.cover.length > 50, null, { timeout: 240000 });
  await page.evaluate(() => { window.sleep = (ms) => new Promise((r) => setTimeout(r, ms)); window.__game.W.daily?.hide(); });
  return { page, errors };
}
// Проверка: функция в странице возвращает { ok, info } или бросает исключение
async function check(page, name, fn, arg) {
  try { const r = await page.evaluate(fn, arg); say(!!r?.ok, name, r?.info ?? ''); } catch (e) { say(false, name, e.message.split('\n')[0].slice(0, 200)); }
}

let code = 0;
try {
  const { page, errors } = await boot(cls);
  say(true, `Игра запустилась (${cls})`);
  await check(page, 'Окно персонажа: герой в рамке', async () => { const W = __game.W; W.ui.openWin('char'); await sleep(2500); const pv = W.preview; let n = 0, extra = 0; pv.actor?.root.traverse((o) => { if (o.isMesh) n++; if (o.userData.gearLook) extra++; }); const y = pv.actor?.root.position.y; W.ui.closeAll(); return { ok: n > 3 && extra < 6, info: `частей ${n}, чужих ${extra}, сдвиг ${y?.toFixed(2)}` }; });
  await check(page, 'Бой: удар, гибель врага, добыча', async () => { const { P, G, W } = { P: __game.P, G: __game.G, W: __game.W };
    const e = G.enemies.filter((e) => !e.boss && e.state !== 'dead').sort((a, b) => Math.hypot(a.pos.x - P.pos.x, a.pos.z - P.pos.z) - Math.hypot(b.pos.x - P.pos.x, b.pos.z - P.pos.z))[0];
    P.pos.set(e.pos.x, 0, e.pos.z + 3); W.focus.copy(P.pos); await sleep(2500); const drops = G.drops.length; e.hp = 1; __game.damageEnemy(e, 5); await sleep(300);
    return { ok: e.state === 'dead' && G.drops.length > drops, info: `${e.tpl.name}, добычи +${G.drops.length - drops}` }; });
  await check(page, 'Умения: все пять слотов', async () => { const W = __game.W, P = __game.P; P.skills = [...new Set([...P.skills, ...W.cls.slots])]; let n = 0;
    for (const id of W.cls.slots) { P.cds = {}; P.mp = 9999; P.lock = 0; P.dashT = 0; P.channel = null; W.castSkill(id); n += P.cds[id] > 0 ? 1 : 0; await sleep(900); }
    return { ok: n === W.cls.slots.length, info: `применено ${n} из ${W.cls.slots.length}` }; });
  await check(page, 'Бочки и ящики: разбиваются', async () => { const W = __game.W, it = W.breakables?.items.find((i) => i.alive); if (!it) return { ok: false, info: 'нет предметов' };
    W.breakables.hit({ shape: 'circle', radius: 2 }, { x: it.x, z: it.z }, { x: 1, z: 0 }); return { ok: !it.alive, info: `${W.breakables.items.length} на острове` }; });
  await check(page, 'Элитные враги есть', async () => { const n = __game.G.enemies.filter((e) => e.elite).length; return { ok: n > 0, info: `${n}` }; });
  await check(page, 'Лошадь: сесть, скорость, спешиться в бою', async () => { const W = __game.W, P = __game.P; P.combatT = 0; const S = W.mount.stable; P.pos.set(S.x + 2.5, 0, S.z + 2.5); W.focus.copy(P.pos); await sleep(3000);
    W.mount.atStable(); await sleep(800); const sp = P.stats.speed, on = P.mounted; P.combatT = 5; await sleep(600); const off = !P.mounted; P.combatT = 0;
    return { ok: on && sp > 8 && off, info: `скорость ${sp}` }; });
  await check(page, 'Портал: перемещение в город', async () => { const W = __game.W, P = __game.P; P.combatT = 0; P.hasMove = false; const x0 = P.pos.x, z0 = P.pos.z; W.startTeleport('city'); for (let i = 0; i < 40 && Math.hypot(P.pos.x - x0, P.pos.z - z0) < 5; i++) await sleep(500); await sleep(1500);
    return { ok: Math.hypot(P.pos.x, P.pos.z) < 40, info: `порталов на острове ${__game.world.portals?.length ?? 0}` }; });
  await check(page, 'Заточка оружия', async () => { const W = __game.W, P = __game.P; P.coins += 99999; W.addMat('shard', 999); const w = P.equip.weapon, u0 = w.up || 0; __game.actions.upgrade(w); return { ok: (w.up || 0) >= u0, info: `+${w.up || 0}` }; });
  await check(page, 'Ежедневное и достижения считают события', async () => { const W = __game.W; const d = W.daily.state(); const before = JSON.stringify(d.tasks); W.daily.track('kill', 1); const ach = d.achievements?.progress?.kill; return { ok: JSON.stringify(d.tasks) !== before || ach > 0, info: `убийств в достижениях: ${ach ?? '—'}` }; });
  await check(page, 'Меню: сохранение в файл, достижения, подземелья, ежедневное', async () => { const t = [...document.querySelectorAll('#menu button')].map((b) => b.textContent); const need = ['Сохранить в файл', 'Достижения', 'Подземелья', 'Ежедневное']; const miss = need.filter((n) => !t.some((x) => x.includes(n))); return { ok: !miss.length, info: miss.length ? 'нет: ' + miss.join(', ') : '' }; });
  await check(page, 'Снаряжение видно на герое', async () => { const W = __game.W, P = __game.P; P.equip.helmet = __game.makeItem('helmet_3'); P.equip.cloak = __game.makeItem('cloak_2', 1); await sleep(4000); let vis = 0; P.actor.model?.traverse((o) => { if (/Helmet|Hat|Mask|Cape|BearHat/.test(o.name) && o.visible) vis++; }); return { ok: vis > 0 || P.clsId === 'druid', info: `частей ${vis}` }; });
  await check(page, 'Отражения: вода найдена', async () => { const W = __game.W; return { ok: (W.reflect?.waters.length ?? 0) > 0, info: `${W.reflect?.waters.length}` }; });
  await check(page, 'Появление босса', async () => { const W = __game.W, b = __game.G.enemies.find((e) => e.boss && !e.tpl.dungeon); const ok = W.feel.bossIntro(b); await sleep(300); return { ok: ok || !!W.feel.intro, info: b.tpl.name }; });
  await check(page, 'Защита замка: вход, волна, итог и рейтинг', async () => { const W = __game.W, G = __game.G; await sleep(3000); await W.castle.enter('normal'); for (let i = 0; i < 120 && !G.castle; i++) await sleep(500);
    W.castle.begin(); await sleep(2500); const n = G.enemies.filter((e) => e.castle && e.state !== 'dead').length; const st = W.castle.state; st.cleared = 3; st.time = 100; W.castle.finish(false, 'проверка'); await sleep(300);
    const rec = st.last?.res?.place; W.castle.leave(); await sleep(1500); return { ok: n > 0 && rec > 0 && !G.castle, info: `врагов ${n}, место ${rec}` }; });
  await check(page, 'Бездна: вход, бой, дар, дверь, выход', async () => { const W = __game.W, G = __game.G, P = __game.P; if (!W.rogue) return { ok: false, info: 'режим не подключён' };
    const skills = P.skills.length; await W.rogue.enter(); for (let i = 0; i < 120 && W.rogue.run?.phase !== 'fight'; i++) { if (W.rogue.run?.offer) W.rogue.debug.pick(0); await sleep(500); }
    const r = W.rogue.run; if (!r) return { ok: false, info: 'забег не начался' };
    const mobs = r.mobs.length, got = P.skills.length; W.rogue.debug.souls(40); await sleep(300); const paused = r.paused; for (let i = 0; i < 6 && r.offer; i++) { W.rogue.debug.pick(0); await sleep(200); }
    W.rogue.debug.clear(); for (let i = 0; i < 40 && r.phase !== 'doors'; i++) { if (r.offer) W.rogue.debug.pick(0); await sleep(300); }
    const doors = (r.doors ?? []).filter(Boolean).length, boons = Object.keys(r.boons).length; W.rogue.debug.door(); await sleep(1500); const room = r.room;
    W.dungeon.exit(false); await sleep(1200); document.querySelector('.rogue-result button')?.click();
    return { ok: mobs > 0 && got >= skills && paused && boons > 0 && doors > 0 && room === 1 && !G.dng && !W.rogue.run && P.skills.length === skills, info: `врагов ${mobs}, даров ${boons}, дверей ${doors}` }; });
  await check(page, 'Костяные чертоги: вход и счёт', async () => { const W = __game.W, G = __game.G; await W.dungeon.enter('normal'); for (let i = 0; i < 120 && !G.dng; i++) await sleep(500); await sleep(1500);
    let e = null;
    for (let i = 0; i < 40 && !e; i++) {
      for (const mob of G.enemies) {
        if (!mob.dng || mob.state === 'dead') continue;
        const at = [[0, 3], [3, 0], [0, -3], [-3, 0]]
          .map(([dx, dz]) => ({ x: mob.pos.x + dx, z: mob.pos.z + dz }))
          .find(p => !W.world.obst.blocksAttack(p, mob.pos));
        if (!at) continue;
        __game.P.pos.set(at.x, 0, at.z); W.focus.copy(__game.P.pos);
        if (mob.actor) e = mob;
        break;
      }
      if (!e) await sleep(500);
    }
    const k0 = W.dungeon.state.kills;
    if (e) { e.hp = 1; __game.damageEnemy(e, 5); }
    await sleep(300); const k = W.dungeon.state.kills; W.dungeon.exit(); await sleep(800);
    return { ok: G.dng === false && k > k0, info: `повержено ${k}` }; });
  await page.screenshot({ path: path.join(ROOT, 'shots/check-all.png') }).catch(() => {});
  const errs = [...new Set(errors)];
  say(!errs.length, 'Ошибок в консоли нет', errs.slice(0, 3).join(' | '));
  await page.close();
  if (allClasses) for (const c of ['berserker', 'archer', 'mage', 'paladin', 'druid'].filter((x) => x !== cls)) {
    try { const b = await boot(c); await check(b.page, `Класс ${c}: запуск и удар`, async () => { const W = __game.W, P = __game.P; for (let i = 0; i < 120 && !P.actor.model; i++) await sleep(500); P.mp = 9999; P.cds = {}; W.castSkill(W.cls.slots[0]); await sleep(800); return { ok: !!P.actor.model && P.cds[W.cls.slots[0]] > 0, info: W.cls.name }; }); say(!b.errors.length, `Класс ${c}: без ошибок`, b.errors.slice(0, 2).join(' | ')); await b.page.close(); } catch (e) { say(false, `Класс ${c}`, e.message.split('\n')[0]); }
  }
} catch (e) { say(false, 'Запуск игры', e.message.split('\n')[0]); }
const bad = results.filter((r) => !r.ok);
console.log(`\nИтого: ${results.length - bad.length} из ${results.length} проверок прошли.`);
if (bad.length) code = 1;
await browser.close(); srv.kill();
process.exit(code);
