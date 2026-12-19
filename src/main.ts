import * as THREE from 'three';
import './style.css';
import { beginAttack, createCombatant, dealPhysicalDamage, restoreHealth, tickCombatant } from './game/combat';
import { findPath, type NavigationPoint } from './game/navigation';
import { LANES, MAP_BASES, MAP_BOUNDS, NEUTRAL_CAMPS, OBJECTIVE_SITES, WATCH_SITES, RIVER_PATH, getBaseHeroSpawnPosition, getPointOnPolyline, isRiverBlocked, type LaneId, type TeamId } from './game/map-layout';
import { buildClassicMap, type StructureState } from './game/map-scene';
import { createCreepVisualGeometries } from './game/creep-visuals';
import { INVENTORY_CAPACITY, SHOP_ITEMS, STARTING_GOLD, accruePassiveGold, canPurchaseAtDistance, getShopItem, purchaseShopItem, type ItemCategory, type ItemId } from './game/shop';
import { createGameAudio } from './game/audio';
import { attachKayKitHeroRig, type AnimatedHeroRig } from './game/character-assets';
import { advanceLaneProgress, calculateCreepRewards, createWaveComposition, getCreepBuildingDamage, isStructureVulnerable, type CreepRole } from './game/moba-rules';
interface CreepUnit {
  team:TeamId;laneId:LaneId;role:CreepRole;slot:number;progress:number;x:number;z:number;
  health:number;maxHealth:number;damage:number;range:number;cooldown:number;attackTimer:number;attackAnimation:number;speed:number;
  bounty:number;experience:number;active:boolean;
}
type ProjectileTarget =
  | {kind:'creep';unit:CreepUnit}
  | {kind:'hero';team:TeamId}
  | {kind:'building';building:StructureState};
interface Projectile { team:TeamId;target:ProjectileTarget;damage:number;speed:number;mesh:THREE.Group; }
interface HitEffect { mesh:THREE.Mesh;material:THREE.MeshBasicMaterial;remaining:number;duration:number;ground:boolean;startScale:number;endScale:number; }
const app=document.querySelector<HTMLDivElement>('#app')!;
const scene=new THREE.Scene();
scene.background=new THREE.Color(0x0d1712);
scene.fog=new THREE.Fog(0x111a14,86,164);
const camera=new THREE.PerspectiveCamera(42,window.innerWidth/window.innerHeight,.1,320);
const baseCameraOffset=new THREE.Vector3(0,29,24);
let cameraZoom=1;
const cameraOffset=baseCameraOffset.clone();
const cameraFocus=new THREE.Vector3(MAP_BASES.southwest.position.x,0,MAP_BASES.southwest.position.z);
const cameraFollowTarget=new THREE.Vector3();
const minimapGroundScratch=new THREE.Vector3();
let cameraDragging=false;
let lastCameraPointer={x:0,y:0};
const desiredCameraPosition=new THREE.Vector3();
let cameraLocked=true;
camera.position.copy(cameraFocus).add(cameraOffset);camera.lookAt(cameraFocus);

const frustumRaycaster=new THREE.Raycaster();
const cameraGroundPlane=new THREE.Plane(new THREE.Vector3(0,1,0),0);
const frustumCorners=[new THREE.Vector2(-1,-1),new THREE.Vector2(1,-1),new THREE.Vector2(1,1),new THREE.Vector2(-1,1)];
function calculateCameraBounds(){
  const viewCamera=camera.clone();viewCamera.position.copy(cameraOffset);viewCamera.lookAt(0,0,0);viewCamera.updateMatrixWorld(true);
  let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
  for(const corner of frustumCorners){
    frustumRaycaster.setFromCamera(corner,viewCamera);
    const hit=frustumRaycaster.ray.intersectPlane(cameraGroundPlane,new THREE.Vector3());
    if(!hit)return {minX:0,maxX:0,minZ:0,maxZ:0};
    minX=Math.min(minX,hit.x);maxX=Math.max(maxX,hit.x);minZ=Math.min(minZ,hit.z);maxZ=Math.max(maxZ,hit.z);
  }
  const fit=(lo:number,hi:number,vlo:number,vhi:number)=>{
    const a=lo-vlo,b=hi-vhi;if(a>b){const c=(a+b)/2;return {min:c,max:c};}return {min:a,max:b};
  };
  const x=fit(MAP_BOUNDS.minX,MAP_BOUNDS.maxX,minX,maxX),z=fit(MAP_BOUNDS.minZ,MAP_BOUNDS.maxZ,minZ,maxZ);
  return {minX:x.min,maxX:x.max,minZ:z.min,maxZ:z.max};
}
let cameraBounds=calculateCameraBounds();
function setCameraZoom(value:number){
  cameraZoom=THREE.MathUtils.clamp(value,.72,1.55);
  cameraOffset.copy(baseCameraOffset).multiplyScalar(cameraZoom);
  cameraBounds=calculateCameraBounds();
  app.dataset.cameraZoom=cameraZoom.toFixed(2);
}
app.dataset.cameraZoom='1.00';
app.dataset.creepVisualRoles='melee,ranged,siege';

let renderer:THREE.WebGLRenderer;
try{renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:'low-power'});}
catch{
  app.innerHTML='<div style="padding:40px;color:#ddd">Для игры требуется браузер с поддержкой WebGL2.</div>';
  throw new Error('WebGL2 renderer unavailable');
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio,1));
renderer.setSize(window.innerWidth,window.innerHeight);
renderer.shadowMap.enabled=false;renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
app.prepend(renderer.domElement);
const worldHealthOverlay=document.createElement('canvas');
worldHealthOverlay.id='world-health-overlay';
worldHealthOverlay.className='world-health-overlay';
worldHealthOverlay.setAttribute('aria-hidden','true');
app.append(worldHealthOverlay);
const worldHealthContext=worldHealthOverlay.getContext('2d');
function resizeWorldHealthOverlay(){
  if(!worldHealthContext)return;
  const width=renderer.domElement.width||window.innerWidth;
  const height=renderer.domElement.height||window.innerHeight;
  if(worldHealthOverlay.width!==width)worldHealthOverlay.width=width;
  if(worldHealthOverlay.height!==height)worldHealthOverlay.height=height;
}
resizeWorldHealthOverlay();
renderer.domElement.addEventListener('contextmenu',event=>event.preventDefault());
renderer.domElement.addEventListener('wheel',event=>{
  event.preventDefault();
  if(event.deltaY!==0)setCameraZoom(cameraZoom*Math.exp(Math.sign(event.deltaY)*.12));
},{passive:false});
renderer.domElement.addEventListener('pointerdown',event=>{
  if(event.button!==1)return;
  event.preventDefault();cameraDragging=true;lastCameraPointer={x:event.clientX,y:event.clientY};
  if(cameraLocked){cameraLocked=false;updateCameraButton();}
  if(document.pointerLockElement===renderer.domElement)document.exitPointerLock();
});
document.addEventListener('pointermove',event=>{
  if(!cameraDragging)return;
  const dx=event.clientX-lastCameraPointer.x,dy=event.clientY-lastCameraPointer.y;
  lastCameraPointer={x:event.clientX,y:event.clientY};
  const scale=cameraOffset.y/Math.max(1,renderer.domElement.clientHeight)*1.65;
  cameraFocus.x-=dx*scale;cameraFocus.z+=dy*scale*1.25;
  app.dataset.cameraDragCount=String(Number(app.dataset.cameraDragCount||'0')+1);
});
document.addEventListener('pointerup',event=>{if(event.button===1)cameraDragging=false;});
document.addEventListener('pointercancel',()=>{cameraDragging=false;});

const hint=document.querySelector<HTMLDivElement>('#hint')!;
const cameraButton=document.querySelector<HTMLButtonElement>('#cameraMode')!;
const audioButton=document.querySelector<HTMLButtonElement>('#audioToggle')!;
const audio=createGameAudio(audioButton);
document.addEventListener('pointerdown',event=>{if((event.target as Element).closest('button'))audio.play('click');},{capture:true});
const cursorElement=document.createElement('div');
cursorElement.className='game-cursor';cursorElement.hidden=true;cursorElement.setAttribute('aria-hidden','true');app.append(cursorElement);
const cursor={x:window.innerWidth/2,y:window.innerHeight/2,inside:false,locked:false};
function updateCursor(){
  const r=renderer.domElement.getBoundingClientRect();
  cursorElement.style.left=(r.left+cursor.x)+'px';cursorElement.style.top=(r.top+cursor.y)+'px';
}
function requestPointer(){
  if(document.pointerLockElement===renderer.domElement)return;
  try{renderer.domElement.requestPointerLock();}
  catch{cursor.locked=false;cursorElement.hidden=true;renderer.domElement.classList.remove('pointer-locked');}
}
document.addEventListener('pointermove',event=>{
  if(document.pointerLockElement===renderer.domElement)return;
  const r=renderer.domElement.getBoundingClientRect();
  cursor.x=THREE.MathUtils.clamp(event.clientX-r.left,0,r.width);
  cursor.y=THREE.MathUtils.clamp(event.clientY-r.top,0,r.height);
  cursor.inside=event.clientX>=r.left&&event.clientX<=r.right&&event.clientY>=r.top&&event.clientY<=r.bottom;
  updateCursor();
});
document.addEventListener('mousemove',event=>{
  if(document.pointerLockElement!==renderer.domElement)return;
  const r=renderer.domElement.getBoundingClientRect();
  cursor.x=THREE.MathUtils.clamp(cursor.x+event.movementX,0,r.width);
  cursor.y=THREE.MathUtils.clamp(cursor.y+event.movementY,0,r.height);
  cursor.inside=true;updateCursor();
});
document.addEventListener('pointerlockchange',()=>{
  cursor.locked=document.pointerLockElement===renderer.domElement;
  cursor.inside=cursor.locked||cursor.inside;
  cursorElement.hidden=!cursor.locked;
  renderer.domElement.classList.toggle('pointer-locked',cursor.locked);
  updateCursor();updateHint();
});
document.addEventListener('pointerlockerror',()=>{
  cursor.locked=false;cursorElement.hidden=true;renderer.domElement.classList.remove('pointer-locked');
});
document.addEventListener('keydown',event=>{
  if(event.code==='Escape'&&document.pointerLockElement===renderer.domElement)document.exitPointerLock();
});
window.addEventListener('blur',()=>{cursor.inside=false;});
window.addEventListener('mouseleave',()=>{if(!cursor.locked)cursor.inside=false;});

