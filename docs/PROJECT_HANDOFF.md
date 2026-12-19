# Передача проекта — ЧЕРНОЛЕС

**Назначение:** этот файл — первая точка входа для нового чата, разработчика или агента. Прочитать его целиком перед изменением кода.

**Актуальность:** 2026-12-19.  
**Репозиторий:** https://github.com/nickkessart-blip/chernoles  
**Веб-превью:** https://nickkessart-blip.github.io/chernoles/

## 1. Что строим

«ЧЕРНОЛЕС» — браузерная 3D MOBA в сеттинге мрачного славянского фэнтези и хоррора. Камера и основной игровой цикл — классическая высокоугольная MOBA: вид сверху под перспективным углом, управление героем point-and-click (ПКМ), линии, крипы, башни, лес, нейтральные лагеря, командные объекты и базы.

Цель продукта — матчи 5v5. Первый сетевой прототип — 1v1. Не пытаться сразу строить весь объём: сначала вертикальный срез, затем полноценная карта и серверная симуляция.

## 2. Обязательные правила проекта

1. **Не начинать заново.** Сначала изучить текущие файлы, коммиты и GitHub Actions. Продолжать существующую ветку `main`.
2. **Не менять стек без причины.** Сейчас: TypeScript + Vite + Three.js r163; сервер Colyseus — целевой следующий этап, но пока не подключён.
3. **Сервер будет авторитетным.** Клиент отправляет команды; сервер валидирует движение, атаки, кулдауны, урон, смерть, награды и состояние матча.
4. **Gameplay отдельно от визуала.** Модели GLB, материалы, текстуры и эффекты должны заменяться без переписывания боевых правил. Не привязывать коллизии к декоративным мешам.
5. **Проходимость явная.** Мелкие камни, галька, листья, мох и рисунок грунта — только декор, без коллизии. Блокируют только отдельные игровые препятствия (стволы, крупные скалы, стены, основания зданий).
6. **Читаемость важнее декоративной плотности.** Игрок всегда должен различать героя, врага, крипов, проходы, дальность атаки, опасные зоны и здоровье.
7. **Не копировать чужое выражение.** Dota 2 и League of Legends — референсы жанровых систем и читаемости, не источник для копирования конкретной геометрии, карт, персонажей, UI, текстур, звуков или моделей.
8. **Лицензии обязательны.** Любой внешний ассет — с точным источником, лицензией, автором и ограничениями в `docs/ASSET_SOURCES_AND_LICENSES.md`.
9. **Не объявлять работу завершённой без проверки.** Различать TypeScript/build, браузерный визуальный тест и тест живым игроком.
10. **Не обещать непрерывную автономную работу.** Работать короткими проверяемыми итерациями, фиксировать результат коммитами.

## 3. Текущее фактическое состояние

### Репозиторий и проверка
- Источник истины — публичный репозиторий nickkessart-blip/chernoles, ветка main.
- Перед этой итерацией HEAD был a0964e033c4723d689edfab003647f00b199d79f; последние Actions на нём: Build #104 и Pages Deploy #97 — успешно.
- CI и Pages независимо выполняют Navigation tests, MOBA rules tests, Map tests, npm audit, TypeScript/Vite production build и Chromium browser smoke test. Pages публикует только после успешной сборки и smoke test.
- Стек: TypeScript 5.4, Vite 7.3.8+, Three.js 0.163, HTML/CSS. Node.js 20.19+ или 22.12+. React и Colyseus не подключены.
- Browser smoke — автоматическая проверка загрузки/WebGL2/HUD/кнопок/ПКМ/resize; она не заменяет ручной визуальный тест и плейтест.

### Что уже реализовано
- Клиентская 3D-карта 160 × 160, три spline-линии, две базы, мелководная проходимая река, три моста, лесные зоны/тропы, деревья, лагерные поляны и башенные опоры.
- Локальный герой-Следопыт и упрощённый противник; камера locked/free, edge-pan, Pointer Lock, ПКМ-перемещение по grid A*, мини-карта.
- Локальные волны на трёх линиях каждые 30 секунд: три melee и один ranged крип; siege creep входит в состав каждой четвёртой волны.
- Крипы сталкиваются с противником, идут по lane spline, подходят к позиции строения и атакуют. Обычные крипы наносят сниженный урон строениям, siege — повышенный.
- Башни атакуют ближайшего вражеского крипа в радиусе, затем могут атаковать героя. Есть последовательность tower tiers → barracks → ancient guards → ancient, разрушение строений и локальное условие победы/поражения.
- Герой имеет базовую атаку по приказу A/Пробел, остановку S, способности QWER, здоровье/ману/опыт/уровни, возрождение и покупку трёх предметов.
- Награды за крипов разделены: золото — только за hero last-hit; опыт — за вражеского крипа, убитого союзной командой, если живой герой находится в радиусе 14.
- Правила осады, состава волн, reward attribution, XP radius, lane progress и урона крипов по строениям покрыты отдельными unit tests.

