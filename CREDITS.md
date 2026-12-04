# Авторы и лицензии

## Модели
KayKit, автор Kay Lousberg (https://www.kaylousberg.com), лицензия Creative Commons Zero (CC0 1.0).
Источник: https://github.com/KayKit-Game-Assets

- KayKit Adventurers Character Pack 1.0: Barbarian (герой, кузнец, наставник), Knight (дозорный, бронник), Mage (алхимик).
- KayKit Medieval Hexagon Pack 1.0: здания города (таверна, кузница, рынок, церковь, дома, колодец, казарма),
  мельница, шахта, реквизит (бочка, ящик, мешок, тачка, мишень, ведро, стойка с оружием, флаг, брёвна, камень).

Файлы .gltf из наборов упакованы в .glb без изменения содержимого.

## Сделано в проекте
Монстры и боссы (волки, вепри, гремлины, пауки, гномы, великан, огоньки), палатки, прилавки, стены и ворота,
костры, повозки, деревья и камни собраны кодом. Текстуры земли, дорог, соломы, ткани, камня и паутины
нарисованы кодом. Звуки синтезируются в браузере. Сторонних текстур и звуков нет.

## Библиотеки
three.js 0.160.0, лицензия MIT (https://threejs.org).

## Название
«Говорящий Остров» — название локации из Lineage II. Карта, жители, тексты и поручения здесь свои,
но перед публичным выпуском название стоит заменить.

## Модели и сцена автора игры

- Монстры (волк, разбойник, лучник), герой-берсерк, жители (Мирра, Гордей, Бьорн), ворота, стена, прилавки, кузница, костёр: модели автора игры.
- Деревья, камни, трава, мост, вешки, руины и текстура ручья: из сцены автора «Willow Crossing».
- Лучник, маг, паладин, дозорный, наставник, прохожие и часть домов: набор KayKit (Kay Lousberg), лицензия CC0.

## Наборы KayKit (Kay Lousberg, www.kaylousberg.com), лицензия CC0

- Adventurers, Skeletons, Dungeon Remastered, Medieval Hexagon: герои, жители, противники-люди, постройки.
- Forest Nature Pack: деревья, камни, кусты, трава.
- Resource Bits: брёвна и руда на местах сбора.
- Fantasy Weapons Bits и Character Animations: получены, пока не подключены.

## The Complete KayKit Collection v8 (Kay Lousberg), куплен автором игры

- Mystery Monthly Series 4–6, Skeletons 1.1, Adventurers 2.0: персонажи.
- Character Animations 1.1: общие анимации.
- Fantasy Weapons Bits: оружие в руках противников. Ранговые варианты лука и булавы также используют Medieval Hexagon, Adventurers 2.0 и Paladin из Mystery Monthly 4.
- Dungeon Pack 1.1: зал героев (окна выбора и создания персонажа) — стены, пол, колонны, знамёна, факелы, сундуки, бочки, мебель; собраны в `models/d_hall.glb`.

## Каталог KayKit

- Модели и анимации для локального каталога `/kaykit.html` загружаются из The Complete KayKit Collection v8 (Kay Lousberg, CC0).

## Оригинальные звери Стартовых полей

- `beast_pup` — волчонок.
- `beast_boarlet` — кабанчик.
- `beast_forest_wolf` — лесной волк.
- `beast_circus_wolf` — дрессированный волк.
- `beast_fox` — лисица.
- `beast_badger` — барсук.
- Модели, атлас и анимации созданы для «Говорящего Острова» в Blender.

## Городской картограф

- `npc_savva`: персонаж на основе Lorekeeper из KayKit Mystery Monthly 6, карты из RPG Tools Bits (Kay Lousberg, CC0). Расцветка костюма, шляпа и значок созданы для «Говорящего Острова».

## Крылатые герои

- `models/catalog/winged_guard.glb` и `models/catalog/winged_archer.glb` собраны на основе Knight, Ranger и Rogue, щита и лука из Adventurers 2.0 и клипов Character Animations 1.1 (Kay Lousberg, CC0). Расцветки, крылья и анимация взмаха созданы для «Говорящего Острова» в Blender.

## Противники Старых выработок

- `models/catalog/mine_warden.glb`, `ore_crawler.glb` и `corrupted_miner.glb` используют исходные FrostGolem из Mystery Monthly 5, PlantWarrior из Mystery Monthly 6 и Engineer из Adventurers 2.0. Кирка и фонарь из RPG Tools Bits 1.0, движения из Character Animations 1.1. Автор оригиналов — Kay Lousberg, CC0. Для «Говорящего Острова» подготовлены оттенки материалов и крепления инструментов.

## Король шахмат

- `models/b_chess.glb`: шахматные фигуры, доска, флаги, песочные часы и монета из набора KayKit Board Game Bits 1.0. Автор — Kay Lousberg, CC0. Сборка в один файл: `tools/pack-chess.mjs`. Тёмный король — Skeleton Warrior из KayKit Skeletons в тёмном оттенке.

## Пробные агатионы

- `models/catalog/agathion_*.glb`: Искра, Камень и Роса. Геометрия, материалы и полёт созданы для «Говорящего Острова» в Blender.

## Музыка и звуки сайта

- `audio/music/*.ogg`: музыка игры Flare — Brandon Morris, remaxim. Creative Commons Attribution-ShareAlike 3.0. Перекодирована для сайта, сама музыка не менялась.
- `audio/sfx/*.ogg`: звуки игры Flare — Brandon Morris, Justin Jacobs, rubberduck и другие авторы Flare (https://github.com/flareteam/flare-game). CC-BY-SA 3.0. `audio/sfx/wind_ambient.ogg` — Luke.RUSTLTD, CC0.
- Подробно: `audio/LICENSE.md`. Дома игра по-прежнему берёт свою музыку и звуки из `SoundPack`, они на сайт не попадают.

## Новые модели зверей, пауков и огоньков

- `models/catalog/monster_*.glb`: оригинальные геометрия, атласы и клипы «Говорящего Острова», собранные в Blender. Баран, секачи, пауки и огоньки используют округлые формы и палитры проекта.

## Вождь Гхарр

- `models/m_orc_warlord.glb`: тело и скелет из KayKit Orc Brute, основные движения из KayKit Character Animations (Kay Lousberg, CC0). Расцветка, рогатый шлем, наплечник, плащ, топор, рёв и эффекты удара собраны для «Говорящего Острова» в Blender.

## Ледяной колосс и Морвен

- `models/m_frost_colossus.glb`: основа FrostGolem и большой скелет KayKit. Расцветка, корона, ледяные гребни, светящееся ядро и эффекты созданы для проекта в Blender.
- `models/m_lich_king.glb`: череп и скелет Skeleton Golem из KayKit. Мантия, костяные кисти, корона, посох и руны собраны для проекта в Blender. Базовые движения обоих боссов взяты из KayKit Character Animations (Kay Lousberg, CC0).

## Песчаные големы

- `models/catalog/golem_*.glb`: Страж дюн, Песчаный вихрь и Соляной колосс. Модели, материалы, движения и анимированные частицы песка созданы для «Говорящего Острова» в Blender.

## Песчаные люди

- `models/catalog/monster_dune_blade.glb`, `monster_dune_sentinel.glb` и `monster_dune_caster.glb`: оригинальные фигуры, вооружение, материалы, анимации и эффекты «Говорящего Острова», собранные в Blender.

## Гавань Предела

- `models/m_harbor.glb`: корабль, лодки, стойка для лодок, якорь, причал, верфь, дозорная вышка, пушечная башня, угловые пролёты стены, мост, синий и красный шатры, красная вышка и башня с катапультой из KayKit Medieval Hexagon Pack 1.0.1 (Kay Lousberg, CC0). Собирает `tools/pack-harbor.mjs`.