const mat=(color:number,roughness=1,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
scene.add(new THREE.HemisphereLight(0xb9cbbd,0x1c2a20,1.4));
const sun=new THREE.DirectionalLight(0xffdfb2,1.35);sun.position.set(-25,40,25);scene.add(sun);
const forestFill=new THREE.DirectionalLight(0x7f9b88,.24);forestFill.position.set(28,18,-30);scene.add(forestFill);

const map=buildClassicMap(scene);
const buildings=map.buildings;
const staticColliders=map.colliders;

// Spatial buckets make each pathfinding collision check local instead of scanning the entire forest.
const COLLISION_CELL=6;
const colliderBuckets=new Map<string,typeof staticColliders>();
const maxStaticColliderRadius=staticColliders.reduce((largest,obstacle)=>Math.max(largest,obstacle.r),0);
const bucketKey=(x:number,z:number)=>Math.floor(x/COLLISION_CELL)+','+Math.floor(z/COLLISION_CELL);
for(const obstacle of staticColliders){
  const key=bucketKey(obstacle.x,obstacle.z),bucket=colliderBuckets.get(key);
  if(bucket)bucket.push(obstacle);else colliderBuckets.set(key,[obstacle]);
}

const radiantSpawn=getBaseHeroSpawnPosition('radiant');
const direSpawn=getBaseHeroSpawnPosition('dire');
const player=new THREE.Group();player.name='radiant-hero';
const playerFallback=new THREE.Group();playerFallback.name='radiant-procedural-fallback';player.add(playerFallback);
const playerBodyMat=mat(0x465b3e,.88);
const playerBody=new THREE.Mesh(new THREE.CapsuleGeometry(.46,.86,3,7),playerBodyMat);playerBody.position.y=.96;playerFallback.add(playerBody);
const playerHead=new THREE.Mesh(new THREE.SphereGeometry(.34,10,8),mat(0x302d25));playerHead.position.set(0,1.81,.06);playerFallback.add(playerHead);
const playerHood=new THREE.Mesh(new THREE.SphereGeometry(.42,9,7),mat(0x344a35));playerHood.scale.set(1,1.08,.88);playerHood.position.set(0,1.91,-.02);playerFallback.add(playerHood);
const playerFace=new THREE.Mesh(new THREE.SphereGeometry(.2,8,6),mat(0x88715a));playerFace.scale.set(.9,.72,.44);playerFace.position.set(0,1.78,.31);playerFallback.add(playerFace);
for(const side of [-1,1]){const shoulder=new THREE.Mesh(new THREE.DodecahedronGeometry(.25),mat(0x566648,.65,.25));shoulder.position.set(side*.43,1.36,0);shoulder.scale.set(1.15,.82,1);playerFallback.add(shoulder);}
const playerCloak=new THREE.Mesh(new THREE.ConeGeometry(.68,1.42,7),mat(0x263c2c,.98));playerCloak.position.set(0,.72,-.16);playerCloak.rotation.x=.08;player.add(playerCloak);
const playerMedallion=new THREE.Mesh(new THREE.OctahedronGeometry(.15),new THREE.MeshStandardMaterial({color:0xb8c985,emissive:0x58753b,emissiveIntensity:.75,metalness:.4,roughness:.3}));
playerMedallion.position.set(0,1.23,.43);player.add(playerMedallion);
const playerWeapon=new THREE.Group();playerWeapon.position.set(.56,1.06,0);playerWeapon.rotation.z=-.35;
const playerBlade=new THREE.Mesh(new THREE.BoxGeometry(.105,.9,.055),mat(0xa6a27d,.28,.7));playerBlade.position.y=.53;playerWeapon.add(playerBlade);
const playerGuard=new THREE.Mesh(new THREE.BoxGeometry(.4,.09,.11),mat(0x967649,.34,.72));playerGuard.position.y=.12;playerWeapon.add(playerGuard);
const playerGrip=new THREE.Mesh(new THREE.CylinderGeometry(.055,.065,.28,6),mat(0x493729));playerGrip.position.y=-.07;playerWeapon.add(playerGrip);player.add(playerWeapon);
const playerRing=new THREE.Mesh(new THREE.RingGeometry(.72,.86,32),new THREE.MeshBasicMaterial({color:0xc9d58b,side:THREE.DoubleSide,transparent:true,opacity:.76}));
playerRing.rotation.x=-Math.PI/2;playerRing.position.y=.035;player.add(playerRing);
player.position.set(radiantSpawn.x,0,radiantSpawn.z);scene.add(player);
app.dataset.heroX=player.position.x.toFixed(2);app.dataset.heroZ=player.position.z.toFixed(2);

const bot=new THREE.Group();bot.name='dire-bot-hero';
const botFallback=new THREE.Group();botFallback.name='dire-procedural-fallback';bot.add(botFallback);
const botBodyMat=new THREE.MeshStandardMaterial({color:0x70423a,roughness:.92,emissive:0x100605});
const botBody=new THREE.Mesh(new THREE.CapsuleGeometry(.48,.9,3,7),botBodyMat);botBody.position.y=.95;botFallback.add(botBody);
const bone=mat(0xb8ad91,.9);
const botHead=new THREE.Mesh(new THREE.SphereGeometry(.36,10,8),bone);botHead.position.set(0,1.83,.08);botFallback.add(botHead);
const botJaw=new THREE.Mesh(new THREE.BoxGeometry(.39,.17,.28),bone);botJaw.position.set(0,1.58,.22);botFallback.add(botJaw);
const eyeMat=new THREE.MeshBasicMaterial({color:0xff6a38,toneMapped:false});
for(const side of [-1,1]){
 const socket=new THREE.Mesh(new THREE.SphereGeometry(.105,7,6),mat(0x241815));socket.position.set(side*.15,1.88,.35);botFallback.add(socket);
 const eye=new THREE.Mesh(new THREE.SphereGeometry(.055,7,6),eyeMat);eye.position.set(side*.15,1.88,.405);botFallback.add(eye);
 const shoulder=new THREE.Mesh(new THREE.DodecahedronGeometry(.29),mat(0x5b3931,.68,.28));shoulder.position.set(side*.46,1.35,0);botFallback.add(shoulder);
 const spike=new THREE.Mesh(new THREE.ConeGeometry(.11,.38,5),bone);spike.position.set(side*.25,2.18,.02);spike.rotation.z=side*-.3;botFallback.add(spike);
}
const botCape=new THREE.Mesh(new THREE.ConeGeometry(.72,1.48,7),mat(0x482b2b,.97));botCape.position.set(0,.72,-.16);botCape.rotation.x=.08;bot.add(botCape);
const botCrown=new THREE.Mesh(new THREE.CylinderGeometry(.27,.4,.16,7),mat(0x9a7946,.34,.72));botCrown.position.y=2.12;bot.add(botCrown);
const botEyeGlow=new THREE.Group();botEyeGlow.name='koshchei-eye-glow';
for(const side of [-1,1]){
 const socket=new THREE.Mesh(new THREE.SphereGeometry(.105,7,6),mat(0x241815));socket.position.set(side*.15,1.88,.35);botEyeGlow.add(socket);
 const eye=new THREE.Mesh(new THREE.SphereGeometry(.055,7,6),eyeMat);eye.position.set(side*.15,1.88,.405);botEyeGlow.add(eye);
}
bot.add(botEyeGlow);
const botWeapon=new THREE.Group();botWeapon.position.set(-.56,1.12,0);botWeapon.rotation.z=.35;
const botBlade=new THREE.Mesh(new THREE.BoxGeometry(.14,1.02,.08),mat(0x826c5a,.32,.6));botBlade.position.y=.55;botWeapon.add(botBlade);
const botGuard=new THREE.Mesh(new THREE.BoxGeometry(.43,.11,.14),mat(0x876349,.4,.7));botGuard.position.y=.12;botWeapon.add(botGuard);bot.add(botWeapon);
const botRing=new THREE.Mesh(new THREE.RingGeometry(.72,.86,32),new THREE.MeshBasicMaterial({color:0xd08b72,side:THREE.DoubleSide,transparent:true,opacity:.78}));
botRing.rotation.x=-Math.PI/2;botRing.position.y=.035;bot.add(botRing);
bot.position.set(direSpawn.x,0,direSpawn.z);scene.add(bot);

let playerRig:AnimatedHeroRig|null=null,botRig:AnimatedHeroRig|null=null;
void attachKayKitHeroRig(player,playerFallback,'radiant').then(rig=>{playerRig=rig;});
void attachKayKitHeroRig(bot,botFallback,'dire').then(rig=>{botRig=rig;});

const hero=createCombatant({maxHealth:1000,health:1000,attackDamage:58,attackRange:3.4,attackCooldown:.92,moveSpeed:5.4,armor:6});
const enemyHero=createCombatant({maxHealth:900,health:900,attackDamage:42,attackRange:3.25,attackCooldown:1.2,moveSpeed:3.5,armor:5});
let playerAttackAnimation=0,botAttackAnimation=0;
let heroMana=300,maxMana=300,heroXp=0,heroLevel=1,gold=STARTING_GOLD,heroKills=0,deaths=0;
const inventory:ItemId[]=[];
let inventoryAttackSpeed=0,goldIncomeRemainder=0,moveSpeedBuff=0,attackSpeedBuff=0,heroRespawn=0,botRespawn=0,botProgress=.97,botMoving=false;
let attackOrderActive=false;
let gameOver:TeamId|null=null;
let waveNumber=0,waveTimer=2,gameTime=0;
let statusMessage='Добро пожаловать. Первая волна уже вышла на линии.';
let statusTimer=7;
const heroBaseCooldown=hero.stats.attackCooldown;

const MAX_CREEPS=96;
const creepGeometryByRole=createCreepVisualGeometries();
const creepRoles=['melee','ranged','siege'] as const;
type TeamCreepMeshes=Record<CreepRole,THREE.InstancedMesh>;
const makeCreepMaterial=(color:number)=>new THREE.MeshStandardMaterial({color,roughness:.94,metalness:.02,flatShading:true});
const creepMeshes:Record<TeamId,TeamCreepMeshes>={
  radiant:{
    melee:new THREE.InstancedMesh(creepGeometryByRole.melee,makeCreepMaterial(0x728653),MAX_CREEPS),
    ranged:new THREE.InstancedMesh(creepGeometryByRole.ranged,makeCreepMaterial(0xa6a477),MAX_CREEPS),
    siege:new THREE.InstancedMesh(creepGeometryByRole.siege,makeCreepMaterial(0x9a8156),MAX_CREEPS)
  },
  dire:{
    melee:new THREE.InstancedMesh(creepGeometryByRole.melee,makeCreepMaterial(0x8b5748),MAX_CREEPS),
    ranged:new THREE.InstancedMesh(creepGeometryByRole.ranged,makeCreepMaterial(0xb77b66),MAX_CREEPS),
    siege:new THREE.InstancedMesh(creepGeometryByRole.siege,makeCreepMaterial(0x8d6a5a),MAX_CREEPS)
  }
};
const zeroMatrix=new THREE.Matrix4().compose(new THREE.Vector3(0,-100,0),new THREE.Quaternion(),new THREE.Vector3(0,0,0));
for(const team of ['radiant','dire'] as const){
  for(const role of creepRoles){
    const mesh=creepMeshes[team][role];
    mesh.name=team+'-'+role+'-lane-creeps';
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled=true;
    mesh.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,0,0),160);
    for(let i=0;i<MAX_CREEPS;i++)mesh.setMatrixAt(i,zeroMatrix);
    mesh.instanceMatrix.needsUpdate=true;scene.add(mesh);
  }
}
const creepSlots:Record<TeamId,Array<CreepUnit|null>>={radiant:Array(MAX_CREEPS).fill(null),dire:Array(MAX_CREEPS).fill(null)};
const creeps:CreepUnit[]=[];
const projectiles:Projectile[]=[];
const hitEffects:HitEffect[]=[];
const projectileGeometry=new THREE.SphereGeometry(.15,8,6);
const projectileHaloGeometry=new THREE.SphereGeometry(.31,8,6);
const projectileTrailGeometry=new THREE.CylinderGeometry(.025,.09,.58,5);
const projectileHaloMaterials:Record<TeamId,THREE.MeshBasicMaterial>={
 radiant:new THREE.MeshBasicMaterial({color:0xc5ed9b,transparent:true,opacity:.2,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false}),
 dire:new THREE.MeshBasicMaterial({color:0xff956e,transparent:true,opacity:.2,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false})
};
const projectileMaterials:Record<TeamId,THREE.MeshBasicMaterial>={
  radiant:new THREE.MeshBasicMaterial({color:0xd5e9a1}),
  dire:new THREE.MeshBasicMaterial({color:0xe5a08a})
};
const hitEffectGeometry=new THREE.SphereGeometry(.22,8,6);
const hitEffectRingGeometry=new THREE.RingGeometry(.38,.62,24);
const dummy=new THREE.Object3D();
const worldProjectionScratch=new THREE.Vector3();
const laneLengths=new Map<LaneId,number>();
for(const lane of LANES){
  let length=0;
  for(let i=0;i<lane.points.length-1;i++)length+=Math.hypot(lane.points[i+1].x-lane.points[i].x,lane.points[i+1].z-lane.points[i].z);
  laneLengths.set(lane.id,length);
}
const middleLane=LANES.find(l=>l.id==='middle')!;

