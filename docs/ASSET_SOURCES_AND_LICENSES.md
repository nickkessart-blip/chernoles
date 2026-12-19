# Реестр временных ассетов и открытых источников

**Проект:** ЧЕРНОЛЕС  
**Дата проверки источников:** 2026-12-19  
**Назначение:** прототип и последующая замена временных моделей оригинальными ассетами.

## Важное ограничение текущего этапа

Этот документ фиксирует источники и правила отбора. Файлы моделей, музыки и анимаций ещё не импортированы в репозиторий: для бинарных загрузок, проверки самих файлов, оптимизации и теста в браузере нужен отдельный этап импорта. Не считать ссылку в этом реестре доказательством того, что ассет уже находится в игре.

## Принцип замены

Игровая логика обращается к стабильным asset ID, а не к имени конкретного GLB:
- `hero.player`
- `monster.revenant`
- `monster.swamp_crawler`
- `creep.melee`
- `creep.ranged`
- `creep.siege`
- `building.tower`
- `building.core`
- `environment.pine_01`
- `environment.dead_birch_01`
- `environment.shrine_01`
- `vfx.hit_basic`, `vfx.curse_ground`, `vfx.projectile`
- `audio.ambience.forest`, `audio.combat.hit`

Каждый ID должен иметь placeholder и необязательный production asset. Замена файла не должна менять gameplay-компоненты, коллизии, характеристики, серверную симуляцию или сетевой протокол.

## Источники моделей

### Приоритетный кандидат: Mint — коллекции CC0
- Fantasy RPG characters: https://mint.gg/free-3d-models/collection/fantasy-rpg-characters
- Low-poly RPG & fantasy assets: https://mint.gg/free-3d-models/collection/rpg-and-fantasy-assets/low-poly

Страницы заявляют CC0 1.0 для указанных коллекций и предлагают GLB. Перед включением каждого конкретного файла сохранить страницу модели, проверить лицензионное заявление, число треугольников, текстуры, размер и наличие скелета. В каталоге есть модели с очень разным полигонажем; слово low-poly само по себе не является гарантией малого числа полигонов.

### Дополнительный кандидат: Stuffin3D
- Free fantasy models: https://stuffin3d.com/free-fantasy-3d-models
- Free 3D assets: https://stuffin3d.com/free-3d-assets-for-game-development

Каталог заявляет CC0 и GLB. Большинство детализированных моделей может оказаться слишком тяжёлым для минимального целевого ПК; отбирать только после проверки треугольников, размера текстур и draw calls.

### Дополнительные источники
- Poly Haven: https://polyhaven.com/ — CC0 текстуры, HDRI и модели; хорошо для материалов окружения, но HDRI/сложное освещение в игре ограничивать.
- Kenney: https://kenney.nl/assets — удобные временные игровые ассеты; проверять лицензию конкретного набора.
- OpenGameArt: https://opengameart.org/ — лицензия зависит от отдельного файла/пакета.
- itch.io Game Assets: https://itch.io/game-assets — лицензия зависит от конкретного автора и набора.
- Sketchfab: https://sketchfab.com/ — скачивать только если конкретная модель разрешает нужный тип использования; CC BY требует атрибуции, NC не подходит для коммерческого релиза.

## Анимации

- Mixamo: https://www.mixamo.com/ — кандидат для базового humanoid motion/auto-rig. Перед производственным использованием сверить текущие официальные условия Adobe: https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html. Не включать в игру Mixamo sample character как финального героя; проверять ретаргет на нашем скелете.
- OpenGameArt: https://opengameart.org/
- itch.io: https://itch.io/game-assets
- ActorCore: https://actorcore.reallusion.com/

Для каждого клипа зафиксировать источник, лицензию, skeleton/rig, root motion, длительность и loop. Не брать анимацию из видео/игры без явного разрешения.

## Музыка и SFX

### Приоритетный источник: Sonniss GDC Game Audio Bundle
- Каталог: https://gdc.sonniss.com/
- Лицензия: https://sonniss.com/gdc-bundle-license/

На дату проверки страница GDC 2026 описывает бесплатный набор звуковых эффектов и коммерческое использование. Лицензия Sonniss разрешает использовать звуки в составе игр и других медиа, но запрещает раздавать сами звуковые файлы отдельно или как библиотеку. Сохранять ZIP, текст лицензии и дату скачивания. Не использовать материалы для AI/ML training, если это запрещено лицензией.

