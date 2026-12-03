// ============================================================================
//  ДВИЖОК: цикл игры, управление, бой, ИИ, боссы, жители, поручения, сохранение.
//  Контент лежит в data.js, облик существ в assets.js и rig.js, мир в world.js,
//  эффекты в vfx.js, звук в sfx.js, интерфейс в ui.js.
// ============================================================================
import './terrain.js';                                      // первым: рельеф встраивается в материалы до их создания
import { initBase } from './game/base.js';
import { initPacks } from './game/packs.js';
import { initScene } from './game/scene.js';
import { initState } from './game/state.js';
import { initActions } from './game/actions.js';
import { initShapes } from './game/shapes.js';
import { initEnemies } from './game/enemies.js';
import { initLoot } from './game/loot.js';
import { initHero } from './game/hero.js';
import { initFolk } from './game/folk.js';
import { initPortals } from './game/portals.js';
import { initInput } from './game/input.js';
import { initLoop } from './game/loop.js';
import { initCastle } from './castle.js';                 // испытание «Защита замка» и окно «Подземелья»
import { initDaily } from './daily.js';                   // награды за вход и задания дня
import { initLook } from './look.js';                     // внешний вид: оттенок кадра, дождь, подсветка, экран загрузки
import { initWorldNet } from './net-world.js';            // общий мир: чужие герои и чат (только через игровой сервер)
import { initSaveFile } from './savefile.js';
import { initAchievements } from './achievements.js';

// Движок разрезан на части в js/game/. Каждая получает общий объект W и запускается по порядку:
// то, что создано раньше, следующая часть берёт из W; то, что появляется позже или меняется на ходу, читается как W.имя.
// Порядок вызовов менять нельзя.
const W = { impl: {} };
// Функции частей видны всем с самого начала (как при обычном подъёме объявлений): в W лежит переходник, сама функция появляется в W.impl, когда запускается её часть.
for (const name of ['addMat', 'questDone', 'questProgress', 'applyQuality', 'countFrame', 'mulberry32', 'makeEnemy', 'activate', 'deactivate',
  'damageEnemy', 'gainXp', 'startMove', 'updateEnemy', 'spawnProjectile', 'clickable', 'storyTalk', 'updateGuide',
  'startGather', 'updateGather', 'updateWalkers', 'damagePlayer', 'castSkill', 'dash', 'usePotion', 'updatePlayer', 'updateCursor',
  'spawnDrop', 'pickUp', 'generatePacks', 'resize', 'shapeGroup', 'placeShape', 'inShape', 'flashShape', 'telegraph', 'disposeObj',
  'floatAt', 'makeItem', 'recalc', 'syncWeapon', 'save']) W[name] = (...args) => W.impl[name](...args);
await initBase(W);
await initPacks(W);
await initScene(W);
await initState(W);
await initActions(W);
await initShapes(W);
await initEnemies(W);
await initLoot(W);
await initHero(W);
await initFolk(W);
initPortals(W);
await initInput(W);
await initLoop(W);
try { initCastle(W); } catch (err) { console.warn('Испытание «Защита замка» не запустилось:', err); }
try { initDaily(W); } catch (err) { console.warn('Ежедневные задания не запустились:', err); }
if (W.daily) initAchievements(W);
initLook(W);
initWorldNet(W);
initSaveFile(W);