const hpFill=document.querySelector<HTMLDivElement>('#hpFill')!;
const manaFill=document.querySelector<HTMLDivElement>('#manaFill')!;
const xpFill=document.querySelector<HTMLDivElement>('#xpFill')!;
const heroLevelLabel=document.querySelector<HTMLElement>('#heroLevel')!;
const goldLabel=document.querySelector<HTMLElement>('#gold')!;
const scoreLabel=document.querySelector<HTMLElement>('#score')!;
const timerLabel=document.querySelector<HTMLElement>('#matchTimer')!;
const statusLabel=document.querySelector<HTMLElement>('#statusText')!;
const creepCountLabel=document.querySelector<HTMLElement>('#creepCount')!;
const fpsLabel=document.querySelector<HTMLElement>('#fpsCounter')!;
const waveLabel=document.querySelector<HTMLElement>('#waveCount')!;
const heroHpLabel=document.querySelector<HTMLElement>('#heroHp')!;
const heroManaLabel=document.querySelector<HTMLElement>('#heroMana')!;
const botHpLabel=document.querySelector<HTMLElement>('#botHp')!;
const gameOverPanel=document.querySelector<HTMLDivElement>('#gameOver')!;
const miniMap=document.querySelector<HTMLCanvasElement>('#minimap')!;
const miniContext=miniMap.getContext('2d')!;
const shopMessage=document.querySelector<HTMLElement>('#shopMessage')!;
const shopModal=document.querySelector<HTMLElement>('#shopModal')!;
const shopCatalog=document.querySelector<HTMLElement>('#shopCatalog')!;
const shopBalance=document.querySelector<HTMLElement>('#shopBalance')!;
const shopCapacity=document.querySelector<HTMLElement>('#shopCapacity')!;
const inventoryCountLabel=document.querySelector<HTMLElement>('#inventoryCount')!;
const shopStatus=document.querySelector<HTMLElement>('#shopStatus')!;
const shopToggle=document.querySelector<HTMLButtonElement>('#shopToggle')!;
const shopClose=document.querySelector<HTMLButtonElement>('#shopClose')!;
const inventorySlots=Array.from(document.querySelectorAll<HTMLButtonElement>('[data-inventory-slot]'));
let shopOpen=false,activeShopCategory:ItemCategory|'all'='all';

const cooldowns:Record<'q'|'w'|'e'|'r',number>={q:0,w:0,e:0,r:0};
const abilityButtons=Array.from(document.querySelectorAll<HTMLButtonElement>('[data-ability]'));
const skillInfo:Record<'q'|'w'|'e'|'r',{name:string;cost:number;cooldown:number}>={
  q:{name:'Раскол',cost:45,cooldown:8},
  w:{name:'Живица',cost:35,cooldown:12},
  e:{name:'Быстрый шаг',cost:30,cooldown:10},
  r:{name:'Гнев межи',cost:100,cooldown:42}
};

function setStatus(message:string,seconds=3){statusMessage=message;statusTimer=seconds;statusLabel.textContent=message;}
function updateHint(){
  hint.textContent=cursor.locked?'Свободный обзор · край экрана — панорама · Esc — освободить мышь':'ПКМ — движение · ЛКМ мини-карты — камера · ПКМ мини-карты — движение · B — магазин · QWER — способности · F1 — к герою';
}
function updateCameraButton(){
  cameraButton.textContent=cameraLocked?'КАМЕРА: НА ГЕРОЕ':'КАМЕРА: СВОБОДНАЯ';
  cameraButton.setAttribute('aria-pressed',String(cameraLocked));
}
function toggleCamera(){
  cameraLocked=!cameraLocked;updateCameraButton();
  if(cameraLocked){if(document.pointerLockElement===renderer.domElement)document.exitPointerLock();}
  else{const r=renderer.domElement.getBoundingClientRect();cursor.x=r.width/2;cursor.y=r.height/2;cursor.inside=true;updateCursor();requestPointer();}
}
cameraButton.addEventListener('click',toggleCamera);
window.addEventListener('keydown',event=>{
  if(shopOpen)return;
  if(event.code==='KeyC'&&!event.repeat)toggleCamera();
  else if(event.code==='F1'&&!event.repeat){
    event.preventDefault();cameraLocked=true;updateCameraButton();
    if(document.pointerLockElement===renderer.domElement)document.exitPointerLock();
    setStatus('Камера возвращена к герою.',1.8);
  }
});
updateCameraButton();updateHint();

function collides(x:number,z:number,radius:number):boolean{
  if(x<MAP_BOUNDS.minX+1||x>MAP_BOUNDS.maxX-1||z<MAP_BOUNDS.minZ+1||z>MAP_BOUNDS.maxZ-1)return true;
  if(isRiverBlocked({x,z},radius))return true;
  const cx=Math.floor(x/COLLISION_CELL),cz=Math.floor(z/COLLISION_CELL);
  const bucketReach=Math.ceil((radius+maxStaticColliderRadius)/COLLISION_CELL);
  for(let dz=-bucketReach;dz<=bucketReach;dz++)for(let dx=-bucketReach;dx<=bucketReach;dx++){
    const bucket=colliderBuckets.get((cx+dx)+','+(cz+dz));if(!bucket)continue;
    for(const obstacle of bucket){
      const ox=x-obstacle.x,oz=z-obstacle.z;
      if(ox*ox+oz*oz<(radius+obstacle.r)**2)return true;
    }
  }
  return false;
}
const moveDirection=new THREE.Vector3(),moveTarget=new THREE.Vector3();
let route:NavigationPoint[]=[];let routeIndex=0;let isMoving=false;let stallTimer=0;
const heroRadius=.62,botRadius=.68;
const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2(),clickGroundPlane=new THREE.Plane(new THREE.Vector3(0,1,0),0);
function issueMove(x:number,z:number){
  attackOrderActive=false;
  const destination={x:THREE.MathUtils.clamp(x,MAP_BOUNDS.minX+2,MAP_BOUNDS.maxX-2),z:THREE.MathUtils.clamp(z,MAP_BOUNDS.minZ+2,MAP_BOUNDS.maxZ-2)};
  route=findPath({x:player.position.x,z:player.position.z},destination,MAP_BOUNDS,(px,pz)=>collides(px,pz,heroRadius+1.05),1.5);
  app.dataset.moveTarget=destination.x.toFixed(2)+','+destination.z.toFixed(2);
  app.dataset.moveRouteLength=String(route.length);
  app.dataset.moveCommand=route.length?'accepted':'blocked';
  routeIndex=0;stallTimer=0;
  if(route.length){isMoving=true;const end=route[route.length-1];moveTarget.set(end.x,0,end.z);setStatus('Герой выдвигается по приказу.',1.4);}
  else{isMoving=false;setStatus('Путь перекрыт. Выбери точку за свободным проходом.',2.5);}
}
renderer.domElement.addEventListener('pointerdown',event=>{
  if(event.button!==2)return;event.preventDefault();
  app.dataset.rightClickCount=String(Number(app.dataset.rightClickCount||'0')+1);
  const r=renderer.domElement.getBoundingClientRect();
  const x=cursor.locked?cursor.x:event.clientX-r.left,y=cursor.locked?cursor.y:event.clientY-r.top;
  pointer.x=x/r.width*2-1;pointer.y=-(y/r.height)*2+1;
  raycaster.setFromCamera(pointer,camera);
  const hit=new THREE.Vector3();
  const groundHit=raycaster.ray.intersectPlane(clickGroundPlane,hit);
  app.dataset.rightClickGroundHit=String(Boolean(groundHit));
  if(groundHit&&hero.alive&&!gameOver)issueMove(hit.x,hit.z);
});

