export type Team = 'radiant' | 'dire';
export type StructureKind = 'tower' | 'barracks' | 'ancient-tower' | 'ancient';
export interface StructureRuleState {
  id:string;
  team:Team;
  kind:StructureKind;
  laneId?:string;
  tier?:number;
  alive:boolean;
}

/** Classic lane siege: outer towers must fall in order, then barracks. */
export function isStructureVulnerable(target:StructureRuleState,all:readonly StructureRuleState[]):boolean {
  if(!target.alive)return false;
  if(target.kind==='tower'){
    if(target.tier===1)return true;
    return !all.some(s=>s.team===target.team&&s.kind==='tower'&&s.laneId===target.laneId&&s.tier===(target.tier??1)-1&&s.alive);
  }
  if(target.kind==='barracks'){
    return !all.some(s=>s.team===target.team&&s.kind==='tower'&&s.laneId===target.laneId&&s.tier===3&&s.alive);
  }
  if(target.kind==='ancient-tower'){
    return all.some(s=>s.team===target.team&&s.kind==='tower'&&s.tier===3&&!s.alive);
  }
  return !all.some(s=>s.team===target.team&&s.kind==='ancient-tower'&&s.alive);
}

export type CreepRole='melee'|'ranged';
export interface WaveMember { role:CreepRole; health:number; damage:number; range:number; bounty:number; experience:number; }
export function createWaveComposition():WaveMember[] {
  return [
    {role:'melee',health:260,damage:18,range:2.2,bounty:38,experience:57},
    {role:'melee',health:260,damage:18,range:2.2,bounty:38,experience:57},
    {role:'melee',health:260,damage:18,range:2.2,bounty:38,experience:57},
    {role:'ranged',health:180,damage:24,range:8,bounty:48,experience:69}
  ];
}
