import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { chromium } from 'playwright';

const port = 8600 + Math.floor(Math.random() * 300);
const server = spawn(process.execPath, ['tools/serve.mjs', String(port), '--no-open'], { stdio: 'ignore' });
const browser = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 660 } });
  const errors = [];
  page.on('pageerror', e => { errors.push(e.message); console.log(e.stack); });
  page.on('console', m => { if (m.type() === 'error') { errors.push(m.text()); console.log(m.text()); } });
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  await page.goto(`http://localhost:${port}/mount-demo.html`);
  await page.waitForFunction(() => document.querySelector('canvas[data-ready]') || document.querySelector('#status')?.textContent.includes('Не удалось'), null, { timeout: 45000 });
  if (errors.length) throw Error(errors.join('\n'));
  await page.waitForLoadState('networkidle');
  await page.locator('#replay').click();
  await page.waitForTimeout(1000);
  await page.screenshot({path:'shots/mount-demo.png'});
  if (process.argv.includes('--record')) {
    const data = await page.evaluate(async () => {
      const source = document.querySelector('canvas'), stream = source.captureStream(30);
      const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8', videoBitsPerSecond: 6300000 });
      const chunks = [];
      recorder.ondataavailable = ev => chunks.push(ev.data);
      const result = new Promise(resolve => recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' })));
      document.getElementById('replay').click();
      recorder.start();
      await new Promise(resolve => setTimeout(resolve, 5700));
      recorder.stop();
      const video = await result;
      return [...new Uint8Array(await video.arrayBuffer())];
    });
    await fs.writeFile('shots/mount-demo.webm', Buffer.from(data));
  }
  await page.locator('#pause').click();
  if (await page.locator('#pause').textContent() !== 'Продолжить') throw Error('Пауза не сработала');
  await page.locator('#angle').click();
  await page.locator('#slow').click();
  for (const id of ['angle', 'slow']) if (await page.locator('#'+id).getAttribute('aria-pressed') !== 'true') throw Error('Не работает '+id);
  await page.waitForTimeout(300);
  await page.screenshot({path:'shots/mount-demo-game.png'});
  if (errors.length) throw Error(errors.join('\n'));
} finally {
  await browser.close();
  server.kill();
}
