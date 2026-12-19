import * as THREE from 'three';
import './style.css';
import { beginAttack, createCombatant, dealPhysicalDamage, restoreHealth, tickCombatant } from './game/combat';
import { findPath, type NavigationPoint } from './game/navigation';
import { LANES, MAP_BASES, MAP_BOUNDS, RIVER_PATH, getPointOnPolyline, isRiverBlocked, type LaneId, type TeamId } from './game/map-layout';
import { buildClassicMap, type StructureState } from './game/map-scene';
import { advanceLaneProgress, calculateCreepRewards, createWaveComposition, getCreepBuildingDamage, isStructureVulnerable, type CreepRole } from './game/moba-rules';
interface CreepUnit {
  team:TeamId;laneId:LaneId;role:CreepRole;slot:number;progress:number;x:number;z:number;
  health:number;damage:number;range:number;cooldown:number;attackTimer:number;speed:number;
  bounty:number;experience:number;active:boolean;
}
const app=document.querySelector<HTMLDivElement>('#app')!;
const scene=new THREE.Scene();
scene.background=new THREE.Color(0x536047);
const camera=new THREE.PerspectiveCamera(42,window.innerWidth/window.innerHeight,.1,320);
const cameraOffset=new THREE.Vector3(0,29,24);
const cameraFocus=new THREE.Vector3(MAP_BASES.southwest.position.x,0,MAP_BASES.southwest.position.z);
const desiredCameraPosition=new THREE.Vector3();
let cameraLocked=true;
camera.position.copy(cameraFocus).add(cameraOffset);camera.lookAt(cameraFocus);

const frustumRaycaster=new THREE.Raycaster();
const cameraGroundPlane=new THREE.Plane(new THREE.Vector3(0,1,0),0);
const frustumCorners=[new THREE.Vector2(-1,-1),new THREE.Vector2(-1,1),new THREE.Vector2(1,-1),new THREE.Vector2(1,1)];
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

let renderer:THREE.WebGLRenderer;
try{renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:'low-power'});}
catch{
  app.innerHTML='<div style="padding:40px;color:#ddd">Для игры требуется браузер с поддержкой WebGL2.</div>';
  throw new Error('WebGL2 renderer unavailable');
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio,1));
renderer.setSize(window.innerWidth,window.innerHeight);
renderer.shadowMap.enabled=false;renderer.outputColorSpace=THREE.SRGBColorSpace;
app.prepend(renderer.domElement);
renderer.domElement.addEventListener('contextmenu',event=>event.preventDefault());

const hint=document.querySelector<HTMLDivElement>('#hint')!;
const cameraButton=document.querySelector<HTMLButtonElement>('#cameraMode')!;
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

const mat=(color:number,roughness=1)=>new THREE.MeshStandardMaterial({color,roughness});
scene.add(new THREE.HemisphereLight(0xd2dcc0,0x353a2d,1.45));
const sun=new THREE.DirectionalLight(0xffe7c2,1.15);sun.position.set(-25,40,25);scene.add(sun);

const map=buildClassicMap(scene);
const buildings=map.buildings;
const staticColliders=map.colliders;

// Spatial buckets make each pathfinding collision check local instead of scanning the entire forest.
const COLLISION_CELL=6;
const colliderBuckets=new Map<string,typeof staticColliders>();
const bucketKey=(x:number,z:number)=>Math.floor(x/COLLISION_CELL)+','+Math.floor(z/COLLISION_CELL);
for(const obstacle of staticColliders){
  const key=bucketKey(obstacle.x,obstacle.z),bucket=colliderBuckets.get(key);
  if(bucket)bucket.push(obstacle);else colliderBuckets.set(key,[obstacle]);
}

const radiantSpawn={x:MAP_BASES.southwest.position.x+5.5,z:MAP_BASES.southwest.position.z-5.5};
const direSpawn={x:MAP_BASES.northeast.position.x-5.5,z:MAP_BASES.northeast.position.z+5.5};
const player=new THREE.Group();player.name='radiant-hero';
const playerBodyMat=mat(0x536044);
const playerBody=new THREE.Mesh(new THREE.CapsuleGeometry(.48,.88,3,6),playerBodyMat);playerBody.position.y=.95;player.add(playerBody);
const playerHead=new THREE.Mesh(new THREE.SphereGeometry(.38,8,7),mat(0x292c23));playerHead.position.set(0,1.78,.05);player.add(playerHead);
const playerWeapon=new THREE.Mesh(new THREE.BoxGeometry(.14,1.1,.2),mat(0x826a45));playerWeapon.position.set(.56,1.08,0);playerWeapon.rotation.z=-.35;player.add(playerWeapon);
const playerRing=new THREE.Mesh(new THREE.RingGeometry(.72,.86,28),new THREE.MeshBasicMaterial({color:0xc9d58b,side:THREE.DoubleSide}));
playerRing.rotation.x=-Math.PI/2;playerRing.position.y=.035;player.add(playerRing);
player.position.set(radiantSpawn.x,0,radiantSpawn.z);scene.add(player);

