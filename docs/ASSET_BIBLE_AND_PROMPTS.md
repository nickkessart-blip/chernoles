# Библия ассетов и промты генерации — ЧЕРНОЛЕС

**Статус:** production brief v0.1. Рабочий список для первого вертикального среза и дальнейшего расширения.  
**Художественная цель:** славянское тёмное фэнтези / хоррор; по плотности атмосферы ориентир на Diablo III/IV, но без копирования конкретных дизайнов, существ, интерфейса или визуальных решений Blizzard.

## 1. Правила генерации моделей

Генерировать каждый игровой объект отдельно. Не просить нейросеть создавать сразу целую сцену с десятками объектов: это затрудняет получение чистой геометрии и повторное использование.

### Общий префикс для 3D-моделей
Добавлять к каждому промту объекта:

> stylized dark Slavic fantasy horror game asset, original design, high-quality game-ready 3D model, readable strong silhouette from an isometric top-down camera, moderately low-poly geometry, clean topology, coherent proportions, physically based material zones, restrained surface detail, no tiny noisy details, no text, no logo, no watermark, isolated single object, neutral light gray studio background, orthographic three-quarter view, full object visible, centered, professional game art asset

Если генератор создаёт именно изображение-концепт, а не 3D-модель, добавить:
> character concept sheet, front view, side view and back view, consistent design across views, neutral A-pose for characters, plain background, no perspective distortion

### Общий negative prompt
> cute, cartoon toy, chibi, anime, sci-fi, cyberpunk, modern clothing, glossy plastic, oversaturated colors, excessive gore, excessive micro-detail, blurry, cropped, multiple characters, extra limbs, fused fingers, text, watermark, logo, UI, cinematic camera angle

### Технические требования к результату
- Предпочтительный формат: GLB/glTF; FBX допустим для промежуточного обмена анимациями.
- Персонажи: единый скелет/понятная структура костей, A-pose или T-pose, без встроенной сложной сцены.
- Для игровых моделей: отдельные меши только там, где это оправдано (оружие, броня, сменные части); origin/pivot в основании персонажа или центре вращения объекта.
- Не полагаться на AI-модель без проверки: исправить сетку, нормали, UV, материалы, масштаб, pivot, скелет и число полигонов.
- Персонажи должны читаться при уменьшении до размера 80–120 пикселей на экране.
- Не запекать в текстуры командный цвет, здоровье или эффекты способностей.
- Для окружения создавать модульные элементы и варианты, а не одну гигантскую модель карты.

## 2. Приоритет P0 — первый игровой вертикальный срез

Это минимальный набор, чтобы проверить браузерную 3D-сцену, камеру, масштаб, перемещение и бой. Сначала делаем серый blockout, затем заменяем объекты финальными ассетами.

### Персонаж игрока — временный герой «Следопыт Пепельной Межи»
Не финальный герой ростера; нужен для проверки управления и анимаций.

**Промт:**
> A grim Slavic frontier hunter, lean athletic adult warrior, weathered dark leather and layered wool clothing, rough fur mantle, small bone and iron charms, hood partly shadowing the face, one-hand axe and short hunting knife, muted charcoal, peat brown and cold desaturated green palette, a tiny ember-red talisman as the only warm accent, grounded believable anatomy, unsettling but heroic, neutral A-pose, full body, [общий префикс]

### Базовые анимации героя
- idle breathing, walk, run, stop, turn-in-place
- basic attack 1/2, attack recovery
- hit reaction, death
- cast short ability, cast long ability, channel
- victory/taunt не нужны для первого прототипа

### Участок карты — «Проклятая поляна»
**Промт:**
> A modular small playable clearing in a cursed ancient Slavic forest, readable three-lane-MOBA scale layout with one broad dirt path crossing the clearing, dark pine trees framing the edges, dead birches, exposed roots, broken wooden palisade, a ruined roadside shrine, scattered stones, shallow black water and sparse sickly vegetation, oppressive cold fog in the far background, a few dim amber candles and faint corpse-blue marsh lights, clear open combat space in the center, strong top-down isometric readability, no characters, no UI, modular environment kit, [общий префикс]

### Набор окружения P0
Каждый объект генерировать отдельно:
1. Сосна — высокая, узкий силуэт.
2. Мёртвая берёза — белёсый ствол, сломанные ветви.
3. Корявая лесная ель — широкий силуэт.
4. Поваленное дерево — вариант с корнями.
5. Камни — набор из 3 размеров.
6. Корни/пни — набор из 3 вариантов.
7. Кусты сухие и болотные — 3 варианта.
8. Факел на деревянном столбе.
9. Маленький дорожный идол.
10. Разрушенный деревянный мостик.
11. Каменный круг/осквернённое капище.
12. Сломанная телега и обломки забора.

**Промт дерева:**
> A single ancient twisted pine tree from a cursed northern Slavic forest, asymmetrical crooked trunk, sparse heavy branches, dark desaturated evergreen foliage in large readable clumps, exposed roots, eerie but natural silhouette, optimized stylized game prop, [общий префикс]