### Чего ещё нет / ограничения
- Это локальный одиночный матч с одним игроком и простым скриптовым противником, не сетевой 1v1. Сервер Node.js + Colyseus, авторитетность, комнаты, matchmaking, reconnect и state sync отсутствуют.
- Противник не является полноценным lane-bot: нет продуманного last-hit, отступления, покупки, способностей и jungle поведения.
- Лагеря пока только визуальные: нейтральные существа, aggro/leash/respawn и награды не реализованы.
- Нет тумана войны, attack wind-up/cancel и выбора конкретной цели. Башни и дальние крипы используют летящие снаряды; полосы здоровья отображаются над героями и над повреждёнными крипами/строениями. Взмахи и вспышки попаданий — косметические клиентские эффекты.
- Симуляция всё ещё находится в src/main.ts и обновляется переменным requestAnimationFrame delta. Отдельных чистых sim.ts/renderer, fixed tick и headless-теста полного матча нет.
- OBJECTIVE_SITES, WATCH_SITES и ROCK_RIDGES определены в map data, но не визуализированы/не подключены к gameplay; не считать их готовыми игровыми объектами.
- Импортированных GLB/production art assets нет; используются процедурные заглушки. Лицензируемые ассеты должны проверяться до импорта.
- Поддержка слабого железа не сертифицирована; FPS, 1% low и загрузка GPU на целевом ПК не измерены.

## 4. Обязательный порядок чтения

Новый агент читает в этом порядке:

1. `README.md` — краткое состояние и ссылки.
2. `docs/PROJECT_HANDOFF.md` — этот файл.
3. `docs/DECISIONS.md` — решения и ограничения, которые нельзя случайно отменить.
4. `docs/GAME_DESIGN.md` — видение и игровой цикл.
5. `docs/MAP_DESIGN.md` — план классической MOBA-карты.
6. `docs/CONTROLS_AND_CAMERA.md` — камера и ввод.
7. `docs/ARCHITECTURE.md` и `docs/TECHNICAL_PLAN.md` — фактический код и целевая архитектура.
8. `docs/GAMEPLAY_SYSTEMS.md` — системы игры.
9. `docs/CHARACTERS.md` — герои.
10. `docs/ART_DIRECTION.md`, `docs/ASSET_BIBLE_AND_PROMPTS.md`, `docs/ASSET_SOURCES_AND_LICENSES.md` — визуал и производство ассетов.
11. `docs/QA_AND_ACCEPTANCE.md`, `docs/ROADMAP.md` — тесты и порядок работы.

Если документ расходится с кодом, не делай вид, что функция существует: проверь код, обнови статус в документации и только затем меняй реализацию.

## 5. Следующие задачи — приоритет

### P0 — кандидат в альфу
- [ ] Ручной browser playtest: проверить управление, камеру, мини-карту, столкновения волн, башни, осаду и корректность конца матча.
- [x] Добавить экранные HP-полосы героев, повреждённых крипов и повреждённых строений; снаряды башен/дальних крипов; косметические взмахи и вспышки попаданий.
- [ ] Вручную проверить читаемость HP-полос, траектории снарядов, их перекрытие объектами и feedback смерти/возрождения.
- [ ] Проверить реальные ошибки и производительность на целевых браузерах/ПК; автоматический smoke не считать плейтестом.

### P1 — завершить локальное игровое ядро
- [ ] Добавить attack wind-up, отмену атаки и выбор/приоритет целей.
- [ ] Визуализировать атаки башен и дальних крипов снарядами; добавить HP-полосы и понятный hit feedback.
- [ ] Реализовать нейтральных существ, aggro/leash/respawn и reward tables для лагерей.
- [ ] Отрисовать objectives/watchstones/rock ridges и подключить для них ясные игровые правила.
- [ ] Проверить реальные маршруты крипов и связанность леса по коллайдерам, а не только по близости spline.

### P2 — подготовить симуляцию к серверу
- [ ] Вынести правила матча из src/main.ts в чистый модуль без Three.js.
- [ ] Перейти на фиксированный tick и seeded RNG; добавить headless-тесты длительного матча, осады, экономики и крайних состояний.
- [ ] Разделить модель симуляции и Three.js rendering так, чтобы клиент только отображал состояние и отправлял команды.

