import * as THREE from 'three';
import './style.css';
import { beginAttack, canAttack, createCombatant, dealPhysicalDamage, restoreHealth, tickCombatant } from './game/combat';
import { findPath, type NavigationPoint } from './game/navigation';
import { isRiverBlocked, MAP_BASES, MAP_BOUNDS, NEUTRAL_CAMPS } from './game/map-layout';
import { buildMapScene } from './game/map-scene';

const app = document.querySelector<HTMLDivElement>('#app')!;
const scene = new THREE.Scene();
const backgroundColor = new THREE.Color(0x536451);
const dayColor = new THREE.Color(0x536451);
const nightColor = new THREE.Color(0x101715);
scene.background = backgroundColor;
scene.fog = new THREE.FogExp2(dayColor.clone(), 0.007);

// Hero movement, pathfinding and camera limits share the expanded 160 x 160 field.
const PLAYFIELD_BOUNDS = MAP_BOUNDS;
const heroSpawn = new THREE.Vector3(MAP_BASES.southwest.position.x + 5.5, 0, MAP_BASES.southwest.position.z - 5.5);
const enemySpawn = new THREE.Vector3(NEUTRAL_CAMPS[0].position.x + 2.6, 0, NEUTRAL_CAMPS[0].position.z + 1.8);

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 320);
const cameraOffset = new THREE.Vector3(0, 29, 24);
const cameraFocus = new THREE.Vector3(0, 0, 0);
const desiredCameraPosition = new THREE.Vector3();
let cameraLocked = true;
camera.position.copy(cameraOffset);
camera.lookAt(cameraFocus);

const cameraBoundsRaycaster = new THREE.Raycaster();
const cameraBoundsGround = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const cameraFrustumCorners = [
  new THREE.Vector2(-1, -1),
  new THREE.Vector2(-1, 1),
  new THREE.Vector2(1, -1),
  new THREE.Vector2(1, 1)
];

function calculateCameraFocusBounds() {
  // Project the four viewport corners onto the ground from the actual camera angle.
  const boundsCamera = camera.clone();
  boundsCamera.position.copy(cameraOffset);
  boundsCamera.lookAt(0, 0, 0);
  boundsCamera.updateMatrixWorld(true);

  let minViewX = Infinity;
  let maxViewX = -Infinity;
  let minViewZ = Infinity;
  let maxViewZ = -Infinity;

  for (const corner of cameraFrustumCorners) {
    cameraBoundsRaycaster.setFromCamera(corner, boundsCamera);
    const groundPoint = cameraBoundsRaycaster.ray.intersectPlane(
      cameraBoundsGround,
      new THREE.Vector3()
    );
    if (!groundPoint) {
      return { minX: 0, maxX: 0, minZ: 0, maxZ: 0 };
    }
    minViewX = Math.min(minViewX, groundPoint.x);
    maxViewX = Math.max(maxViewX, groundPoint.x);
    minViewZ = Math.min(minViewZ, groundPoint.z);
    maxViewZ = Math.max(maxViewZ, groundPoint.z);
  }

  const fitAxis = (mapMin: number, mapMax: number, viewMin: number, viewMax: number) => {
    const min = mapMin - viewMin;
    const max = mapMax - viewMax;
    // If the viewport is larger than the playable area, keep it centered on that axis.
    if (min > max) {
      const center = (min + max) / 2;
      return { min: center, max: center };
    }
    return { min, max };
  };

  const x = fitAxis(PLAYFIELD_BOUNDS.minX, PLAYFIELD_BOUNDS.maxX, minViewX, maxViewX);
  const z = fitAxis(PLAYFIELD_BOUNDS.minZ, PLAYFIELD_BOUNDS.maxZ, minViewZ, maxViewZ);
  return { minX: x.min, maxX: x.max, minZ: z.min, maxZ: z.max };
}

let cameraFocusBounds = calculateCameraFocusBounds();

