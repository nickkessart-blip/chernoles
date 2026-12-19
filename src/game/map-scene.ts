import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  BRIDGES, FOREST_ZONES, LANES, MAP_BASES, NEUTRAL_CAMPS, OBJECTIVE_SITES, WATCH_SITES, RIVER_PATH,
  RIVER_BANK_WIDTH, RIVER_WIDTH, TOWER_ANCHORS, getPointOnPolyline,
  getBaseAncientPosition, getBaseAncientTowerPositions, getBaseBarracksPositions,
  distanceToPolyline, type LaneId, type MapPoint, type TeamId
} from './map-layout';

export type StructureKind='tower'|'barracks'|'ancient-tower'|'ancient';
export interface MapCollider{x:number;z:number;r:number;}
export interface StructureState{
  id:string;team:TeamId;kind:StructureKind;laneId?:LaneId;tier?:number;progress?:number;
  position:MapPoint;health:number;maxHealth:number;attackRange:number;attackDamage:number;
  attackCooldown:number;attackTimer:number;alive:boolean;mesh:THREE.Group;
}
export interface BuiltMapScene{
  colliders:MapCollider[];
  buildings:StructureState[];
  treeCount:number;
  update(time:number):void;
}

const materialCache=new Map<string,THREE.MeshStandardMaterial>();
const mat=(color:number,roughness=1,metalness=0,emissive=0x000000,emissiveIntensity=0):THREE.MeshStandardMaterial=>{
  const key=[color,roughness,metalness,emissive,emissiveIntensity].join(':');
  let value=materialCache.get(key);
  if(!value){value=new THREE.MeshStandardMaterial({color,roughness,metalness,emissive,emissiveIntensity,side:THREE.DoubleSide});materialCache.set(key,value);}
  return value;
};
const point=(x:number,z:number):MapPoint=>({x,z});
function seeded(seed:number){
  let state=seed>>>0;
  return ()=>{state=(state*1664525+1013904223)>>>0;return state/0x100000000;};
}
function createGroundTexture():THREE.CanvasTexture{
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;
  const ctx=canvas.getContext('2d')!,random=seeded(0x71a44f);
  ctx.fillStyle='#414b35';ctx.fillRect(0,0,512,512);
  for(let i=0;i<14500;i++){
    const x=random()*512,y=random()*512,r=.35+random()*2.2;
    ctx.globalAlpha=.08+random()*.2;ctx.fillStyle=random()>.58?'#71805a':random()>.5?'#263729':'#8c805b';
    ctx.beginPath();ctx.ellipse(x,y,r*1.5,r,random()*Math.PI,0,Math.PI*2);ctx.fill();
  }
  for(let i=0;i<360;i++){
    const x=random()*512,y=random()*512,length=4+random()*19;
    ctx.globalAlpha=.12+random()*.18;ctx.strokeStyle=random()>.5?'#a0a078':'#202b20';
    ctx.lineWidth=.6+random()*1.3;ctx.beginPath();ctx.moveTo(x,y);
    ctx.quadraticCurveTo(x+length*.4,y-length*.7,x+length,y+length*.25);ctx.stroke();
  }
  ctx.globalAlpha=1;
  const texture=new THREE.CanvasTexture(canvas);texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.repeat.set(28,28);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;return texture;
}
function createRoadTexture():THREE.CanvasTexture{
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;
  const ctx=canvas.getContext('2d')!,random=seeded(0x5f319c);
  ctx.fillStyle='#504638';ctx.fillRect(0,0,512,512);
  for(let i=0;i<2200;i++){
    const x=random()*512,y=random()*512,w=3+random()*16,h=2+random()*10;
    ctx.globalAlpha=.1+random()*.18;ctx.fillStyle=random()>.5?'#a0936d':'#292c25';
    ctx.beginPath();ctx.ellipse(x,y,w,h,random()*.8,0,Math.PI*2);ctx.fill();
  }
  for(let y=0;y<512;y+=54)for(let x=0;x<512;x+=64){
    const px=x+((y/54)%2)*28+(random()-.5)*8,py=y+(random()-.5)*8;
    const rw=20+random()*24,rh=10+random()*13;
    ctx.globalAlpha=.26+random()*.18;ctx.fillStyle=random()>.5?'#9a8965':'#766b50';
    ctx.beginPath();ctx.roundRect(px,py,rw,rh,4);ctx.fill();
    ctx.globalAlpha=.25;ctx.strokeStyle='#c1ad81';ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(px+3,py+2);ctx.lineTo(px+rw-5,py+2);ctx.stroke();
  }
  ctx.globalAlpha=1;
  const texture=new THREE.CanvasTexture(canvas);texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.repeat.set(1,1);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;return texture;
}
function createRiverMaterial():{material:THREE.ShaderMaterial;time:{value:number}}{
  const time={value:0};
  const material=new THREE.ShaderMaterial({
    uniforms:{uTime:time},
    vertexShader:'varying vec2 vUv;\nvoid main(){vUv=uv;vec4 world=modelMatrix*vec4(position,1.0);gl_Position=projectionMatrix*viewMatrix*world;}',
    fragmentShader:'precision highp float;\nuniform float uTime;\nvarying vec2 vUv;\nvoid main(){float drift=sin(vUv.x*8.0+vUv.y*5.0+uTime*.17);float ripple=sin(vUv.y*24.0-vUv.x*7.0-uTime*.25);float glint=smoothstep(.68,.92,drift*.25+ripple*.28+.34);vec3 deep=vec3(.014,.038,.035);vec3 mid=vec3(.035,.075,.062);vec3 color=mix(deep,mid,.28+.18*drift);color+=vec3(.035,.065,.044)*glint;gl_FragColor=vec4(color,.92);}',
    transparent:true,depthWrite:false,side:THREE.DoubleSide
  });
  return {material,time};
}
function ribbon(points:readonly MapPoint[],width:number,y:number,material:THREE.Material):THREE.Mesh{
  const positions=new Float32Array(points.length*6),uvs=new Float32Array(points.length*4),indices:number[]=[];
  let distance=0;
  for(let i=0;i<points.length;i++){
    const prev=points[Math.max(0,i-1)],next=points[Math.min(points.length-1,i+1)];
    const dx=next.x-prev.x,dz=next.z-prev.z,length=Math.hypot(dx,dz)||1;
    const ox=-dz/length*width*.5,oz=dx/length*width*.5,o=i*6,u=i*4;
    positions[o]=points[i].x+ox;positions[o+1]=y;positions[o+2]=points[i].z+oz;
    positions[o+3]=points[i].x-ox;positions[o+4]=y;positions[o+5]=points[i].z-oz;
    uvs[u]=0;uvs[u+1]=distance/8;uvs[u+2]=1;uvs[u+3]=distance/8;
    if(i<points.length-1){const v=i*2;indices.push(v,v+1,v+2,v+1,v+3,v+2);distance+=Math.hypot(points[i+1].x-points[i].x,points[i+1].z-points[i].z);}
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));geo.setIndex(indices);geo.computeVertexNormals();
  const mesh=new THREE.Mesh(geo,material);mesh.frustumCulled=false;return mesh;
}
function terrainTriangle(points:readonly MapPoint[],color:number,name:string):THREE.Mesh{
  const shape=new THREE.Shape();points.forEach((v,i)=>{const x=v.x,y=-v.z;if(i===0)shape.moveTo(x,y);else shape.lineTo(x,y);});shape.closePath();
  const mesh=new THREE.Mesh(new THREE.ShapeGeometry(shape),new THREE.MeshStandardMaterial({color,roughness:1,transparent:true,opacity:.2,depthWrite:false,side:THREE.DoubleSide}));
  mesh.name=name;mesh.rotation.x=-Math.PI/2;mesh.position.y=-.045;return mesh;
}

