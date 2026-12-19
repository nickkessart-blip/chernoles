import * as THREE from 'three';
import {
  BRIDGES, FOREST_ZONES, LANES, MAP_BASES, NEUTRAL_CAMPS, RIVER_PATH,
  RIVER_BANK_WIDTH, RIVER_WIDTH, TOWER_ANCHORS, getPointOnPolyline,
  distanceToPolyline, type LaneId, type MapPoint, type TeamId
} from './map-layout';

export type StructureKind='tower'|'barracks'|'ancient-tower'|'ancient';
export interface MapCollider{x:number;z:number;r:number;}
export interface StructureState{
  id:string;team:TeamId;kind:StructureKind;laneId?:LaneId;tier?:number;progress?:number;
  position:MapPoint;health:number;maxHealth:number;attackRange:number;attackDamage:number;
  attackCooldown:number;attackTimer:number;alive:boolean;mesh:THREE.Group;
}
export interface BuiltMapScene{colliders:MapCollider[];buildings:StructureState[];treeCount:number;}

const mat=(color:number,roughness=1)=>new THREE.MeshStandardMaterial({color,roughness,side:THREE.DoubleSide});
const point=(x:number,z:number):MapPoint=>({x,z});

function ribbon(points:readonly MapPoint[],width:number,y:number,material:THREE.Material):THREE.Mesh{
  const positions=new Float32Array(points.length*6),indices:number[]=[];
  for(let i=0;i<points.length;i++){
    const prev=points[Math.max(0,i-1)],next=points[Math.min(points.length-1,i+1)];
    const dx=next.x-prev.x,dz=next.z-prev.z,length=Math.hypot(dx,dz)||1;
    const ox=-dz/length*width*.5,oz=dx/length*width*.5,o=i*6;
    positions[o]=points[i].x+ox;positions[o+1]=y;positions[o+2]=points[i].z+oz;
    positions[o+3]=points[i].x-ox;positions[o+4]=y;positions[o+5]=points[i].z-oz;
    if(i<points.length-1){const v=i*2;indices.push(v,v+1,v+2,v+1,v+3,v+2);}
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setIndex(indices);geo.computeVertexNormals();
  return new THREE.Mesh(geo,material);
}

function terrainTriangle(points:readonly MapPoint[],color:number,name:string):THREE.Mesh{
  const shape=new THREE.Shape();
  points.forEach((v,i)=>{const x=v.x,y=-v.z;if(i===0)shape.moveTo(x,y);else shape.lineTo(x,y);});
  shape.closePath();
  const mesh=new THREE.Mesh(new THREE.ShapeGeometry(shape),mat(color));
  mesh.name=name;mesh.rotation.x=-Math.PI/2;mesh.position.y=-.045;return mesh;
}

export function collectTreePositions():Array<MapPoint&{r:number;scale:number}>{
  const result:Array<MapPoint&{r:number;scale:number}>=[];
  let seed=0x5c41a7;
  const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/0x100000000;};
  for(const zone of FOREST_ZONES){
    for(let x=zone.center.x-zone.radiusX;x<=zone.center.x+zone.radiusX;x+=4.2){
      for(let z=zone.center.z-zone.radiusZ;z<=zone.center.z+zone.radiusZ;z+=4.2){
        const p={x:x+(random()-.5)*1.5,z:z+(random()-.5)*1.5};
        const nx=(p.x-zone.center.x)/zone.radiusX,nz=(p.z-zone.center.z)/zone.radiusZ;
        if(nx*nx+nz*nz>.9)continue;
        if(LANES.some(l=>distanceToPolyline(p,l.points)<l.width/2+2.6))continue;
        if(distanceToPolyline(p,RIVER_PATH)<RIVER_WIDTH/2+3.8)continue;
        if(NEUTRAL_CAMPS.some(c=>Math.hypot(p.x-c.position.x,p.z-c.position.z)<c.clearingRadius+1.6))continue;
        if(Object.values(MAP_BASES).some(b=>Math.hypot(p.x-b.position.x,p.z-b.position.z)<15))continue;
        if(TOWER_ANCHORS.some(t=>Math.hypot(p.x-t.position.x,p.z-t.position.z)<3.8))continue;
        const scale=.85+random()*.35;
        result.push({x:p.x,z:p.z,r:.72*scale,scale});
      }
    }
  }
  return result;
}

