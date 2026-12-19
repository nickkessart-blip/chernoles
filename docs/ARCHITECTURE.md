# Архитектура — ЧЕРНОЛЕС

**Статус:** текущая архитектура прототипа + целевая архитектура сетевой игры. Не путать реализованное и планируемое.

## 1. Фактический стек сегодня

Требование к среде сборки: Node.js 20.19+ или 22.12+ (зафиксировано в `package.json`). CI настраивает актуальный Node 20.

- TypeScript 5.4
- Vite 7.3.8+ (поддерживаемая ветка с исправлением CVE-2026-140097)
- Three.js 0.163.0
- WebGL2 через `THREE.WebGLRenderer`
- HTML/CSS HUD без React
- GitHub Actions для build/deploy на Pages

Команды:
```bash
npm install
npm run dev
npm run build
npm run preview
```

Сборка запускает `scripts/validate-assets.mjs`, `tsc -b`, затем `vite build`.

## 2. Текущая структура

```text
/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── src/
│   ├── main.ts              # текущий entrypoint и временно большая часть сцены/game loop
│   ├── style.css            # HUD и canvas styles
│   └── game/
│       └── combat.ts        # чистые функции боевой модели
├── scripts/
│   └── validate-assets.mjs
├── assets/                  # реестр и импортируемые ресурсы (проверять дерево)
├── docs/
└── .github/workflows/pages.yml
```

Не предполагать, что все будущие папки уже существуют. Не создавать большие пустые слои «на будущее».

## 3. Рекомендуемое разбиение клиента

Выделять модули постепенно, не делая рискованный rewrite:
- `src/core/`: app bootstrap, config, clock, event bus.
- `src/rendering/`: renderer, lighting, materials, postprocessing (только если бюджет позволяет).
- `src/camera/`: locked/free/semi-locked controller, bounds, edge-pan.
- `src/input/`: pointer/keyboard mapping, command generation.
- `src/world/`: map, terrain, collision registry, navigation graph.
- `src/entities/`: heroes, creeps, monsters, buildings, projectiles.
- `src/gameplay/`: movement, targeting, combat, abilities, status effects.
- `src/ui/`: HUD, minimap, shop, score/timer.
- `src/network/`: client connection, prediction/interpolation, protocol.
- `src/audio/`: spatial cues, mix, accessibility.

Разделять presentation и simulation. Модель боя/движения должна быть тестируемой без Three.js.

## 4. Целевая структура монорепозитория (после роста)

```text
apps/
  client/       # browser client
  server/       # Node.js + Colyseus rooms and authoritative simulation
packages/
  shared-types/ # ids, vectors, commands, snapshots
  game-data/    # heroes, items, units, map config
  game-rules/   # deterministic/shared rules where safe
  protocol/     # versioned network messages
assets/
  characters/
  monsters/
  creeps/
  environment/
  buildings/
  items/
  vfx/
  audio/
  ui/
docs/
```

Это целевая схема, а не требование немедленно мигрировать в monorepo. Сначала вертикальный срез и тесты.

## 5. Серверная архитектура (план)

Node.js + Colyseus:
- matchmaking/session and room lifecycle;
- authoritative match state;
- fixed simulation tick (начать с тестового 20–30 Hz и измерить; не фиксировать как финал без профилирования);
- input/command validation;
- server-owned movement, collision, targeting, attack windup, cooldown, damage, death, respawn, gold, XP, structures and objectives;
- snapshot/state synchronization;
- client interpolation and later prediction/reconciliation;
- reconnect and match recovery policy;
- rate limiting and basic abuse detection.

Colyseus предоставляет rooms/state sync, но не готовую MOBA-симуляцию, pathfinding или античит. Все эти правила нужно разработать и тестировать отдельно.

## 6. Доверие и безопасность

Клиент отправляет намерения: move-to, attack-target, cast-ability, buy-item. Сервер проверяет:
- игрок имеет право управлять юнитом;
- координата внутри допустимой карты;
- цель существует, видима/доступна и в допустимой команде;
- дистанция, линия видимости и состояние юнита допустимы;
- кулдаун, мана, золото и prerequisites;
- частота команд не превышает лимит.

Клиент не задаёт финальную позицию, damage, health, cooldown, inventory, XP, gold, kill credit или победителя.

## 7. Данные и стабильные идентификаторы

Использовать стабильные строки IDs для gameplay и ассетов: `hero.player`, `monster.revenant`, `creep.melee`, `building.tower`. Не использовать display name как primary key. Игровые параметры держать в data definitions, визуальные ресурсы — в asset manifest.

## 8. Сетевой цикл

1. Клиент собирает пользовательский ввод.
2. Команда с sequence number отправляется серверу.
3. Сервер валидирует и помещает её в очередь.
4. Сервер симулирует следующий tick.
5. Сервер публикует authoritative snapshot.
6. Клиент интерполирует удалённые сущности.
7. Для локального героя позже добавить prediction/reconciliation, когда базовая серверная модель стабильна.

## 9. Ограничения производительности

- Не создавать отдельные меши для сотен одинаковых декораций — instancing.
- Ограничивать динамические lights/shadows/transparent effects.
- Каменные узоры и мелкие детали — текстура/decal, не геометрия с коллизией.
- Для статического окружения baked lighting; простые материалы.
- LOD и атласы; избегать огромных текстур.
- Профилировать CPU, GPU, draw calls, texture memory, GC и network payload.