let renderer: THREE.WebGLRenderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'low-power' });
} catch {
  app.innerHTML = '<div style="padding:40px;color:#ddd">Не удалось создать WebGL2 renderer. Для этого прототипа требуется браузер и видеокарта с поддержкой WebGL2.</div>';
  throw new Error('WebGL2 renderer unavailable');
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = false;
renderer.outputColorSpace = THREE.SRGBColorSpace;
app.prepend(renderer.domElement);
renderer.domElement.addEventListener('contextmenu', (event) => event.preventDefault());
// Free-camera input uses Pointer Lock plus a bounded virtual cursor.
const edgePanPointer = { x: window.innerWidth / 2, y: window.innerHeight / 2, inside: false, locked: false };
const gameCursor = document.createElement('div');
gameCursor.className = 'game-cursor';
gameCursor.setAttribute('aria-hidden', 'true');
gameCursor.hidden = true;
app.append(gameCursor);

function updateGameCursor() {
  const rect = renderer.domElement.getBoundingClientRect();
  gameCursor.style.left = `${rect.left + edgePanPointer.x}px`;
  gameCursor.style.top = `${rect.top + edgePanPointer.y}px`;
}

function requestGamePointerLock() {
  if (document.pointerLockElement === renderer.domElement) return;
  try {
    // The DOM typings currently expose a void return; failures are reported by
    // the pointerlockerror event handled below.
    renderer.domElement.requestPointerLock();
  } catch {
    // Browsers that deny pointer lock retain ordinary in-viewport edge-pan.
    edgePanPointer.locked = false;
    gameCursor.hidden = true;
    renderer.domElement.classList.remove('pointer-locked');
  }
}

document.addEventListener('pointermove', (event) => {
  if (document.pointerLockElement === renderer.domElement) return;
  const rect = renderer.domElement.getBoundingClientRect();
  edgePanPointer.x = THREE.MathUtils.clamp(event.clientX - rect.left, 0, rect.width);
  edgePanPointer.y = THREE.MathUtils.clamp(event.clientY - rect.top, 0, rect.height);
  edgePanPointer.inside =
    event.clientX >= rect.left && event.clientX <= rect.right &&
    event.clientY >= rect.top && event.clientY <= rect.bottom;
  updateGameCursor();
});

document.addEventListener('mousemove', (event) => {
  if (document.pointerLockElement !== renderer.domElement) return;
  const rect = renderer.domElement.getBoundingClientRect();
  edgePanPointer.x = THREE.MathUtils.clamp(edgePanPointer.x + event.movementX, 0, rect.width);
  edgePanPointer.y = THREE.MathUtils.clamp(edgePanPointer.y + event.movementY, 0, rect.height);
  edgePanPointer.inside = true;
  updateGameCursor();
});

document.addEventListener('pointerlockchange', () => {
  edgePanPointer.locked = document.pointerLockElement === renderer.domElement;
  edgePanPointer.inside = edgePanPointer.locked || edgePanPointer.inside;
  gameCursor.hidden = !edgePanPointer.locked;
  renderer.domElement.classList.toggle('pointer-locked', edgePanPointer.locked);
  updateGameCursor();
  if (hint) {
    hint.textContent = edgePanPointer.locked
      ? 'Свободный обзор · веди виртуальный курсор к краю · Esc — освободить мышь'
      : 'ПКМ — перемещение · ПРОБЕЛ — удар · C / кнопка — режим камеры · края экрана — обзор карты';
  }
});

document.addEventListener('pointerlockerror', () => {
  edgePanPointer.locked = false;
  gameCursor.hidden = true;
  renderer.domElement.classList.remove('pointer-locked');
});

document.addEventListener('keydown', (event) => {
  if (event.code === 'Escape' && document.pointerLockElement === renderer.domElement) {
    document.exitPointerLock();
  }
});

window.addEventListener('mouseleave', () => {
  if (!edgePanPointer.locked) edgePanPointer.inside = false;
});
window.addEventListener('blur', () => {
  edgePanPointer.inside = false;
});

const mat = (color: number, roughness = 1) => new THREE.MeshStandardMaterial({ color, roughness });

const ambient = new THREE.HemisphereLight(0xb9c9b0, 0x34372c, 1.55);
scene.add(ambient);
const sun = new THREE.DirectionalLight(0xffe6bd, 1.35);
sun.position.set(-10, 22, 8);
scene.add(sun);

const mapScene = buildMapScene(scene);
const mapColliders = mapScene.colliders;
const shrineLight = mapScene.shrineLight;

// Player placeholder.
const player = new THREE.Group();
const heroBodyMat = mat(0x555044);
const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.48, 0.85, 3, 6), heroBodyMat);
body.position.y = 0.95;
player.add(body);
const hood = new THREE.Mesh(new THREE.SphereGeometry(0.38, 7, 6), mat(0x252822));
hood.position.set(0, 1.78, 0.08);
player.add(hood);
const axe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.15, 0.16), mat(0x716044));
axe.position.set(0.62, 1.05, 0);
axe.rotation.z = -0.3;
player.add(axe);
const selection = new THREE.Mesh(new THREE.RingGeometry(0.68, 0.82, 24), new THREE.MeshBasicMaterial({ color: 0xd5c18b, side: THREE.DoubleSide }));
selection.rotation.x = -Math.PI / 2;
selection.position.y = 0.025;
player.add(selection);
player.position.copy(heroSpawn);
scene.add(player);
cameraFocus.copy(player.position);
camera.position.set(player.position.x + cameraOffset.x, cameraOffset.y, player.position.z + cameraOffset.z);
camera.lookAt(cameraFocus);

