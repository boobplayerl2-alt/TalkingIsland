// Быстрая проверка после правок: игра запускается, модели загружаются, ошибок в консоли нет.
// Один раз: npm install playwright && npx playwright install chromium
// Запуск: node tools/smoke.mjs [класс: berserker | archer | mage | paladin]
// Снимок экрана кладётся в shots/smoke.png. Код выхода 0 — всё в порядке.
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = await import('playwright');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const port = 8200 + Math.floor(Math.random() * 500), cls = process.argv[2] || 'berserker';
const srv = spawn(process.execPath, [path.join(ROOT, 'tools/serve.mjs'), String(port), '--no-open'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 700));
const browser = await chromium.launch({
  channel: process.env.TALKING_ISLAND_BROWSER_CHANNEL || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
const errors = [], missing = [];
page.on('console', (m) => { if (m.type() === 'error' && !/GPU stall|ERR_FAILED|ERR_INTERNET|fonts\.g/.test(m.text())) errors.push(m.text().slice(0, 300)); });
page.on('pageerror', (e) => errors.push('Ошибка страницы: ' + e.message));
page.on('response', (r) => { if (r.status() === 404) missing.push(r.url()); });
await page.route('https://fonts.g*/**', (r) => r.abort());
let ok = true;
try {
  await page.goto(`http://localhost:${port}/?class=${cls}`, { waitUntil: 'commit' });
  await page.locator('#login-scene[data-ready]').waitFor({ timeout: 60000 });
  const login = page.getByLabel('Логин', { exact: true });
  const password = page.getByLabel('Пароль', { exact: true });
  const enter = page.getByRole('button', { name: 'Войти в игру' });
  await login.fill('admin');
  await password.fill('wrong');
  await enter.click();
  await page.getByRole('alert').filter({ hasText: 'Неверный логин или пароль' }).waitFor();
  await password.fill('admin');
  await enter.click();
  await enter.waitFor({ state: 'detached' });
  await page.waitForFunction(() => window.__game, null, { timeout: 60000 });
  await page.waitForFunction(() => window.__game.world.cover.length > 50, null, { timeout: 120000 });   // природа расставлена, значит, библиотеки моделей загрузились
  await page.locator('#objective-marker').waitFor({ timeout: 60000 });
  await page.locator('#prompt-name').filter({ hasText: /\S/ }).waitFor({ timeout: 60000 });
  const namedNpc = await page.evaluate(() => window.__game.npcs.find((npc) =>
    npc.actor.root.children.some((child) => child.isSprite))?.def.name);
  if (namedNpc) throw new Error(`У жителя осталась постоянная подпись: ${namedNpc}`);
  await page.waitForTimeout(4000);
  fs.mkdirSync(path.join(ROOT, 'shots'), { recursive: true });
  await page.screenshot({ path: path.join(ROOT, 'shots/smoke.png') });
  const info = await page.evaluate(() => ({ level: __game.P.level, cls: __game.P.clsId }));
  console.log('Игра запущена:', JSON.stringify(info));
} catch (e) { ok = false; console.log('Игра не запустилась:', e.message.split('\n')[0]); }
if (missing.length) { ok = false; console.log('Не найдены файлы:\n  ' + missing.join('\n  ')); }
if (errors.length) { ok = false; console.log('Ошибки в консоли:\n  ' + errors.slice(0, 10).join('\n  ')); }
console.log(ok ? 'ПРОВЕРКА ПРОЙДЕНА' : 'ПРОВЕРКА НЕ ПРОЙДЕНА');
await browser.close(); srv.kill(); process.exit(ok ? 0 : 1);