function laneBuildingTarget(attackingTeam:TeamId,laneId:LaneId):StructureState|undefined{
  const defender=attackingTeam==='radiant'?'dire':'radiant';
  const laneStructures=buildings.filter(b=>b.team===defender&&b.laneId===laneId&&(b.kind==='tower'||b.kind==='barracks')&&b.alive);
  laneStructures.sort((a,b)=>attackingTeam==='radiant'?(a.progress??1)-(b.progress??1):(b.progress??0)-(a.progress??0));
  const laneTarget=laneStructures.find(b=>isStructureVulnerable(b,buildings));
  if(laneTarget)return laneTarget;
  const guards=buildings.filter(b=>b.team===defender&&b.kind==='ancient-tower'&&b.alive&&isStructureVulnerable(b,buildings));
  if(guards.length){
    const lane=LANES.find(l=>l.id===laneId)!;
    const end=attackingTeam==='radiant'?lane.points[lane.points.length-1]:lane.points[0];
    return guards.sort((a,b)=>distanceXZ(a.position,end)-distanceXZ(b.position,end))[0];
  }
  return buildings.find(b=>b.team===defender&&b.kind==='ancient'&&b.alive&&isStructureVulnerable(b,buildings));
}
function enemyTeam(team:TeamId):TeamId{return team==='radiant'?'dire':'radiant';}
function distanceXZ(a:{x:number;z:number},b:{x:number;z:number}):number{return Math.hypot(a.x-b.x,a.z-b.z);}
function awardXp(amount:number){
  heroXp+=amount;
  while(heroLevel<30&&heroXp>=heroLevel*180){
    heroXp-=heroLevel*180;heroLevel++;hero.stats.maxHealth+=45;hero.stats.health=Math.min(hero.stats.maxHealth,hero.stats.health+45);
    hero.stats.attackDamage+=4;setStatus('Новый уровень: '+heroLevel+'. Здоровье и урон увеличены.',3);
  }
}
function finishMatch(winner:TeamId){
  gameOver=winner;isMoving=false;attackOrderActive=false;gameOverPanel.hidden=false;
  const title=gameOverPanel.querySelector<HTMLElement>('#gameOverTitle');
  if(title)title.textContent=winner==='radiant'?'ПОБЕДА':'ПОРАЖЕНИЕ';
}
function damageBuilding(building:StructureState,damage:number,award=true,sourceTeam:TeamId='radiant'){
  if(!building.alive||!isStructureVulnerable(building,buildings))return;
  const previousHealth=building.health;
  building.health=Math.max(0,building.health-damage);
  if(previousHealth>building.health)spawnHitEffect({x:building.position.x,y:building.kind==='ancient'?4.2:2.8,z:building.position.z},sourceTeam);
  if(building.health===0){
    building.alive=false;building.mesh.visible=false;
    if(award&&building.team==='dire'){gold+=building.kind==='tower'?180:building.kind==='barracks'?220:300;awardXp(150);}
    setStatus(building.kind==='ancient'?(building.team==='dire'?'Древний врага разрушен! Победа!':'Наш Древний разрушен. Поражение.'):'Разрушено строение: '+building.id,4);
    if(building.kind==='ancient')finishMatch(enemyTeam(building.team));
  }
}
function deactivateCreep(unit:CreepUnit,killer:TeamId,heroLastHit=false){
  if(!unit.active)return;
  unit.active=false;const mesh=creepMeshes[unit.team][unit.role];mesh.setMatrixAt(unit.slot,zeroMatrix);mesh.instanceMatrix.needsUpdate=true;creepSlots[unit.team][unit.slot]=null;
  const rewards=calculateCreepRewards({playerTeam:'radiant',creepTeam:unit.team,killerTeam:killer,heroLastHit,
    heroAlive:hero.alive,heroDistance:distanceXZ(player.position,unit),bounty:unit.bounty,experience:unit.experience});
  gold+=rewards.gold;
  if(rewards.experience>0)awardXp(rewards.experience);
}
function damageCreep(unit:CreepUnit,damage:number,killer:TeamId,heroLastHit=false){
  if(!unit.active)return;
  const previousHealth=unit.health;
  unit.health=Math.max(0,unit.health-damage);
  if(previousHealth>unit.health)spawnHitEffect({x:unit.x,y:1.05,z:unit.z},killer);
  if(unit.health===0)deactivateCreep(unit,killer,heroLastHit);
}
function spawnHitEffect(position:{x:number;y?:number;z:number},sourceTeam:TeamId){
  const color=sourceTeam==='radiant'?0xd4e99b:0xe69b82;
  const material=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.94,depthWrite:false,toneMapped:false});
  const mesh=new THREE.Mesh(hitEffectGeometry,material);mesh.position.set(position.x,position.y??1.1,position.z);mesh.scale.setScalar(.3);scene.add(mesh);
  hitEffects.push({mesh,material,remaining:.28,duration:.28,ground:false,startScale:.3,endScale:1.65});
  const ringMaterial=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.82,depthWrite:false,side:THREE.DoubleSide,toneMapped:false});
  const ring=new THREE.Mesh(hitEffectRingGeometry,ringMaterial);ring.position.set(position.x,.055,position.z);ring.rotation.x=-Math.PI/2;ring.scale.setScalar(.25);scene.add(ring);
  hitEffects.push({mesh:ring,material:ringMaterial,remaining:.34,duration:.34,ground:true,startScale:.25,endScale:2.25});
}
function updateHitEffects(dt:number){
  for(let i=hitEffects.length-1;i>=0;i--){
    const effect=hitEffects[i];
    effect.remaining=Math.max(0,effect.remaining-dt);
    const progress=1-effect.remaining/effect.duration;
    const scale=effect.startScale+(effect.endScale-effect.startScale)*progress;
    effect.mesh.scale.setScalar(scale);effect.material.opacity=(1-progress)*.94;
    if(effect.remaining===0){
      scene.remove(effect.mesh);
      effect.material.dispose();
      hitEffects.splice(i,1);
    }
  }
}
function spawnRunePulse(position:{x:number;z:number},team:TeamId,radius:number){
  const color=team==='radiant'?0xc5e59a:0xe58a70;
  const material=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.72,depthWrite:false,side:THREE.DoubleSide,toneMapped:false});
  const mesh=new THREE.Mesh(new THREE.RingGeometry(.42,.66,44),material);mesh.rotation.x=-Math.PI/2;mesh.position.set(position.x,.065,position.z);mesh.scale.setScalar(.18);scene.add(mesh);
  hitEffects.push({mesh,material,remaining:.62,duration:.62,ground:true,startScale:.18,endScale:Math.max(1.4,radius/.66)});
}
function projectileTargetPosition(target:ProjectileTarget):THREE.Vector3|undefined{
  if(target.kind==='creep'){
    if(!target.unit.active)return;
    return new THREE.Vector3(target.unit.x,1.02,target.unit.z);
  }
  if(target.kind==='hero'){
    const unit=target.team==='radiant'?hero:enemyHero;
    const position=target.team==='radiant'?player.position:bot.position;
    if(!unit.alive)return;
    return new THREE.Vector3(position.x,1.25,position.z);
  }
  if(!target.building.alive)return;
  const y=target.building.kind==='ancient'?4.2:target.building.kind==='barracks'?2.5:3.5;
  return new THREE.Vector3(target.building.position.x,y,target.building.position.z);
}
function spawnProjectile(team:TeamId,origin:{x:number;y?:number;z:number},target:ProjectileTarget,damage:number,speed=22){
  const mesh=new THREE.Group();
  const core=new THREE.Mesh(projectileGeometry,projectileMaterials[team]);
  const halo=new THREE.Mesh(projectileHaloGeometry,projectileHaloMaterials[team]);
  const trail=new THREE.Mesh(projectileTrailGeometry,projectileHaloMaterials[team]);
  trail.rotation.x=Math.PI/2;trail.position.z=-.34;mesh.add(trail,halo,core);
  mesh.position.set(origin.x,origin.y??1.1,origin.z);mesh.scale.setScalar(team==='radiant'?1:.94);scene.add(mesh);
  projectiles.push({team,target,damage,speed,mesh});
}
function damageHero(targetTeam:TeamId,rawDamage:number,sourceTeam:TeamId){
  const target=targetTeam==='radiant'?hero:enemyHero;
  const position=targetTeam==='radiant'?player.position:bot.position;
  const dealt=dealPhysicalDamage(target,rawDamage);
  if(dealt>0){
    spawnHitEffect({x:position.x,y:1.7,z:position.z},sourceTeam);
    if(targetTeam==='radiant')playerRig?.playHit();else botRig?.playHit();
  }
  if(!target.alive){
    if(targetTeam==='radiant'){
      heroRespawn=10;deaths++;isMoving=false;attackOrderActive=false;player.visible=false;
    }else{
      botRespawn=18;bot.visible=false;
    }
  }
  return dealt;
}
function updateProjectiles(dt:number){
  for(let i=projectiles.length-1;i>=0;i--){
    const projectile=projectiles[i];
    const target=projectileTargetPosition(projectile.target);
    if(!target){
      scene.remove(projectile.mesh);
      projectiles.splice(i,1);
      continue;
    }
    const direction=target.clone().sub(projectile.mesh.position);
    const distance=direction.length();
    const impactRadius=projectile.target.kind==='building'?1.5:projectile.target.kind==='creep'?.55:.75;
    if(distance<=projectile.speed*dt+impactRadius){
      projectile.mesh.position.copy(target);
      if(projectile.target.kind==='creep'){
        damageCreep(projectile.target.unit,projectile.damage,projectile.team);
      }else if(projectile.target.kind==='hero'){
        damageHero(projectile.target.team,projectile.damage,projectile.team);
      }else{
        damageBuilding(projectile.target.building,projectile.damage,projectile.team==='radiant',projectile.team);
      }
      scene.remove(projectile.mesh);
      projectiles.splice(i,1);
      continue;
    }
    if(distance>0){
      direction.multiplyScalar(1/distance);
      projectile.mesh.position.addScaledVector(direction,projectile.speed*dt);
      projectile.mesh.lookAt(target);
    }
  }
}
function spawnCreep(team:TeamId,laneId:LaneId,role:CreepRole,index:number,progress:number){
  const slot=creepSlots[team].findIndex(v=>v===null);if(slot<0)return;
  const stats=role==='melee'
    ?{health:260,damage:18,range:2.4,cooldown:1.15,bounty:38,experience:57,speed:2.3}
    :role==='ranged'
      ?{health:180,damage:24,range:8,cooldown:1.45,bounty:48,experience:69,speed:2.1}
      :{health:700,damage:34,range:7,cooldown:2.2,bounty:66,experience:88,speed:1.85};
  const lane=LANES.find(l=>l.id===laneId)!,pos=getPointOnPolyline(lane.points,progress);
  const unit:CreepUnit={team,laneId,role,slot,progress,x:pos.x,z:pos.z,health:stats.health,maxHealth:stats.health,damage:stats.damage,range:stats.range,
    cooldown:stats.cooldown,attackTimer:.2+index*.16,attackAnimation:0,speed:stats.speed,bounty:stats.bounty,experience:stats.experience,active:true};
  creepSlots[team][slot]=unit;creeps.push(unit);
}
function spawnWave(){
  waveNumber++;const composition=createWaveComposition(waveNumber);
  for(const lane of LANES){
    for(const team of ['radiant','dire'] as const){
      composition.forEach((unit,index)=>{
        const offset=index*.004,progress=team==='radiant'?.025+offset:.975-offset;
        spawnCreep(team,lane.id,unit.role,index,progress);
      });
    }
  }
  waveLabel.textContent='ВОЛНА '+waveNumber;
  const siegeMessage=composition.some(unit=>unit.role==='siege')?' Осадный крип присоединился к каждой линии.':'';
  setStatus('Новая волна: три ближних и один дальний крип на каждой линии.'+siegeMessage,2.2);
}
function nextEnemyCreep(unit:CreepUnit):CreepUnit|undefined{
  let nearest:CreepUnit|undefined,best=unit.range;
  for(const other of creeps){
    if(!other.active||other.team===unit.team||other.laneId!==unit.laneId)continue;
    const d=distanceXZ(unit,other);if(d<best){best=d;nearest=other;}
  }
  return nearest;
}
function updateCreeps(dt:number){
  for(const unit of creeps){
    if(!unit.active)continue;
    unit.attackTimer=Math.max(0,unit.attackTimer-dt);
    unit.attackAnimation=Math.max(0,unit.attackAnimation-dt);
    const enemyCreep=nextEnemyCreep(unit);
    if(enemyCreep){
      if(unit.attackTimer<=0){
        if(unit.role==='ranged'||unit.role==='siege'){
          spawnProjectile(unit.team,{x:unit.x,y:1.12,z:unit.z},{kind:'creep',unit:enemyCreep},unit.damage,18);
        }else{
          unit.attackAnimation=.2;
          damageCreep(enemyCreep,unit.damage,unit.team);
        }
        unit.attackTimer=unit.cooldown;
      }
      continue;
    }
    const targetBuilding=laneBuildingTarget(unit.team,unit.laneId);
    if(!targetBuilding){deactivateCreep(unit,unit.team);continue;}
    const d=distanceXZ(unit,targetBuilding.position);
    const buildingRadius=targetBuilding.kind==='ancient'?5.2:targetBuilding.kind==='barracks'?3.2:targetBuilding.kind==='ancient-tower'?1.9:1.55;
    const attackDistance=unit.range+buildingRadius+.6;
    if(d<=attackDistance){
      if(unit.attackTimer<=0){
        const buildingDamage=getCreepBuildingDamage(unit.role,unit.damage);
        if(unit.role==='melee'){
          unit.attackAnimation=.2;
          damageBuilding(targetBuilding,buildingDamage,false,unit.team);
        }else{
          spawnProjectile(unit.team,{x:unit.x,y:1.12,z:unit.z},{kind:'building',building:targetBuilding},buildingDamage,16);
        }
        unit.attackTimer=unit.cooldown;
      }
      continue;
    }
    if(typeof targetBuilding.progress==='number'){
      const direction=unit.team==='radiant'?1:-1;
      if((targetBuilding.progress-unit.progress)*direction>.0001){
        const length=laneLengths.get(unit.laneId)??180;
        unit.progress=advanceLaneProgress(unit.progress,targetBuilding.progress,direction,unit.speed*dt/length);
        const pos=getPointOnPolyline(LANES.find(l=>l.id===unit.laneId)!.points,unit.progress);
        unit.x=pos.x;unit.z=pos.z;
        continue;
      }
    }
    const dx=targetBuilding.position.x-unit.x,dz=targetBuilding.position.z-unit.z,len=Math.hypot(dx,dz)||1;
    const step=Math.min(unit.speed*dt,Math.max(0,d-attackDistance));
    unit.x+=dx/len*step;unit.z+=dz/len*step;
  }
  for(let i=creeps.length-1;i>=0;i--)if(!creeps[i].active)creeps.splice(i,1);
}
function updateCreepMeshes(){
  for(const team of ['radiant','dire'] as const){
    const mesh=creepMeshes[team];
    for(let i=0;i<MAX_CREEPS;i++){
      const unit=creepSlots[team][i];
      if(unit?.active){
        dummy.position.set(unit.x,.62,unit.z);const s=unit.role==='siege'?1.18:unit.role==='ranged'?.92:.78;
        dummy.scale.set(s,s,s);dummy.rotation.set(0,team==='radiant'?0:Math.PI,0);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
      }else mesh.setMatrixAt(i,zeroMatrix);
    }
    mesh.instanceMatrix.needsUpdate=true;
  }
}
function updateTowers(dt:number){
  for(const building of buildings){
    if(!building.alive||building.attackRange<=0)continue;
    building.attackTimer=Math.max(0,building.attackTimer-dt);if(building.attackTimer>0)continue;
    let targetCreep:CreepUnit|undefined,best=building.attackRange;
    for(const creep of creeps){
      if(!creep.active||creep.team===building.team)continue;
      const d=distanceXZ(building.position,creep);if(d<best){best=d;targetCreep=creep;}
    }
    if(targetCreep){
      const launchHeight=building.kind==='ancient-tower'?4.3:3.55;
      spawnProjectile(building.team,{x:building.position.x,y:launchHeight,z:building.position.z},{kind:'creep',unit:targetCreep},building.attackDamage,25);
      building.attackTimer=building.attackCooldown;
      continue;
    }
    const targetHeroTeam=enemyTeam(building.team);
    const targetHero=targetHeroTeam==='radiant'?hero:enemyHero;
    const targetPos=targetHeroTeam==='radiant'?player.position:bot.position;
    if(targetHero.alive&&distanceXZ(building.position,targetPos)<=building.attackRange){
      const launchHeight=building.kind==='ancient-tower'?4.3:3.55;
      spawnProjectile(building.team,{x:building.position.x,y:launchHeight,z:building.position.z},{kind:'hero',team:targetHeroTeam},building.attackDamage,25);
      building.attackTimer=building.attackCooldown;
    }
  }
}
function spawnBotAgain(){
  restoreHealth(enemyHero);bot.visible=true;botProgress=.97;
  const pos=getPointOnPolyline(middleLane.points,botProgress);bot.position.set(pos.x,0,pos.z);
}
function updateBot(dt:number){
  botMoving=false;
  if(!enemyHero.alive){botRespawn-=dt;if(botRespawn<=0)spawnBotAgain();return;}
  tickCombatant(enemyHero,dt);
  const d=distanceXZ(bot.position,player.position);
  if(d<13&&hero.alive){
    const dx=player.position.x-bot.position.x,dz=player.position.z-bot.position.z,len=Math.hypot(dx,dz)||1;
    if(d>enemyHero.stats.attackRange*.9){
      const nx=bot.position.x+dx/len*enemyHero.stats.moveSpeed*dt,nz=bot.position.z+dz/len*enemyHero.stats.moveSpeed*dt;
      if(!isRiverBlocked({x:nx,z:nz},botRadius)){bot.position.x=nx;bot.position.z=nz;botMoving=true;}
      bot.rotation.y=Math.atan2(dx,dz);
    }else if(enemyHero.attackTimer<=0){
      beginAttack(enemyHero);botAttackAnimation=.24;
      damageHero('radiant',enemyHero.stats.attackDamage,'dire');
    }
  }else{
    const length=laneLengths.get('middle')??190;
    botProgress=Math.max(.08,botProgress-enemyHero.stats.moveSpeed*dt/length);
    const p=getPointOnPolyline(middleLane.points,botProgress);bot.position.set(p.x,0,p.z);botMoving=true;
  }
}
function targetInRange():{kind:'creep';unit:CreepUnit}|{kind:'hero'}|{kind:'building';building:StructureState}|undefined{
  let nearest:{kind:'creep';unit:CreepUnit}|{kind:'hero'}|{kind:'building';building:StructureState}|undefined;
  let best=hero.stats.attackRange;
  for(const creep of creeps){
    if(!creep.active||creep.team!=='dire')continue;
    const d=distanceXZ(player.position,creep);if(d<best){best=d;nearest={kind:'creep',unit:creep};}
  }
  if(enemyHero.alive){
    const d=distanceXZ(player.position,bot.position);if(d<best){best=d;nearest={kind:'hero'};}
  }
  for(const building of buildings){
    if(building.team!=='dire'||!isStructureVulnerable(building,buildings))continue;
    const d=distanceXZ(player.position,building.position);if(d<best){best=d;nearest={kind:'building',building};}
  }
  return nearest;
}
function hitTarget(target:NonNullable<ReturnType<typeof targetInRange>>){
  if(target.kind==='creep')damageCreep(target.unit,hero.stats.attackDamage,'radiant',true);
  else if(target.kind==='hero'){
    damageHero('dire',hero.stats.attackDamage,'radiant');
    if(!enemyHero.alive){heroKills++;gold+=300;awardXp(300);setStatus('Вражеский герой повержен. +300 золота.',4);}
  }else damageBuilding(target.building,hero.stats.attackDamage,true,'radiant');
}
function heroAttack(){
  if(!attackOrderActive||!hero.alive||gameOver||hero.attackTimer>0)return;
  const target=targetInRange();if(!target)return;
  beginAttack(hero);playerAttackAnimation=.24;audio.play('attack');hitTarget(target);
}
function castAbility(key:'q'|'w'|'e'|'r'){
  if(!hero.alive||gameOver)return;
  const cost=skillInfo[key].cost;
  if(cooldowns[key]>0||heroMana<cost){setStatus('Недостаточно маны или способность ещё перезаряжается.',2);return;}
  heroMana-=cost;cooldowns[key]=skillInfo[key].cooldown;
  audio.play(key==='w'?'heal':'spell');
  spawnRunePulse({x:player.position.x,z:player.position.z},'radiant',key==='r'?10:key==='q'?6:key==='e'?4:3.2);
  if(key==='w'){
    const previousHealth=hero.stats.health;
    hero.stats.health=Math.min(hero.stats.maxHealth,hero.stats.health+240);
    if(hero.stats.health>previousHealth)spawnHitEffect({x:player.position.x,y:1.7,z:player.position.z},'radiant');
    setStatus('Живица восстановила здоровье.',2);return;
  }
  if(key==='e'){moveSpeedBuff=5;attackSpeedBuff=5;setStatus('Быстрый шаг: скорость и атака усилены на 5 секунд.',2);return;}
  const radius=key==='q'?5.8:10,damage=key==='q'?115:290;
  let hits=0;
  for(const creep of creeps)if(creep.active&&creep.team==='dire'&&distanceXZ(player.position,creep)<=radius){damageCreep(creep,damage,'radiant',true);hits++;}
  if(enemyHero.alive&&distanceXZ(player.position,bot.position)<=radius){
    damageHero('dire',damage,'radiant');
    if(!enemyHero.alive){heroKills++;gold+=300;awardXp(300);setStatus('Вражеский герой повержен. +300 золота.',4);}
    hits++;
  }
  for(const building of buildings)if(building.team==='dire'&&isStructureVulnerable(building,buildings)&&distanceXZ(player.position,building.position)<=radius){damageBuilding(building,damage,true);hits++;}
  setStatus((key==='q'?'Раскол':'Гнев межи')+': поражено целей '+hits+'.',2.4);
}
function attackNearest(){
  if(!hero.alive||gameOver)return;
  attackOrderActive=true;
  heroAttack();
}
window.addEventListener('keydown',event=>{
  if(event.repeat||gameOver)return;
  const key=event.key.toLowerCase();
  if(key==='b'){toggleShop();return;}
  if(shopOpen){if(event.code==='Escape')setShopOpen(false);return;}
  if(key==='q'||key==='w'||key==='e'||key==='r')castAbility(key);
  else if(key==='a')attackNearest();
  else if(key==='s'){isMoving=false;attackOrderActive=false;route=[];setStatus('Приказы остановлены.',1.4);}
  else if(event.code==='Space'){event.preventDefault();attackNearest();}
});
for(const button of abilityButtons)button.addEventListener('click',()=>castAbility(button.dataset.ability as 'q'|'w'|'e'|'r'));

