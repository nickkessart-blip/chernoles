import * as THREE from 'three';
import {
  BRIDGES, BRIDGE_WIDTH, FOREST_ZONES, getPointOnPolyline, JUNGLE_PATHS, LANES,
  MAP_BASES, NEUTRAL_CAMPS, OBJECTIVE_SITES, RIVER_BANK_WIDTH, RIVER_PATH,
  RIVER_WIDTH, ROCK_RIDGES, TOWER_ANCHORS, WATCH_SITES, distanceToPolyline, type MapPoint
} from './map-layout';

export interface MapCollider { x: number; z: number; r: number; }
export interface BuiltMapScene { colliders: MapCollider[]; shrineLight: THREE.PointLight; }
const mat=(value:number,roughness=1,metalness=0)=>new THREE.MeshStandardMaterial({color:value,roughness,metalness,side:THREE.DoubleSide});

function makeRibbon(scene:THREE.Scene,name:string,points:readonly MapPoint[],width:number,material:THREE.Material,y:number):THREE.Mesh {
  const positions=new Float32Array(points.length*2*3),indices:number[]=[];
  for(let i=0;i<points.length;i++){
    const prev=points[Math.max(0,i-1)],next=points[Math.min(points.length-1,i+1)];
    const dx=next.x-prev.x,dz=next.z-prev.z,length=Math.hypot(dx,dz)||1;
    const ox=(-dz/length)*width*0.5,oz=(dx/length)*width*0.5,offset=i*6;
    positions[offset]=points[i].x+ox;positions[offset+1]=y;positions[offset+2]=points[i].z+oz;
    positions[offset+3]=points[i].x-ox;positions[offset+4]=y;positions[offset+5]=points[i].z-oz;
    if(i<points.length-1){const v=i*2;indices.push(v,v+1,v+2,v+1,v+3,v+2);}
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const mesh=new THREE.Mesh(geometry,material);mesh.name=name;scene.add(mesh);return mesh;
}

function makeCircle(scene:THREE.Scene,name:string,center:MapPoint,rx:number,rz:number,material:THREE.Material,y=-0.02):THREE.Mesh {
  const mesh=new THREE.Mesh(new THREE.CircleGeometry(1,40),material);
  mesh.name=name;mesh.rotation.x=-Math.PI/2;mesh.scale.set(rx,rz,1);
  mesh.position.set(center.x,y,center.z);scene.add(mesh);return mesh;
}

export function collectTreePositions():Array<MapPoint&{r:number;scale:number}>{
  const result:Array<MapPoint&{r:number;scale:number}>=[];
  let seed=0x4c1f23;
  const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/0x100000000;};
  for(const zone of FOREST_ZONES){
    for(let x=zone.center.x-zone.radiusX;x<=zone.center.x+zone.radiusX;x+=2.9){
      for(let z=zone.center.z-zone.radiusZ;z<=zone.center.z+zone.radiusZ;z+=2.9){
        const point={x:x+(random()-0.5)*1.5,z:z+(random()-0.5)*1.5};
        const nx=(point.x-zone.center.x)/zone.radiusX,nz=(point.z-zone.center.z)/zone.radiusZ;
        if(nx*nx+nz*nz>0.96)continue;
        if(LANES.some(l=>distanceToPolyline(point,l.points)<l.width*0.5+2.8))continue;
        if(JUNGLE_PATHS.some(path=>distanceToPolyline(point,path.points)<path.width*0.5+1.6))continue;
        if(distanceToPolyline(point,RIVER_PATH)<RIVER_WIDTH*0.5+4)continue;
        if(NEUTRAL_CAMPS.some(c=>Math.hypot(point.x-c.position.x,point.z-c.position.z)<c.clearingRadius+3.0))continue;
        if(OBJECTIVE_SITES.some(s=>Math.hypot(point.x-s.position.x,point.z-s.position.z)<9))continue;
        if(WATCH_SITES.some(s=>Math.hypot(point.x-s.x,point.z-s.z)<4.5))continue;
        if(BRIDGES.some(b=>Math.hypot(point.x-b.x,point.z-b.z)<6))continue;
        if(Object.values(MAP_BASES).some(b=>Math.hypot(point.x-b.position.x,point.z-b.position.z)<17))continue;
        if(TOWER_ANCHORS.some(t=>Math.hypot(point.x-t.position.x,point.z-t.position.z)<4.3))continue;
        const scale=0.82+random()*0.5;
        result.push({x:point.x,z:point.z,r:0.74*scale,scale});
      }
    }
  }
  return result;
}