### P3 — сетевой прототип 1v1
- [ ] Подключить Node.js + Colyseus после стабилизации локальной симуляции.
- [ ] Реализовать server-authoritative движение, атаки, cooldowns, HP, XP/gold, строения и победу.
- [ ] Добавить command validation, snapshots/interpolation, latency/jitter и reconnect tests.

## 6. Правила взаимодействия с заказчиком

Пользователь — заказчик, не обязан писать код. Общаться по-русски, объяснять технические решения простым языком. Не просить пользователя выполнять работу разработчика, если её можно выполнить через подключённые инструменты. Не утверждать, что сайт обновился, пока GitHub Actions не подтвердил deploy. В конце этапа сообщать:
- что именно изменено;
- какие файлы/коммиты;
- что проверено;
- что ещё не проверено;
- что делать дальше.

## 7. Источники жанровых решений

- Riot, официальный обзор LoL: https://www.leagueoflegends.com/en-sg/how-to-play/
- Riot, объяснение Dynamic Locked Camera и альтернативного WASD: https://www.leagueoflegends.com/en-us/news/dev/dev-wasd-controls-are-on-the-way/
- Riot, Summoner's Rift: https://wiki.leagueoflegends.com/en-us/Summoner%27s_Rift
- Dota 2, официальный New Frontiers update: https://www.dota2.com/newfrontiers?v=2
- Dota 2 camera options: https://liquipedia.net/dota2/Game_Options
- Dota 2 camera controls: https://liquipedia.net/dota2/Controls

Ссылки — для изучения принципов и механик, не для копирования арта или точной карты.



## Исправление выхода с базы и импорт CC0 GLB (2026-12-19)

- Причина застревания героя: точка появления находилась близко к двум казармам у выхода, а A* расширяет статические коллайдеры на радиус героя и дополнительный запас 1.05. В результате клетка старта/выходной коридор оказывались заблокированы сеткой навигации.
- Теперь обе стороны используют общий helper `getBaseHeroSpawnPosition(team)`; точки старта стоят на свободной части стартовой площадки. Положения казарм, башен стражи и Древнего вынесены в общие функции `map-layout.ts`, чтобы сцена и регрессионные тесты использовали одну геометрию.
- Проверка пространственных коллизий в `main.ts` больше не сканирует фиксированные 3×3 ячейки: охват рассчитывается из радиуса героя и максимального радиуса статического blocker-а. Это исключает пропуск крупных оснований при проверке соседних бакетов.
- Browser smoke теперь отправляет ПКМ-приказ из стартовой точки и проверяет, что координаты героя действительно меняются; отдельный map-layout test проверяет безопасное расстояние обеих точек появления до казарм, стражей и Древнего.
- Импортирован KayKit Forest Nature CC0 GLB (6 вариантов деревьев, один материал) с инстансингом и ветровым shader; при неудачной загрузке остаётся процедурная лесная подстановка.
- Импортирован KayKit Character Animations CC0 GLB: один humanoid rig и отобранные клипы. Следопыт и Кощей используют анимированные экземпляры одного базового скелета с разными цветовыми тонами и собственными аксессуарами; это ещё не уникальные финальные модели героев.
- GLB, credits и asset registry обновлены. Плейтест человеком и измерение FPS на целевом железе остаются отдельными проверками.


## Текущая сессия разработки — 2026-12-20

Начат P0 camera/minimap/performance pass на существующей ветке `main`: колесо меняет zoom, средняя кнопка панорамирует, F1 возвращает камеру к герою; ЛКМ по мини-карте переводит обзор, ПКМ отдаёт приказ движения, рамка показывает frustum. Добавлен HUD FPS/frame-time telemetry. Сокращены обновления неактивных creep instances и вторичных canvas/map-анимаций. В `map-scene.ts` вода стала сдержаннее, а два objective site и четыре watchstone получили дешёвые instanced landmarks без добавления коллайдеров. Browser smoke расширен проверкой этих действий; результат CI нужно проверить после коммита. Реальные hardware FPS и ручной визуальный плейтест всё ещё обязательны; 60 FPS не заявлять до измерения на целевом ПК. Следующий приоритет: полноценный shop/inventory/start-buy loop и разные силуэты lane creeps.


## Продолжение: магазин и стартовый закуп — 2026-12-20

