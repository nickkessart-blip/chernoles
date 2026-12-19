export interface MapPoint { x: number; z: number; }
export type LaneId = 'north' | 'middle' | 'south';
export type TeamId = 'radiant' | 'dire';
export interface LaneDefinition { id: LaneId; name: string; width: number; points: readonly MapPoint[]; color: number; }
export interface JunglePathDefinition { id: string; team: TeamId; width: number; points: readonly MapPoint[]; }
export interface ForestZoneDefinition { id: string; team: TeamId; center: MapPoint; radiusX: number; radiusZ: number; color: number; }
export interface CampDefinition { id: string; name: string; team: TeamId; difficulty: 'easy'|'medium'|'hard'|'ancient'; position: MapPoint; clearingRadius: number; }
export interface TowerAnchor { id: string; laneId: LaneId; team: TeamId; tier: 1|2|3; progress: number; position: MapPoint; }
const p = (x: number, z: number): MapPoint => ({ x, z });

export const MAP_BOUNDS = { minX: -80, maxX: 80, minZ: -80, maxZ: 80 } as const;
export const MAP_BASES = {
  southwest: { id: 'oBereG', name: 'Оберег', position: p(-68, 68) },
  northeast: { id: 'mogilnik', name: 'Могильник', position: p(68, -68) }
} as const;

/** Clear hero staging point inside each base; kept away from the barracks exit choke. */
export function getBaseHeroSpawnPosition(team: TeamId): MapPoint {
  const base = team === 'radiant' ? MAP_BASES.southwest.position : MAP_BASES.northeast.position;
  const inward = team === 'radiant' ? { x: 1, z: -1 } : { x: -1, z: 1 };
  return { x: base.x + inward.x * 3, z: base.z + inward.z * 3 };
}

/** Two edge lanes, one central lane, and a real jungle between them. */
export const LANES: readonly LaneDefinition[] = [
  { id: 'north', name: 'Корневая межа', width: 8.8, color: 0x655b46,
    points: [p(-68,68),p(-73,46),p(-74,18),p(-73,-15),p(-68,-48),p(-50,-70),p(-22,-73),p(14,-73),p(48,-70),p(68,-68)] },
  { id: 'middle', name: 'Старая дорога', width: 9.8, color: 0x776348,
    points: [p(-68,68),p(-48,48),p(-24,24),p(0,0),p(24,-24),p(48,-48),p(68,-68)] },
  { id: 'south', name: 'Топкий путь', width: 8.8, color: 0x62604a,
    points: [p(-68,68),p(-45,73),p(-12,75),p(24,74),p(53,69),p(72,50),p(75,18),p(73,-18),p(68,-68)] }
];

export const RIVER_PATH: readonly MapPoint[] = [p(-80,-80),p(-56,-56),p(-32,-32),p(0,0),p(32,32),p(56,56),p(80,80)];
export const RIVER_WIDTH = 9.2;
export const RIVER_BANK_WIDTH = 17.5;
export const BRIDGE_WIDTH = 8.5;
export const BRIDGES: readonly MapPoint[] = [p(-60,-60),p(0,0),p(60,60)];

export const JUNGLE_PATHS: readonly JunglePathDefinition[] = [
  { id:'radiant-root-trail',team:'radiant',width:3.8,points:[p(-70,47),p(-61,34),p(-50,18),p(-41,12),p(-30,6),p(-19,12)] },
  { id:'radiant-south-trail',team:'radiant',width:3.8,points:[p(-48,70),p(-38,57),p(-32,43),p(-22,33),p(-12,18)] },
  { id:'radiant-camp-loop',team:'radiant',width:3.2,points:[p(-50,18),p(-45,32),p(-38,45),p(-32,43),p(-22,33),p(-20,18)] },
  { id:'radiant-river-approach',team:'radiant',width:3.4,points:[p(-19,12),p(-23,2),p(-27,-13),p(-30,-30)] },
  { id:'dire-root-trail',team:'dire',width:3.8,points:[p(70,-47),p(61,-34),p(50,-18),p(41,-12),p(30,-6),p(19,-12)] },
  { id:'dire-south-trail',team:'dire',width:3.8,points:[p(48,-70),p(38,-57),p(32,-43),p(22,-33),p(12,-18)] },
  { id:'dire-camp-loop',team:'dire',width:3.2,points:[p(50,-18),p(45,-32),p(38,-45),p(32,-43),p(22,-33),p(20,-18)] },
  { id:'dire-river-approach',team:'dire',width:3.4,points:[p(19,-12),p(23,-2),p(27,13),p(30,30)] }
];