const cameraButton = document.querySelector<HTMLButtonElement>('#cameraMode');
function updateCameraButton() {
  if (!cameraButton) return;
  cameraButton.textContent = cameraLocked ? 'КАМЕРА: НА ГЕРОЕ' : 'КАМЕРА: СВОБОДНАЯ';
  cameraButton.setAttribute('aria-pressed', String(cameraLocked));
  cameraButton.title = cameraLocked
    ? 'Камера следует за героем. Нажми, чтобы включить обзор карты и захватить курсор.'
    : 'Свободный обзор. Курсор у границы прокручивает карту; Esc освобождает мышь, C возвращает камеру к герою.';
}
function toggleCameraMode() {
  // The locked follow loop eases the focus back to the hero without snapping the view.
  cameraLocked = !cameraLocked;
  updateCameraButton();
  if (cameraLocked) {
    if (document.pointerLockElement === renderer.domElement) document.exitPointerLock();
  } else {
    const rect = renderer.domElement.getBoundingClientRect();
    edgePanPointer.x = rect.width / 2;
    edgePanPointer.y = rect.height / 2;
    edgePanPointer.inside = true;
    updateGameCursor();
    requestGamePointerLock();
  }
}
cameraButton?.addEventListener('click', toggleCameraMode);
window.addEventListener('keydown', (event) => {
  if (event.code === 'KeyC' && !event.repeat) toggleCameraMode();
});
updateCameraButton();

// Enemy camp target.
const enemy = new THREE.Group();
const enemyBodyMat = new THREE.MeshStandardMaterial({ color: 0x34483d, roughness: 0.9, emissive: 0x000000 });
const enemyBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.55, 0.8, 3, 6), enemyBodyMat);
enemyBody.position.y = 0.9;
enemy.add(enemyBody);
const enemyHead = new THREE.Mesh(new THREE.SphereGeometry(0.36, 7, 6), mat(0x20271f));
enemyHead.position.set(0, 1.65, 0.05);
enemy.add(enemyHead);
const enemyGlow = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 5), new THREE.MeshBasicMaterial({ color: 0xc36a43 }));
enemyGlow.position.set(0.17, 1.7, 0.31);
enemy.add(enemyGlow);
const enemyLight = new THREE.PointLight(0x9b6244, 1.2, 5, 2);
enemyLight.position.set(0, 1.6, 0);
enemy.add(enemyLight);
enemy.position.copy(enemySpawn);
scene.add(enemy);

const heroCombat = createCombatant({
  maxHealth: 100, health: 100, attackDamage: 24,
  attackRange: 2.35, attackCooldown: 0.85, moveSpeed: 4.2, armor: 8
});
const enemyCombat = createCombatant({
  maxHealth: 140, health: 140, attackDamage: 9,
  attackRange: 1.75, attackCooldown: 1.25, moveSpeed: 1.15, armor: 4
});
const healthLabel = document.querySelector('.stats span');
const hint = document.querySelector('.hint');
const objective = document.querySelector('.objective');
let enemyRespawnTimer = 0;
let heroRespawnTimer = 0;
let attackFlashTimer = 0;
let enemyHitTimer = 0;

const heroRange = new THREE.Mesh(
  new THREE.RingGeometry(heroCombat.stats.attackRange - 0.045, heroCombat.stats.attackRange, 48),
  new THREE.MeshBasicMaterial({ color: 0xf0c66f, side: THREE.DoubleSide, transparent: true, opacity: 0.72, depthWrite: false })
);
heroRange.rotation.x = -Math.PI / 2;
heroRange.position.y = 0.045;
heroRange.visible = true;
player.add(heroRange);
const enemyRange = new THREE.Mesh(
  new THREE.RingGeometry(enemyCombat.stats.attackRange - 0.04, enemyCombat.stats.attackRange, 40),
  new THREE.MeshBasicMaterial({ color: 0xd66a52, side: THREE.DoubleSide, transparent: true, opacity: 0.58, depthWrite: false })
);
enemyRange.rotation.x = -Math.PI / 2;
enemyRange.position.y = 0.04;
enemyRange.visible = true;
enemy.add(enemyRange);