function addTreeInstances(scene:THREE.Scene,colliders:MapCollider[],trees:Array<MapPoint&{r:number;scale:number}>):void{
  if(!trees.length)return;
  const trunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22,0.38,2.7,6),mat(0x463326),trees.length);
  const lower=new THREE.InstancedMesh(new THREE.ConeGeometry(1.9,3.6,6),mat(0x263d2c),trees.length);
  const upper=new THREE.InstancedMesh(new THREE.ConeGeometry(1.42,3.1,6),mat(0x314b34),trees.length);
  trunks.name='forest-tree-trunks';lower.name='forest-canopy-lower';upper.name='forest-canopy-upper';
  const dummy=new THREE.Object3D(),tone=new THREE.Color();
  for(let i=0;i<trees.length;i++){
    const tree=trees[i],scale=tree.scale,yaw=((i*37)%17)*0.19;
    dummy.rotation.set(0,yaw,0);dummy.scale.setScalar(scale);
    dummy.position.set(tree.x,1.35*scale,tree.z);dummy.updateMatrix();trunks.setMatrixAt(i,dummy.matrix);
    tone.setHSL(0.27+(i%5)*0.008,0.27,0.2+(i%4)*0.012);trunks.setColorAt(i,tone);
    dummy.position.y=3.05*scale;dummy.updateMatrix();lower.setMatrixAt(i,dummy.matrix);
    tone.setHSL(0.29+(i%4)*0.012,0.32,0.19+(i%3)*0.018);lower.setColorAt(i,tone);
    dummy.position.y=4.55*scale;dummy.scale.setScalar(scale*0.78);dummy.updateMatrix();
    upper.setMatrixAt(i,dummy.matrix);upper.setColorAt(i,tone);
    colliders.push({x:tree.x,z:tree.z,r:tree.r});
  }
  for(const mesh of [trunks,lower,upper]){mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();scene.add(mesh);}
}

function addRockRidges(scene:THREE.Scene,colliders:MapCollider[]):void{
  const positions:Array<{x:number;z:number;r:number;scale:number;yaw:number}>=[];
  for(const ridge of ROCK_RIDGES){
    for(let i=0;i<7;i++){
      const point=getPointOnPolyline(ridge,(i+0.35)/7.7);
      if(LANES.some(l=>distanceToPolyline(point,l.points)<l.width/2+5))continue;
      if(JUNGLE_PATHS.some(path=>distanceToPolyline(point,path.points)<path.width/2+3.2))continue;
      if(NEUTRAL_CAMPS.some(c=>Math.hypot(point.x-c.position.x,point.z-c.position.z)<c.clearingRadius+2))continue;
      const scale=0.9+((i+ridge.length)%4)*0.28;
      positions.push({x:point.x,z:point.z,r:0.9*scale,scale,yaw:i*0.37});
    }
  }
  if(!positions.length)return;
  const rocks=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1,0),mat(0x4b5046,0.95),positions.length);
  rocks.name='jungle-rock-ridges';const dummy=new THREE.Object3D();
  for(let i=0;i<positions.length;i++){
    const rock=positions[i];
    dummy.position.set(rock.x,rock.scale*0.68,rock.z);
    dummy.rotation.set(rock.yaw*0.4,rock.yaw,rock.yaw*0.2);
    dummy.scale.set(rock.scale*1.3,rock.scale*0.9,rock.scale);dummy.updateMatrix();
    rocks.setMatrixAt(i,dummy.matrix);colliders.push({x:rock.x,z:rock.z,r:rock.r});
  }
  rocks.instanceMatrix.needsUpdate=true;rocks.computeBoundingSphere();scene.add(rocks);
}