export function collectTreePositions():Array<MapPoint&{r:number;scale:number}>{
  const result:Array<MapPoint&{r:number;scale:number}>=[],random=seeded(0x5c41a7);
  for(const zone of FOREST_ZONES)for(let x=zone.center.x-zone.radiusX;x<=zone.center.x+zone.radiusX;x+=4.2)for(let z=zone.center.z-zone.radiusZ;z<=zone.center.z+zone.radiusZ;z+=4.2){
    const p={x:x+(random()-.5)*1.5,z:z+(random()-.5)*1.5};
    const nx=(p.x-zone.center.x)/zone.radiusX,nz=(p.z-zone.center.z)/zone.radiusZ;
    if(nx*nx+nz*nz>.9)continue;
    if(LANES.some(l=>distanceToPolyline(p,l.points)<l.width/2+2.6))continue;
    if(distanceToPolyline(p,RIVER_PATH)<RIVER_WIDTH/2+3.8)continue;
    if(NEUTRAL_CAMPS.some(c=>Math.hypot(p.x-c.position.x,p.z-c.position.z)<c.clearingRadius+1.6))continue;
    if(Object.values(MAP_BASES).some(b=>Math.hypot(p.x-b.position.x,p.z-b.position.z)<15))continue;
    if(TOWER_ANCHORS.some(t=>Math.hypot(p.x-t.position.x,p.z-t.position.z)<3.8))continue;
    const scale=.85+random()*.35;result.push({x:p.x,z:p.z,r:.72*scale,scale});
  }
  return result;
}
function createWindMaterial(time:{value:number}):THREE.MeshStandardMaterial{
  const material=new THREE.MeshStandardMaterial({color:0xffffff,roughness:1});
  material.onBeforeCompile=shader=>{
    shader.uniforms.uForestTime=time;
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nuniform float uForestTime;');
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat treePhase=dot(instanceMatrix[3].xz,vec2(.13,.19));\n#else\nfloat treePhase=0.0;\n#endif\nfloat treeHeight=max(position.y,0.0)/4.8;\ntransformed.x+=sin(uForestTime*1.12+treePhase+position.y*.7)*.14*treeHeight;\ntransformed.z+=cos(uForestTime*.82+treePhase)*.07*treeHeight;');
  };
  material.customProgramCacheKey=()=> 'chernoles-forest-wind-v1';return material;
}
function createWindCloneMaterial(source:THREE.Material,time:{value:number}):THREE.Material{
  const material=source.clone();
  if(material instanceof THREE.MeshStandardMaterial){
    material.onBeforeCompile=shader=>{
      shader.uniforms.uForestTime=time;
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nuniform float uForestTime;');
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat treePhase=dot(instanceMatrix[3].xz,vec2(.13,.19));\n#else\nfloat treePhase=0.0;\n#endif\nfloat treeHeight=max(position.y,0.0)/8.0;\ntransformed.x+=sin(uForestTime*1.12+treePhase+position.y*.7)*.14*treeHeight;\ntransformed.z+=cos(uForestTime*.82+treePhase)*.07*treeHeight;');
    };
    material.customProgramCacheKey=()=> 'chernoles-kaykit-forest-wind-v1';
  }
  return material;
}
function addKayKitForest(scene:THREE.Scene,trees:Array<MapPoint&{r:number;scale:number}>,windTime:{value:number},fallback:THREE.Group):void{
  if(!trees.length)return;
  const assetUrl=new URL('assets/kaykit-forest.glb',document.baseURI).toString();
  const loader=new GLTFLoader();
  void loader.loadAsync(assetUrl).then(gltf=>{
    const names=['Tree_1_A_Color1','Tree_1_C_Color1','Tree_3_A_Color1','Tree_3_C_Color1','Tree_4_A_Color1','Tree_4_C_Color1'];
    const variants=names.map(name=>gltf.scene.getObjectByName(name)).filter((node):node is THREE.Object3D=>Boolean(node));
    if(variants.length!==names.length)throw new Error('KayKit forest GLB is missing one or more expected tree models');
    const imported=new THREE.Group();imported.name='kaykit-forest-instanced';
    const dummy=new THREE.Object3D(),color=new THREE.Color();
    for(let variantIndex=0;variantIndex<variants.length;variantIndex++){
      const model=variants[variantIndex];model.updateMatrixWorld(true);
      const meshes:THREE.Mesh[]=[];model.traverse(object=>{if((object as THREE.Mesh).isMesh)meshes.push(object as THREE.Mesh);});
      if(!meshes.length)continue;
      const indices=trees.map((_,index)=>index).filter(index=>index%variants.length===variantIndex);
      for(const source of meshes){
        const sourceBox=new THREE.Box3().setFromObject(source);
        const height=Math.max(.1,sourceBox.max.y-sourceBox.min.y);
        const centerX=(sourceBox.min.x+sourceBox.max.x)*.5,centerZ=(sourceBox.min.z+sourceBox.max.z)*.5;
        const material=Array.isArray(source.material)
          ?source.material.map(item=>createWindCloneMaterial(item,windTime))
          :createWindCloneMaterial(source.material,windTime);
        const instances=new THREE.InstancedMesh(source.geometry,material,indices.length);
        instances.name=`kaykit-${model.name}`;
        instances.castShadow=false;instances.receiveShadow=false;
        const correction=new THREE.Matrix4().makeTranslation(-centerX,-sourceBox.min.y,-centerZ);
        for(let localIndex=0;localIndex<indices.length;localIndex++){
          const index=indices[localIndex],tree=trees[index];
          const targetHeight=5.8*tree.scale;
          const scale=targetHeight/height;
          const yaw=(index*2.399963229728653)%(Math.PI*2);
          dummy.position.set(tree.x,0,tree.z);dummy.rotation.set(0,yaw,0);dummy.scale.setScalar(scale);dummy.updateMatrix();
          const matrix=dummy.matrix.clone().multiply(correction).multiply(source.matrixWorld);
          instances.setMatrixAt(localIndex,matrix);
          color.setHSL(.28+((index%5)-2)*.008,.34,.82+((index%4)-1.5)*.035);
          instances.setColorAt(localIndex,color);
        }
        instances.instanceMatrix.needsUpdate=true;
        if(instances.instanceColor)instances.instanceColor.needsUpdate=true;
        instances.computeBoundingSphere();imported.add(instances);
      }
    }
    if(!imported.children.length)throw new Error('KayKit forest GLB contains no instancable tree meshes');
    scene.add(imported);fallback.visible=false;
    document.documentElement.dataset.forestAssets='loaded';
  }).catch(error=>{
    document.documentElement.dataset.forestAssets='fallback';
    console.warn('CHERNOLES: KayKit forest model failed to load; using procedural trees.',error);
  });
}
function addTrees(scene:THREE.Scene,colliders:MapCollider[],trees:Array<MapPoint&{r:number;scale:number}>,windTime:{value:number}):THREE.Group{
  const fallback=new THREE.Group();fallback.name='forest-procedural-fallback';
  if(!trees.length){scene.add(fallback);return fallback;}
  const trunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.19,.31,2.4,6),mat(0x4d3929),trees.length);
  const canopyMaterial=createWindMaterial(windTime);
  const crowns=new THREE.InstancedMesh(new THREE.ConeGeometry(1.48,3.8,6),canopyMaterial,trees.length);
  const upper=new THREE.InstancedMesh(new THREE.ConeGeometry(1.08,3.1,6),canopyMaterial,trees.length);
  trunks.name='forest-trunks';crowns.name='forest-canopies';upper.name='forest-upper-canopies';
  const dummy=new THREE.Object3D(),tone=new THREE.Color();
  for(let i=0;i<trees.length;i++){
    const tree=trees[i],s=tree.scale;
    dummy.position.set(tree.x,1.2*s,tree.z);dummy.rotation.y=(i*1.71)%6.28;dummy.scale.setScalar(s);dummy.updateMatrix();trunks.setMatrixAt(i,dummy.matrix);
    tone.setHSL(.085+(i%3)*.008,.34,.19+(i%4)*.014);trunks.setColorAt(i,tone);
    dummy.position.y=3.25*s;dummy.scale.set(s*1.05,s,s*1.05);dummy.updateMatrix();crowns.setMatrixAt(i,dummy.matrix);
    tone.setHSL(.275+(i%5)*.014,.39,.17+(i%3)*.023);crowns.setColorAt(i,tone);
    dummy.position.y=4.18*s;dummy.scale.set(s*.76,s*.78,s*.76);dummy.updateMatrix();upper.setMatrixAt(i,dummy.matrix);
    tone.setHSL(.29+(i%4)*.014,.4,.21+(i%3)*.02);upper.setColorAt(i,tone);
    colliders.push({x:tree.x,z:tree.z,r:tree.r});
  }
  for(const mesh of [trunks,crowns,upper]){mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();fallback.add(mesh);}
  scene.add(fallback);
  return fallback;
}
function addForestFloorDetails(scene:THREE.Scene):void{
  const random=seeded(0x29f113),positions:MapPoint[]=[];
  for(const zone of FOREST_ZONES){
    let attempts=0,added=0;
    while(attempts<220&&added<24){
      attempts++;const x=zone.center.x+(random()-.5)*zone.radiusX*1.75,z=zone.center.z+(random()-.5)*zone.radiusZ*1.75,p={x,z};
      if(distanceToPolyline(p,RIVER_PATH)<RIVER_WIDTH/2+5)continue;
      if(LANES.some(l=>distanceToPolyline(p,l.points)<l.width/2+2.1))continue;
      if(NEUTRAL_CAMPS.some(c=>Math.hypot(x-c.position.x,z-c.position.z)<c.clearingRadius+1))continue;
      positions.push(p);added++;
    }
  }
  if(!positions.length)return;
  const rocks=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.48,0),mat(0xffffff,.94),positions.length);
  const ferns=new THREE.InstancedMesh(new THREE.ConeGeometry(.28,.92,4),mat(0xffffff,.98),positions.length);
  const dummy=new THREE.Object3D(),color=new THREE.Color();
  for(let i=0;i<positions.length;i++){
    const p=positions[i],s=.48+random()*.7;
    dummy.position.set(p.x,.17*s,p.z);dummy.rotation.set(random()*.18,random()*Math.PI,random()*.18);
    dummy.scale.set(s*1.35,s*.48,s);dummy.updateMatrix();rocks.setMatrixAt(i,dummy.matrix);
    color.setHSL(.1+random()*.06,.12,.19+random()*.08);rocks.setColorAt(i,color);
    dummy.position.set(p.x+1.15,.42,p.z+.65);dummy.rotation.set(.16,random()*Math.PI,.08);
    dummy.scale.set(.7+s*.4,.65+s*.3,.7+s*.4);dummy.updateMatrix();ferns.setMatrixAt(i,dummy.matrix);
    color.setHSL(.28+random()*.035,.4,.21+random()*.1);ferns.setColorAt(i,color);
  }
  for(const mesh of [rocks,ferns]){mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();scene.add(mesh);}
}
function addFireflies(scene:THREE.Scene):{points:THREE.Points;base:Float32Array;seed:Float32Array}{
  const random=seeded(0x8dd301),count=64,base=new Float32Array(count*3),seed=new Float32Array(count);
  for(let i=0;i<count;i++){
    const zone=FOREST_ZONES[i%FOREST_ZONES.length];
    base[i*3]=zone.center.x+(random()-.5)*zone.radiusX*1.65;base[i*3+1]=1.1+random()*2.6;
    base[i*3+2]=zone.center.z+(random()-.5)*zone.radiusZ*1.65;seed[i]=random()*Math.PI*2;
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(base.slice(),3));
  const points=new THREE.Points(geometry,new THREE.PointsMaterial({color:0xc9e99a,size:.22,transparent:true,opacity:.72,depthWrite:false,sizeAttenuation:true}));
  points.name='forest-fireflies';scene.add(points);return {points,base,seed};
}
function addLantern(scene:THREE.Scene,p:MapPoint,color:number):void{
  const group=new THREE.Group();group.position.set(p.x,0,p.z);
  const post=new THREE.Mesh(new THREE.CylinderGeometry(.08,.14,2.25,5),mat(0x3c3024));post.position.y=1.12;group.add(post);
  const glow=new THREE.MeshStandardMaterial({color:0xf7bf64,emissive:0xff9d3e,emissiveIntensity:1.75,roughness:.35,metalness:.18});
  const cage=new THREE.Mesh(new THREE.OctahedronGeometry(.34,0),glow);cage.position.y=2.35;group.add(cage);
  const halo=new THREE.Mesh(new THREE.TorusGeometry(.44,.035,5,16),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.78}));
  halo.position.y=2.35;halo.rotation.x=Math.PI/2;group.add(halo);
  (group.userData as {glow:THREE.MeshStandardMaterial}).glow=glow;group.name='rune-lantern';scene.add(group);
}
function addBridge(scene:THREE.Scene,p:MapPoint,index:number):void{
  const group=new THREE.Group();group.name='river-bridge-'+index;group.position.set(p.x,0,p.z);group.rotation.y=Math.PI/4;
  const stone=mat(0x514f43),wood=mat(0x69543b),metal=mat(0x807558,.48,.55);
  const support=new THREE.Mesh(new THREE.BoxGeometry(15.8,.72,8.2),stone);support.position.y=-.12;group.add(support);
  const deck=new THREE.Mesh(new THREE.BoxGeometry(15,.34,7.6),wood);deck.position.y=.2;group.add(deck);
  for(let i=-5;i<=5;i++){const plank=new THREE.Mesh(new THREE.BoxGeometry(1.26,.08,7.1),mat(i%2?0x765d3d:0x5e4932));plank.position.set(i*1.33,.42,0);group.add(plank);}
  for(const side of [-1,1]){
    const rail=new THREE.Mesh(new THREE.BoxGeometry(15.4,.56,.34),stone);rail.position.set(0,.82,side*3.58);group.add(rail);
    for(let i=-3;i<=3;i++){const post=new THREE.Mesh(new THREE.BoxGeometry(.3,.9,.3),metal);post.position.set(i*2.45,.78,side*3.58);group.add(post);}
  }
  const rune=new THREE.Mesh(new THREE.TorusGeometry(1.45,.055,6,36),new THREE.MeshBasicMaterial({color:0x9ebc83,transparent:true,opacity:.4}));
  rune.position.set(0,.49,0);rune.rotation.x=Math.PI/2;group.add(rune);scene.add(group);
  addLantern(scene,{x:p.x-5.8,z:p.z-5.2},0x9ebc83);addLantern(scene,{x:p.x+5.8,z:p.z+5.2},0x9ebc83);
}
function addCampLandmark(scene:THREE.Scene,p:MapPoint,index:number):void{
  const group=new THREE.Group();group.name='neutral-camp-'+index;
  const plinth=new THREE.Mesh(new THREE.CylinderGeometry(1.2,1.55,.48,8),mat(0x555246));plinth.position.y=.24;group.add(plinth);
  const rune=new THREE.Mesh(new THREE.TorusGeometry(1.04,.045,5,32),new THREE.MeshBasicMaterial({color:0xb1c985,transparent:true,opacity:.68}));
  rune.position.y=.51;rune.rotation.x=Math.PI/2;group.add(rune);
  const post=new THREE.Mesh(new THREE.CylinderGeometry(.14,.24,2.15,6),mat(0x493729));post.position.y=1.45;group.add(post);
  const cross=new THREE.Mesh(new THREE.BoxGeometry(1.4,.19,.24),mat(0x493729));cross.position.y=2.15;group.add(cross);
  const glow=new THREE.MeshStandardMaterial({color:0xb7d58d,emissive:0x789f4e,emissiveIntensity:1.25,roughness:.3});
  const gem=new THREE.Mesh(new THREE.OctahedronGeometry(.32),glow);gem.position.y=2.4;group.add(gem);
  group.position.set(p.x,0,p.z);scene.add(group);
  (group.userData as {rune:THREE.Mesh;glow:THREE.MeshStandardMaterial}).rune=rune;
  (group.userData as {rune:THREE.Mesh;glow:THREE.MeshStandardMaterial}).glow=glow;
  addLantern(scene,{x:p.x+2.2,z:p.z+1.7},0xb7d58d);
}