### Дополнительные источники
- Freesound: https://freesound.org/ — фильтровать CC0 или совместимую CC BY; не использовать CC BY-NC для коммерческого релиза.
- OpenGameArt: https://opengameart.org/ — проверять лицензию каждого трека и эффекта.
- itch.io: https://itch.io/game-assets — проверять лицензию конкретного аудио-пака.
- Incompetech: https://incompetech.com/music/ — условия и атрибуция зависят от выбранного варианта лицензии.

## VFX

Для первого прототипа не скачивать тяжёлые универсальные VFX-паки. Сделать собственные лёгкие эффекты в Three.js:
- удар: геометрический импульс, короткая вспышка, несколько осколков;
- снаряд: простая mesh-форма и короткий trail;
- проклятие: плоский знак/кольцо, пульсация emissive/opacity;
- огонь: небольшой flipbook/billboard;
- яд/болото: ограниченный shader noise на плоскости;
- лечение: несколько частиц и контур;
- телеграф: чёткий decal/кольцо с цветом опасности.

Если позже подключается внешний VFX, учитывать лицензию текстуры/шейдера и производительность: overdraw, прозрачность, число частиц, fill rate.

## Политика допуска ассета

Перед использованием в игре:
1. Есть исходный URL и имя автора/поставщика.
2. Зафиксирован текст лицензии или официальная страница с условиями.
3. Разрешены модификация и использование в игре; коммерческое использование разрешено, если релиз потенциально станет коммерческим.
4. Выполнены требования attribution.
5. Ассет не распространяется отдельно в нарушение лицензии.
6. Файл прошёл импорт GLB/FBX, проверку масштаба, материалов, UV, скелета и полигонажа.
7. Проверена производительность в сцене с реальным количеством экземпляров.

Запрещено маркировать ассет как "CC0" только потому, что он бесплатно скачивается. Если лицензия неясна — статус `REVIEW_REQUIRED`, в релиз не включать.

## Статусы
- `PLACEHOLDER` — процедурная заглушка, без внешней лицензии.
- `CANDIDATE` — найден внешний кандидат, ещё не проверен файл.
- `LICENSE_VERIFIED` — условия конкретного файла проверены и сохранены.
- `IMPORTED` — файл импортирован и технически проверен.
- `REJECTED` — не подходит по лицензии или техническим параметрам.



## Импортированные игровые модели (2026-12-19)

| Файл в ЧЕРНОЛЕСЕ | Исходный пакет | Лицензия | Использование |
|---|---|---|---|
| `public/assets/kaykit-forest.glb` | [KayKit Forest Nature](https://kaylousberg.itch.io/kaykit-forest) от Kay Lousberg | CC0 1.0 | Шесть выбранных tree variants, один материал; инстансинг, sway shader, procedural fallback. |
| `public/assets/kaykit-crew.glb` | [KayKit Character Animations](https://kaylousberg.itch.io/kaykit-character-animations) от Kay Lousberg | CC0 1.0 | Общий humanoid rig и набор клипов Idle/Walk/Run/Hit для Следопыта и Кощея. |

Обе GLB-поставки скопированы из опубликованных производных сборок, где upstream credits явно указывают исходные KayKit CC0 1.0 наборы. Файл credits находится в `public/assets/THIRD_PARTY_ASSET_CREDITS.md`. Включённые модели — базовые placeholders на production rigs; уникальная скульптура, броня и индивидуальные skeletons персонажей ещё потребуются.


## Импортированные игровые модели (2026-12-19)

| Файл в ЧЕРНОЛЕСЕ | Исходный пакет | Лицензия | Использование |
|---|---|---|---|
| `public/assets/kaykit-forest.glb` | [KayKit Forest Nature](https://kaylousberg.itch.io/kaykit-forest) от Kay Lousberg | CC0 1.0 | Шесть выбранных tree variants, один материал; инстансинг, sway shader, procedural fallback. |
| `public/assets/kaykit-crew.glb` | [KayKit Character Animations](https://kaylousberg.itch.io/kaykit-character-animations) от Kay Lousberg | CC0 1.0 | Общий humanoid rig и набор клипов Idle/Walk/Run/Hit для Следопыта и Кощея. |

Обе GLB-поставки скопированы из опубликованных производных сборок, где upstream credits явно указывают исходные KayKit CC0 1.0 наборы. Файл credits находится в `public/assets/THIRD_PARTY_ASSET_CREDITS.md`. Включённые модели — базовые placeholders на production rigs; уникальная скульптура, броня и индивидуальные skeletons персонажей ещё потребуются.
