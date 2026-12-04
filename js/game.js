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
import { initChess } from './chess.js';                   // подземелье «Король шахмат»
import { initDaily } from './daily.js';                   // награды за вход и задания дня
import { initLook } from './look.js';
import { initJuice } from './juice.js';
import { initMount } from './mount.js';                   // лошадь: конюшня в городе, клавиша H
import { initFeel } from './feel.js';                     // трава под ногами, следы, след оружия, элита, появление босса
import { initBreakables } from './breakables.js';         // бочки и ящики, которые можно разбить
import { initGearLook } from './gearlook.js';             // надетые шлем и плащ видны на герое
import { initReflect } from './reflect.js';               // отражения в воде
import { initPerf } from './perf.js';                     // панель производительности (F3) и самоподстройка графики                   // отклик ударов, гибель врагов, обводка, силуэт героя, тени облаков                     // внешний вид: оттенок кадра, дождь, подсветка, экран загрузки
import { initWorldNet } from './net-world.js';            // общий мир: чужие герои и чат (только через игровой сервер)
import { initSaveFile } from './savefile.js';
import { initAchievements } from './achievements.js';
import { initTalents } from './talents.js';                 // древо талантов (T)
import { initEvents } from './events.js';                   // мировые события: набег, вожак, упавшая звезда
import { initCoop } from './coop.js';                       // совместная осада вдвоём через игровой сервер
import { initStash } from './stash.js';                     // общий сундук в городе
import { initLootLabels } from './lootlabels.js';           // подписи добычи (Alt) и фильтр добычи (G)
import { initPet } from './pet.js';                         // питомец подбирает монеты и материалы
import { initRogue } from './rogue.js';                     // Бездна: рогалик из комнат с дарами
import { initRifts } from './rifts.js';                     // разломы: бесконечный спуск с рейтингом
import { initProfessions } from './professions.js';         // профессии на 10, 20 и 40 уровнях
import { initMainland } from './mainland.js';               // Большая земля: корабль, доска гавани, карты
import { initChapter } from './chapter.js';                 // глава «Пограничье»: цепочка коменданта гавани
import { initChapter2 } from './chapter2.js';               // главы «Ледяные кряжи» и «Мёртвые земли»: командиры застав
import { initCull } from './cull.js';                       // дальние неподвижные предметы и другой континент выключаются
import { initAgathions } from './agathions.js';
import { initPreload } from './preload.js';                 // прогрев перед игрой: экран загрузки ждёт модели, шейдеры, текстуры

// Движок разрезан на части в js/game/. Каждая получает общий объект W и запускается по порядку:
// то, что создано раньше, следующая часть берёт из W; то, что появляется позже или меняется на ходу, читается как W.имя.
// Порядок вызовов менять нельзя.
const W = { impl: {}, holdLoading: true };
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
initPerf(W);
await initLoop(W);
try { initCastle(W); } catch (err) { console.warn('Испытание «Защита замка» не запустилось:', err); }
try { initChess(W); } catch (err) { console.warn('Подземелье «Король шахмат» не запустилось:', err); }
try { initDaily(W); } catch (err) { console.warn('Ежедневные задания не запустились:', err); }
if (W.daily) initAchievements(W);
initLook(W);
initJuice(W);
initMount(W);
initFeel(W);
try { initBreakables(W); } catch (err) { console.warn('Ломающиеся предметы не подключились:', err); }
try { initGearLook(W); } catch (err) { console.warn('Вид снаряжения не подключился:', err); }
try { initReflect(W); } catch (err) { console.warn('Отражения в воде не подключились:', err); }
try { initTalents(W); } catch (err) { console.warn('Древо талантов не подключилось:', err); }
try { initEvents(W); } catch (err) { console.warn('Мировые события не подключились:', err); }
try { initCoop(W); } catch (err) { console.warn('Совместная осада не подключилась:', err); }
try { initStash(W); } catch (err) { console.warn('Общий сундук не подключился:', err); }
try { initLootLabels(W); } catch (err) { console.warn('Подписи добычи не подключились:', err); }
try { initPet(W); } catch (err) { console.warn('Питомец не подключился:', err); }
try { initRifts(W); } catch (err) { console.warn('Разломы не подключились:', err); }
try { initRogue(W); } catch (err) { console.warn('Бездна не подключилась:', err); }
try { initProfessions(W); } catch (err) { console.warn('Профессии не подключились:', err); }
try { initMainland(W); } catch (err) { console.warn('Большая земля не подключилась:', err); }
try { initChapter(W); } catch (err) { console.warn('Глава «Пограничье» не подключилась:', err); }
try { initChapter2(W); } catch (err) { console.warn('Главы кряжей и Мёртвых земель не подключились:', err); }
try { initCull(W); } catch (err) { console.warn('Выключение дальних предметов не подключилось:', err); }
initWorldNet(W);
try { initPreload(W); } catch (err) { console.warn('Прогрев перед игрой не запустился:', err); W.holdLoading = false; W.finishLoading?.(); }
initAgathions(W);
initSaveFile(W);
if (window.__game) window.__game.W = W;                   // общий объект движка для проверок (tools/check-all.mjs) и консоли