function addObjectiveLandmarks(scene:THREE.Scene):void{
  const stone=mat(0x504b40,.96),edge=mat(0x716955,.9,.08);
  const objectiveBases=new THREE.InstancedMesh(new THREE.CylinderGeometry(2.45,3.25,.62,9),stone,OBJECTIVE_SITES.length);
  const objectiveRings=new THREE.InstancedMesh(new THREE.TorusGeometry(2.68,.065,5,28),new THREE.MeshBasicMaterial({color:0xb39a69,transparent:true,opacity:.58}),OBJECTIVE_SITES.length);
  const monoliths=new THREE.InstancedMesh(new THREE.BoxGeometry(.72,3.1,.72),edge,OBJECTIVE_SITES.length*4);
  const cores=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.82,1),new THREE.MeshStandardMaterial({color:0xffffff,emissive:0x42513b,emissiveIntensity:.9,roughness:.42}),OBJECTIVE_SITES.length);
  const watchPillars=new THREE.InstancedMesh(new THREE.CylinderGeometry(.42,.72,2.35,6),stone,WATCH_SITES.length);
  const watchCrystals=new THREE.InstancedMesh(new THREE.OctahedronGeometry(.38),new THREE.MeshStandardMaterial({color:0x9cae91,emissive:0x455b43,emissiveIntensity:1.05,roughness:.3}),WATCH_SITES.length);
  const dummy=new THREE.Object3D(),color=new THREE.Color();
  for(let i=0;i<OBJECTIVE_SITES.length;i++){
    const objective=OBJECTIVE_SITES[i],accent=color.setHex(objective.accent);
    dummy.position.set(objective.position.x,.31,objective.position.z);dummy.rotation.set(0,0,0);dummy.scale.set(1,1,1);dummy.updateMatrix();objectiveBases.setMatrixAt(i,dummy.matrix);
    dummy.position.y=.66;dummy.rotation.x=Math.PI/2;dummy.scale.set(1,1,1);dummy.updateMatrix();objectiveRings.setMatrixAt(i,dummy.matrix);
    cores.setColorAt(i,accent.clone());
    dummy.position.set(objective.position.x,2.75,objective.position.z);dummy.rotation.set(.15,i*Math.PI*.5,.12);dummy.scale.set(1,1,1);dummy.updateMatrix();cores.setMatrixAt(i,dummy.matrix);
    for(let side=0;side<4;side++){
      const angle=side*Math.PI/2+i*.35;
      dummy.position.set(objective.position.x+Math.cos(angle)*3.25,1.42,objective.position.z+Math.sin(angle)*3.25);
      dummy.rotation.set(0,-angle,0);dummy.scale.set(1,1,1);dummy.updateMatrix();monoliths.setMatrixAt(i*4+side,dummy.matrix);
      monoliths.setColorAt(i*4+side,accent.clone().lerp(new THREE.Color(0x625b4b),.78));
    }
  }
  for(let i=0;i<WATCH_SITES.length;i++){
    const p=WATCH_SITES[i];
    dummy.position.set(p.x,1.18,p.z);dummy.rotation.set(0,i*.7,0);dummy.scale.set(1,1,1);dummy.updateMatrix();watchPillars.setMatrixAt(i,dummy.matrix);
    dummy.position.set(p.x,2.55,p.z);dummy.rotation.set(.25,i*.9,.12);dummy.scale.set(1,1,1);dummy.updateMatrix();watchCrystals.setMatrixAt(i,dummy.matrix);
  }
  for(const mesh of [objectiveBases,objectiveRings,monoliths,cores,watchPillars,watchCrystals]){
    mesh.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    mesh.frustumCulled=true;scene.add(mesh);
  }
}

