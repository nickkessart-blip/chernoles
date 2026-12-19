import * as THREE from 'three';
import './style.css';
import { beginAttack, canAttack, createCombatant, dealPhysicalDamage, restoreHealth, tickCombatant } from './game/combat';

const app = document.querySelector<HTMLDivElement>('#app')!;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x101715);
scene.fog = new THREE.FogExp2(0x101715, 0.027);

const camera = new THREE.OrthographicCamera(-18, 18, 12, -12, 0.1, 120);
camera.position.set(22, 27, 22);
camera.lookAt(0, 0, 0);

let renderer: THREE.WebGLRenderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'low-power' });
} catch {
  app.innerHTML = '<div style="padding:40px;color:#ddd">Не удалось создать WebGL2 renderer. Для этого прототипа требуется браузер и видеокарта с поддержкой WebGL2.</div>';
  throw new Error('WebGL2 renderer unavailable');
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = false;
renderer.outputColorSpace = THREE.SRGBColorSpace;
app.prepend(renderer.domElement);

scene.add(new THREE.HemisphereLight(0x8c9a91, 0x17130f, 1.35));
const moon = new THREE.DirectionalLight(0xb5c4c0, 1.1);
moon.position.set(-8, 18, 7);
scene.add(moon);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(90, 90),
  new THREE.MeshStandardMaterial({ color: 0x252b25, roughness: 1 })
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.08;
scene.add(ground);

const path = new THREE.Mesh(
  new THREE.PlaneGeometry(8, 58),
  new THREE.MeshStandardMaterial({ color: 0x39352d, roughness: 1 })
);
path.rotation.x = -Math.PI / 2;
path.position.set(0, -0.045, 0);
scene.add(path);

const mat = (color: number, roughness = 1) => new THREE.MeshStandardMaterial({ color, roughness });
const trunkMat = mat(0x30251e);
const pineMat = mat(0x17231e);
const deadMat = mat(0x77766b);
const stoneMat = mat(0x454943);
const rootMat = mat(0x29251d);

function addTree(x: number, z: number, dead = false, scale = 1) {
  const group = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 3.2, 5), dead ? deadMat : trunkMat);
  trunk.position.y = 1.6;
  group.add(trunk);
  if (dead) {
    for (let i = 0; i < 4; i++) {
      const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 1.7, 4), deadMat);
      branch.position.set((i % 2 ? 1 : -1) * 0.45, 2.4 + i * 0.12, (i < 2 ? 1 : -1) * 0.2);
      branch.rotation.z = (i % 2 ? -1 : 1) * 0.75;
      group.add(branch);
    }
  } else {
    for (let i = 0; i < 3; i++) {
      const crown = new THREE.Mesh(new THREE.ConeGeometry(1.35 - i * 0.18, 2.7, 6), pineMat);
      crown.position.y = 2.2 + i * 0.95;
      group.add(crown);
    }
  }
  group.position.set(x, 0, z);
  group.scale.setScalar(scale);
  scene.add(group);
}

function addStone(x: number, z: number, scale = 1) {
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.8, 0), stoneMat);
  rock.position.set(x, 0.45 * scale, z);
  rock.scale.set(1.1 * scale, 0.75 * scale, 0.9 * scale);
  scene.add(rock);
}

for (let i = 0; i < 18; i++) {
  const z = -22 + i * 2.6;
  addTree(-9 - (i % 3) * 1.5, z, i % 5 === 0, 0.85 + (i % 4) * 0.12);
  addTree(9 + (i % 4) * 1.2, z + 0.7, i % 6 === 0, 0.9 + (i % 3) * 0.16);
}
for (let i = 0; i < 16; i++) {
  addStone(-6 + (i % 4) * 3.8, -15 + Math.floor(i / 4) * 9, 0.55 + (i % 3) * 0.18);
}

// Ruined roadside shrine placeholder
const shrine = new THREE.Group();
const altar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.55, 1.2), mat(0x38342c));
altar.position.y = 0.28;
shrine.add(altar);
const idol = new THREE.Mesh(new THREE.ConeGeometry(0.62, 2.1, 5), mat(0x332a23));
idol.position.y = 1.55;
shrine.add(idol);
const candle = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 5), new THREE.MeshBasicMaterial({ color: 0xd18a43 }));
candle.position.set(0.75, 0.9, 0.1);
shrine.add(candle);
shrine.position.set(5.2, 0, -5);
scene.add(shrine);

// Player placeholder: dark cloak body, hood and weapon.
const player = new THREE.Group();
const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.48, 0.85, 3, 6), mat(0x35312b));
body.position.y = 0.95;
player.add(body);
const hood = new THREE.Mesh(new THREE.SphereGeometry(0.38, 7, 6), mat(0x171817));
hood.position.set(0, 1.78, 0.08);
player.add(hood);
const axe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.15, 0.16), mat(0x51483a));
axe.position.set(0.62, 1.05, 0);
axe.rotation.z = -0.3;
player.add(axe);
const selection = new THREE.Mesh(new THREE.RingGeometry(0.68, 0.82, 24), new THREE.MeshBasicMaterial({ color: 0x9b8a5c, side: THREE.DoubleSide }));
selection.rotation.x = -Math.PI / 2;
selection.position.y = 0.025;
player.add(selection);
player.position.set(-2.2, 0, 5);
scene.add(player);