**Промт разрушенного капища:**
> A small abandoned Slavic roadside shrine corrupted by an unknown forest curse, weathered carved wooden idol with an abstract faceless mask, cracked standing stones, old roots wrapping the base, melted candles, faded woven ribbons, soot and moss, disturbing sacred atmosphere, no readable symbols or text, [общий префикс]

### Тестовый противник
**Промт:**
> An original cursed forest revenant, gaunt humanoid creature assembled from rotten bark, sinew-like roots and scraps of burial cloth, elongated arms, hunched posture, dim cold blue light deep inside its rib cage, face hidden behind a cracked wooden funeral mask, frightening silhouette readable from an isometric game camera, no exposed organs, no excessive gore, neutral A-pose, [общий префикс]

### Игровые объекты P0
- Маркер точки назначения (отдельный плоский decal/mesh).
- Круг выделения героя.
- Простая тренировочная мишень.
- Камень/столб как препятствие для теста обхода.

## 3. Приоритет P1 — минимальная MOBA-арена

### Крипы
1. Мечник ближнего боя — простая броня, щит и короткое оружие.
2. Стрелок дальнего боя — капюшон, арбалет/лук, чёткий силуэт.
3. Осадный крип — тележка/малый таран, заметно крупнее остальных.

**Общий принцип промта крипов:** один базовый фракционный дизайн, три разных силуэта; простые материалы; не делать их похожими на героев.

### Башни и строения
1. Башня ближней линии — деревянно-каменная сторожевая конструкция с фонарём.
2. Внутренняя башня — более массивная, с костяным/каменным навершием.
3. Главное строение — древний каменный курган-сердце с корнями и защищённым светящимся ядром.
4. Фонтан/точка возрождения.
5. Магазин/торговая точка — навес и грубый прилавок; UI магазина отдельно.

### Лес и нейтральные монстры
1. Малый болотный падальщик.
2. Стая корневых гончих (одна модель + варианты окраски).
3. Лесной великан/древень — крупный нейтральный лагерь.
4. Проклятая матка/ведьма кургана — босс лагеря.
5. Нейтральный крупный босс — уникальная модель, только после теста масштаба.

### Дополнительное окружение
- Каменные стены и угловые секции.
- Частокол и ворота.
- Мосты, броды, тропы.
- Костры, клетки, виселицы без тел, алтари.
- Грибные и болотные группы.
- Корни, кости, черепа животных, мешки, бочки, разбитые телеги.
- Руины, могильные плиты, курганы.

## 4. Приоритет P2 — герои стартового ростера

Сначала генерировать концепт-лист и утверждать силуэт. Финальную 3D-модель делать только после утверждения.

1. Святобор — тяжёлый защитник, массивный силуэт, потемневшие доспехи, расколотый щит, красно-янтарный акцент.
2. Яга — ведьма-проклинательница, высокий костяной/деревянный головной силуэт, связки трав и сосудов, болотное зелёное свечение.
3. Кощей — иссохший бессмертный колдун, длинный силуэт, погребальные ткани, железные кольца и мотив спрятанной души.
4. Леший — лесной засадник, тело из коры и корней, ветвистый силуэт, лицо-маска.
5. Русалка — призрачная водная сущность, мокрые волосы, ткань и водоросли, холодный бирюзовый акцент; не делать её милой/гламурной.
6. Полудница — опасная полевая охотница, длинный силуэт, выцветшие ткани, солнечный/пыльный акцент.
7. Змей Горыныч — оригинальный трёхглавый драконоподобный боец, три различимых профиля голов, тяжёлый корпус, угольная чешуя и внутреннее жаркое свечение.
8. Морозко — холодный маг, скованный мехом и льдом, ледяная корона/маска, сине-белый акцент.
9. Домовой — маленький, но опасный хранитель, сгорбленный силуэт, ткань, дерево, ключи и обереги.
10. Кикимора — болотная убийца, вытянутая асимметричная фигура, спутанные волосы/волокна, тёмный болотный акцент.

## 5. VFX — что искать и что делать самим

### Готовые источники для поиска
- OpenGameArt: https://opengameart.org/ — искать spell effects, magic projectiles, impact, smoke, fire, particles; лицензия у каждого файла своя.
- itch.io Game Assets: https://itch.io/game-assets — фильтры VFX, particles, shaders, CC0; читать лицензию конкретного пака.
- Kenney: https://kenney.nl/assets — полезен для простых прототипных эффектов и UI, не рассчитывать на хоррор-стиль без переработки.
- Poly Haven: https://polyhaven.com/ — CC0 текстуры, HDRI и модели; в первую очередь для окружения/материалов, а не готовых магических эффектов.