function addTrees(scene:THREE.Scene,colliders:MapCollider[],trees:Array<MapPoint&{r:number;scale:number}>):void{
  if(!trees.length)return;
  const trunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.2,.34,2.4,5),mat(0x503b2b),trees.length);
  const crowns=new THREE.InstancedMesh(new THREE.ConeGeometry(1.55,3.8,5),mat(0x29432c),trees.length);
  trunks.name='forest-trunks';crowns.name='forest-canopies';
  const dummy=new THREE.Object3D(),tone=new THREE.Color();
  for(let i=0;i<trees.length;i++){
    const tree=trees[i],s=tree.scale;
    dummy.position.set(tree.x,1.2*s,tree.z);dummy.rotation.y=(i*1.71)%6.28;dummy.scale.setScalar(s);
    dummy.updateMatrix();trunks.setMatrixAt(i,dummy.matrix);
    tone.setHSL(.28+(i%4)*.012,.32,.2+(i%3)*.018);trunks.setColorAt(i,tone);
    dummy.position.y=3.45*s;dummy.scale.set(s*1.05,s,s*1.05);dummy.updateMatrix();
    crowns.setMatrixAt(i,dummy.matrix);crowns.setColorAt(i,tone);
    colliders.push({x:tree.x,z:tree.z,r:tree.r});
  }
  for(const mesh of [trunks,crowns]){mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();scene.add(mesh);}
}

function addBridge(scene:THREE.Scene,p:MapPoint,index:number):void{
  const group=new THREE.Group();group.name='river-bridge-'+index;
  group.position.set(p.x,0,p.z);group.rotation.y=Math.PI/4;
  const deck=new THREE.Mesh(new THREE.BoxGeometry(15,.38,7.6),mat(0x75674f));
  deck.position.y=.12;group.add(deck);
  for(const side of [-1,1]){
    const rail=new THREE.Mesh(new THREE.BoxGeometry(15,.62,.35),mat(0x484333));
    rail.position.set(0,.55,side*3.55);group.add(rail);
  }
  for(let i=-3;i<=3;i++){
    const plank=new THREE.Mesh(new THREE.BoxGeometry(.16,.05,6.8),mat(0x514632));
    plank.position.set(i*2,.34,0);group.add(plank);
  }
  scene.add(group);
}

function addCampLandmark(scene:THREE.Scene,p:MapPoint,index:number):void{
  const group=new THREE.Group();group.name='neutral-camp-'+index;
  const plinth=new THREE.Mesh(new THREE.CylinderGeometry(.9,1.15,.42,6),mat(0x5c5849));
  plinth.position.y=.2;group.add(plinth);
  const post=new THREE.Mesh(new THREE.CylinderGeometry(.15,.23,2.2,5),mat(0x513b2b));
  post.position.y=1.25;group.add(post);
  const cross=new THREE.Mesh(new THREE.BoxGeometry(1.15,.16,.18),mat(0x513b2b));
  cross.position.y=1.75;group.add(cross);
  group.position.set(p.x,0,p.z);scene.add(group);
}

function createBuilding(scene:THREE.Scene,data:{id:string;team:TeamId;kind:StructureKind;laneId?:LaneId;tier?:number;progress?:number;position:MapPoint},colliders:MapCollider[]):StructureState{
  const group=new THREE.Group();group.name=data.id;
  const radiant=data.team==='radiant',teamColor=mat(radiant?0x859b73:0x9a6759),stone=mat(0x625e50);
  if(data.kind==='tower'||data.kind==='ancient-tower'){
    const s=data.kind==='ancient-tower'?1.25:1+(data.tier??1)*.08;
    const base=new THREE.Mesh(new THREE.CylinderGeometry(1.55*s,1.95*s,.72,7),stone);base.position.y=.36;group.add(base);
    const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.85*s,1.15*s,3.1*s,6),stone);shaft.position.y=2.2*s;group.add(shaft);
    const cap=new THREE.Mesh(new THREE.ConeGeometry(1.35*s,1.55*s,6),teamColor);cap.position.y=4.5*s;group.add(cap);
  }else if(data.kind==='barracks'){
    const base=new THREE.Mesh(new THREE.BoxGeometry(6.2,2.7,5.4),stone);base.position.y=1.35;group.add(base);
    const roof=new THREE.Mesh(new THREE.ConeGeometry(4.4,2.8,4),teamColor);roof.position.y=4;roof.rotation.y=Math.PI/4;group.add(roof);
  }else{
    const plinth=new THREE.Mesh(new THREE.CylinderGeometry(4.5,5.5,1.1,8),stone);plinth.position.y=.55;group.add(plinth);
    const core=new THREE.Mesh(new THREE.DodecahedronGeometry(3.2,1),teamColor);core.position.y=4.2;group.add(core);
    const rune=new THREE.Mesh(new THREE.OctahedronGeometry(1.15),new THREE.MeshBasicMaterial({color:radiant?0xb8d08c:0xd08b72}));
    rune.position.y=7;group.add(rune);
  }
  group.position.set(data.position.x,0,data.position.z);scene.add(group);
  const colliderRadius=data.kind==='ancient'?5.2:data.kind==='barracks'?3.2:data.kind==='ancient-tower'?1.9:1.55;
  colliders.push({x:data.position.x,z:data.position.z,r:colliderRadius});
  const maxHealth=data.kind==='ancient'?3500:data.kind==='barracks'?1600:data.kind==='ancient-tower'?1900:data.tier===3?1700:data.tier===2?1300:1000;
  return {...data,health:maxHealth,maxHealth,attackRange:data.kind==='tower'||data.kind==='ancient-tower'?17:0,
    attackDamage:data.kind==='tower'||data.kind==='ancient-tower'?26:0,attackCooldown:1.15,attackTimer:.3,alive:true,mesh:group};
}

