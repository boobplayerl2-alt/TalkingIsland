// Защита main: проверка перед слиянием и перед публикацией сайта.
//   node tools/guard.mjs           — быстро: конфликтные метки и синтаксис всех модулей (секунды)
//   node tools/guard.mjs --full    — то же и полная проверка игры в браузере (tools/check-all.mjs, все классы, минуты)
// Сборка сайта (tools/build-pages.mjs) вызывает быструю проверку сама: сломанный main не попадёт на GitHub Pages.
// Конфликтные метки — строки, которые git оставляет при неразрешённом слиянии: «<<<<<<<», «=======», «>>>>>>>».
import { readdir, readFile, stat } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKIP = new Set(['node_modules', 'dist', 'SoundPack', 'The Complete KayKit Collection v8', '.git', 'shots', 'server/data', 'models', 'art', 'vendor', 'pack', 'pack2', 'assets']);
const TEXT = /\.(m?js|css|html|md|json|yml|yaml|bat|ps1|sh|py)$/i;
const MARK = /^(<{7}|={7}|>{7})(\s|$)/m;

async function walk(dir, out = []) {
  for (const ent of await readdir(dir, { withFileTypes: true })) {
    const rel = path.relative(root, path.join(dir, ent.name)).split(path.sep).join('/');
    if (SKIP.has(rel) || SKIP.has(ent.name) || ent.name.startsWith('.') && ent.name !== '.github') continue;
    if (ent.isDirectory()) await walk(path.join(dir, ent.name), out);
    else if (TEXT.test(ent.name)) out.push(rel);
  }
  return out;
}

export async function runGuard({ quiet = false } = {}) {
  const files = await walk(root), problems = [];
  for (const rel of files) {
    const full = path.join(root, rel);
    if ((await stat(full)).size > 3_000_000) continue;
    const text = await readFile(full, 'utf8');
    const m = MARK.exec(text);
    if (m) { const line = text.slice(0, m.index).split('\n').length; problems.push(`${rel}:${line} — конфликтная метка «${m[1]}»`); }
  }
  for (const rel of files.filter((f) => /^(js|server|tools)\/.*\.m?js$/.test(f))) {
    const r = spawnSync(process.execPath, ['--check', path.join(root, rel)], { encoding: 'utf8' });
    if (r.status !== 0) problems.push(`${rel} — ошибка синтаксиса: ${(r.stderr || '').split('\n').find((l) => /Error/.test(l)) ?? 'см. node --check'}`);
  }
  if (!quiet) {
    if (problems.length) console.log(`Нельзя сливать в main: найдено ${problems.length}.\n` + problems.map((p) => `  ✗ ${p}`).join('\n'));
    else console.log(`Конфликтных меток нет, синтаксис ${files.filter((f) => f.endsWith('js')).length} модулей в порядке.`);
  }
  return problems;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const problems = await runGuard();
  if (problems.length) process.exit(1);
  if (process.argv.includes('--full')) {
    console.log('Полная проверка игры в браузере (несколько минут)…');
    const r = spawnSync(process.execPath, [path.join(root, 'tools/check-all.mjs'), '--classes'], { stdio: 'inherit' });
    process.exit(r.status ?? 1);
  }
}