function addBase(scene:THREE.Scene,position:MapPoint,accent:number):void{
  const base=new THREE.Group();base.name='base-fortress';
  const courtyard=new THREE.Mesh(new THREE.CircleGeometry(13,40),mat(0x41483b));
  courtyard.rotation.x=-Math.PI/2;courtyard.position.y=-0.025;base.add(courtyard);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(10.5,0.45,6,36),mat(0x847354));
  ring.rotation.x=Math.PI/2;ring.position.y=0.25;base.add(ring);
  const platform=new THREE.Mesh(new THREE.CylinderGeometry(5.2,6.4,1.1,8),mat(0x514838));
  platform.position.y=0.55;base.add(platform);
  const keep=new THREE.Mesh(new THREE.BoxGeometry(5.2,3.3,5.2),mat(0x484338));
  keep.position.y=2.45;base.add(keep);
  const spire=new THREE.Mesh(new THREE.ConeGeometry(2.65,5,6),mat(accent));
  spire.position.y=6.55;base.add(spire);
  for(let i=0;i<8;i++){
    const angle=i/8*Math.PI*2;
    const pillar=new THREE.Mesh(new THREE.CylinderGeometry(0.55,0.8,3.2,6),mat(0x625746));
    pillar.position.set(Math.cos(angle)*8.5,1.6,Math.sin(angle)*8.5);base.add(pillar);
  }
  const beacon=new THREE.Mesh(new THREE.SphereGeometry(0.6,8,6),new THREE.MeshBasicMaterial({color:accent}));
  beacon.position.y=9.1;base.add(beacon);base.position.set(position.x,0,position.z);scene.add(base);
}

function addBridge(scene:THREE.Scene,point:MapPoint,index:number):void{
  const bridge=new THREE.Group();bridge.name='river-bridge-'+(index+1);
  bridge.position.set(point.x,0,point.z);bridge.rotation.y=Math.PI/4;
  const stone=mat(0x71634b),dark=mat(0x413b30);
  const deck=new THREE.Mesh(new THREE.BoxGeometry(15,0.42,BRIDGE_WIDTH),stone);deck.position.y=0.12;bridge.add(deck);
  const railA=new THREE.Mesh(new THREE.BoxGeometry(15,0.72,0.42),dark);
  railA.position.set(0,0.62,-BRIDGE_WIDTH*0.5+0.15);bridge.add(railA);
  const railB=railA.clone();railB.position.z=BRIDGE_WIDTH*0.5-0.15;bridge.add(railB);
  for(let i=-3;i<=3;i++){
    const plank=new THREE.Mesh(new THREE.BoxGeometry(0.22,0.08,BRIDGE_WIDTH-0.75),dark);
    plank.position.set(i*1.8,0.36,0);bridge.add(plank);
  }
  for(const x of [-6.4,6.4])for(const z of [-3.6,3.6]){
    const post=new THREE.Mesh(new THREE.CylinderGeometry(0.3,0.38,1.15,6),stone);
    post.position.set(x,0.72,z);bridge.add(post);
  }
  scene.add(bridge);
}