function addFortress(scene:THREE.Scene,team:TeamId,buildings:StructureState[],colliders:MapCollider[]):void{
  const base=MAP_BASES[team==='radiant'?'southwest':'northeast'].position;
  const inward=team==='radiant'?{x:1,z:-1}:{x:-1,z:1};
  for(let i=0;i<2;i++){
    const side=i===0?-1:1;
    const pos={x:base.x+inward.x*(8+i*3)+side*3.7,z:base.z+inward.z*(8+i*3)+side*3.7};
    buildings.push(createBuilding(scene,{id:team+'-ancient-tower-'+i,team,kind:'ancient-tower',position:pos},colliders));
  }
  for(const lane of LANES){
    const t=team==='radiant'?.06:.94,pos=getPointOnPolyline(lane.points,t);
    const a=lane.points[Math.max(0,Math.floor(t*(lane.points.length-1)))];
    const b=lane.points[Math.min(lane.points.length-1,Math.floor(t*(lane.points.length-1))+1)];
    const length=Math.hypot(b.x-a.x,b.z-a.z)||1,normal={x:-(b.z-a.z)/length,z:(b.x-a.x)/length};
    for(let i=0;i<2;i++){
      const side=i===0?-1:1;
      buildings.push(createBuilding(scene,{id:team+'-'+lane.id+'-barracks-'+i,team,kind:'barracks',laneId:lane.id,progress:t,
        position:{x:pos.x+normal.x*side*3.2,z:pos.z+normal.z*side*3.2}},colliders));
    }
  }
  buildings.push(createBuilding(scene,{id:team+'-ancient',team,kind:'ancient',position:{x:base.x-inward.x*3.2,z:base.z-inward.z*3.2}},colliders));
  const fountain=new THREE.Mesh(new THREE.CylinderGeometry(5.5,6.6,.25,12),mat(team==='radiant'?0x566e4b:0x684940));
  fountain.position.set(base.x,.12,base.z);scene.add(fountain);
}

export function buildClassicMap(scene:THREE.Scene):BuiltMapScene{
  const colliders:MapCollider[]=[],buildings:StructureState[]=[];
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(176,176),mat(0x707957));
  ground.name='battlefield-ground';ground.rotation.x=-Math.PI/2;ground.position.y=-.12;scene.add(ground);
  scene.add(terrainTriangle([point(-80,-80),point(-80,80),point(80,80)],0x66784e,'radiant-territory'));
  scene.add(terrainTriangle([point(-80,-80),point(80,-80),point(80,80)],0x514b3c,'dire-territory'));
  const bank=ribbon(RIVER_PATH,RIVER_BANK_WIDTH,-.035,mat(0x4d604c));bank.name='river-bank';scene.add(bank);
  const water=ribbon(RIVER_PATH,RIVER_WIDTH,.002,mat(0x274947,.45));water.name='river-water';scene.add(water);
  // Raised dirt lanes remain readable as they cross the shallow river.
  for(const lane of LANES){
    const edge=ribbon(lane.points,lane.width+2.2,.025,mat(0x35362d));edge.name='lane-edge-'+lane.id;scene.add(edge);
    const road=ribbon(lane.points,lane.width,.045,mat(lane.color));road.name='lane-'+lane.id;scene.add(road);
  }
  BRIDGES.forEach((p,index)=>addBridge(scene,p,index));
  const trees=collectTreePositions();addTrees(scene,colliders,trees);
  NEUTRAL_CAMPS.forEach((camp,index)=>addCampLandmark(scene,camp.position,index));
  for(const anchor of TOWER_ANCHORS){
    buildings.push(createBuilding(scene,{id:anchor.id,team:anchor.team,kind:'tower',laneId:anchor.laneId,tier:anchor.tier,progress:anchor.progress,position:anchor.position},colliders));
  }
  addFortress(scene,'radiant',buildings,colliders);addFortress(scene,'dire',buildings,colliders);
  return {colliders,buildings,treeCount:trees.length};
}
