import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

export interface AnimatedHeroRig {
  update(deltaSeconds:number,moving:boolean):void;
  playHit():void;
}

let sharedAsset:Promise<GLTF>|undefined;

function loadCharacterAsset():Promise<GLTF>{
  if(!sharedAsset){
    const loader=new GLTFLoader();
    sharedAsset=loader.loadAsync(new URL('assets/kaykit-crew.glb',document.baseURI).toString());
  }
  return sharedAsset;
}

function tintedMaterial(source:THREE.Material,team: 'radiant'|'dire'):THREE.Material{
  const material=source.clone();
  if(material instanceof THREE.MeshStandardMaterial){
    material.color.multiply(new THREE.Color(team==='radiant'?0xc1cfaa:0xc29a91));
    material.roughness=Math.max(material.roughness,.62);
    material.metalness=Math.min(material.metalness,.12);
  }
  return material;
}

export async function attachKayKitHeroRig(
  parent:THREE.Group,
  fallback:THREE.Group,
  team:'radiant'|'dire'
):Promise<AnimatedHeroRig|null>{
  try{
    const gltf=await loadCharacterAsset();
    const model=SkeletonUtils.clone(gltf.scene);
    model.name=team==='radiant'?'kaykit-radiant-rig':'kaykit-dire-rig';
    model.updateMatrixWorld(true);
    const bounds=new THREE.Box3().setFromObject(model);
    const height=Math.max(.1,bounds.max.y-bounds.min.y);
    const scale=2.42/height;
    model.scale.setScalar(scale);
    model.position.y=-bounds.min.y*scale;
    model.traverse(object=>{
      const mesh=object as THREE.Mesh;
      if(!mesh.isMesh)return;
      mesh.castShadow=false;
      mesh.receiveShadow=false;
      mesh.material=Array.isArray(mesh.material)
        ?mesh.material.map(material=>tintedMaterial(material,team))
        :tintedMaterial(mesh.material,team);
    });

    const animations=new Map(gltf.animations.map(clip=>[clip.name,clip]));
    for(const required of ['Idle_A','Walking_A','Hit_A']){
      if(!animations.has(required))throw new Error('KayKit rig is missing animation '+required);
    }
    const mixer=new THREE.AnimationMixer(model);
    const actions=new Map<string,THREE.AnimationAction>();
    for(const name of ['Idle_A','Walking_A','Running_A','Hit_A','Cheering']){
      const clip=animations.get(name);
      if(clip)actions.set(name,mixer.clipAction(clip));
    }
    const hitAction=actions.get('Hit_A')!;
    hitAction.setLoop(THREE.LoopOnce,1);
    hitAction.clampWhenFinished=true;
    let activeName='Idle_A';
    actions.get(activeName)!.play();
    const play=(name:string,fade=.18,force=false)=>{
      const next=actions.get(name);
      if(!next||(!force&&name===activeName))return;
      const previous=actions.get(activeName);
      next.reset().fadeIn(fade).play();
      if(previous&&previous!==next)previous.crossFadeTo(next,fade,false);
      activeName=name;
    };

    parent.add(model);
    fallback.visible=false;
    document.documentElement.dataset[team==='radiant'?'radiantRig':'direRig']='loaded';
    return {
      update:(deltaSeconds,moving)=>{
        const locomotion=moving?'Walking_A':'Idle_A';
        if(activeName!=='Hit_A')play(locomotion);
        mixer.update(deltaSeconds);
        if(activeName==='Hit_A'&&!actions.get('Hit_A')?.isRunning())play(moving?'Walking_A':'Idle_A');
      },
      playHit:()=>play('Hit_A',.08,true)
    };
  }catch(error){
    document.documentElement.dataset[team==='radiant'?'radiantRig':'direRig']='fallback';
    console.warn('CHERNOLES: KayKit character rig failed to load; using procedural hero.',error);
    return null;
  }
}