function renderInventory(){
  for(let i=0;i<inventorySlots.length;i++){
    const slot=inventorySlots[i],id=inventory[i];
    if(!id){slot.innerHTML='<span class="inventory-empty">'+(i+1)+'</span>';slot.disabled=true;slot.title='Пустой слот';slot.setAttribute('aria-label','Пустой слот инвентаря '+(i+1));continue;}
    const item=getShopItem(id);slot.disabled=false;slot.innerHTML=item.iconSvg+'<span class="inventory-slot-key">'+(i+1)+'</span>';
    slot.title=item.name+' — '+item.statLine;slot.setAttribute('aria-label',item.name);
  }
  inventoryCountLabel.textContent=inventory.length+'/'+INVENTORY_CAPACITY;
  shopCapacity.textContent=inventory.length+'/'+INVENTORY_CAPACITY;
  app.dataset.inventoryCount=String(inventory.length);app.dataset.gold=String(gold);
}
function renderShop(){
  const atBase=canPurchaseAtDistance(distanceXZ(player.position,radiantSpawn));
  const visibleItems=SHOP_ITEMS.filter(item=>activeShopCategory==='all'||item.category===activeShopCategory);
  shopBalance.textContent=gold+' ЗОЛОТА';
  shopCapacity.textContent=inventory.length+'/'+INVENTORY_CAPACITY;
  shopStatus.textContent=atBase?'ФОНТАН: ПОКУПКИ ДОСТУПНЫ':'ПОКУПКА ДОСТУПНА У ФОНТАНА';
  shopCatalog.innerHTML=visibleItems.map(item=>{
    const full=inventory.length>=INVENTORY_CAPACITY,affordable=gold>=item.cost;
    const disabled=!atBase||!affordable||full;
    const reason=!atBase?'У ФОНТАНА':full?'ИНВЕНТАРЬ ПОЛОН':!affordable?'НЕ ХВАТАЕТ ЗОЛОТА':'КУПИТЬ';
    return '<button class="shop-item-card" type="button" data-item="'+item.id+'" '+(disabled?'disabled':'')+' aria-label="Купить '+item.name+' за '+item.cost+' золота">'+
      '<span class="shop-item-icon">'+item.iconSvg+'</span>'+
      '<span class="shop-item-copy"><strong>'+item.name+'</strong><small>'+item.summary+'</small><em>'+item.statLine+'</em></span>'+
      '<span class="shop-item-price"><b>'+item.cost+'</b><small>'+reason+'</small></span></button>';
  }).join('');
}
function setShopOpen(open:boolean){
  shopOpen=open;shopModal.hidden=!open;shopToggle.setAttribute('aria-expanded',String(open));
  shopModal.setAttribute('aria-hidden',String(!open));
  if(open)renderShop();
}
function toggleShop(){setShopOpen(!shopOpen);}
function buyItem(itemId:ItemId){
  const atBase=canPurchaseAtDistance(distanceXZ(player.position,radiantSpawn));
  const result=purchaseShopItem({gold,items:inventory},itemId,atBase);
  if(!result.ok){
    shopMessage.textContent=result.reason==='not-at-base'?'ПОКУПКА ДОСТУПНА У ФОНТАНА':result.reason==='insufficient-gold'?'НЕДОСТАТОЧНО ЗОЛОТА':'ИНВЕНТАРЬ ПОЛОН';
    renderShop();return;
  }
  gold=result.state.gold;inventory.splice(0,inventory.length,...result.state.items);
  const bonuses=result.item.bonuses;
  hero.stats.attackDamage+=bonuses.attackDamage??0;
  hero.stats.moveSpeed+=bonuses.moveSpeed??0;
  hero.stats.armor+=bonuses.armor??0;
  const healthBonus=bonuses.maxHealth??0;hero.stats.maxHealth+=healthBonus;hero.stats.health=Math.min(hero.stats.maxHealth,hero.stats.health+healthBonus);
  const manaBonus=bonuses.maxMana??0;maxMana+=manaBonus;heroMana=Math.min(maxMana,heroMana+manaBonus);
  inventoryAttackSpeed+=bonuses.attackSpeed??0;
  shopMessage.textContent='КУПЛЕНО: '+result.item.name;
  setStatus('Куплено: '+result.item.name+'. '+result.item.statLine+'.',2.5);
  renderInventory();renderShop();updateHud();
}
shopToggle.addEventListener('click',toggleShop);shopClose.addEventListener('click',()=>setShopOpen(false));
shopModal.addEventListener('click',event=>{if((event.target as HTMLElement).closest('[data-shop-backdrop]'))setShopOpen(false);});
shopCatalog.addEventListener('click',event=>{
  const button=(event.target as HTMLElement).closest<HTMLButtonElement>('[data-item]');
  if(button&&!button.disabled)buyItem(button.dataset.item as ItemId);
});
for(const button of document.querySelectorAll<HTMLButtonElement>('[data-shop-filter]')){
  button.addEventListener('click',()=>{
    activeShopCategory=button.dataset.shopFilter as ItemCategory|'all';
    for(const filter of document.querySelectorAll('[data-shop-filter]'))filter.classList.toggle('is-active',filter===button);
    renderShop();
  });
}
document.querySelector<HTMLButtonElement>('#restartMatch')?.addEventListener('click',()=>window.location.reload());

