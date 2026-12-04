// Статическая сборка игры для подпути GitHub Pages. В сборку идут только игровые файлы.
import { cp, lstat, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Сначала защита: конфликтные метки или синтаксическая ошибка не должны попасть на сайт (tools/guard.mjs)
const { runGuard } = await import('./guard.mjs');
const problems = await runGuard();
if (problems.length) { console.error('Сборка остановлена: исправьте ошибки выше.'); process.exit(1); }
const root = await realpath(fileURLToPath(new URL('../', import.meta.url)));
const out = path.join(root, 'dist');
const modules = new Set();
async function collect(relative) {
  if (modules.has(relative)) return;
  modules.add(relative);
  const content = await readFile(path.join(root, relative), 'utf8');
  for (const [, ref] of content.matchAll(/(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)[\"'](\.[^'\"\n]+\.js)[\"']/g)) {
    const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(relative), ref));
    if (!resolved.startsWith('js/')) throw Error(`Модуль вне js/: ${resolved}`);
    await collect(resolved);
  }
}
await collect('js/login.js');
await collect('js/gharr-preview.js');

const registry = await readFile(path.join(root, 'js/assets.js'), 'utf8');
const blobs = registry.match(/const BLOBS = \{([\s\S]*?)\n\};/)?.[1];
const local = registry.match(/const LOCAL_ONLY = \[([\s\S]*?)\n\];/)?.[1];
if (!blobs || !local) throw Error('Не найдены списки игровых моделей в js/assets.js.');
const keys = new Set([
  ...Array.from(blobs.matchAll(/^\s*(\w+):/gm), m => m[1]),
  ...Array.from(local.matchAll(/'((?:catalog\/)?[\w-]+)'/g), m => m[1]),
]);
const html = await readFile(path.join(root, 'index.html'), 'utf8');
const styles = Array.from(html.matchAll(/\bhref="(css\/[\w-]+\.css)"/g), m => m[1]);
const files = [
  ...modules, ...Array.from(keys, key => `models/${key}.glb`),
  ...styles, 'css/lobby.css', 'css/look.css', 'css/audio-settings.css', 'stream.png', 'CREDITS.md',
  'gharr.html', 'css/gharr.css',
];
for (const file of files) {
  const type = await lstat(path.join(root, file));
  if (!type.isFile()) throw Error(`Не найден игровой файл: ${file}`);
}
const old = await lstat(out).catch(err => { if (err.code !== 'ENOENT') throw err; });
if (old) {
  if (!old.isDirectory() || old.isSymbolicLink() || await realpath(out) !== out) throw Error('Путь dist/ должен быть обычной папкой в проекте.');
  await rm(out, { recursive: true });
}
await mkdir(out);
for (const file of files) {
  const destination = path.join(out, file);
  await mkdir(path.dirname(destination), { recursive: true });
  await cp(path.join(root, file), destination);
}
for (const dir of ['vendor/three', 'art/icons', 'art/mount-demo', 'audio']) await cp(path.join(root, dir), path.join(out, dir), { recursive: true });
// карта высот Большой земли (tools/bake-mainland-height.mjs): без неё игра считает высоты сама, около секунды при запуске
await cp(path.join(root, 'art/mainland-height.bin'), path.join(out, 'art/mainland-height.bin')).catch(() => console.warn('Нет art/mainland-height.bin: запустите node tools/bake-mainland-height.mjs'));
await writeFile(path.join(out, 'index.html'), html.replace('<head>', '<head>\n<meta name="talking-island-static-build" content="pages">'));
await writeFile(path.join(out, '.nojekyll'), '');
console.log(`dist/: ${modules.size} игровых модулей, ${keys.size} моделей. SoundPack и локальная коллекция исключены.`);
