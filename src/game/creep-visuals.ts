import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { CreepRole } from './moba-rules';

type V3=[number,number,number];

function addPart(parts:THREE.BufferGeometry[],geometry:THREE.BufferGeometry,position:V3,rotation:V3=[0,0,0],scale:V3=[1,1,1]):void{
  const matrix=new THREE.Matrix4().compose(
    new THREE.Vector3(...position),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),
    new THREE.Vector3(...scale)
  );
  geometry.applyMatrix4(matrix);
  if(geometry.index){
    const nonIndexed=geometry.toNonIndexed();
    geometry.dispose();
    parts.push(nonIndexed);
  }else{
    parts.push(geometry);
  }
}

function finishGeometry(parts:THREE.BufferGeometry[],name:string):THREE.BufferGeometry{
  const merged=mergeGeometries(parts,false);
  for(const part of parts)part.dispose();
  if(!merged)throw new Error('Unable to build creep geometry: '+name);
  merged.computeVertexNormals();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  merged.name='chernoles-creep-'+name;
  return merged;
}

/** Three low-poly unit silhouettes, each merged into one geometry and instanced per team. */
export function createCreepVisualGeometries():Record<CreepRole,THREE.BufferGeometry>{
  const melee:THREE.BufferGeometry[]=[];
  addPart(melee,new THREE.CylinderGeometry(.16,.24,.68,6),[0,.61,0]);
  addPart(melee,new THREE.BoxGeometry(.37,.13,.28),[0,.34,0]);
  addPart(melee,new THREE.IcosahedronGeometry(.15,0),[0,1.08,0]);
  addPart(melee,new THREE.ConeGeometry(.19,.28,5),[0,1.29,0]);
  addPart(melee,new THREE.DodecahedronGeometry(.19),[-.25,.84,0],[0,0,.12],[1.2,.72,.95]);
  addPart(melee,new THREE.DodecahedronGeometry(.19),[.25,.84,0],[0,0,-.12],[1.2,.72,.95]);
  addPart(melee,new THREE.CylinderGeometry(.055,.075,.4,5),[-.35,.61,0],[0,0,.42]);
  addPart(melee,new THREE.CylinderGeometry(.055,.075,.4,5),[.35,.61,0],[0,0,-.42]);
  addPart(melee,new THREE.BoxGeometry(.14,.34,.2),[-.13,.17,0]);
  addPart(melee,new THREE.BoxGeometry(.14,.34,.2),[.13,.17,0]);
  addPart(melee,new THREE.BoxGeometry(.065,.58,.055),[.47,.45,.08],[0,0,-.18]);
  addPart(melee,new THREE.BoxGeometry(.2,.055,.075),[.47,.22,.08],[0,0,-.18]);
  addPart(melee,new THREE.DodecahedronGeometry(.22),[-.43,.57,.11],[0,0,.12],[.78,1.2,.36]);

  const ranged:THREE.BufferGeometry[]=[];
  addPart(ranged,new THREE.CylinderGeometry(.14,.22,.65,6),[0,.55,0]);
  addPart(ranged,new THREE.BoxGeometry(.31,.1,.24),[0,.26,0]);
  addPart(ranged,new THREE.IcosahedronGeometry(.145,0),[0,1.04,0]);
  addPart(ranged,new THREE.ConeGeometry(.18,.29,6),[0,1.25,0]);
  addPart(ranged,new THREE.CylinderGeometry(.05,.065,.37,5),[-.29,.56,0],[0,0,.38]);
  addPart(ranged,new THREE.CylinderGeometry(.05,.065,.37,5),[.29,.56,0],[0,0,-.38]);
  addPart(ranged,new THREE.BoxGeometry(.13,.3,.17),[-.12,.15,0]);
  addPart(ranged,new THREE.BoxGeometry(.13,.3,.17),[.12,.15,0]);
  addPart(ranged,new THREE.BoxGeometry(.17,.39,.13),[-.21,.71,-.17],[.15,0,.05]);
  const bowCurve=new THREE.CatmullRomCurve3([
    new THREE.Vector3(.37,.2,.1),new THREE.Vector3(.58,.42,.1),
    new THREE.Vector3(.6,.78,.1),new THREE.Vector3(.39,1.08,.1)
  ]);
  addPart(ranged,new THREE.TubeGeometry(bowCurve,12,.025,5,false),[0,0,0]);
  addPart(ranged,new THREE.CylinderGeometry(.018,.018,.58,5),[.27,.68,.13],[0,0,Math.PI/2]);
  addPart(ranged,new THREE.ConeGeometry(.045,.15,5),[.56,.68,.13],[0,0,-Math.PI/2]);

  const siege:THREE.BufferGeometry[]=[];
  addPart(siege,new THREE.BoxGeometry(.88,.25,1.12),[0,.37,0]);
  addPart(siege,new THREE.BoxGeometry(.7,.19,.2),[0,.59,.48]);
  addPart(siege,new THREE.BoxGeometry(.68,.16,.18),[0,.62,-.43]);
  addPart(siege,new THREE.CylinderGeometry(.28,.28,.13,8),[-.47,.3,0],[0,0,Math.PI/2]);
  addPart(siege,new THREE.CylinderGeometry(.28,.28,.13,8),[.47,.3,0],[0,0,Math.PI/2]);
  addPart(siege,new THREE.BoxGeometry(.14,.43,.15),[-.28,.73,-.19]);
  addPart(siege,new THREE.BoxGeometry(.14,.43,.15),[.28,.73,-.19]);
  addPart(siege,new THREE.BoxGeometry(.42,.34,.43),[0,.72,-.3]);
  addPart(siege,new THREE.CylinderGeometry(.2,.24,.82,7),[0,.82,.08],[Math.PI/2,0,0]);
  addPart(siege,new THREE.ConeGeometry(.2,.34,7),[0,.82,.65],[Math.PI/2,0,0]);
  addPart(siege,new THREE.BoxGeometry(.42,.1,.22),[0,1.19,-.22]);

  return {
    melee:finishGeometry(melee,'melee'),
    ranged:finishGeometry(ranged,'ranged'),
    siege:finishGeometry(siege,'siege')
  };
}
