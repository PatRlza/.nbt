# Made in Abyss — Structures Pack (NeoForge 1.21.1)

Контент-пак (data pack) со структурами и данжами в тематике «Созданного в бездне».
Содержит **10 детализированных структур**: 6 наземных/малых + 4 крупных подземных данжа.

> **Важно:** это заготовка контента. `mod id` — условный `madeinabyss`, package — `com.abyss.madeinabyss`.
> Перед использованием замени namespace на id своего мода (см. ниже).

## Структуры

| name | тип | размер (X×Y×Z) | блоков | описание |
|------|-----|----------------|--------|----------|
| `whistle_shrine` | surface | 15×8×15 | 494 | Святилище Свистка: алтарь с буд. аметистом, 4 колонны с морскими фонарями |
| `relic_cache` | underground | 9×6×9 | 318 | Свод-хранилище реликвий: вода, золото, цепи, аметист |
| `abandoned_camp` | surface | 17×4×17 | 437 | Заброшенный лагерь: шатры, костёр (лава), ящики, обломки |
| `bone_spire` | surface | 11×30×11 | 1101 | Высокий костяной шпиль с рёбрами-арками, окнами и аметистовой короной |
| `crystal_grotto` | underground | 21×13×21 | 3126 | Кристальный грот: жеода, кластеры аметиста, вода/лёд, светящиеся жилы |
| `watcher_outpost` | surface | 13×17×13 | 945 | Смотровая башня: 3 этажа, лестницы, бойницы, знамёна, маяк |
| `first_layer_ruins` | underground | 25×14×25 | 2638 | Руины Первого слоя: 3×3 зала, колонны, вода, спавнеры |
| `inverted_forest_shrine` | underground | 31×18×31 | 4023 | Перевёрнутый лес: висящие деревья-кости, корни, святилище, вода |
| `golden_city_gate` | surface | 27×17×20 | 1711 | Врата Золотого Города: башни из меди, арка, лестницы, золото |
| `sixth_layer_labyrinth` | underground | 35×15×35 | 18375 | Лабиринт Шестого слоя: процедурный лабиринт с центральной камерой |

## Файлы

```
pack.mcmeta
data/madeinabyss/
  structures/<name>.nbt                              # NBT-схемы (DataVersion 3955)
  worldgen/structure/<name>.json                     # jigsaw-структуры
  worldgen/structure_set/<name>.json                 # размещение (random_spread)
  worldgen/template_pool/<name>.json                 # пул из одного элемента
  tags/worldgen/biome/has_structure/<name>.json      # в каких биомах спавнится
  tags/worldgen/biome/abyss_biomes.json              # <-- ЗАПОЛНИТЬ своими биомами Бездны
tools/gen_structures.js                              # генератор .nbt + JSON
tools/validate.js                                    # валидатор JSON/NBT
manifest.json                                        # отчёт генерации
```

## Установка в свой мод

1. Скопируй папку `data/` в `src/main/resources/` своего мода (или подключи как data pack).
2. **Переименуй namespace** `madeinabyss` на свой mod id:
   - переименуй папку `data/madeinabyss` → `data/<your_modid>`;
   - во всех JSON замени `madeinabyss:` на `<your_modid>:` (в `worldgen/structure`, `structure_set`, `template_pool`).
   - В `pack.mcmeta` описание можно оставить.
3. **Включи структуры в Бездне:** открой `data/<your_modid>/tags/worldgen/biome/abyss_biomes.json`
   и добавь id своих биомов Бездны, например:
   ```json
   { "values": [ "madeinabyss:first_layer", "madeinabyss:golden_city" ] }
   ```
   Сейчас структуры заспавнятся в обычном мире (через `#minecraft:is_overworld`) — это удобно для проверки.
   Чтобы они были **только** в Бездне, замени в `has_structure/<name>.json` список на `#<your_modid>:abyss_biomes`.
4. Пересобери/перезапусти игру. Структуры появятся в чанках согласно `structure_set`.

## Технические детали

- **Версия:** Minecraft/NeoForge **1.21.1**, `pack_format = 48`, `DataVersion = 3955`.
- **Тип:** `minecraft:jigsaw` с одним `single_pool_element` (Каждая структура — цельная NBT-схема).
- **Размещение:** `minecraft:random_spread`, `spread_type = linear`, у каждого своя `salt`.
- **Высота:** наземные — `WORLD_SURFACE_WG` (±4), подземные — `OCEAN_FLOOR_WG` (−24…−8).
- **terrain_adaptation:** `beard_thin` (наземные), `beard_box` (данжи).
- Свет — `sea_lantern`/`glowstone` (без block-состояний, максимально совместимо).
- Лестницы/цепи/вода/лава используют корректные block-состояния.

## Перегенерация и проверка

Требуется только Node.js (без внешних зависимостей):

```bash
node tools/gen_structures.js   # пересобрать .nbt и JSON
node tools/validate.js         # проверить JSON + обратно прочитать .nbt
```

Валидатор проверяет: парсинг JSON, чтение каждого .nbt, `DataVersion`, диапазоны индексов палитры,
границы блоков, наличие `structure_set`/`template_pool`/биом-тега для каждой структуры.

## Что можно улучшить дальше

- Добавить `processor_list` (например, замена блоков под биом, «beard»-процессоры).
- Сделать данжи многокомнатными через jigsaw с несколькими пулами (сейчас каждый данж — одна большая схема).
- Добавить сундуки/спавнеры с заданным содержимым (нужны block entity данные в NBT).
- Локализация, `pack.png`, достижения/рецепты.