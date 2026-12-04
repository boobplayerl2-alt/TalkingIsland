// Карта высот Большой земли: считает сушу материка по формуле (mainFormula в js/terrain-mainland.js) и пишет
// сетку в art/mainland-height.bin. Игра читает этот файл при запуске; без него или с устаревшим файлом она считает
// сетку сама, это около секунды. Запускайте после любой правки рельефа, берега, площадок, озёр или реки материка.
// Запуск: node tools/bake-mainland-height.mjs
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const { MAIN_HMAP: M } = await import('../js/terrain-mainland.js');      // вне браузера файл не читается: сетка считается по формуле
const head = Buffer.alloc(20);
head.writeUInt32LE(0x31484954, 0); head.writeUInt16LE(M.nx, 4); head.writeUInt16LE(M.nz, 6); head.writeInt32LE(M.x0, 8); head.writeInt32LE(M.z0, 12); head.writeFloatLE(M.step, 16);
const out = path.join(ROOT, 'art/mainland-height.bin');
fs.writeFileSync(out, Buffer.concat([head, Buffer.from(M.half.buffer, M.half.byteOffset, M.half.byteLength)]));
let max = -Infinity, min = Infinity; for (const v of M.h) { if (v > max) max = v; if (v < min) min = v; }
console.log(`Сетка ${M.nx} × ${M.nz}, шаг ${M.step}, высоты от ${min.toFixed(2)} до ${max.toFixed(2)}. Записано: ${path.relative(ROOT, out)} (${(fs.statSync(out).size / 1048576).toFixed(1)} МБ)`);