function addTower(scene:THREE.Scene,anchor:typeof TOWER_ANCHORS[number],colliders:MapCollider[]):void{
  const group=new THREE.Group();group.name='tower-'+anchor.id;
  const faction=anchor.team==='radiant'?0x879777:0x9a6659;
  const base=new THREE.Mesh(new THREE.CylinderGeometry(1.65,2.05,0.7,8),mat(0x554d3e));base.position.y=0.35;group.add(base);
  const shaft=new THREE.Mesh(new THREE.CylinderGeometry(0.9,1.25,3.3+anchor.tier*0.25,7),mat(anchor.tier===3?0x77705a:0x67604e));shaft.position.y=2.05;group.add(shaft);
  const crown=new THREE.Mesh(new THREE.ConeGeometry(1.45,1.5,6),mat(faction));crown.position.y=4.15+anchor.tier*0.25;group.add(crown);
  const beacon=new THREE.Mesh(new THREE.SphereGeometry(0.28,8,6),new THREE.MeshBasicMaterial({color:faction}));beacon.position.y=5.05+anchor.tier*0.25;group.add(beacon);
  group.position.set(anchor.position.x,0,anchor.position.z);scene.add(group);
  colliders.push({x:anchor.position.x,z:anchor.position.z,r:1.45});
}

function addCamp(scene:THREE.Scene,camp:typeof NEUTRAL_CAMPS[number]):void{
  const accent=camp.team==='radiant'?0x9e9a6e:0xb47c63;
  makeCircle(scene,'camp-clearing-'+camp.id,camp.position,camp.clearingRadius,camp.clearingRadius,mat(0x414b38),0.004);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(camp.clearingRadius*0.82,0.18,5,28),mat(0x77694d));
  ring.rotation.x=Math.PI/2;ring.position.set(camp.position.x,0.08,camp.position.z);scene.add(ring);
  const altar=new THREE.Mesh(new THREE.CylinderGeometry(0.45,0.7,1.9,6),mat(0x514535));
  altar.position.set(camp.position.x,0.95,camp.position.z);scene.add(altar);
  const rune=new THREE.Mesh(new THREE.OctahedronGeometry(0.42),new THREE.MeshBasicMaterial({color:accent}));
  rune.position.set(camp.position.x,2.05,camp.position.z);scene.add(rune);
  for(let i=0;i<4;i++){
    const angle=i/4*Math.PI*2+0.4;
    const stone=new THREE.Mesh(new THREE.DodecahedronGeometry(0.65,0),mat(0x55584c));
    stone.position.set(camp.position.x+Math.cos(angle)*camp.clearingRadius*0.72,0.45,camp.position.z+Math.sin(angle)*camp.clearingRadius*0.72);
    stone.rotation.set(angle*0.3,angle,angle*0.2);scene.add(stone);
  }
}

function addObjective(scene:THREE.Scene,site:typeof OBJECTIVE_SITES[number]):void{
  const group=new THREE.Group();group.name='objective-'+site.id;
  const outer=new THREE.Mesh(new THREE.CylinderGeometry(7.5,8.5,0.65,10),mat(0x423e32));outer.position.y=0.22;group.add(outer);
  const inner=new THREE.Mesh(new THREE.CylinderGeometry(4.4,5.2,0.45,8),mat(0x706044));inner.position.y=0.68;group.add(inner);
  const obelisk=new THREE.Mesh(new THREE.ConeGeometry(1.55,4.4,5),mat(site.accent));obelisk.position.y=3;group.add(obelisk);
  for(let i=0;i<5;i++){
    const angle=i/5*Math.PI*2;
    const pillar=new THREE.Mesh(new THREE.CylinderGeometry(0.35,0.55,2.1,5),mat(0x5d5544));
    pillar.position.set(Math.cos(angle)*6.3,1.05,Math.sin(angle)*6.3);group.add(pillar);
  }
  group.position.set(site.position.x,0,site.position.z);scene.add(group);
}

function addWatchStone(scene:THREE.Scene,point:MapPoint,index:number):void{
  const group=new THREE.Group();group.name='watch-stone-'+(index+1);
  const plinth=new THREE.Mesh(new THREE.CylinderGeometry(1.25,1.65,0.6,7),mat(0x554c3c));plinth.position.y=0.3;group.add(plinth);
  const pillar=new THREE.Mesh(new THREE.CylinderGeometry(0.58,0.86,2.4,6),mat(0x6a6048));pillar.position.y=1.65;group.add(pillar);
  const rune=new THREE.Mesh(new THREE.OctahedronGeometry(0.42),new THREE.MeshBasicMaterial({color:0xb0a071}));rune.position.y=3.1;group.add(rune);
  group.position.set(point.x,0,point.z);scene.add(group);
}