// First hostile target: a low-poly forest revenant placeholder.
const enemy = new THREE.Group();
const enemyBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.55, 0.8, 3, 6), mat(0x26302b));
enemyBody.position.y = 0.9;
enemy.add(enemyBody);
const enemyHead = new THREE.Mesh(new THREE.SphereGeometry(0.36, 7, 6), mat(0x111815));
enemyHead.position.set(0, 1.65, 0.05);
enemy.add(enemyHead);
const enemyGlow = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 5), new THREE.MeshBasicMaterial({ color: 0x9d4b37 }));
enemyGlow.position.set(0.17, 1.7, 0.31);
enemy.add(enemyGlow);
const enemyRing = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.84, 24), new THREE.MeshBasicMaterial({ color: 0x713b32, side: THREE.DoubleSide }));
enemyRing.rotation.x = -Math.PI / 2;
enemyRing.position.y = 0.025;
enemy.add(enemyRing);
enemy.position.set(2.2, 0, -2.2);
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
let enemyRespawnTimer = 0;
let heroRespawnTimer = 0;
let heroAttackFlash = 0;
const heroSpawn = new THREE.Vector3(-2.2, 0, 5);
function updateCombatHud() {
  if (healthLabel) healthLabel.textContent = `Здоровье ${Math.ceil(heroCombat.stats.health)} / ${heroCombat.stats.maxHealth}`;
  if (hint) hint.textContent = !heroCombat.alive
    ? `Герой пал · возрождение через ${Math.max(0, heroRespawnTimer).toFixed(1)} сек.`
    : enemyCombat.alive
      ? `Нечисть: ${Math.ceil(enemyCombat.stats.health)} / ${enemyCombat.stats.maxHealth} HP · ПРОБЕЛ — удар`
      : 'Противник повержен · возродится через несколько секунд';
}
updateCombatHud();

window.addEventListener('keydown', (event) => {
  if (event.code !== 'Space' || event.repeat) return;
  event.preventDefault();
  if (!heroCombat.alive) return;
  const distance = player.position.distanceTo(enemy.position);
  if (!canAttack(heroCombat, enemyCombat, distance)) {
    if (hint) hint.textContent = 'Подойди ближе к нечисти, чтобы ударить';
    return;
  }
  beginAttack(heroCombat);
  dealPhysicalDamage(enemyCombat, heroCombat.stats.attackDamage);
  if (!enemyCombat.alive) {
    enemy.visible = false;
    enemyRespawnTimer = 5;
  }
  updateCombatHud();
});


const destinationMarker = new THREE.Mesh(
  new THREE.RingGeometry(0.35, 0.48, 24),
  new THREE.MeshBasicMaterial({ color: 0xb9a16d, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
);
destinationMarker.rotation.x = -Math.PI / 2;
destinationMarker.position.y = 0.035;
destinationMarker.visible = false;
scene.add(destinationMarker);

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const target = new THREE.Vector3();
const moveDirection = new THREE.Vector3();
let moving = false;

renderer.domElement.addEventListener('pointerdown', (event) => {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hit = new THREE.Vector3();
  if (raycaster.ray.intersectPlane(groundPlane, hit)) {
    target.set(THREE.MathUtils.clamp(hit.x, -15, 15), 0, THREE.MathUtils.clamp(hit.z, -22, 22));
    destinationMarker.position.set(target.x, 0.035, target.z);
    destinationMarker.visible = true;
    moving = heroCombat.alive;
  }
});

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  tickCombatant(heroCombat, dt);
  tickCombatant(enemyCombat, dt);
  if (heroAttackFlash > 0) heroAttackFlash -= dt;
  if (!heroCombat.alive) {
    moving = false;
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
      enemyCombat.stats.health = enemyCombat.stats.maxHealth;
      enemyCombat.alive = true;
      enemy.visible = true;
      enemy.position.set(2.2, 0, -2.2);
      updateCombatHud();
    }
  } else if (heroCombat.alive) {
    const toHero = new THREE.Vector3().subVectors(player.position, enemy.position);
    toHero.y = 0;
    const enemyDistance = toHero.length();
    if (enemyDistance > enemyCombat.stats.attackRange * 0.9) {
      toHero.normalize();
      enemy.position.addScaledVector(toHero, enemyCombat.stats.moveSpeed * dt);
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
    moveDirection.subVectors(target, player.position);
    moveDirection.y = 0;
    const distance = moveDirection.length();
    if (distance < 0.12) {
      moving = false;
      destinationMarker.visible = false;
    } else {
      moveDirection.normalize();
      player.position.addScaledVector(moveDirection, Math.min(heroCombat.stats.moveSpeed * dt, distance));
      player.rotation.y = Math.atan2(moveDirection.x, moveDirection.z);
    }
  }
  renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
  const aspect = window.innerWidth / window.innerHeight;
  const frustumHeight = 24;
  camera.left = -frustumHeight * aspect / 2;
  camera.right = frustumHeight * aspect / 2;
  camera.top = frustumHeight / 2;
  camera.bottom = -frustumHeight / 2;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
