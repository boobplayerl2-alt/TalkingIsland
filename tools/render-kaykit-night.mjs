// Рендерит моделей, выборку каждого клипа и 25 игровых комплектов в локальную папку shots/kaykit-night/.
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { CLASSES, ITEMS, EQUIP_SLOTS } from '../js/data.js';
import { ladderOf } from '../js/forge.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const release = 'shots/kaykit-night';
const out = path.join(root, release);
const monsters = [
  { id: 'mine_warden', name: 'Шахтный страж', size: 'Large', count: 29, reel: ['Idle_A', 'Running_A', 'Melee_Unarmed_Smash', 'Death_A'] },
  { id: 'ore_crawler', name: 'Рудный ползун', size: 'Medium', count: 132, pose: 'Crawling', reel: ['Idle_A', 'Crawling', 'Melee_Unarmed_Attack_Punch_A', 'Death_B'] },
  { id: 'corrupted_miner', name: 'Порченый рудокоп', size: 'Medium', count: 132, reel: ['Idle_A', 'Running_A', 'Pickaxe', 'Death_A'] },
];

function prepareGear() {
  return Object.values(CLASSES).map(c => {
    const weapons = ladderOf(c.id).filter(id => id === c.startWeapon || ITEMS[id].price > 0);
    if (weapons.length !== 5) throw Error(`У класса ${c.name} ожидается пять обычных рангов.`);
    return { cls: c.id, name: c.name, tiers: weapons.map((weapon,i) => {
      const rank = i + 1;
      const slots = EQUIP_SLOTS.filter(s => !['weapon', 'offhand', 'ring2'].includes(s));
      const items = Object.fromEntries(slots.map(s => [s, `${s === 'ring1' ? 'ring' : s}_${rank}`]));
      const gear = { weapon, offhand: `off_${c.id}_${rank}`, ...items };
      for (const id of Object.values(gear)) if (!ITEMS[id]) throw Error(`Не найдена экипировка ${id}.`);
      return { rank, weapon, gear, name: ITEMS[weapon].name, level: ITEMS[weapon].level };
    }) };
  });
}