### Собственные дешёвые эффекты для Three.js
- Удар: короткая вспышка + 1–3 геометрических осколка + кольцо.
- Снаряд: простая геометрия + короткий trail из небольшого числа частиц.
- Проклятие: плоский круг-руна/маска + пульсация opacity/emissive.
- Яд/болото: полупрозрачная плоскость с простым shader noise, ограниченное число пузырьков.
- Лечение: 3–5 восходящих световых частиц + короткий контур.
- Ультимейт: заранее читаемый decal/телеграф зоны, затем всплеск и затухание.
- Огонь: billboard/flipbook texture или простые плоскости; избегать множества динамических источников света.

**Правило:** VFX должен быть заметным, но не закрывать модель, здоровье, телеграфы и противников. Прозрачные частицы и overdraw особенно экономить.

## 6. Анимации

### Приоритетные источники
- Mixamo: https://www.mixamo.com/ — быстрый источник базовых humanoid-анимаций и авто-риггинга. Проверять актуальные условия Adobe; не распространять исходные файлы Mixamo как отдельную библиотеку.
- OpenGameArt: https://opengameart.org/ — искать animation, humanoid, monster, creature; лицензия индивидуальна.
- itch.io: https://itch.io/game-assets — искать animation pack, mocap, creature animations; лицензия конкретного автора/пака.
- ActorCore: https://actorcore.reallusion.com/ — есть бесплатные позиции, но проверять условия каждого файла.

### Минимальный набор анимаций на одного героя
idle, walk, run, turn, attack x2, cast, channel, hit, death. Для монстра: idle, patrol/walk, run, attack, special attack, hit, death.

### Техническая проверка
- Риг должен быть совместим с выбранным skeleton/retarget pipeline.
- Root motion на первом этапе отключить; перемещение контролирует игровая логика.
- Проверить loop, foot sliding, масштаб, ориентацию forward axis и длину клипа.
- Для существ без humanoid-скелета искать отдельные клипы или делать процедурные движения.
- Не считать наличие файла бесплатным разрешением на коммерческое использование.

## 7. Музыка и звук

### Источники
- Sonniss GDC Game Audio Bundles: https://gdc.sonniss.com/ — большие бесплатные подборки SFX; текущая лицензия разрешает коммерческое использование в составе проектов, но не распространение звуков отдельно. Сохранять копию лицензии вместе с архивом.
- Freesound: https://freesound.org/ — искать ambience, wind, forest, swamp, creaking wood, monster breath, impacts; проверять CC0/CC BY, не использовать CC BY-NC для коммерческого релиза.
- OpenGameArt: https://opengameart.org/ — музыка и SFX с разными лицензиями.
- itch.io: https://itch.io/game-assets — искать dark fantasy music, dungeon ambience, horror ambience, UI sounds; проверять лицензию пака.
- Incompetech: https://incompetech.com/music/ — музыка с условиями атрибуции/лицензирования; проверять трек и выбранный тип лицензии.

### Что нужно по звуку
- 1 основной музыкальный слой для обычного матча.
- 1 более напряжённый слой для боя/опасной зоны.
- 1 короткий музыкальный акцент для босса.
- Атмосфера: ветер в соснах, далёкие вороны, скрип деревьев, болотные пузыри, гул под землёй, колокольчик/цепи.
- Игровые SFX: шаги по земле/дереву/воде, оружие, попадание, блок, смерть, способности, башня, крип, интерфейс, покупка предмета, возрождение.
- Не брать известные мелодии/саундтреки Diablo или других игр.

## 8. Реестр лицензий — обязателен

Для каждого скачанного или сгенерированного ассета записывать:
- имя файла и внутренний ID;
- автор/источник и исходный URL;
- точную лицензию и дату скачивания;
- требуется ли attribution и точный текст кредита;
- разрешены ли коммерческое использование и модификация;
- ограничения на распространение исходника;
- изменения, сделанные нами;
- версия/хэш файла, если возможно.

Не использовать ассет в релизе, если лицензия неясна. CC BY требует атрибуции; CC BY-NC несовместима с коммерческим релизом; CC BY-SA может создавать дополнительные обязательства. CC0 обычно наиболее простой вариант, но всё равно сохранять происхождение файла.

## 9. Порядок производства

1. Сначала 1 тестовый humanoid и 1 враг, не десять героев.
2. Затем небольшой участок карты и 10–15 модульных props.
3. Проверить импорт GLB в браузер, масштаб, материалы, производительность.
4. Подключить базовые анимации.
5. Реализовать 3–4 дешёвых VFX.
6. Подключить временный звук.
7. Только после этого масштабировать производство до крипов, башен, лагерей и героев.

## 10. Что присылать на проверку

На каждый новый ассет: исходный GLB/FBX, 2–3 скриншота (front, side, isometric), полигонаж/размер файла, текстуры и skeleton info. Для концепта — лист с несколькими видами на нейтральном фоне. Я буду проверять силуэт, соответствие стилю, читаемость с камеры MOBA и пригодность для браузера.