function moveHero(dt:number){
  if(!isMoving||!hero.alive||gameOver)return;
  const waypoint=route[routeIndex];if(!waypoint){isMoving=false;return;}
  moveTarget.set(waypoint.x,0,waypoint.z);moveDirection.subVectors(moveTarget,player.position);moveDirection.y=0;
  const d=moveDirection.length();
  if(d<.3){routeIndex++;if(routeIndex>=route.length)isMoving=false;stallTimer=0;return;}
  moveDirection.normalize();
  const speed=hero.stats.moveSpeed+(moveSpeedBuff>0?2:0),step=Math.min(speed*dt,d);
  const nx=player.position.x+moveDirection.x*step,nz=player.position.z+moveDirection.z*step;
  const oldX=player.position.x,oldZ=player.position.z;
  if(!collides(nx,oldZ,heroRadius))player.position.x=nx;
  if(!collides(player.position.x,nz,heroRadius))player.position.z=nz;
  player.rotation.y=Math.atan2(moveDirection.x,moveDirection.z);
  if(Math.hypot(player.position.x-oldX,player.position.z-oldZ)>.01){stallTimer=0;app.dataset.heroX=player.position.x.toFixed(2);app.dataset.heroZ=player.position.z.toFixed(2);}else stallTimer+=dt;
  if(stallTimer>1.4){isMoving=false;setStatus('Путь перекрыт. Попробуй обойти препятствие.',2);}
}