export function buildMapScene(scene:THREE.Scene):BuiltMapScene{
  const colliders:MapCollider[]=[];
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(176,176),mat(0x53604a));
  ground.name='chernoles-playfield';ground.rotation.x=-Math.PI/2;ground.position.y=-0.08;scene.add(ground);

  for(const zone of FOREST_ZONES){
    makeCircle(scene,'forest-floor-'+zone.id,zone.center,zone.radiusX,zone.radiusZ,
      new THREE.MeshStandardMaterial({color:zone.color,roughness:1,transparent:true,opacity:0.78,side:THREE.DoubleSide}),-0.025);
  }
  for(const lane of LANES){
    makeRibbon(scene,'lane-edge-'+lane.id,lane.points,lane.width+2.3,mat(0x302f26),-0.035);
    makeRibbon(scene,'lane-surface-'+lane.id,lane.points,lane.width,mat(lane.color),-0.008);
    makeRibbon(scene,'lane-worn-track-'+lane.id,lane.points,1.1,new THREE.MeshStandardMaterial({color:0xa49571,roughness:1,transparent:true,opacity:0.28,side:THREE.DoubleSide}),0.004);
  }
  for(const path of JUNGLE_PATHS){
    makeRibbon(scene,'jungle-path-edge-'+path.id,path.points,path.width+1.2,mat(0x303629),-0.028);
    makeRibbon(scene,'jungle-path-'+path.id,path.points,path.width,mat(0x625640),-0.005);
  }
  makeRibbon(scene,'blackwater-banks',RIVER_PATH,RIVER_BANK_WIDTH,mat(0x53634c),-0.025);
  makeRibbon(scene,'blackwater-river',RIVER_PATH,RIVER_WIDTH,mat(0x24413f,0.28,0.12),0.01);
  makeRibbon(scene,'blackwater-current',RIVER_PATH,1,new THREE.MeshStandardMaterial({color:0x678076,roughness:0.25,transparent:true,opacity:0.46,side:THREE.DoubleSide}),0.028);
  BRIDGES.forEach((point,index)=>addBridge(scene,point,index));

  addRockRidges(scene,colliders);
  const trees=collectTreePositions();addTreeInstances(scene,colliders,trees);
  if(trees.length){
    const shrubs=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.78,0),mat(0x425b39),trees.length);
    shrubs.name='forest-understory';const dummy=new THREE.Object3D();
    for(let i=0;i<trees.length;i++){
      const tree=trees[i];
      dummy.position.set(tree.x+((i%3)-1)*1.6,0.55,tree.z+((i%4)-1.5)*1.25);
      dummy.rotation.set(0.2,i*0.63,0.12);dummy.scale.set(0.5,0.38,0.6);dummy.updateMatrix();
      shrubs.setMatrixAt(i,dummy.matrix);
    }
    shrubs.instanceMatrix.needsUpdate=true;shrubs.computeBoundingSphere();scene.add(shrubs);
  }
  for(const anchor of TOWER_ANCHORS)addTower(scene,anchor,colliders);
  for(const camp of NEUTRAL_CAMPS)addCamp(scene,camp);
  for(const site of OBJECTIVE_SITES)addObjective(scene,site);
  WATCH_SITES.forEach((point,index)=>addWatchStone(scene,point,index));
  addBase(scene,MAP_BASES.southwest.position,0x87916a);
  addBase(scene,MAP_BASES.northeast.position,0x9a6254);

  const shrinePosition=OBJECTIVE_SITES[0].position;
  const shrineLight=new THREE.PointLight(0xffa653,2.1,24,2);
  shrineLight.position.set(shrinePosition.x,5.5,shrinePosition.z);scene.add(shrineLight);
  return {colliders,shrineLight};
}