// A short, visible weapon sweep when the hero lands a hit.
const slash = new THREE.Mesh(
  new THREE.TorusGeometry(0.92, 0.075, 5, 18, Math.PI * 1.15),
  new THREE.MeshBasicMaterial({ color: 0xffd18a, transparent: true, opacity: 0.95 })
);
slash.position.set(0.85, 1.25, 0.25);
slash.rotation.set(0.2, 0, -0.55);
slash.visible = false;
player.add(slash);

function updateCombatHud() {
  if (healthLabel) {
    const healthPercent = THREE.MathUtils.clamp(
      heroCombat.stats.health / heroCombat.stats.maxHealth,
      0,
      1
    ) * 100;
    healthLabel.innerHTML = `Здоровье <em></em> ${Math.ceil(heroCombat.stats.health)} / ${heroCombat.stats.maxHealth} · дальность удара ${heroCombat.stats.attackRange.toFixed(1)}`;
    healthLabel.querySelector<HTMLElement>('em')?.style.setProperty('--health-fill', `${healthPercent}%`);
  }
  if (hint) hint.textContent = !heroCombat.alive
    ? `Герой пал · возрождение через ${Math.max(0, heroRespawnTimer).toFixed(1)} сек.`
    : enemyCombat.alive
      ? `Лесная нечисть: ${Math.ceil(enemyCombat.stats.health)} / ${enemyCombat.stats.maxHealth} HP · ПКМ — движение · ПРОБЕЛ — удар`
      : 'Противник повержен · возродится через несколько секунд';
}
updateCombatHud();

window.addEventListener('keydown', (event) => {
  if (event.code !== 'Space' || event.repeat) return;
  event.preventDefault();
  if (!heroCombat.alive) return;
  const distance = player.position.distanceTo(enemy.position);
  if (!canAttack(heroCombat, enemyCombat, distance)) {
    if (hint) hint.textContent = 'Подойди ближе: радиус удара показан золотым кольцом';
    return;
  }
  beginAttack(heroCombat);
  dealPhysicalDamage(enemyCombat, heroCombat.stats.attackDamage);
  slash.visible = true;
  attackFlashTimer = 0.2;
  enemyBodyMat.emissive.setHex(0x8c321f);
  enemyHitTimer = 0.18;
  if (!enemyCombat.alive) {
    enemy.visible = false;
    enemyRespawnTimer = 5;
  }
  updateCombatHud();
});