const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const shotFile = n => `${String(n + 1).padStart(3, '0')}.jpg`;
const gallery = (roster) => `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Говорящий Остров — противники и экипировка KayKit</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#111720;color:#eee9df;font:16px/1.45 system-ui,sans-serif}main{max-width:1450px;margin:auto;padding:30px clamp(14px,3vw,46px) 48px}
a{color:#efcc8d}h1,h2,h3{font-family:Georgia,serif;color:#f3d9a8;margin:0}h1{font-size:clamp(28px,4vw,48px)}h2{font-size:30px;margin:28px 0 12px}h3{font-size:23px;margin:0 0 7px}
nav{display:flex;gap:18px;margin:10px 0 22px}.monsters,.rank-row,.frames{display:grid;gap:12px}.monsters{grid-template-columns:repeat(3,minmax(0,1fr))}.rank-row{grid-template-columns:repeat(5,minmax(0,1fr));margin-bottom:20px}
article,figure{margin:0;border:1px solid #49505d;border-radius:8px;overflow:hidden;background:#202635}figure>img,video{width:100%;display:block;aspect-ratio:4/3;object-fit:cover}article figure{border:0}.monster-info,figcaption{padding:10px 12px}.monster-info{min-height:180px}
.monster-info>img{width:50px;height:50px;float:right;background:#141a24;border:1px solid #626d80;border-radius:6px}.frames{grid-template-columns:repeat(auto-fill,minmax(165px,1fr));padding-top:12px}.frames img{aspect-ratio:21/16}.frames figcaption{font-size:12px;overflow-wrap:anywhere}
details{padding:13px 15px;margin-top:10px;border:1px solid #49505d;border-radius:8px}summary{cursor:pointer}.rank-row>figure>img{aspect-ratio:1}.icons{display:flex;flex-wrap:wrap;gap:3px;margin-top:8px}.icons img{width:26px;height:26px;background:#151c27;border-radius:4px}.muted{color:#bbc6d4}
@media(max-width:720px){.monsters,.rank-row{grid-template-columns:repeat(2,minmax(0,1fr))}}
</style></head><body><main>
<h1>Говорящий Остров</h1><nav><a href="#mine">Старые выработки</a><a href="#gear">Экипировка по рангам</a></nav>
<section id="mine"><h2>Противники Старых выработок</h2><div class="monsters">${monsters.map(m => `<article>
<figure><video controls preload="none" poster="${m.id}/portrait.png" src="${m.id}/reel.webm" aria-label="${esc(m.name)} в движении"></video></figure>
<div class="monster-info"><img src="${m.id}/icon.png" alt=""><h3>${esc(m.name)}</h3><div class="muted">Rig_${m.size} · ${m.count} клипов KayKit</div><p><a href="../../models/catalog/${m.id}.glb">Скачать GLB</a> · <a href="${m.id}/icon.png">Иконка</a></p><small>${m.reel.join(' / ')}</small></div></article>`).join('')}</div>
${monsters.map(m => `<details><summary>${esc(m.name)} · все ${m.count} клипов</summary><div class="frames">${m.clips.map((clip,i) => `<figure><img loading="lazy" src="${m.id}/clips/${shotFile(i)}" alt=""><figcaption>${esc(clip.name)} · ${clip.duration.toFixed(2)} с</figcaption></figure>`).join('')}</div></details>`).join('')}</section>
<section id="gear"><h2>Экипировка по рангам</h2><p class="muted">В кадре используются игровые модели, точки крепления оружия и видимые детали экипировки. Иконки показывают полный комплект каждого ранга.</p>
${roster.map(g => `<h3>${esc(g.name)}</h3><div class="rank-row">${g.tiers.map(t => `<figure><img src="gear/${g.cls}-${t.rank}.png" alt="${esc(g.name)} в экипировке ранга ${t.rank}"><figcaption><b>Ранг ${t.rank} · ур. ${t.level}</b><br>${esc(t.name)}<div class="icons">${Object.values(t.gear).map(id => `<a href="gear-icons/${id}.png" title="${esc(ITEMS[id].name)}"><img src="gear-icons/${id}.png" alt="${esc(ITEMS[id].name)}"></a>`).join('')}</div></figcaption></figure>`).join('')}</div>`).join('')}</section>
</main></body></html>`;