const bot=new THREE.Group();bot.name='dire-bot-hero';
const botBodyMat=new THREE.MeshStandardMaterial({color:0x75463b,roughness:.9,emissive:0x000000});
const botBody=new THREE.Mesh(new THREE.CapsuleGeometry(.5,.9,3,6),botBodyMat);botBody.position.y=.95;bot.add(botBody);
const botHead=new THREE.Mesh(new THREE.SphereGeometry(.39,8,7),mat(0x282522));botHead.position.set(0,1.8,.05);bot.add(botHead);
const botRing=new THREE.Mesh(new THREE.RingGeometry(.72,.86,28),new THREE.MeshBasicMaterial({color:0xd08b72,side:THREE.DoubleSide}));
botRing.rotation.x=-Math.PI/2;botRing.position.y=.035;bot.add(botRing);
bot.position.set(direSpawn.x,0,direSpawn.z);scene.add(bot);

const hero=createCombatant({maxHealth:1000,health:1000,attackDamage:58,attackRange:3.4,attackCooldown:.92,moveSpeed:5.4,armor:6});
const enemyHero=createCombatant({maxHealth:900,health:900,attackDamage:42,attackRange:3.25,attackCooldown:1.2,moveSpeed:3.5,armor:5});
let heroMana=300,maxMana=300,heroXp=0,heroLevel=1,gold=600,heroKills=0,deaths=0;
let moveSpeedBuff=0,attackSpeedBuff=0,heroRespawn=0,botRespawn=0,botProgress=.97;
let attackOrderActive=false;
let gameOver:TeamId|null=null;
let waveNumber=0,waveTimer=2,gameTime=0;
let statusMessage='Добро пожаловать. Первая волна уже вышла на линии.';
let statusTimer=7;
const heroBaseCooldown=hero.stats.attackCooldown;

const MAX_CREEPS=96;
const creepGeometry=new THREE.CapsuleGeometry(.3,.38,2,5);
const creepMeshes:Record<TeamId,THREE.InstancedMesh>={
  radiant:new THREE.InstancedMesh(creepGeometry,mat(0x849b69),MAX_CREEPS),
  dire:new THREE.InstancedMesh(creepGeometry,mat(0x9a6254),MAX_CREEPS)
};
creepMeshes.radiant.name='radiant-lane-creeps';creepMeshes.dire.name='dire-lane-creeps';
const zeroMatrix=new THREE.Matrix4().compose(new THREE.Vector3(0,-100,0),new THREE.Quaternion(),new THREE.Vector3(0,0,0));
for(const team of ['radiant','dire'] as const){
  for(let i=0;i<MAX_CREEPS;i++)creepMeshes[team].setMatrixAt(i,zeroMatrix);
  creepMeshes[team].instanceMatrix.needsUpdate=true;scene.add(creepMeshes[team]);
}
const creepSlots:Record<TeamId,Array<CreepUnit|null>>={radiant:Array(MAX_CREEPS).fill(null),dire:Array(MAX_CREEPS).fill(null)};
const creeps:CreepUnit[]=[];
const dummy=new THREE.Object3D();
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
const waveLabel=document.querySelector<HTMLElement>('#waveCount')!;
const heroHpLabel=document.querySelector<HTMLElement>('#heroHp')!;
const heroManaLabel=document.querySelector<HTMLElement>('#heroMana')!;
const botHpLabel=document.querySelector<HTMLElement>('#botHp')!;
const gameOverPanel=document.querySelector<HTMLDivElement>('#gameOver')!;
const miniMap=document.querySelector<HTMLCanvasElement>('#minimap')!;
const miniContext=miniMap.getContext('2d')!;
const shopMessage=document.querySelector<HTMLElement>('#shopMessage')!;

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
  hint.textContent=cursor.locked?'Свободный обзор · веди виртуальный курсор к краю · Esc — освободить мышь':'ПКМ — приказ движения · A — атака · S — стоп · Q W E R — способности · C — обзор карты';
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
window.addEventListener('keydown',event=>{if(event.code==='KeyC'&&!event.repeat)toggleCamera();});
updateCameraButton();updateHint();

