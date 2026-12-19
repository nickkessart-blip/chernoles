# ЧЕРНОЛЕС

Браузерная 3D MOBA в сеттинге мрачного славянского фэнтези и хоррора.

**Репозиторий:** https://github.com/nickkessart-blip/chernoles  
**Игровое превью:** https://nickkessart-blip.github.io/chernoles/

## Текущая стадия

Есть ранний локальный Three.js вертикальный срез: тестовая поляна, герой и противник, ПКМ-перемещение, базовая атака, простые коллизии, день/ночь, locked/free camera с edge-pan. Это не готовая MOBA: нет трёхлинейной карты, крипов/башен/предметов, сетевой игры и полноценного pathfinding.

Стек клиента: TypeScript + Vite 7.3.8+ + Three.js 0.163.0. Для Vite требуется Node.js 20.19+ или 22.12+. Сервер Node.js + Colyseus — целевой следующий этап, пока не подключён. UI сейчас HTML/CSS, React не установлен.

## Документация — начни здесь

**Новый чат/разработчик: сначала прочитать [docs/PROJECT_HANDOFF.md](docs/PROJECT_HANDOFF.md).**

Полный индекс: [docs/README.md](docs/README.md).

Основные документы:
- [Концепция игры](docs/GAME_DESIGN.md)
- [Структура MOBA-карты](docs/MAP_DESIGN.md)
- [Игровые системы](docs/GAMEPLAY_SYSTEMS.md)
- [Управление и камера](docs/CONTROLS_AND_CAMERA.md)
- [Архитектура](docs/ARCHITECTURE.md)
- [Технический план](docs/TECHNICAL_PLAN.md)
- [Герои](docs/CHARACTERS.md)
- [QA и критерии приёмки](docs/QA_AND_ACCEPTANCE.md)
- [Дорожная карта](docs/ROADMAP.md)
- [Журнал решений](docs/DECISIONS.md)
- [Арт-направление](docs/ART_DIRECTION.md)
- [Библия ассетов и промты](docs/ASSET_BIBLE_AND_PROMPTS.md)
- [Источники и лицензии ассетов](docs/ASSET_SOURCES_AND_LICENSES.md)

## Разработка

```bash
npm install
npm run dev
npm run build
```

Сборка включает проверку ассетов, TypeScript и Vite. Не считать успешную сборку доказательством того, что управление/камера/игровой баланс проверены в браузере.

Все решения остаются изменяемыми только через явное обновление соответствующих документов. Не копировать защищённые карты, персонажей, модели, текстуры, анимации, музыку или UI других игр.
