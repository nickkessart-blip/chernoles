export type Team = 'radiant' | 'dire';
export type StructureKind = 'tower' | 'barracks' | 'ancient-tower' | 'ancient';
export type CreepRole = 'melee' | 'ranged' | 'siege';
export type LaneDirection = 1 | -1;

export interface StructureRuleState { id:string; team:Team; kind:StructureKind; laneId?:string; tier?:number; alive:boolean; }
export interface WaveMember { role:CreepRole; health:number; damage:number; range:number; bounty:number; experience:number; }
export interface CreepRewardInput {
  playerTeam:Team; creepTeam:Team; killerTeam:Team; heroLastHit:boolean;
  heroAlive:boolean; heroDistance:number; bounty:number; experience:number;
}
export interface CreepRewards { gold:number; experience:number; }

export const HERO_CREEP_XP_RADIUS=14;
export const CREEP_BUILDING_DAMAGE_MULTIPLIER={regular:0.5,siege:2.5} as const;

/** Classic lane siege: outer towers must fall in order, then barracks and the base. */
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

/** Three melee and one ranged creep; a siege creep joins every fourth wave starting at wave 4. */
export function createWaveComposition(wave=1):WaveMember[] {
  const base:WaveMember[]=[
    {role:'melee',health:260,damage:18,range:2.2,bounty:38,experience:57},
    {role:'melee',health:260,damage:18,range:2.2,bounty:38,experience:57},
    {role:'melee',health:260,damage:18,range:2.2,bounty:38,experience:57},
    {role:'ranged',health:180,damage:24,range:8,bounty:48,experience:69}
  ];
  if(wave>=4&&wave%4===0)base.push({role:'siege',health:700,damage:34,range:7,bounty:66,experience:88});
  return base;
}

/** Gold is hero last-hit only; nearby heroes share XP for enemy creeps killed by their team. */
export function calculateCreepRewards(input:CreepRewardInput):CreepRewards {
  const enemyCreep=input.creepTeam!==input.playerTeam;
  const alliedKill=input.killerTeam===input.playerTeam;
  return {
    gold:enemyCreep&&alliedKill&&input.heroLastHit?input.bounty:0,
    experience:enemyCreep&&alliedKill&&input.heroAlive&&input.heroDistance<=HERO_CREEP_XP_RADIUS?input.experience:0
  };
}

/** Move along a lane toward a structure without overshooting its progress point. */
export function advanceLaneProgress(progress:number,targetProgress:number,direction:LaneDirection,distance:number):number {
  const current=Math.max(0,Math.min(1,progress)),target=Math.max(0,Math.min(1,targetProgress)),step=Math.max(0,distance);
  if(direction===1)return current>=target?current:Math.min(target,current+step);
  return current<=target?current:Math.max(target,current-step);
}

/** Normal creeps are inefficient against structures; siege units are their counter. */
export function getCreepBuildingDamage(role:CreepRole,rawDamage:number):number {
  const multiplier=role==='siege'?CREEP_BUILDING_DAMAGE_MULTIPLIER.siege:CREEP_BUILDING_DAMAGE_MULTIPLIER.regular;
  return Math.max(0,rawDamage)*multiplier;
}
