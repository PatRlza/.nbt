# Made in Abyss — Structures Pack v2 (NeoForge 1.21.1)

Контент-пак (data pack) с **10 крупными детализированными структурами** в тематике «Созданного в бездне».
Вторая версия: больше масштаб, детализация и **самособирающаяся jigsaw-структура (гетто)**.

> `mod id` — `madeinabyss`, package — `com.abyss.madeinabyss`. Перед использованием замени namespace на свой (см. ниже).

## Структуры

| # | name | тип | размер (X×Y×Z) | блоков | описание |
|---|------|-----|----------------|--------|----------|
| 1 | `guild_hall` | наземная | 37×22×29 | 8047 | **Здание Гильдии**: большой зал с колоннами, длинный стол-карта, библиотека, жилые комнаты, 4 башни, купол, знамёна, люстры |
| 2 | `ghetto` | подземная | jigsaw (куски 9×6×9) | — | **Самособирающееся гетто**: jigsaw из 8 кусков (вход, прямая, поворот, T, крест, тупик, площадь, рынок) с логичными 3-широкими проходами, лачугами, дверьми/окнами/навесами, лужами и висячими лампами |
| 3 | `great_falls_shrine` | наземная | 39×34×22 | 11498 | Великий водопад: скала, грот, водяной столб, бассейн, святилище наверху и боковые часовни |
| 4 | `sunken_cathedral` | подземная | 37×26×38 | 7635 | Затопленный собор: неф с колоннами, купол, алтарь, боковые часовни, вода и лилии |
| 5 | `spiral_prison` | подземная | 25×45×25 | 19845 | Спиральная тюрьма: высокая цилиндрическая башня, спиральный пандус, камеры, центральный столб, вода на дне |
| 6 | `colossal_forest` | подземная | 41×22×41 | 9062 | Лес исполинов: 9 гигантских деревьев из кости/тёмного дуба, корни, кроны, святилище, вода |
| 7 | `golden_palace` | наземная | 41×23×33 | 7812 | Золотой дворец: колоннада, золотой купол, боковые крылья, тронный зал, фонтаны, сады |
| 8 | `relic_vault` | подземная | 33×20×33 | 4981 | Хранилище реликвий: концентрические кольца, центральный сейф, кучи сокровищ, колонны |
| 9 | `beast_hive` | подземная | 37×22×37 | 7095 | Гнездо тварей: органические наросты из с culk/кости, щупальца, центральное «сердце», кристаллы |
| 10 | `abyss_monument` | наземная | 37×28×37 | 7288 | Монумент Бездны: ступенчатая пирамида, обелиск, 4 статуи, арена-кольцо, кристаллы |

## Как работает гетто (jigsaw)

- `worldgen/template_pool/ghetto/start.json` → кусок `entrance` (старт).
- `worldgen/template_pool/ghetto/streets.json` → пул улиц: `straight`, `corner`, `tjunction`, `cross`, `deadend`, `plaza`, `market` (с весами).
- Каждый кусок 9×9×6, проход 3 блока по центру; jigsaw-блоки стоят на серединах рёбер с `name=target="street"`, `pool=madeinabyss:ghetto/streets`, `joint=rollable`.
- Игра сама соединяет куски в разветвлённую сеть с логичными проходами; `deadend` закрывает ветку.
- Структура: `worldgen/structure/ghetto.json`, `size=26`, `max_distance_from_center=64`, `terrain_adaptation=beard_box`.

## Файлы

```
pack.mcmeta
data/madeinabyss/
  structures/<name>.nbt                # 9 одиночных схем
  structures/ghetto/<piece>.nbt        # 8 кусков гетто
  worldgen/structure/<name>.json
  worldgen/structure_set/<name>.json
  worldgen/template_pool/<name>.json
  worldgen/template_pool/ghetto/{start,streets}.json
  tags/worldgen/biome/has_structure/<name>.json
  tags/worldgen/biome/abyss_biomes.json   # <-- ЗАПОЛНИТЬ своими биомами Бездны
tools/gen_structures.js   # генератор (Node.js, без зависимостей)
tools/validate.js         # валидатор JSON/NBT + граф jigsaw
manifest.json
```

## Установка в свой мод

1. Скопируй `data/` в `src/main/resources/` мода (или подключи как data pack).
2. Переименуй namespace `madeinabyss` → id своего мода: переименуй папку `data/madeinabyss` и замени `madeinabyss:` во всех JSON.
3. Включи структуры в Бездне: добавь id биомов в `data/<modid>/tags/worldgen/biome/abyss_biomes.json`.
   Сейчас структуры спавнятся и в обычном мире (`#minecraft:is_overworld`) — для проверки.
4. Перезапусти игру.

## Технические детали

- Minecraft/NeoForge **1.21.1**, `pack_format = 48`, `DataVersion = 3955`.
- Тип: `minecraft:jigsaw`; одиночные — один `single_pool_element`, гетто — пулы `start`/`streets`.
- Размещение: `minecraft:random_spread`, `spread_type = linear`, своя `salt`.
- Высота: наземные — `WORLD_SURFACE_WG` (±4), подземные — `OCEAN_FLOOR_WG` (−24…−8).
- jigsaw-блок: `minecraft:jigsaw[orientation=...]`, block entity с `pool/name/target/final_state/joint/selection_priority/placement_priority`.

## Перегенерация и проверка

```bash
node tools/gen_structures.js   # пересобрать .nbt и JSON
node tools/validate.js         # JSON + чтение .nbt + проверка jigsaw-графа
```

Валидатор проверяет: парсинг JSON, чтение каждого .nbt, `DataVersion`, индексы палитры, границы блоков,
jigsaw-блоки (поля + ориентация на ребре), существование пулов и совместимость соединителей.

## Что можно улучшить дальше

- Добавить `processor_list` (замена блоков под биом, «beard»-процессоры).
- Наполнить сундуки/спавнеры (block entity данные в NBT).
- Больше кусков гетто (комнаты, рынок, колодец) и отдельный пул `rooms`.
- Локализация, `pack.png`, достижения/рецепты.