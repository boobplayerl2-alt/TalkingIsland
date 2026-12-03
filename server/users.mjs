// Логины игроков для server/server.mjs. Пароли хранятся только в виде хешей (scrypt со своей солью у каждого).
//   node server/users.mjs add имя [пароль]     создать игрока; без пароля придумает и напечатает
//   node server/users.mjs passwd имя [пароль]  сменить пароль
//   node server/users.mjs remove имя           убрать логин (сохранения в server/data/saves/ остаются)
//   node server/users.mjs list                 показать логины
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';

export const DATA = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data');
const FILE = path.join(DATA, 'users.json');
const NAME_OK = /^[a-z0-9_-]{2,20}$/;                        // логин попадает в имя файла сохранения, поэтому только простые знаки

export function loadUsers() { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return {}; } }
function saveUsers(users) { fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(FILE + '.tmp', JSON.stringify(users, null, 2)); fs.renameSync(FILE + '.tmp', FILE); }
const hashOf = (password, salt) => crypto.scryptSync(password, Buffer.from(salt, 'hex'), 32).toString('hex');
const DUMMY = { salt: '00'.repeat(16), hash: '00'.repeat(32) };

export function checkPassword(users, name, password) {
  const known = NAME_OK.test(name) && Object.hasOwn(users, name), u = known ? users[name] : DUMMY;      // для неизвестного логина считаем хеш так же долго
  const got = Buffer.from(hashOf(password, u.salt), 'hex'), want = Buffer.from(u.hash, 'hex');
  return crypto.timingSafeEqual(got, want) && known;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, rawName, rawPass] = process.argv.slice(2), users = loadUsers(), name = String(rawName || '').toLowerCase();
  const need = () => { if (!NAME_OK.test(name)) { console.log('Логин: от 2 до 20 знаков, латинские буквы, цифры, «_» и «-».'); process.exit(1); } };
  const setPass = () => {
    const password = rawPass || crypto.randomBytes(9).toString('base64url');
    if (password.length < 8) { console.log('Пароль должен быть не короче 8 знаков.'); process.exit(1); }
    const salt = crypto.randomBytes(16).toString('hex');
    users[name] = { salt, hash: hashOf(password, salt), created: users[name]?.created ?? new Date().toISOString() };
    saveUsers(users);
    console.log(`Логин: ${name}\nПароль: ${password}\nПередайте их игроку лично. Пароль нигде не сохранён, повторно его не показать.`);
  };
  if (cmd === 'add') { need(); if (users[name]) { console.log('Такой логин уже есть. Сменить пароль: passwd.'); process.exit(1); } setPass(); }
  else if (cmd === 'passwd') { need(); if (!users[name]) { console.log('Такого логина нет.'); process.exit(1); } setPass(); }
  else if (cmd === 'remove') { need(); if (!users[name]) { console.log('Такого логина нет.'); process.exit(1); } delete users[name]; saveUsers(users); console.log('Логин убран:', name); }
  else if (cmd === 'list') { const names = Object.keys(users); console.log(names.length ? names.map((n) => `${n}  (создан ${String(users[n].created).slice(0, 10)})`).join('\n') : 'Игроков пока нет.'); }
  else console.log('Команды: add имя [пароль] | passwd имя [пароль] | remove имя | list');
}