function createBuilding(scene:THREE.Scene,data:{id:string;team:TeamId;kind:StructureKind;laneId?:LaneId;tier?:number;progress?:number;position:MapPoint},colliders:MapCollider[]):StructureState{
  const group=new THREE.Group();group.name=data.id;
  const radiant=data.team==='radiant',teamColor=radiant?0x88aa70:0xb66c5b;
  const stone=mat(0x5c594d,.88,.18),trim=mat(radiant?0x879275:0x96746b,.54,.42);
  const energy=new THREE.MeshStandardMaterial({color:teamColor,emissive:radiant?0x547b42:0x8e3023,emissiveIntensity:1.05,roughness:.28,metalness:.18});
  let rune:THREE.Mesh|undefined;
  if(data.kind==='tower'||data.kind==='ancient-tower'){
    const s=data.kind==='ancient-tower'?1.25:1+(data.tier??1)*.08;
    const base=new THREE.Mesh(new THREE.CylinderGeometry(1.7*s,2.05*s,.8,8),stone);base.position.y=.4;group.add(base);
    const step=new THREE.Mesh(new THREE.CylinderGeometry(1.24*s,1.52*s,.34,8),trim);step.position.y=.91;group.add(step);
    const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.83*s,1.12*s,3.05*s,7),stone);shaft.position.y=2.55*s;group.add(shaft);
    const band=new THREE.Mesh(new THREE.TorusGeometry(.95*s,.12*s,6,20),trim);band.position.y=2.3*s;band.rotation.x=Math.PI/2;group.add(band);
    const cap=new THREE.Mesh(new THREE.ConeGeometry(1.42*s,1.4*s,7),trim);cap.position.y=4.55*s;group.add(cap);
    const crystal=new THREE.Mesh(new THREE.OctahedronGeometry(.65*s),energy);crystal.position.y=5.1*s;group.add(crystal);
    for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4;const pillar=new THREE.Mesh(new THREE.CylinderGeometry(.14*s,.2*s,1.4*s,5),trim);pillar.position.set(Math.cos(a)*1.25*s,1.15*s,Math.sin(a)*1.25*s);group.add(pillar);}
    rune=new THREE.Mesh(new THREE.TorusGeometry(1.74*s,.05,5,40),new THREE.MeshBasicMaterial({color:teamColor,transparent:true,opacity:.68}));
    rune.rotation.x=Math.PI/2;rune.position.y=.94;group.add(rune);
  }else if(data.kind==='barracks'){
    const foundation=new THREE.Mesh(new THREE.BoxGeometry(6.7,.7,5.8),trim);foundation.position.y=.35;group.add(foundation);
    const base=new THREE.Mesh(new THREE.BoxGeometry(6.1,2.5,5.25),stone);base.position.y=1.8;group.add(base);
    const roof=new THREE.Mesh(new THREE.ConeGeometry(4.5,2.8,4),trim);roof.position.y=4.35;roof.rotation.y=Math.PI/4;group.add(roof);
    const door=new THREE.Mesh(new THREE.BoxGeometry(1.05,1.72,.2),mat(0x32271f));door.position.set(0,.95,2.68);group.add(door);
    const crest=new THREE.Mesh(new THREE.OctahedronGeometry(.55),energy);crest.position.set(0,3.1,2.83);group.add(crest);
    rune=new THREE.Mesh(new THREE.TorusGeometry(2.4,.06,5,36),new THREE.MeshBasicMaterial({color:teamColor,transparent:true,opacity:.58}));
    rune.rotation.x=Math.PI/2;rune.position.y=.78;group.add(rune);
  }else{
    const plinth=new THREE.Mesh(new THREE.CylinderGeometry(4.5,5.5,1.2,9),stone);plinth.position.y=.6;group.add(plinth);
    const upper=new THREE.Mesh(new THREE.CylinderGeometry(3.6,4.35,.55,9),trim);upper.position.y=1.35;group.add(upper);
    const core=new THREE.Mesh(new THREE.DodecahedronGeometry(3.1,1),energy);core.position.y=4.15;group.add(core);
    const inner=new THREE.Mesh(new THREE.OctahedronGeometry(1.18),new THREE.MeshBasicMaterial({color:radiant?0xc1e4a0:0xff9078}));inner.position.y=6.9;group.add(inner);
    for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4;const spire=new THREE.Mesh(new THREE.ConeGeometry(.5,3.3,5),trim);spire.position.set(Math.cos(a)*4.3,2.3,Math.sin(a)*4.3);group.add(spire);}
    rune=new THREE.Mesh(new THREE.TorusGeometry(4.25,.1,6,52),new THREE.MeshBasicMaterial({color:teamColor,transparent:true,opacity:.7}));
    rune.rotation.x=Math.PI/2;rune.position.y=1.72;group.add(rune);
  }
  if(rune)(group.userData as {rune:THREE.Mesh}).rune=rune;
  group.position.set(data.position.x,0,data.position.z);scene.add(group);
  const colliderRadius=data.kind==='ancient'?5.2:data.kind==='barracks'?3.2:data.kind==='ancient-tower'?1.9:1.55;
  colliders.push({x:data.position.x,z:data.position.z,r:colliderRadius});
  const maxHealth=data.kind==='ancient'?3500:data.kind==='barracks'?1600:data.kind==='ancient-tower'?1900:data.tier===3?1700:data.tier===2?1300:1000;
  return {...data,health:maxHealth,maxHealth,attackRange:data.kind==='tower'||data.kind==='ancient-tower'?17:0,
    attackDamage:data.kind==='tower'||data.kind==='ancient-tower'?26:0,attackCooldown:1.15,attackTimer:.3,alive:true,mesh:group};
}
function addFortress(scene:THREE.Scene,team:TeamId,buildings:StructureState[],colliders:MapCollider[]):void{
  const base=MAP_BASES[team==='radiant'?'southwest':'northeast'].position;
  getBaseAncientTowerPositions(team).forEach((position,index)=>{
    buildings.push(createBuilding(scene,{id:team+'-ancient-tower-'+index,team,kind:'ancient-tower',position},colliders));
  });
  const baseProgress=team==='radiant'?.08:.92;
  for(const barracks of getBaseBarracksPositions(team)){
    buildings.push(createBuilding(scene,{id:team+'-'+barracks.laneId+'-barracks-'+(barracks.side<0?0:1),team,kind:'barracks',laneId:barracks.laneId,tier:0,progress:baseProgress,position:barracks.position},colliders));
  }
  buildings.push(createBuilding(scene,{id:team+'-ancient',team,kind:'ancient',position:getBaseAncientPosition(team)},colliders));
  const fountain=new THREE.Mesh(new THREE.CylinderGeometry(5.5,6.6,.25,12),mat(team==='radiant'?0x566e4b:0x684940));
  fountain.position.set(base.x,.12,base.z);scene.add(fountain);
  addLantern(scene,{x:base.x+5,z:base.z-4},team==='radiant'?0xb4d18c:0xd98673);
}

