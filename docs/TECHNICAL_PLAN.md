# Технический план — ЧЕРНОЛЕС

**Статус:** текущий стек и целевая архитектура. Реализованные части перечислены отдельно от планируемых.

## 1. Текущий стек (реализован)
- Клиент: TypeScript 5.4, Vite 7.3.8+, Three.js 0.163.0.
- Node.js: 20.19+ или 22.12+ (минимум Vite 7).
- Рендер: WebGL2 через `THREE.WebGLRenderer`.
- UI: HTML/CSS в `index.html` и `src/style.css`; React пока не установлен.
- 3D-формат для будущих ассетов: glTF/GLB.
- Инструменты моделей: Blender.
- Контроль версий/документация: GitHub.
- Публикация preview: GitHub Actions + GitHub Pages.

Команды:
```bash
npm install
npm run dev
npm run build
npm run preview
```

## 2. Сервер (целевой, ещё не реализован)
- Node.js + Colyseus.
- Сервер авторитетен для движения, попаданий, урона, кулдаунов, HP, XP, gold, предметов, крипов, башен и результата матча.
- Клиент отправляет команды и отображает authoritative snapshots.
- Colyseus предоставляет rooms/state sync, но не является готовым MOBA engine и не предоставляет автоматически pathfinding, боевую симуляцию или античит.

## 3. Сетевая модель
Нужны:
- серверный fixed tick;
- input command queue с sequence IDs;
- валидация команд и ownership;
- authoritative state;
- snapshot synchronization;
- client interpolation;
- позже prediction/reconciliation для локального героя;
- reconnect/disconnect policy;
- rate limiting и базовая защита от подмены параметров.

Не фиксировать частоту тика и частоту snapshots окончательно до измерений.

## 4. Производительность
Целевое железо предварительно слабое: Intel Core i3, GeForce GT с 1 ГБ VRAM, 6 ГБ RAM. Поддержка не гарантируется до проверки конкретного браузера и GPU.

Ранний технический тест обязан проверить WebGL2 и фактическую производительность. Выбранная версия Three.js требует WebGL2 для WebGLRenderer.

Предварительные меры:
- низкий polycount и LOD;
- запечённое освещение, минимум динамических теней;
- instancing повторяющихся объектов;
- texture atlases и небольшие текстуры;
- ограничение draw calls и частиц;
- простая коллизия, без тяжёлой физики;
- текстуры/decal для мелких камней и грунта;
- профилирование на целевом слабом устройстве.

## 5. Рекомендуемое разбиение текущего клиента
Не переписывать всё сразу. Выделять модули постепенно:
- camera controller;
- input;
- world/map and navigation;
- entities;
- combat and abilities;
- HUD;
- networking;
- audio.

Целевая структура подробно описана в `ARCHITECTURE.md`.

## 6. Хранение данных
- Стабильные IDs для героев, предметов, крипов, зданий и ассетов.
- Gameplay config отделён от моделей/текстур.
- Карта описывается путями, проходимыми областями, blockers, лагерями, objective zones и camera bounds.
- Не использовать видимый меш в качестве источника истины для навигации.

## 7. Структура репозитория
Фактическое дерево пока минимальное. Не создавать пустые папки всех подсистем без нужды. Целевая структура:
- `apps/client`
- `apps/server`
- `packages/shared-types`
- `packages/game-data`
- `packages/protocol`
- `assets/`
- `docs/`

Миграция в monorepo — отдельное техническое решение после стабилизации вертикального среза.