export const FOREST_ZONES: readonly ForestZoneDefinition[] = [
  {id:'radiant-rootwood',team:'radiant',center:p(-50,18),radiusX:13,radiusZ:15,color:0x263e2b},
  {id:'radiant-ancient-grove',team:'radiant',center:p(-32,43),radiusX:15,radiusZ:12,color:0x2d442d},
  {id:'radiant-gravewood',team:'radiant',center:p(-56,51),radiusX:10,radiusZ:9,color:0x35462f},
  {id:'radiant-moss-glen',team:'radiant',center:p(-20,18),radiusX:10,radiusZ:11,color:0x2d422d},
  {id:'dire-rootwood',team:'dire',center:p(50,-18),radiusX:13,radiusZ:15,color:0x263e2b},
  {id:'dire-ancient-grove',team:'dire',center:p(32,-43),radiusX:15,radiusZ:12,color:0x2d442d},
  {id:'dire-gravewood',team:'dire',center:p(56,-51),radiusX:10,radiusZ:9,color:0x35462f},
  {id:'dire-moss-glen',team:'dire',center:p(20,-18),radiusX:10,radiusZ:11,color:0x2d422d}
];

export const NEUTRAL_CAMPS: readonly CampDefinition[] = [
  {id:'root-wardens',name:'Стражи корней',team:'radiant',difficulty:'easy',position:p(-50,18),clearingRadius:6.5},
  {id:'fallen-mill',name:'Сломанная мельница',team:'radiant',difficulty:'medium',position:p(-32,43),clearingRadius:7},
  {id:'grave-watch',name:'Курган дозорных',team:'radiant',difficulty:'hard',position:p(-56,51),clearingRadius:6.5},
  {id:'old-circle',name:'Старый круг',team:'radiant',difficulty:'ancient',position:p(-20,18),clearingRadius:7.5},
  {id:'dire-root-wardens',name:'Стражи корней',team:'dire',difficulty:'easy',position:p(50,-18),clearingRadius:6.5},
  {id:'dire-fallen-mill',name:'Сломанная мельница',team:'dire',difficulty:'medium',position:p(32,-43),clearingRadius:7},
  {id:'dire-grave-watch',name:'Курган дозорных',team:'dire',difficulty:'hard',position:p(56,-51),clearingRadius:6.5},
  {id:'dire-old-circle',name:'Старый круг',team:'dire',difficulty:'ancient',position:p(20,-18),clearingRadius:7.5}
];

export const OBJECTIVE_SITES = [
  {id:'bone-shrine',name:'Капище костей',position:p(-18,-22),accent:0xa07850},
  {id:'black-heart',name:'Сердце Чернолесья',position:p(18,22),accent:0x9a7051}
] as const;
export const WATCH_SITES: readonly MapPoint[] = [p(-46,-46),p(-10,-10),p(10,10),p(46,46)];
export const ROCK_RIDGES: readonly (readonly MapPoint[])[] = [
  [p(-63,26),p(-58,12),p(-51,2)],[p(-44,60),p(-35,57),p(-25,52)],[p(-35,7),p(-27,1),p(-16,0)],
  [p(63,-26),p(58,-12),p(51,-2)],[p(44,-60),p(35,-57),p(25,-52)],[p(35,-7),p(27,-1),p(16,0)]
];

function distancePointToSegment(point:MapPoint,start:MapPoint,end:MapPoint):number {
  const dx=end.x-start.x,dz=end.z-start.z,lengthSquared=dx*dx+dz*dz;
  if(lengthSquared===0)return Math.hypot(point.x-start.x,point.z-start.z);
  const t=Math.max(0,Math.min(1,((point.x-start.x)*dx+(point.z-start.z)*dz)/lengthSquared));
  return Math.hypot(point.x-(start.x+dx*t),point.z-(start.z+dz*t));
}
export function distanceToPolyline(point:MapPoint,points:readonly MapPoint[]):number {
  if(points.length===0)return Infinity;
  if(points.length===1)return Math.hypot(point.x-points[0].x,point.z-points[0].z);
  let nearest=Infinity;
  for(let i=0;i<points.length-1;i++)nearest=Math.min(nearest,distancePointToSegment(point,points[i],points[i+1]));
  return nearest;
}
export function getPointOnPolyline(points:readonly MapPoint[],progress:number):MapPoint {
  if(points.length===0)throw new Error('A path needs at least one point');
  if(points.length===1)return {...points[0]};
  const t=Math.max(0,Math.min(1,progress));
  const lengths=points.slice(0,-1).map((point,index)=>Math.hypot(points[index+1].x-point.x,points[index+1].z-point.z));
  const total=lengths.reduce((sum,length)=>sum+length,0);
  let remaining=t*total;
  for(let i=0;i<lengths.length;i++){
    if(remaining<=lengths[i]||i===lengths.length-1){
      const ratio=lengths[i]>0?remaining/lengths[i]:0;
      return {x:points[i].x+(points[i+1].x-points[i].x)*ratio,z:points[i].z+(points[i+1].z-points[i].z)*ratio};
    }
    remaining-=lengths[i];
  }
  return {...points[points.length-1]};
}
function getTangent(points:readonly MapPoint[],progress:number):MapPoint {
  const before=getPointOnPolyline(points,Math.max(0,progress-0.005));
  const after=getPointOnPolyline(points,Math.min(1,progress+0.005));
  const length=Math.hypot(after.x-before.x,after.z-before.z)||1;
  return {x:(after.x-before.x)/length,z:(after.z-before.z)/length};
}
function towerPosition(lane:LaneDefinition,progress:number,team:TeamId):MapPoint {
  const center=getPointOnPolyline(lane.points,progress),tangent=getTangent(lane.points,progress);
  const normal={x:-tangent.z,z:tangent.x};
  const territory=team==='radiant'?{x:-1,z:1}:{x:1,z:-1};
  const sign=normal.x*territory.x+normal.z*territory.z>=0?1:-1;
  return {x:center.x+normal.x*sign*6.6,z:center.z+normal.z*sign*6.6};
}
export function getBaseAncientTowerPositions(team: TeamId): MapPoint[] {
  const base = team === 'radiant' ? MAP_BASES.southwest.position : MAP_BASES.northeast.position;
  const inward = team === 'radiant' ? { x: 1, z: -1 } : { x: -1, z: 1 };
  return [-1, 1].map((side, index) => ({
    x: base.x + inward.x * (8 + index * 3) + side * 3.7,
    z: base.z + inward.z * (8 + index * 3) + side * 3.7
  }));
}