const clock=new THREE.Clock();
let minimapTimer=0,hudTimer=0,healthOverlayTimer=0,mapUpdateTimer=0;
let fpsFrameCount=0,fpsElapsed=0,lastFrameTime=performance.now();
function drawMinimap(){
  const ctx=miniContext,w=miniMap.width,h=miniMap.height;
  ctx.clearRect(0,0,w,h);ctx.fillStyle='#18221a';ctx.fillRect(0,0,w,h);
  const px=(x:number)=>(x-MAP_BOUNDS.minX)/(MAP_BOUNDS.maxX-MAP_BOUNDS.minX)*w;
  const py=(z:number)=>(z-MAP_BOUNDS.minZ)/(MAP_BOUNDS.maxZ-MAP_BOUNDS.minZ)*h;
  ctx.strokeStyle='#293e3b';ctx.lineWidth=7;ctx.beginPath();
  RIVER_PATH.forEach((p,i)=>{if(i===0)ctx.moveTo(px(p.x),py(p.z));else ctx.lineTo(px(p.x),py(p.z));});ctx.stroke();
  for(const lane of LANES){ctx.strokeStyle='#8c7958';ctx.lineWidth=4;ctx.beginPath();lane.points.forEach((p,i)=>{if(i===0)ctx.moveTo(px(p.x),py(p.z));else ctx.lineTo(px(p.x),py(p.z));});ctx.stroke();}
  for(const base of [MAP_BASES.southwest,MAP_BASES.northeast]){
    ctx.fillStyle=base.id===MAP_BASES.southwest.id?'#a9cc7d':'#d18b73';
    ctx.fillRect(px(base.position.x)-4,py(base.position.z)-4,8,8);
  }
  for(const camp of NEUTRAL_CAMPS){
    ctx.fillStyle='#b9a77a';ctx.fillRect(px(camp.position.x)-1.5,py(camp.position.z)-1.5,3,3);
  }
  for(const objective of OBJECTIVE_SITES){
    ctx.fillStyle='#e2c47e';ctx.strokeStyle='rgba(12,17,12,.9)';ctx.lineWidth=1.5;
    ctx.beginPath();ctx.moveTo(px(objective.position.x),py(objective.position.z)-4);
    ctx.lineTo(px(objective.position.x)+4,py(objective.position.z));
    ctx.lineTo(px(objective.position.x),py(objective.position.z)+4);
    ctx.lineTo(px(objective.position.x)-4,py(objective.position.z));ctx.closePath();ctx.fill();ctx.stroke();
  }
  for(const p of WATCH_SITES){
    ctx.fillStyle='#8eaaa0';ctx.beginPath();ctx.arc(px(p.x),py(p.z),2,0,Math.PI*2);ctx.fill();
  }
  for(const b of buildings.filter(b=>b.kind==='tower'&&b.alive)){
    ctx.fillStyle=b.team==='radiant'?'#9dbd77':'#d18b70';ctx.fillRect(px(b.position.x)-2,py(b.position.z)-2,4,4);
  }
  ctx.fillStyle='#c9dc91';ctx.beginPath();ctx.arc(px(player.position.x),py(player.position.z),4,0,Math.PI*2);ctx.fill();
  if(enemyHero.alive){ctx.fillStyle='#df705c';ctx.beginPath();ctx.arc(px(bot.position.x),py(bot.position.z),4,0,Math.PI*2);ctx.fill();}
  for(const c of creeps){if(!c.active)continue;ctx.fillStyle=c.team==='radiant'?'#aacb83':'#cf8b74';ctx.fillRect(px(c.x)-1,py(c.z)-1,2,2);}
  camera.updateMatrixWorld(true);
  ctx.strokeStyle='rgba(239,215,160,.95)';ctx.lineWidth=1.35;ctx.beginPath();
  let footprintPoints=0;
  for(const corner of frustumCorners){
    frustumRaycaster.setFromCamera(corner,camera);
    const hit=frustumRaycaster.ray.intersectPlane(cameraGroundPlane,minimapGroundScratch);
    if(!hit)break;
    const x=px(hit.x),y=py(hit.z);
    if(footprintPoints===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
    footprintPoints++;
  }
  if(footprintPoints===4){ctx.closePath();ctx.stroke();}
}
function updateHud(){
  hpFill.style.width=(hero.stats.health/hero.stats.maxHealth*100)+'%';
  manaFill.style.width=(heroMana/maxMana*100)+'%';
  const need=heroLevel*180;xpFill.style.width=(heroXp/need*100)+'%';
  heroHpLabel.textContent=Math.ceil(hero.stats.health)+' / '+hero.stats.maxHealth;
  heroManaLabel.textContent=Math.floor(heroMana)+' / '+maxMana;
  heroLevelLabel.textContent='УРОВЕНЬ '+heroLevel;goldLabel.textContent=gold+' ЗОЛОТА';
  app.dataset.gold=String(gold);if(shopOpen)shopBalance.textContent=gold+' ЗОЛОТА';
  scoreLabel.textContent='СЧЁТ '+heroKills+' : '+deaths;
  timerLabel.textContent=Math.floor(gameTime/60).toString().padStart(2,'0')+':'+Math.floor(gameTime%60).toString().padStart(2,'0');
  botHpLabel.textContent=enemyHero.alive?Math.ceil(enemyHero.stats.health)+' HP':'ВОЗРОЖДАЕТСЯ';
  creepCountLabel.textContent=creeps.length.toString();
  for(const button of abilityButtons){
    const key=button.dataset.ability as 'q'|'w'|'e'|'r',cd=cooldowns[key];
    button.classList.toggle('cooling',cd>0);
    const timer=button.querySelector<HTMLElement>('.cooldown');if(timer)timer.textContent=cd>0?cd.toFixed(1):'';
  }
}
const creepMeshDirty:Record<TeamId,Record<CreepRole,boolean>>={
  radiant:{melee:false,ranged:false,siege:false},dire:{melee:false,ranged:false,siege:false}
};
function updateCreepInstances(){
  for(const team of ['radiant','dire'] as const){
    const dirty=creepMeshDirty[team];dirty.melee=false;dirty.ranged=false;dirty.siege=false;
    for(const c of creeps){
      if(!c.active||c.team!==team)continue;
      const mesh=creepMeshes[team][c.role];
      const scale=c.role==='siege'?.9:c.role==='ranged'?.94:1;
      const pulse=c.attackAnimation>0?1+Math.sin((c.attackAnimation/.2)*Math.PI)*.07:1;
      dummy.position.set(c.x,0,c.z);
      dummy.scale.set(scale*pulse,scale*pulse,scale*pulse);
      dummy.rotation.set(0,team==='radiant'?0:Math.PI,c.role==='siege'?0:Math.sin(c.attackAnimation*16)*.025);
      dummy.updateMatrix();
      mesh.setMatrixAt(c.slot,dummy.matrix);dirty[c.role]=true;
    }
    for(const role of creepRoles)if(dirty[role])creepMeshes[team][role].instanceMatrix.needsUpdate=true;
  }
}
function updateHeroAttackAnimations(dt:number){
  playerAttackAnimation=Math.max(0,playerAttackAnimation-dt);
  botAttackAnimation=Math.max(0,botAttackAnimation-dt);
  const playerSwing=playerAttackAnimation>0?Math.sin((1-playerAttackAnimation/.24)*Math.PI):0;
  const botSwing=botAttackAnimation>0?Math.sin((1-botAttackAnimation/.24)*Math.PI):0;
  playerWeapon.rotation.z=-.35-playerSwing*.95;
  botWeapon.rotation.z=.35+botSwing*.9;
  playerBody.position.y=.96+Math.sin(gameTime*2.7)*.035;
  playerCloak.rotation.z=Math.sin(gameTime*1.9)*.035;
  playerMedallion.rotation.y=gameTime*.72;
  botBody.position.y=.95+Math.sin(gameTime*2.05+1.4)*.03;
  botCape.rotation.z=Math.sin(gameTime*1.5+1)*.025;
  botHead.rotation.y=Math.sin(gameTime*.8)*.04;
}
function projectWorldPoint(x:number,y:number,z:number):{x:number;y:number}|undefined{
  const point=worldProjectionScratch.set(x,y,z).project(camera);
  if(point.z< -1||point.z>1||point.x< -1.05||point.x>1.05||point.y< -1.05||point.y>1.05)return;
  return {x:(point.x*.5+.5)*window.innerWidth,y:(-.5*point.y+.5)*window.innerHeight};
}
function drawWorldHealthBar(position:{x:number;y:number},health:number,maxHealth:number,team:TeamId,width:number){
  if(!worldHealthContext||maxHealth<=0)return;
  const ratio=THREE.MathUtils.clamp(health/maxHealth,0,1);
  const height=5,left=Math.round(position.x-width/2),top=Math.round(position.y-height/2);
  worldHealthContext.fillStyle='rgba(7,10,7,.9)';
  worldHealthContext.fillRect(left-1,top-1,width+2,height+2);
  worldHealthContext.fillStyle='#30372b';
  worldHealthContext.fillRect(left,top,width,height);
  worldHealthContext.fillStyle=ratio<.25?'#d56858':team==='radiant'?'#a9ca7e':'#d18a73';
  worldHealthContext.fillRect(left,top,width*ratio,height);
  worldHealthContext.strokeStyle='rgba(235,224,190,.9)';
  worldHealthContext.lineWidth=1;
  worldHealthContext.strokeRect(left-.5,top-.5,width+1,height+1);
}
function updateWorldHealthOverlay(){
  if(!worldHealthContext)return;
  resizeWorldHealthOverlay();
  const scaleX=worldHealthOverlay.width/window.innerWidth,scaleY=worldHealthOverlay.height/window.innerHeight;
  worldHealthContext.setTransform(scaleX,0,0,scaleY,0,0);
  worldHealthContext.clearRect(0,0,window.innerWidth,window.innerHeight);
  camera.updateMatrixWorld();
  if(hero.alive&&player.visible){
    const p=projectWorldPoint(player.position.x,2.55,player.position.z);
    if(p)drawWorldHealthBar(p,hero.stats.health,hero.stats.maxHealth,'radiant',48);
  }
  if(enemyHero.alive&&bot.visible){
    const p=projectWorldPoint(bot.position.x,2.6,bot.position.z);
    if(p)drawWorldHealthBar(p,enemyHero.stats.health,enemyHero.stats.maxHealth,'dire',48);
  }
  for(const creep of creeps){
    if(!creep.active||creep.health>=creep.maxHealth)continue;
    const p=projectWorldPoint(creep.x,creep.role==='siege'?1.85:creep.role==='ranged'?1.62:1.68,creep.z);
    if(p)drawWorldHealthBar(p,creep.health,creep.maxHealth,creep.team,creep.role==='siege'?36:30);
  }
  for(const building of buildings){
    if(!building.alive||building.health>=building.maxHealth)continue;
    const y=building.kind==='ancient'?7.5:building.kind==='barracks'?5.1:5.35;
    const p=projectWorldPoint(building.position.x,y,building.position.z);
    if(p)drawWorldHealthBar(p,building.health,building.maxHealth,building.team,46);
  }
}
function updateHudTimer(dt:number){
  hudTimer-=dt;if(hudTimer>0)return;hudTimer=.12;
  if(statusTimer>0)statusTimer-=.12;else setStatus('ПКМ — движение · A/пробел — атака · QWER — способности.',2);
  updateHud();
}
function updateMinimap(dt:number){
  minimapTimer-=dt;if(minimapTimer>0)return;minimapTimer=.22;drawMinimap();
}

function animate(){
  requestAnimationFrame(animate);
  const frameNow=performance.now(),frameDelta=Math.max(0,(frameNow-lastFrameTime)/1000);
  lastFrameTime=frameNow;fpsFrameCount++;fpsElapsed+=frameDelta;
  if(fpsElapsed>=.5){
    const measuredFps=fpsFrameCount/fpsElapsed,fps=Math.round(measuredFps);
    fpsLabel.textContent=fps+' FPS';fpsLabel.classList.toggle('is-low',fps<55);
    fpsLabel.title='Среднее время кадра: '+(1000/measuredFps).toFixed(1)+' мс';
    app.dataset.fps=String(fps);app.dataset.frameTime=(1000/measuredFps).toFixed(1);
    fpsFrameCount=0;fpsElapsed=0;
  }
  const dt=Math.min(clock.getDelta(),.04);
  if(!gameOver){
    gameTime+=dt;waveTimer-=dt;heroMana=Math.min(maxMana,heroMana+5*dt);
    for(const key of ['q','w','e','r'] as const)cooldowns[key]=Math.max(0,cooldowns[key]-dt);
    moveSpeedBuff=Math.max(0,moveSpeedBuff-dt);attackSpeedBuff=Math.max(0,attackSpeedBuff-dt);
    hero.stats.attackCooldown=(heroBaseCooldown/(1+inventoryAttackSpeed))*(attackSpeedBuff>0?.65:1);
    const previousGold=gold,income=accruePassiveGold(gold,dt,goldIncomeRemainder);gold=income.gold;goldIncomeRemainder=income.remainder;
    if(gold>previousGold){app.dataset.gold=String(gold);if(shopOpen)renderShop();}
    if(waveTimer<=0){spawnWave();waveTimer+=30;}
    tickCombatant(hero,dt);
    updateCreeps(dt);
    updateBot(dt);
    updateTowers(dt);
    updateProjectiles(dt);
    updateHitEffects(dt);
    moveHero(dt);
    heroAttack();
    updateHeroAttackAnimations(dt);
    playerRig?.update(dt,isMoving);
    botRig?.update(dt,botMoving);
    if(!hero.alive){
      heroRespawn-=dt;
      if(heroRespawn<=0){restoreHealth(hero);heroMana=maxMana;player.position.set(radiantSpawn.x,0,radiantSpawn.z);player.visible=true;setStatus('Герой возродился у фонтана.',3);}
    }
    updateCreepInstances();
    waveLabel.textContent=waveNumber===0?'ПОДГОТОВКА · ПЕРВАЯ ВОЛНА ЧЕРЕЗ '+Math.ceil(waveTimer)+' СЕК':'ВОЛНА '+waveNumber+' · СЛЕДУЮЩАЯ ВОЛНА '+(waveNumber+1)+' ЧЕРЕЗ '+Math.ceil(waveTimer)+' СЕК';
    updateHudTimer(dt);updateMinimap(dt);
  }
  if(cameraLocked){
    cameraFollowTarget.set(player.position.x,0,player.position.z);
    cameraFocus.lerp(cameraFollowTarget,1-Math.exp(-dt*7));
  }else if(cursor.inside){
    const r=renderer.domElement.getBoundingClientRect(),edge=28;
    let x=0,z=0;
    if(cursor.x<edge)x-=1;if(cursor.x>r.width-edge)x+=1;
    if(cursor.y<edge)z-=1;if(cursor.y>r.height-edge)z+=1;
    const length=Math.hypot(x,z);
    if(length){cameraFocus.x+=x/length*22*dt;cameraFocus.z+=z/length*22*dt;}
  }
  cameraFocus.x=THREE.MathUtils.clamp(cameraFocus.x,cameraBounds.minX,cameraBounds.maxX);
  cameraFocus.z=THREE.MathUtils.clamp(cameraFocus.z,cameraBounds.minZ,cameraBounds.maxZ);
  app.dataset.cameraFocusX=cameraFocus.x.toFixed(2);app.dataset.cameraFocusZ=cameraFocus.z.toFixed(2);
  desiredCameraPosition.copy(cameraFocus).add(cameraOffset);
  camera.position.lerp(desiredCameraPosition,1-Math.exp(-dt*7));camera.lookAt(cameraFocus);
  mapUpdateTimer+=dt;
  if(mapUpdateTimer>=1/30){mapUpdateTimer%=1/30;map.update(gameTime);}
  renderer.render(scene,camera);
  healthOverlayTimer+=dt;
  if(healthOverlayTimer>=1/30){healthOverlayTimer%=1/30;updateWorldHealthOverlay();}
}
animate();

window.addEventListener('resize',()=>{
  camera.aspect=window.innerWidth/window.innerHeight;camera.updateProjectionMatrix();cameraBounds=calculateCameraBounds();
  renderer.setSize(window.innerWidth,window.innerHeight);
  resizeWorldHealthOverlay();
  const r=renderer.domElement.getBoundingClientRect();cursor.x=THREE.MathUtils.clamp(cursor.x,0,r.width);cursor.y=THREE.MathUtils.clamp(cursor.y,0,r.height);updateCursor();
});

function minimapWorldPosition(event:PointerEvent){
  const r=miniMap.getBoundingClientRect();
  const u=THREE.MathUtils.clamp((event.clientX-r.left)/r.width,0,1),v=THREE.MathUtils.clamp((event.clientY-r.top)/r.height,0,1);
  return {x:MAP_BOUNDS.minX+u*(MAP_BOUNDS.maxX-MAP_BOUNDS.minX),z:MAP_BOUNDS.minZ+v*(MAP_BOUNDS.maxZ-MAP_BOUNDS.minZ)};
}
function focusFromMinimap(event:PointerEvent){
  const target=minimapWorldPosition(event);cameraLocked=false;
  if(document.pointerLockElement===renderer.domElement)document.exitPointerLock();
  cameraFocus.set(target.x,0,target.z);updateCameraButton();
  app.dataset.minimapFocusCount=String(Number(app.dataset.minimapFocusCount||'0')+1);
  setStatus('Обзор перемещён на выбранный участок карты.',1.5);
}
function moveFromMinimap(event:PointerEvent){
  const target=minimapWorldPosition(event);
  app.dataset.minimapMoveCount=String(Number(app.dataset.minimapMoveCount||'0')+1);
  issueMove(target.x,target.z);
}
miniMap.addEventListener('contextmenu',e=>e.preventDefault());
miniMap.addEventListener('pointerdown',event=>{
  if(event.button===0){event.preventDefault();focusFromMinimap(event);}
  else if(event.button===2){event.preventDefault();moveFromMinimap(event);}
});

function startMatch(){
  waveTimer=30;renderInventory();renderShop();setShopOpen(true);updateHud();drawMinimap();
  waveLabel.textContent='ПОДГОТОВКА · ПЕРВАЯ ВОЛНА ЧЕРЕЗ 30 СЕК';
  app.dataset.gold=String(gold);app.dataset.inventoryCount='0';
}
startMatch();