Следующий прототип экономики вынесен в `src/game/shop.ts`: 600 стартового золота, 1 золото/с, ограничение 6 слотов и покупка только в радиусе 22 единиц от фонтана. Матч даёт 30 секунд фазы подготовки, магазин изначально открыт, затем открывается через B и закрывается Esc. Реализованы шесть собственных предметов и применение их бонусов к урону, скорости, здоровью, мане, броне и скорости атаки; инвентарь переживает смерть. Каталог использует встроенные SVG-векторы вместо прежнего пиксельного atlas для товарных иконок. Чистая модель покрыта `scripts/shop.test.ts`; CI дополнен отдельным test:shop. Это локальная экономика: рецепты, stash, quick-buy queue, courier и серверная авторитетность пока не реализованы. Browser smoke проверяет стартовый магазин, покупку у фонтана и запрет покупки вне базы.


## Итоговая точка передачи — 2026-12-20, implementation commit `e8278c2`

Существующий проект продолжен на `main`, без пересоздания. Camera/minimap pass добавил wheel zoom, middle-button pan, `F1` hero follow, отдельные действия ЛКМ/ПКМ мини-карты, frustum footprint, FPS/frame-time telemetry, снижение лишних per-frame updates, subdued water и instanced objective/watchstone landmarks. Затем магазин получил 30-секундную фазу подготовки, 600 стартового золота, +1 gold/s, шесть предметов, vector SVG icons, шесть слотов, фильтры, покупку у фонтана с радиусом 22 и применение характеристик; модель `src/game/shop.ts` имеет отдельные unit-тесты и включена в CI. Smoke проверяет стартовый магазин и покупку; off-base restriction проверена чистой функцией на точной границе, поскольку длительная навигация в headless Chromium нестабильна. Последние последовательные smoke-падения были вызваны тестовыми предпосылками (направление zoom; движение не достигло shop radius), а не типовой сборкой или unit tests; правка `e8278c2` удаляет флейковую навигационную зависимость и добавляет тест порога. **Build #157 и Pages #150 для `e8278c2` завершились успешно.** Незакрытые задачи: реальный аппаратный профайлинг 60 FPS/1% low; художественный редизайн окружения и читаемые различные модели крипов; ручной плейтест магазина; рецепты/quick-buy/stash/курьер; рабочие нейтралы и туман войны; полная система способностей; перевод симуляции на фиксированный tick и server authority. См. `docs/OPEN_SOURCE_GAMEPLAY_RESEARCH.md`.


## Lane creep visual pass — CI passed on 2026-12-20

Current code commit: `19ab0d7588d71e5afe43dddd4ce968e48a3f7121`. Lane creeps no longer share one CapsuleGeometry. `src/game/creep-visuals.ts` builds merged low-poly geometry per role: armored melee warrior, ranged archer with bow/quiver, and wheeled siege machine. Each team/role uses an InstancedMesh batch; transforms are updated only for active roles, and inactive slots remain hidden/off-map. All geometries are normalized to non-indexed attributes before merge. `scripts/creep-visuals.test.ts` verifies different geometry, normals, proportions and siege silhouette depth. Build #162 passed: navigation, MOBA rules, map layout, shop, creep geometry tests, security audit, TypeScript, production build and Chromium smoke. Pages #155 is currently publishing. These are first-pass stylized placeholders, not approved final character art; manual visual tuning remains open.


## Latest continuation state — 2026-12-20

The gameplay source state is implemented in commit `19ab0d7588d71e5afe43dddd4ce968e48a3f7121`; later commits on `main` are documentation-only. Do not assume this source commit is the current branch HEAD: fetch `main` before making any commits. The most recent documentation snapshot before this handoff update is `cb2c07233252188df7174179de83d3f902479458`. Build #162 passed for the source implementation, Pages #155 published it successfully, and Build #163 passed for the documentation snapshot (Pages #156 was deploying when this note was written).

The source includes camera/minimap controls + FPS telemetry, local start-buy/shop/inventory, open-source architecture research, and role-specific batched lane creeps. Docs: `docs/OPEN_SOURCE_GAMEPLAY_RESEARCH.md`. `AGENTS.md` is authoritative for repo workflow; read this file before implementation. Do not treat Chromium SwiftShader FPS as the user's hardware FPS. Do not claim 60 FPS until measured on target GPU/device.

Next practical priorities: (1) visual browser review and tune creep/hero/tree/environment art to one grounded semi-realistic low-poly direction; (2) profile draw calls, frame time, shadows, geometry/texture memory on target hardware; (3) implement Dota-like full economy (components, recipes, quick-buy, stash and courier); (4) implement genuine jungle neutral behavior/fog of war and full target/attack/ability control. Network authoritative simulation and fixed-tick separation remain later architecture work.