const put = (file, url) => writeFile(file, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
const roster = prepareGear();
await mkdir(path.join(out, 'gear'), { recursive: true });
await mkdir(path.join(out, 'gear-icons'), { recursive: true });
for (const m of monsters) await mkdir(path.join(out, m.id, 'clips'), { recursive: true });

const port = 8600 + Math.floor(Math.random() * 300);
const server = spawn(process.execPath, [path.join(root, 'tools', 'serve.mjs'), String(port), '--no-open'], { stdio: 'ignore' });
let browser;
try {
  browser = await chromium.launch({ channel: process.env.TALKING_ISLAND_BROWSER_CHANNEL || 'msedge', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
  page.on('console', m => { if (m.type() === 'error') { errors.push(m.text()); console.error(m.text()); } });
  const origin = `http://localhost:${port}`;
  await page.route(`${origin}/kaykit-night-preview.html`, r => r.fulfill({ contentType: 'text/html', body: `<!doctype html><meta charset="utf-8"><title>Рендер KayKit</title><link rel="icon" href="/art/icons/favicon.png">
  <script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.min.js","three/addons/":"/vendor/three/examples/jsm/"}}</script><canvas id="stage"></canvas>` }));
  await page.goto(`${origin}/kaykit-night-preview.html`);
  await page.evaluate(async () => { window.renderNight = await import('/tools/kaykit-night-renderer.js'); });

  for (const group of roster) {
    for (const card of group.tiers) {
      const picture = await page.evaluate(([cls, rank, gear]) => renderNight.gearFrame(cls, rank, gear), [group.cls, card.rank, card.gear]);
      await put(path.join(out, 'gear', `${group.cls}-${card.rank}.png`), picture);
    }
    console.log(`${group.name}: 5 комплектов.`);
  }
  const ids = [...new Set(roster.flatMap(g => g.tiers.flatMap(t => Object.values(t.gear))))];
  for (let i = 0; i < ids.length; i += 12) {
    const batch = ids.slice(i, i + 12), icons = await page.evaluate(ids => renderNight.icons(ids), batch);
    await Promise.all(batch.map((id,j) => put(path.join(out, 'gear-icons', `${id}.png`), icons[j])));
  }
  console.log(`Значков экипировки: ${ids.length}.`);

  for (const m of monsters) {
    const dir = path.join(out, m.id);
    m.clips = await page.evaluate(id => renderNight.showMonster(id), m.id);
    if (m.clips.length !== m.count) throw Error(`${m.name}: ожидалось ${m.count} клипов, получено ${m.clips.length}.`);
    const { icon, shot } = await page.evaluate(pose => renderNight.monsterIcon(pose), m.pose ?? 'Idle_A');
    await Promise.all([put(path.join(dir, 'icon.png'), icon), put(path.join(dir, 'portrait.png'), shot)]);
    for (let i = 0; i < m.clips.length; i += 8) {
      const frames = await page.evaluate(([start, count]) => Array.from({length:count}, (_,j) => renderNight.clipFrame(start + j)), [i, Math.min(8, m.clips.length - i)]);
      await Promise.all(frames.map((frame,j) => put(path.join(dir, 'clips', shotFile(i+j)), frame)));
    }
    const reel = await page.evaluate(names => renderNight.monsterReel(names), m.reel);
    await put(path.join(dir, 'reel.webm'), reel);
    const baked = await readFile(path.join(dir, 'reel.webm'));
    if (baked.length < 5000 || baked.readUInt32BE(0) !== 0x1a45dfa3) throw Error(`${m.name}: пустой ролик.`);
    console.log(`${m.name}: ${m.clips.length} кадров, иконка и ролик.`);
  }
  if (errors.length) throw Error(errors.join('\n'));
  await writeFile(path.join(out, 'index.html'), gallery(roster), 'utf8');
  await page.goto(`${origin}/${release}/index.html`);
  await page.locator('#gear').screenshot({ path: path.join(out, 'gear-sheet.png'), timeout: 60000 });
  const images = await page.locator('#gear img').evaluateAll(elements => elements.every(i => i.complete && i.naturalWidth > 0));
  if (!images) throw Error('В сравнительном листе экипировки не загрузились изображения.');
  await page.locator('#mine video').evaluateAll(async videos => {
    for (const video of videos) {
      video.muted = true;
      await video.play();
      video.pause();
      const poster = new Image();
      poster.src = video.poster;
      poster.alt = video.getAttribute('aria-label');
      await poster.decode();
      video.replaceWith(poster);
    }
  });
  await page.locator('#mine').screenshot({ path: path.join(out, 'monster-sheet.png'), timeout: 60000 });

  await page.goto(`${origin}/kaykit.html?pack=project`);
  for (const m of monsters) {
    await page.locator('#search').fill(m.name);
    await page.getByRole('button', { name: new RegExp(m.name) }).click();
    await page.waitForFunction(count => document.querySelector('#animation').options.length === count + 1, m.count);
    for (const name of m.reel) await page.locator('#animation').selectOption({ label: name.replaceAll('_', ' ') });
    console.log(`Просмотрщик: ${m.name}, ${m.count} доступных клипов.`);
  }
  console.log(`Готово: ${release}/index.html`);
} finally {
  await browser?.close();
  server.kill();
}