export function buildClassicMap(scene:THREE.Scene):BuiltMapScene{
  const colliders:MapCollider[]=[],buildings:StructureState[]=[];
  const groundTexture=createGroundTexture(),roadTexture=createRoadTexture();
  const groundMat=new THREE.MeshStandardMaterial({color:0xb6c29d,map:groundTexture,roughness:1});
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(176,176),groundMat);
  ground.name='battlefield-ground';ground.rotation.x=-Math.PI/2;ground.position.y=-.12;scene.add(ground);
  scene.add(terrainTriangle([point(-80,-80),point(-80,80),point(80,80)],0x66784e,'radiant-territory'));
  scene.add(terrainTriangle([point(-80,-80),point(80,-80),point(80,80)],0x514b3c,'dire-territory'));
  const bankMaterial=new THREE.MeshStandardMaterial({color:0x899779,map:groundTexture,roughness:1});
  const bank=ribbon(RIVER_PATH,RIVER_BANK_WIDTH,-.035,bankMaterial);bank.name='river-bank';scene.add(bank);
  const river=createRiverMaterial(),water=ribbon(RIVER_PATH,RIVER_WIDTH,.002,river.material);water.name='river-water';scene.add(water);
  const roadMat=new THREE.MeshStandardMaterial({color:0xc2aa7e,map:roadTexture,roughness:.94}),edgeMat=mat(0x302f27,.98);
  for(const lane of LANES){
    const edge=ribbon(lane.points,lane.width+2.2,.025,edgeMat);edge.name='lane-edge-'+lane.id;scene.add(edge);
    const road=ribbon(lane.points,lane.width,.045,roadMat);road.name='lane-'+lane.id;scene.add(road);
  }
  BRIDGES.forEach((p,index)=>addBridge(scene,p,index));
  const trees=collectTreePositions(),windTime={value:0};
  const fallbackForest=addTrees(scene,colliders,trees,windTime);
  addKayKitForest(scene,trees,windTime,fallbackForest);
  addForestFloorDetails(scene);NEUTRAL_CAMPS.forEach((camp,index)=>addCampLandmark(scene,camp.position,index));
  addObjectiveLandmarks(scene);
  for(const anchor of TOWER_ANCHORS)buildings.push(createBuilding(scene,{id:anchor.id,team:anchor.team,kind:'tower',laneId:anchor.laneId,tier:anchor.tier,progress:anchor.progress,position:anchor.position},colliders));
  addFortress(scene,'radiant',buildings,colliders);addFortress(scene,'dire',buildings,colliders);
  const fireflies=addFireflies(scene),lanterns=scene.children.filter(child=>child.name==='rune-lantern');
  return {
    colliders,buildings,treeCount:trees.length,
    update:(time:number)=>{
      river.time.value=time;windTime.value=time;
      const positions=fireflies.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      for(let i=0;i<fireflies.base.length/3;i++)positions.setXYZ(i,
        fireflies.base[i*3]+Math.sin(time*.7+fireflies.seed[i])*.28,
        fireflies.base[i*3+1]+Math.sin(time*1.35+fireflies.seed[i]*1.7)*.55,
        fireflies.base[i*3+2]+Math.cos(time*.62+fireflies.seed[i])*.25);
      positions.needsUpdate=true;
      for(const group of lanterns){
        const glow=(group.userData as {glow?:THREE.MeshStandardMaterial}).glow;
        if(glow)glow.emissiveIntensity=1.3+.45*Math.sin(time*2.2+group.position.x*.3);
      }
      for(const building of buildings){
        const rune=(building.mesh.userData as {rune?:THREE.Mesh}).rune;
        if(rune){rune.rotation.z=time*.38;const material=rune.material;if(material instanceof THREE.MeshBasicMaterial)material.opacity=.48+.16*Math.sin(time*1.7);}
      }
    }
  };
}