export function getBaseAncientPosition(team: TeamId): MapPoint {
  const base = team === 'radiant' ? MAP_BASES.southwest.position : MAP_BASES.northeast.position;
  const inward = team === 'radiant' ? { x: 1, z: -1 } : { x: -1, z: 1 };
  return { x: base.x - inward.x * 3.2, z: base.z - inward.z * 3.2 };
}

export function getBaseBarracksPositions(team: TeamId): Array<{ laneId: LaneId; side: -1 | 1; position: MapPoint }> {
  const progress = team === 'radiant' ? 0.06 : 0.94;
  const territory = team === 'radiant' ? { x: -1, z: 1 } : { x: 1, z: -1 };
  return LANES.flatMap(lane => {
    const center = getPointOnPolyline(lane.points, progress);
    const tangent = getTangent(lane.points, progress);
    const normal = { x: -tangent.z, z: tangent.x };
    const sign = normal.x * territory.x + normal.z * territory.z >= 0 ? 1 : -1;
    return ([-1, 1] as const).map(side => ({
      laneId: lane.id,
      side,
      position: {
        x: center.x + normal.x * sign * side * 3.2,
        z: center.z + normal.z * sign * side * 3.2
      }
    }));
  });
}

export const TOWER_ANCHORS:readonly TowerAnchor[]=LANES.flatMap((lane)=>[
  {id:lane.id+'-radiant-t1',laneId:lane.id,team:'radiant' as const,tier:1 as const,progress:0.45,position:towerPosition(lane,0.45,'radiant')},
  {id:lane.id+'-radiant-t2',laneId:lane.id,team:'radiant' as const,tier:2 as const,progress:0.30,position:towerPosition(lane,0.30,'radiant')},
  {id:lane.id+'-radiant-t3',laneId:lane.id,team:'radiant' as const,tier:3 as const,progress:0.15,position:towerPosition(lane,0.15,'radiant')},
  {id:lane.id+'-dire-t1',laneId:lane.id,team:'dire' as const,tier:1 as const,progress:0.55,position:towerPosition(lane,0.55,'dire')},
  {id:lane.id+'-dire-t2',laneId:lane.id,team:'dire' as const,tier:2 as const,progress:0.70,position:towerPosition(lane,0.70,'dire')},
  {id:lane.id+'-dire-t3',laneId:lane.id,team:'dire' as const,tier:3 as const,progress:0.85,position:towerPosition(lane,0.85,'dire')}
]);
/** The river is shallow and traversable; bridge meshes are landmarks, not hard movement gates. */
export function isRiverBlocked(_point:MapPoint,_radius=0):boolean { return false; }
export function buildLaneRibbon(points:readonly MapPoint[],width:number,y=-0.035):{positions:Float32Array;indices:Uint16Array} {
  if(points.length<2)throw new Error('A lane ribbon needs at least two points');
  if(!(width>0))throw new Error('A lane ribbon width must be positive');
  const positions=new Float32Array(points.length*2*3),indices=new Uint16Array((points.length-1)*6);
  for(let i=0;i<points.length;i++){
    const previous=points[Math.max(0,i-1)],next=points[Math.min(points.length-1,i+1)];
    const dx=next.x-previous.x,dz=next.z-previous.z,length=Math.hypot(dx,dz)||1;
    const ox=(-dz/length)*width*0.5,oz=(dx/length)*width*0.5,left=i*6;
    positions[left]=points[i].x+ox;positions[left+1]=y;positions[left+2]=points[i].z+oz;
    positions[left+3]=points[i].x-ox;positions[left+4]=y;positions[left+5]=points[i].z-oz;
    if(i<points.length-1){const vertex=i*2,index=i*6;indices[index]=vertex;indices[index+1]=vertex+1;indices[index+2]=vertex+2;indices[index+3]=vertex+1;indices[index+4]=vertex+3;indices[index+5]=vertex+2;}
  }
  return {positions,indices};
}