function collides(x:number,z:number,radius:number):boolean{
  if(x<MAP_BOUNDS.minX+1||x>MAP_BOUNDS.maxX-1||z<MAP_BOUNDS.minZ+1||z>MAP_BOUNDS.maxZ-1)return true;
  if(isRiverBlocked({x,z},radius))return true;
  const cx=Math.floor(x/COLLISION_CELL),cz=Math.floor(z/COLLISION_CELL);
  for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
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
  routeIndex=0;stallTimer=0;
  if(route.length){isMoving=true;const end=route[route.length-1];moveTarget.set(end.x,0,end.z);setStatus('Герой выдвигается по приказу.',1.4);}
  else{isMoving=false;setStatus('Путь перекрыт. Выбери точку за свободным проходом.',2.5);}
}
renderer.domElement.addEventListener('pointerdown',event=>{
  if(event.button!==2)return;event.preventDefault();
  const r=renderer.domElement.getBoundingClientRect();
  const x=cursor.locked?cursor.x:event.clientX-r.left,y=cursor.locked?cursor.y:event.clientY-r.top;
  pointer.x=x/r.width*2-1;pointer.y=-(y/r.height)*2+1;
  raycaster.setFromCamera(pointer,camera);
  const hit=new THREE.Vector3();
  if(raycaster.ray.intersectPlane(clickGroundPlane,hit)&&hero.alive&&!gameOver)issueMove(hit.x,hit.z);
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
function damageBuilding(building:StructureState,damage:number,award=true){
  if(!building.alive||!isStructureVulnerable(building,buildings))return;
  building.health=Math.max(0,building.health-damage);
  if(building.health===0){
    building.alive=false;building.mesh.visible=false;
    if(award&&building.team==='dire'){gold+=building.kind==='tower'?180:building.kind==='barracks'?220:300;awardXp(150);}
    setStatus(building.kind==='ancient'?(building.team==='dire'?'Древний врага разрушен! Победа!':'Наш Древний разрушен. Поражение.'):'Разрушено строение: '+building.id,4);
    if(building.kind==='ancient')finishMatch(enemyTeam(building.team));
  }
}
function deactivateCreep(unit:CreepUnit,killer:TeamId,heroLastHit=false){
  if(!unit.active)return;
  unit.active=false;creepSlots[unit.team][unit.slot]=null;
  const rewards=calculateCreepRewards({playerTeam:'radiant',creepTeam:unit.team,killerTeam:killer,heroLastHit,
    heroAlive:hero.alive,heroDistance:distanceXZ(player.position,unit),bounty:unit.bounty,experience:unit.experience});
  gold+=rewards.gold;
  if(rewards.experience>0)awardXp(rewards.experience);
}
function damageCreep(unit:CreepUnit,damage:number,killer:TeamId,heroLastHit=false){
  if(!unit.active)return;
  unit.health=Math.max(0,unit.health-damage);
  if(unit.health===0)deactivateCreep(unit,killer,heroLastHit);
}
function spawnCreep(team:TeamId,laneId:LaneId,role:CreepRole,index:number,progress:number){
  const slot=creepSlots[team].findIndex(v=>v===null);if(slot<0)return;
  const stats=role==='melee'
    ?{health:260,damage:18,range:2.4,cooldown:1.15,bounty:38,experience:57,speed:2.3}
    :role==='ranged'
      ?{health:180,damage:24,range:8,cooldown:1.45,bounty:48,experience:69,speed:2.1}
      :{health:700,damage:34,range:7,cooldown:2.2,bounty:66,experience:88,speed:1.85};
  const lane=LANES.find(l=>l.id===laneId)!,pos=getPointOnPolyline(lane.points,progress);
  const unit:CreepUnit={team,laneId,role,slot,progress,x:pos.x,z:pos.z,health:stats.health,damage:stats.damage,range:stats.range,
    cooldown:stats.cooldown,attackTimer:.2+index*.16,speed:stats.speed,bounty:stats.bounty,experience:stats.experience,active:true};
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
    const enemyCreep=nextEnemyCreep(unit);
    if(enemyCreep){
      if(unit.attackTimer<=0){damageCreep(enemyCreep,unit.damage,unit.team);unit.attackTimer=unit.cooldown;}
      continue;
    }
    const targetBuilding=laneBuildingTarget(unit.team,unit.laneId);
    if(!targetBuilding){deactivateCreep(unit,unit.team);continue;}
    const d=distanceXZ(unit,targetBuilding.position);
    const buildingRadius=targetBuilding.kind==='ancient'?5.2:targetBuilding.kind==='barracks'?3.2:targetBuilding.kind==='ancient-tower'?1.9:1.55;
    const attackDistance=unit.range+buildingRadius+.6;
    if(d<=attackDistance){
      if(unit.attackTimer<=0){damageBuilding(targetBuilding,getCreepBuildingDamage(unit.role,unit.damage),false);unit.attackTimer=unit.cooldown;}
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
    if(targetCreep){damageCreep(targetCreep,building.attackDamage,building.team);building.attackTimer=building.attackCooldown;continue;}
    const targetHero=building.team==='radiant'?enemyHero:hero;
    const targetPos=building.team==='radiant'?bot.position:player.position;
    if(targetHero.alive&&distanceXZ(building.position,targetPos)<=building.attackRange){
      dealPhysicalDamage(targetHero,building.attackDamage);building.attackTimer=building.attackCooldown;
      if(!targetHero.alive){
        if(targetHero===hero){heroRespawn=10;deaths++;isMoving=false;attackOrderActive=false;player.visible=false;}
        else{botRespawn=18;bot.visible=false;}
      }
    }
  }
}
function spawnBotAgain(){
  restoreHealth(enemyHero);bot.visible=true;botProgress=.97;
  const pos=getPointOnPolyline(middleLane.points,botProgress);bot.position.set(pos.x,0,pos.z);
}
function updateBot(dt:number){
  if(!enemyHero.alive){botRespawn-=dt;if(botRespawn<=0)spawnBotAgain();return;}
  tickCombatant(enemyHero,dt);
  const d=distanceXZ(bot.position,player.position);
  if(d<13&&hero.alive){
    const dx=player.position.x-bot.position.x,dz=player.position.z-bot.position.z,len=Math.hypot(dx,dz)||1;
    if(d>enemyHero.stats.attackRange*.9){
      const nx=bot.position.x+dx/len*enemyHero.stats.moveSpeed*dt,nz=bot.position.z+dz/len*enemyHero.stats.moveSpeed*dt;
      if(!isRiverBlocked({x:nx,z:nz},botRadius)){bot.position.x=nx;bot.position.z=nz;}
      bot.rotation.y=Math.atan2(dx,dz);
    }else if(enemyHero.attackTimer<=0){
      beginAttack(enemyHero);dealPhysicalDamage(hero,enemyHero.stats.attackDamage);
      if(!hero.alive){heroRespawn=10;deaths++;isMoving=false;attackOrderActive=false;player.visible=false;}
    }
  }else{
    const length=laneLengths.get('middle')??190;
    botProgress=Math.max(.08,botProgress-enemyHero.stats.moveSpeed*dt/length);
    const p=getPointOnPolyline(middleLane.points,botProgress);bot.position.set(p.x,0,p.z);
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
    dealPhysicalDamage(enemyHero,hero.stats.attackDamage);
    if(!enemyHero.alive){heroKills++;gold+=300;awardXp(300);botRespawn=18;bot.visible=false;setStatus('Вражеский герой повержен. +300 золота.',4);}
  }else damageBuilding(target.building,hero.stats.attackDamage,true);
}
function heroAttack(){
  if(!attackOrderActive||!hero.alive||gameOver||hero.attackTimer>0)return;
  const target=targetInRange();if(!target)return;
  beginAttack(hero);hitTarget(target);
}
function castAbility(key:'q'|'w'|'e'|'r'){
  if(!hero.alive||gameOver)return;
  const cost=skillInfo[key].cost;
  if(cooldowns[key]>0||heroMana<cost){setStatus('Недостаточно маны или способность ещё перезаряжается.',2);return;}
  heroMana-=cost;cooldowns[key]=skillInfo[key].cooldown;
  if(key==='w'){
    hero.stats.health=Math.min(hero.stats.maxHealth,hero.stats.health+240);
    setStatus('Живица восстановила здоровье.',2);return;
  }
  if(key==='e'){moveSpeedBuff=5;attackSpeedBuff=5;setStatus('Быстрый шаг: скорость и атака усилены на 5 секунд.',2);return;}
  const radius=key==='q'?5.8:10,damage=key==='q'?115:290;
  let hits=0;
  for(const creep of creeps)if(creep.active&&creep.team==='dire'&&distanceXZ(player.position,creep)<=radius){damageCreep(creep,damage,'radiant',true);hits++;}
  if(enemyHero.alive&&distanceXZ(player.position,bot.position)<=radius){
    dealPhysicalDamage(enemyHero,damage);
    if(!enemyHero.alive){heroKills++;gold+=300;awardXp(300);botRespawn=18;bot.visible=false;}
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
  if(key==='q'||key==='w'||key==='e'||key==='r')castAbility(key);
  else if(key==='a')attackNearest();
  else if(key==='s'){isMoving=false;attackOrderActive=false;route=[];setStatus('Приказы остановлены.',1.4);}
  else if(event.code==='Space'){event.preventDefault();attackNearest();}
});
for(const button of abilityButtons)button.addEventListener('click',()=>castAbility(button.dataset.ability as 'q'|'w'|'e'|'r'));

function buyItem(item:string){
  const nearBase=distanceXZ(player.position,radiantSpawn)<22;
  const data=item==='blade'?{cost:260,name:'Клинок',apply:()=>hero.stats.attackDamage+=12}
    :item==='boots'?{cost:300,name:'Сапоги',apply:()=>hero.stats.moveSpeed+=.8}
    :{cost:450,name:'Сердце',apply:()=>{hero.stats.maxHealth+=180;hero.stats.health+=180;}};
  if(!nearBase){shopMessage.textContent='Магазин доступен у фонтана.';return;}
  if(gold<data.cost){shopMessage.textContent='Недостаточно золота.';return;}
  gold-=data.cost;data.apply();shopMessage.textContent='Куплено: '+data.name+'.';updateHud();
}
for(const button of document.querySelectorAll<HTMLButtonElement>('[data-item]'))button.addEventListener('click',()=>buyItem(button.dataset.item??''));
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
  if(Math.hypot(player.position.x-oldX,player.position.z-oldZ)>.01)stallTimer=0;else stallTimer+=dt;
  if(stallTimer>1.4){isMoving=false;setStatus('Путь перекрыт. Попробуй обойти препятствие.',2);}
}

const clock=new THREE.Clock();
let minimapTimer=0,hudTimer=0;
function drawMinimap(){
  const ctx=miniContext,w=miniMap.width,h=miniMap.height;
  ctx.clearRect(0,0,w,h);ctx.fillStyle='#18221a';ctx.fillRect(0,0,w,h);
  const px=(x:number)=>(x-MAP_BOUNDS.minX)/(MAP_BOUNDS.maxX-MAP_BOUNDS.minX)*w;
  const py=(z:number)=>(z-MAP_BOUNDS.minZ)/(MAP_BOUNDS.maxZ-MAP_BOUNDS.minZ)*h;
  ctx.strokeStyle='#293e3b';ctx.lineWidth=7;ctx.beginPath();
  RIVER_PATH.forEach((p,i)=>{if(i===0)ctx.moveTo(px(p.x),py(p.z));else ctx.lineTo(px(p.x),py(p.z));});ctx.stroke();
  for(const lane of LANES){ctx.strokeStyle='#8c7958';ctx.lineWidth=4;ctx.beginPath();lane.points.forEach((p,i)=>{if(i===0)ctx.moveTo(px(p.x),py(p.z));else ctx.lineTo(px(p.x),py(p.z));});ctx.stroke();}
  for(const b of buildings.filter(b=>b.kind==='tower'&&b.alive)){ctx.fillStyle=b.team==='radiant'?'#9dbd77':'#d18b70';ctx.fillRect(px(b.position.x)-2,py(b.position.z)-2,4,4);}
  ctx.fillStyle='#c9dc91';ctx.beginPath();ctx.arc(px(player.position.x),py(player.position.z),4,0,Math.PI*2);ctx.fill();
  if(enemyHero.alive){ctx.fillStyle='#df705c';ctx.beginPath();ctx.arc(px(bot.position.x),py(bot.position.z),4,0,Math.PI*2);ctx.fill();}
  for(const c of creeps){if(!c.active)continue;ctx.fillStyle=c.team==='radiant'?'#aacb83':'#cf8b74';ctx.fillRect(px(c.x)-1,py(c.z)-1,2,2);}
}
function updateHud(){
  hpFill.style.width=(hero.stats.health/hero.stats.maxHealth*100)+'%';
  manaFill.style.width=(heroMana/maxMana*100)+'%';
  const need=heroLevel*180;xpFill.style.width=(heroXp/need*100)+'%';
  heroHpLabel.textContent=Math.ceil(hero.stats.health)+' / '+hero.stats.maxHealth;
  heroManaLabel.textContent=Math.floor(heroMana)+' / '+maxMana;
  heroLevelLabel.textContent='УРОВЕНЬ '+heroLevel;goldLabel.textContent=gold+' ЗОЛОТА';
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
function updateCreepInstances(){
  for(const team of ['radiant','dire'] as const){
    const mesh=creepMeshes[team];
    for(let i=0;i<MAX_CREEPS;i++){
      const c=creepSlots[team][i];
      if(c?.active){
        dummy.position.set(c.x,.62,c.z);const s=c.role==='siege'?1.18:c.role==='ranged'?.92:.78;
        dummy.scale.set(s,s,s);dummy.rotation.set(0,team==='radiant'?0:Math.PI,0);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
      }else mesh.setMatrixAt(i,zeroMatrix);
    }
    mesh.instanceMatrix.needsUpdate=true;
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
  const dt=Math.min(clock.getDelta(),.04);
  if(!gameOver){
    gameTime+=dt;waveTimer-=dt;heroMana=Math.min(maxMana,heroMana+5*dt);
    for(const key of ['q','w','e','r'] as const)cooldowns[key]=Math.max(0,cooldowns[key]-dt);
    moveSpeedBuff=Math.max(0,moveSpeedBuff-dt);attackSpeedBuff=Math.max(0,attackSpeedBuff-dt);
    hero.stats.attackCooldown=attackSpeedBuff>0?heroBaseCooldown*.65:heroBaseCooldown;
    if(waveTimer<=0){spawnWave();waveTimer+=30;}
    tickCombatant(hero,dt);
    updateCreeps(dt);
    updateBot(dt);
    updateTowers(dt);
    moveHero(dt);
    heroAttack();
    if(!hero.alive){
      heroRespawn-=dt;
      if(heroRespawn<=0){restoreHealth(hero);heroMana=maxMana;player.position.set(radiantSpawn.x,0,radiantSpawn.z);player.visible=true;setStatus('Герой возродился у фонтана.',3);}
    }
    updateCreepInstances();
    waveLabel.textContent='ВОЛНА '+waveNumber+' · СЛЕДУЮЩАЯ ВОЛНА '+(waveNumber+1)+' ЧЕРЕЗ '+Math.ceil(waveTimer)+' СЕК';
    updateHudTimer(dt);updateMinimap(dt);
  }
  if(cameraLocked){
    const focus=new THREE.Vector3(player.position.x,0,player.position.z);
    cameraFocus.lerp(focus,1-Math.exp(-dt*7));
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
  desiredCameraPosition.copy(cameraFocus).add(cameraOffset);
  camera.position.lerp(desiredCameraPosition,1-Math.exp(-dt*7));camera.lookAt(cameraFocus);
  renderer.render(scene,camera);
}
animate();

window.addEventListener('resize',()=>{
  camera.aspect=window.innerWidth/window.innerHeight;camera.updateProjectionMatrix();cameraBounds=calculateCameraBounds();
  renderer.setSize(window.innerWidth,window.innerHeight);
  const r=renderer.domElement.getBoundingClientRect();cursor.x=THREE.MathUtils.clamp(cursor.x,0,r.width);cursor.y=THREE.MathUtils.clamp(cursor.y,0,r.height);updateCursor();
});

function positionMiniClick(event:MouseEvent){
  const r=miniMap.getBoundingClientRect(),x=(event.clientX-r.left)/r.width,z=(event.clientY-r.top)/r.height;
  issueMove(MAP_BOUNDS.minX+x*(MAP_BOUNDS.maxX-MAP_BOUNDS.minX),MAP_BOUNDS.minZ+z*(MAP_BOUNDS.maxZ-MAP_BOUNDS.minZ));
}
miniMap.addEventListener('contextmenu',e=>e.preventDefault());
miniMap.addEventListener('pointerdown',event=>{if(event.button===0)positionMiniClick(event);});

function startMatch(){
  spawnWave();waveTimer=30;updateHud();drawMinimap();
}
startMatch();
