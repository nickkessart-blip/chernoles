import assert from 'node:assert/strict';
import test from 'node:test';
import {createWaveComposition,isStructureVulnerable,type StructureRuleState} from '../src/game/moba-rules.ts';

const tower=(id:string,team:'radiant'|'dire',laneId:string,tier:number,alive=true):StructureRuleState=>({id,team,laneId,tier,kind:'tower',alive});
const barracks=(team:'radiant'|'dire',laneId:string,alive=true):StructureRuleState=>({id:team+'-'+laneId+'-rax',team,laneId,kind:'barracks',alive});
const t4=(team:'radiant'|'dire',id:string,alive=true):StructureRuleState=>({id,team,kind:'ancient-tower',alive});
const ancient=(team:'radiant'|'dire'):StructureRuleState=>({id:team+'-ancient',team,kind:'ancient',alive:true});

test('tower tiers unlock in order',()=>{
 const list=[tower('t1','dire','middle',1),tower('t2','dire','middle',2),tower('t3','dire','middle',3)];
 assert.equal(isStructureVulnerable(list[0],list),true);
 assert.equal(isStructureVulnerable(list[1],list),false);
 assert.equal(isStructureVulnerable(list[2],list),false);
 list[0].alive=false;
 assert.equal(isStructureVulnerable(list[1],list),true);
 list[1].alive=false;
 assert.equal(isStructureVulnerable(list[2],list),true);
});

test('barracks unlock after their lane tier-three tower falls',()=>{
 const list=[tower('t3','dire','top',3),barracks('dire','top')];
 assert.equal(isStructureVulnerable(list[1],list),false);
 list[0].alive=false;
 assert.equal(isStructureVulnerable(list[1],list),true);
});

test('ancient towers unlock after a lane tier-three tower falls; ancient after both guards fall',()=>{
 const list=[tower('t3','dire','top',3),t4('dire','g1'),t4('dire','g2'),ancient('dire')];
 assert.equal(isStructureVulnerable(list[1],list),false);
 assert.equal(isStructureVulnerable(list[3],list),false);
 list[0].alive=false;
 assert.equal(isStructureVulnerable(list[1],list),true);
 list[1].alive=false;
 assert.equal(isStructureVulnerable(list[3],list),false);
 list[2].alive=false;
 assert.equal(isStructureVulnerable(list[3],list),true);
});

test('lane wave has three melee creeps and one ranged creep',()=>{
 const wave=createWaveComposition();
 assert.equal(wave.length,4);
 assert.equal(wave.filter(c=>c.role==='melee').length,3);
 assert.equal(wave.filter(c=>c.role==='ranged').length,1);
});