const destinationMarker = new THREE.Mesh(
  new THREE.RingGeometry(0.35, 0.48, 24),
  new THREE.MeshBasicMaterial({ color: 0xe4c17b, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
);
destinationMarker.rotation.x = -Math.PI / 2;
destinationMarker.position.y = 0.055;
destinationMarker.visible = false;
scene.add(destinationMarker);

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const target = new THREE.Vector3();
const moveDirection = new THREE.Vector3();
let moving = false;
let route: NavigationPoint[] = [];
let routeIndex = 0;
let movementStallTime = 0;
const movementStallLimit = 0.75;
const heroRadius = 0.62;
const enemyRadius = 0.68;

function collides(x: number, z: number, radius: number, ignoreEnemy = false): boolean {
  if (x < PLAYFIELD_BOUNDS.minX || x > PLAYFIELD_BOUNDS.maxX || z < PLAYFIELD_BOUNDS.minZ || z > PLAYFIELD_BOUNDS.maxZ) return true;
  if (isRiverBlocked({ x, z }, radius)) return true;
  for (const obstacle of mapColliders) {
    const dx = x - obstacle.x;
    const dz = z - obstacle.z;
    if (dx * dx + dz * dz < (radius + obstacle.r) ** 2) return true;
  }
  if (!ignoreEnemy && enemyCombat.alive) {
    const dx = x - enemy.position.x;
    const dz = z - enemy.position.z;
    if (dx * dx + dz * dz < (radius + enemyRadius) ** 2) return true;
  }
  return false;
}

renderer.domElement.addEventListener('pointerdown', (event) => {
  if (event.button !== 2) return;
  event.preventDefault();
  const rect = renderer.domElement.getBoundingClientRect();
  const cursorX = edgePanPointer.locked ? edgePanPointer.x : event.clientX - rect.left;
  const cursorY = edgePanPointer.locked ? edgePanPointer.y : event.clientY - rect.top;
  pointer.x = (cursorX / rect.width) * 2 - 1;
  pointer.y = -(cursorY / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hit = new THREE.Vector3();
  if (raycaster.ray.intersectPlane(groundPlane, hit) && heroCombat.alive) {
    const destination = {
      x: THREE.MathUtils.clamp(hit.x, PLAYFIELD_BOUNDS.minX + 1.5, PLAYFIELD_BOUNDS.maxX - 1.5),
      z: THREE.MathUtils.clamp(hit.z, PLAYFIELD_BOUNDS.minZ + 1.5, PLAYFIELD_BOUNDS.maxZ - 1.5)
    };
    route = findPath(
      { x: player.position.x, z: player.position.z },
      destination,
      PLAYFIELD_BOUNDS,
      // Inflate obstacles by half a cell diagonal so segments between grid centers stay clear.
      (x, z) => collides(x, z, heroRadius + Math.SQRT1_2 * 0.375),
      0.75
    );
    routeIndex = 0;
    if (route.length) {
      const endpoint = route[route.length - 1];
      target.set(endpoint.x, 0, endpoint.z);
      destinationMarker.position.set(endpoint.x, 0.055, endpoint.z);
      destinationMarker.visible = true;
      movementStallTime = 0;
      moving = true;
    } else {
      moving = false;
      destinationMarker.visible = false;
      if (hint) hint.textContent = 'Не удалось найти свободный путь к этой точке.';
    }
  }
});

const clock = new THREE.Clock();
let worldTime = 0;
const dayDuration = 180;
const daylight = new THREE.Color(0x536451);
const night = new THREE.Color(0x101715);
const dayFog = new THREE.Color(0x536451);
const nightFog = new THREE.Color(0x101715);
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  worldTime = (worldTime + dt) % dayDuration;
  const cycle = (Math.cos((worldTime / dayDuration) * Math.PI * 2) + 1) / 2;
  const nightFactor = 1 - cycle;
  backgroundColor.copy(night).lerp(daylight, cycle);
  scene.fog!.color.copy(nightFog).lerp(dayFog, cycle);
  ambient.intensity = 0.48 + cycle * 1.05;
  sun.intensity = 0.12 + cycle * 1.28;
  shrineLight.intensity = 1.6 + nightFactor * 1.5;
  enemyLight.intensity = 0.8 + nightFactor * 0.9;
  if (objective) objective.innerHTML = `Лесные угодья <i></i> ${cycle > 0.42 ? 'День' : 'Ночь'}`;

  tickCombatant(heroCombat, dt);
  tickCombatant(enemyCombat, dt);
  if (attackFlashTimer > 0) {
    attackFlashTimer -= dt;
    if (attackFlashTimer <= 0) slash.visible = false;
  }
  if (enemyHitTimer > 0) {
    enemyHitTimer -= dt;
    if (enemyHitTimer <= 0) enemyBodyMat.emissive.setHex(0x000000);
  }

  if (!heroCombat.alive) {
    moving = false;
    movementStallTime = 0;
    destinationMarker.visible = false;
    heroRespawnTimer -= dt;
    if (heroRespawnTimer <= 0) {
      restoreHealth(heroCombat);
      player.position.copy(heroSpawn);
      player.visible = true;
      updateCombatHud();
    }
  }

  if (!enemyCombat.alive) {
    enemyRespawnTimer -= dt;
    if (enemyRespawnTimer <= 0) {
      restoreHealth(enemyCombat);
      enemy.visible = true;
      enemy.position.copy(enemySpawn);
      updateCombatHud();
    }
  } else if (heroCombat.alive) {
    const toHero = new THREE.Vector3().subVectors(player.position, enemy.position);
    toHero.y = 0;
    const enemyDistance = toHero.length();
    if (enemyDistance > enemyCombat.stats.attackRange * 0.9) {
      toHero.normalize();
      const nextX = enemy.position.x + toHero.x * enemyCombat.stats.moveSpeed * dt;
      const nextZ = enemy.position.z + toHero.z * enemyCombat.stats.moveSpeed * dt;
      if (!collides(nextX, enemy.position.z, enemyRadius, true)) enemy.position.x = nextX;
      if (!collides(enemy.position.x, nextZ, enemyRadius, true)) enemy.position.z = nextZ;
      enemy.rotation.y = Math.atan2(toHero.x, toHero.z);
    } else if (canAttack(enemyCombat, heroCombat, enemyDistance)) {
      beginAttack(enemyCombat);
      dealPhysicalDamage(heroCombat, enemyCombat.stats.attackDamage);
      if (!heroCombat.alive) {
        heroRespawnTimer = 4;
        player.visible = false;
        moving = false;
        destinationMarker.visible = false;
      }
      updateCombatHud();
    }
  }

  if (moving && heroCombat.alive) {
    const waypoint = route[routeIndex];
    if (!waypoint) {
      moving = false;
      destinationMarker.visible = false;
    } else {
    target.set(waypoint.x, 0, waypoint.z);
    moveDirection.subVectors(target, player.position);
    moveDirection.y = 0;
    const distance = moveDirection.length();
    if (distance < 0.18) {
      routeIndex += 1;
      movementStallTime = 0;
      if (routeIndex >= route.length) {
        moving = false;
        destinationMarker.visible = false;
      }
    } else {
      moveDirection.normalize();
      const step = Math.min(heroCombat.stats.moveSpeed * dt, distance);
      const nextX = player.position.x + moveDirection.x * step;
      const nextZ = player.position.z + moveDirection.z * step;
      if (!collides(nextX, player.position.z, heroRadius)) player.position.x = nextX;
      if (!collides(player.position.x, nextZ, heroRadius)) player.position.z = nextZ;
      player.rotation.y = Math.atan2(moveDirection.x, moveDirection.z);

      const nextWaypoint = route[routeIndex];
      const remainingDistance = nextWaypoint
        ? Math.hypot(nextWaypoint.x - player.position.x, nextWaypoint.z - player.position.z)
        : 0;
      if (remainingDistance < distance - 0.001) {
        movementStallTime = 0;
      } else {
        movementStallTime += dt;
      }

      if (movementStallTime >= movementStallLimit) {
        moving = false;
        movementStallTime = 0;
        destinationMarker.visible = false;
        if (hint) hint.textContent = 'Путь преграждён. Выбери точку с другой стороны препятствия.';
      }
    }
    }
  }
  if (cameraLocked) {
    const followPoint = new THREE.Vector3(player.position.x, 0, player.position.z);
    cameraFocus.lerp(followPoint, 1 - Math.exp(-dt * 7));
  } else if (edgePanPointer.inside) {
    const rect = renderer.domElement.getBoundingClientRect();
    const edgeMargin = 34;
    let panX = 0;
    let panZ = 0;
    if (edgePanPointer.x < edgeMargin) panX -= 1;
    if (edgePanPointer.x > rect.width - edgeMargin) panX += 1;
    if (edgePanPointer.y < edgeMargin) panZ -= 1;
    if (edgePanPointer.y > rect.height - edgeMargin) panZ += 1;
    const panLength = Math.hypot(panX, panZ);
    if (panLength > 0) {
      const edgePanSpeed = 24;
      cameraFocus.x += (panX / panLength) * edgePanSpeed * dt;
      cameraFocus.z += (panZ / panLength) * edgePanSpeed * dt;
    }
  }
  cameraFocus.x = THREE.MathUtils.clamp(cameraFocus.x, cameraFocusBounds.minX, cameraFocusBounds.maxX);
  cameraFocus.z = THREE.MathUtils.clamp(cameraFocus.z, cameraFocusBounds.minZ, cameraFocusBounds.maxZ);
  desiredCameraPosition.copy(cameraFocus).add(cameraOffset);
  camera.position.lerp(desiredCameraPosition, 1 - Math.exp(-dt * 7));
  camera.lookAt(cameraFocus);

  renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  cameraFocusBounds = calculateCameraFocusBounds();
  renderer.setSize(window.innerWidth, window.innerHeight);
  const rect = renderer.domElement.getBoundingClientRect();
  edgePanPointer.x = THREE.MathUtils.clamp(edgePanPointer.x, 0, rect.width);
  edgePanPointer.y = THREE.MathUtils.clamp(edgePanPointer.y, 0, rect.height);
  updateGameCursor();
});
