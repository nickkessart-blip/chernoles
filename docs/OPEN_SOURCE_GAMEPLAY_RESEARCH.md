# Исследование open-source RTS, MOBA и изометрических RPG

**Дата:** 2026-12-20  
**Назначение:** разобрать архитектурные приёмы camera, minimap, shop и inventory. Это исследование устройства систем, не разрешение копировать код, графику, карту или названия.

## Краткие выводы

| Проект | Что изучено | Что полезно ЧЕРНОЛЕСУ |
|---|---|---|
| [Open Moba / OMOBA](https://github.com/o-moba/omoba-bevy) | Bevy MOBA: camera, minimap, общий каталог и правила магазина, клиентский UI, серверные покупки | Отделять данные каталога и правила экономики от UI; сервер должен подтверждать покупку; mini-map focus и movement должны быть разными состояниями; быстрый заказ и реальные слоты инвентаря |
| [Heroes 3 RTS](https://github.com/ElementTech/heroes-3-rts) | Three.js RTS: [RTSCameraController](https://github.com/ElementTech/heroes-3-rts/blob/main/src/js/camera/RTSCameraController.js), [MinimapPanel](https://github.com/ElementTech/heroes-3-rts/blob/main/src/js/ui/hud/MinimapPanel.js) | Edge/keyboard pan, zoom и границы камеры живут в отдельном контроллере; карта разделяет terrain и dynamic markers |
| [SimpleWars](https://github.com/Atsutakemura/SimpleWars) | Babylon.js RTS: [CameraSystem](https://github.com/Atsutakemura/SimpleWars/blob/main/gui/CameraSystem.js) | Зоны edge-pan занимают небольшую полосу по краям и углам; направление и скорость камеры определяются явно; zoom имеет clamp и плавное приближение |
| [Flare Engine](https://github.com/flareteam/flare-engine) | Изометрический ARPG: [MenuInventory](https://github.com/flareteam/flare-engine/blob/master/src/MenuInventory.cpp), [MenuMiniMap](https://github.com/flareteam/flare-engine/blob/master/src/MenuMiniMap.cpp) | Инвентарь — не просто цифры статов: есть слоты экипировки, переносимые предметы, перетаскивание и tooltips; карта имеет самостоятельные слои стен, препятствий, сущностей и тумана войны |

## 1. OMOBA: наиболее близкий архитектурный ориентир

В OMOBA shop rules и описание предметов вынесены в shared-слой, а клиентский интерфейс — в отдельный plugin. Каталог больше вместимости инвентаря; инвентарь ограничен шестью слотами, отдельно существуют quick-buy slots. Клиент отправляет запрос покупки и ждёт receipt; фактическое списание денег и применение бонусов принадлежат серверной стороне. Это принципиально надёжнее, чем разрешать UI напрямую менять gold и stats.

Камера имеет отдельные persisted settings и live state, калиброванный диапазон zoom и режим follow/free. Minimap navigation state явно разделяет постоянную цель фокуса камеры и одноразовую цель перемещения героя; frame/terrain/entities/visibility обновляются разными системами. Это хороший образец разделения контекстов управления.

Полезные файлы:
- [camera.rs](https://github.com/o-moba/omoba-bevy/blob/main/client/src/camera.rs)
- [minimap.rs](https://github.com/o-moba/omoba-bevy/blob/main/client/src/minimap.rs)
- [shared/shop.rs](https://github.com/o-moba/omoba-bevy/blob/main/shared/src/shop.rs)
- [client/shop.rs](https://github.com/o-moba/omoba-bevy/blob/main/client/src/shop.rs)
- [server/shop.rs](https://github.com/o-moba/omoba-bevy/blob/main/server/src/shop.rs)

## 2. Three.js RTS и SimpleWars: контроль камеры

Heroes 3 RTS держит управление камерой в самостоятельном `RTSCameraController`, а мини-карту — в отдельном `MinimapPanel`. Это предотвращает смешивание pan/zoom/rotation с игровыми приказами и логикой выделения юнитов. Панель карты использует отдельную поверхность terrain и второй canvas для маркеров, так что динамические единицы не заставляют заново рисовать весь слой ландшафта.

SimpleWars строит edge-scroll как восемь независимых областей (четыре края и четыре угла), включает pan с клавиатуры, zoom с ограничениями и хранит границы карты в состоянии камеры. Важный вывод: edge-pan не должен конкурировать с кликом по HUD/мини-карте и обязан прекращаться во время drag/interaction.

Полезные файлы:
- [RTSCameraController.js](https://github.com/ElementTech/heroes-3-rts/blob/main/src/js/camera/RTSCameraController.js)
- [MinimapPanel.js](https://github.com/ElementTech/heroes-3-rts/blob/main/src/js/ui/hud/MinimapPanel.js)
- [CameraSystem.js](https://github.com/Atsutakemura/SimpleWars/blob/main/gui/CameraSystem.js)

## 3. Flare Engine: предметы и обзор

В Flare инвентарь отделяет надетое снаряжение от переносимых предметов, поддерживает множество слотов, drag-and-drop, preview и подсказки. Для MOBA не нужно переносить ARPG-инвентарь буквально, но это напоминает, что предмет должен оставаться сущностью с идентификатором, описанием, иконкой, ограничениями и эффектами, а не превращаться сразу в необъяснимую прибавку числа.

Minimap строит статическую геометрию и слой сущностей поверх неё, учитывает препятствия и fog of war. Для ЧЕРНОЛЕСА это будущая основа: скрытые противники не должны передаваться/рисоваться как известные маркеры только потому, что их координаты есть в локальной симуляции.

Полезные файлы:
- [MenuInventory.cpp](https://github.com/flareteam/flare-engine/blob/master/src/MenuInventory.cpp)
- [MenuMiniMap.cpp](https://github.com/flareteam/flare-engine/blob/master/src/MenuMiniMap.cpp)

## 4. Что следует перенести в архитектуру ЧЕРНОЛЕСА

1. **Shop:** сохранить чистые shared rules и item catalog; следующий шаг — компоненты/рецепты и quick-buy queue; при появлении сети покупка должна пройти валидацию и подтверждение сервера. UI не должен напрямую быть источником правды по gold.
2. **Inventory:** каждый слот должен хранить `ItemId`, а предмет — отдельное описание/tooltip/иконку/стоимость/бонусы. Слияние, активные предметы, stash и courier — самостоятельные механики.
3. **Camera:** отдельный контроллер состояния locked/free, zoom, edge pan, drag pan и границ карты. Не путать точку камеры и приказ движения героя.
4. **Minimap:** единое преобразование world-to-map; отдельный terrain/background и динамические маркеры; camera footprint; видимость и фильтрация неизвестных врагов. ЛКМ фокусирует камеру, ПКМ отдаёт приказ.
5. **Performance:** тяжёлый terrain не перерисовывать из-за каждого маркера; инстансинг/пакетирование; отдельная частота обновления вторичных HUD layers. Любая оптимизация должна быть подтверждена измерениями на реальном целевом устройстве.

## 5. Лицензии и ограничения

- OMOBA: основной исходный код/скрипты/конфигурация — MPL-2.0; директории `server/`, `common/`, `career-store/` и `account-api/` выделены под AGPL-3.0-only. Проектные документы и указанные оригинальные визуальные ресурсы имеют CC-BY-4.0. Не переносить файлы без проверки scope и license notice.
- SimpleWars: корневой LICENSE — Apache-2.0.
- Flare: исходники `MenuInventory.cpp` и `MenuMiniMap.cpp` содержат GPL-3.0-or-later notice.
- Heroes 3 RTS: явный корневой LICENSE в проверенном пути не найден; рассматривать только как архитектурный reference, ничего не копировать.

Даже при permissive лицензии предпочтительно реализовывать собственные системы и использовать свои assets. Ни одна модель/текстура/иконка из перечисленных репозиториев в ЧЕРНОЛЕС не импортировалась.