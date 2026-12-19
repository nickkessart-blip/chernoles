import assert from 'node:assert/strict';
import test from 'node:test';
import { BRIDGES, buildLaneRibbon, FOREST_ZONES, JUNGLE_PATHS, LANES, MAP_BASES, MAP_BOUNDS, NEUTRAL_CAMPS, OBJECTIVE_SITES, RIVER_PATH, TOWER_ANCHORS, getBaseAncientPosition, getBaseAncientTowerPositions, getBaseBarracksPositions, getBaseHeroSpawnPosition, getPointOnPolyline, isRiverBlocked, distanceToPolyline } from '../src/game/map-layout.ts';
import { collectTreePositions } from '../src/game/map-scene.ts';
import { findPath } from '../src/game/navigation.ts';

test('the playable field is a 160 by 160 world-unit arena', () => {
  assert.equal(MAP_BOUNDS.maxX - MAP_BOUNDS.minX, 160);
  assert.equal(MAP_BOUNDS.maxZ - MAP_BOUNDS.minZ, 160);
});

test('three lanes share the opposing bases and reach the perimeter', () => {
  assert.equal(LANES.length, 3);
  for (const lane of LANES) {
    assert.deepEqual(lane.points[0], MAP_BASES.southwest.position);
    assert.deepEqual(lane.points.at(-1), MAP_BASES.northeast.position);
    assert.ok(lane.points.every((point) => point.x >= MAP_BOUNDS.minX && point.x <= MAP_BOUNDS.maxX && point.z >= MAP_BOUNDS.minZ && point.z <= MAP_BOUNDS.maxZ));
  }
  assert.ok(LANES.find(lane=>lane.id==='north')!.points.some(point=>point.x<=-70||point.z<=-70));
  assert.ok(LANES.find(lane=>lane.id==='south')!.points.some(point=>point.x>=70||point.z>=70));
});

test('the middle lane cuts across the center while side routes stay apart', () => {
  const middle=LANES.find(lane=>lane.id==='middle')!;
  assert.deepEqual(middle.points[3],{x:0,z:0});
  assert.ok(distanceToPolyline({x:-74,z:-35},middle.points)>20);
  assert.ok(distanceToPolyline({x:35,z:74},middle.points)>20);
});

test('each team has a connected forest path network and four neutral camps', () => {
  assert.equal(JUNGLE_PATHS.length,8);
  assert.equal(FOREST_ZONES.length,8);
  assert.equal(NEUTRAL_CAMPS.filter(c=>c.team==='radiant').length,4);
  assert.equal(NEUTRAL_CAMPS.filter(c=>c.team==='dire').length,4);
  for(const camp of NEUTRAL_CAMPS)assert.ok(JUNGLE_PATHS.some(path=>path.team===camp.team&&distanceToPolyline(camp.position,path.points)<20));
});

test('the river is a shallow landmark and does not hard-block movement', () => {
  assert.ok(distanceToPolyline({x:0,z:0},RIVER_PATH)<0.01);
  assert.equal(BRIDGES.length,3);
  assert.equal(isRiverBlocked({x:10,z:10}),false);
  assert.equal(isRiverBlocked({x:10,z:10},1),false);
  assert.equal(isRiverBlocked({x:-60,z:-60}),false);
});

test('tower placement defines three defensive tiers for every lane and side', () => {
  assert.equal(TOWER_ANCHORS.length,18);
  for(const lane of LANES)for(const team of ['radiant','dire'] as const){
    const towers=TOWER_ANCHORS.filter(t=>t.laneId===lane.id&&t.team===team);
    assert.deepEqual(towers.map(t=>t.tier),[1,2,3]);
  }
});

test('central objectives are set beside the river', () => {
  assert.equal(OBJECTIVE_SITES.length,2);
  assert.ok(OBJECTIVE_SITES.every(site=>Math.abs(site.position.x-site.position.z)<=5));
});

test('lane ribbon builder returns valid triangle geometry', () => {
  for(const lane of LANES){
    const ribbon=buildLaneRibbon(lane.points,lane.width);
    assert.equal(ribbon.positions.length,lane.points.length*6);
    assert.equal(ribbon.indices.length,(lane.points.length-1)*6);
    assert.ok([...ribbon.positions].every(Number.isFinite));
    assert.ok([...ribbon.indices].every(index=>index<lane.points.length*2));
  }
});

test('lane ribbon builder rejects invalid input', () => {
  assert.throws(()=>buildLaneRibbon([{x:0,z:0}],2));
  assert.throws(()=>buildLaneRibbon([{x:0,z:0},{x:1,z:1}],0));
});


test('the forest blockout contains a readable number of individual tree instances', () => {
  const trees=collectTreePositions();
  assert.ok(trees.length >= 40, `expected at least 40 tree instances, received ${trees.length}`);
  assert.ok(trees.every(tree => Number.isFinite(tree.x) && Number.isFinite(tree.z) && tree.r > 0));
});


test('both base spawn pads keep a safe exit corridor clear of barracks and core structures', () => {
  const heroRadius = 0.62;
  const pathPadding = 1.05;
  for (const team of ['radiant', 'dire'] as const) {
    const spawn = getBaseHeroSpawnPosition(team);
    for (const barracks of getBaseBarracksPositions(team)) {
      assert.ok(
        Math.hypot(spawn.x - barracks.position.x, spawn.z - barracks.position.z) > 3.2 + heroRadius + pathPadding + 1,
        team + ' spawn must not overlap the pathfinding clearance of ' + barracks.laneId + ' barracks'
      );
    }
    for (const tower of getBaseAncientTowerPositions(team)) {
      assert.ok(Math.hypot(spawn.x - tower.x, spawn.z - tower.z) > 1.9 + heroRadius + pathPadding);
    }
    const ancient = getBaseAncientPosition(team);
    assert.ok(Math.hypot(spawn.x - ancient.x, spawn.z - ancient.z) > 5.2 + heroRadius + pathPadding);
  }
});


test('both teams have a navigable A* route from the hero spawn through the base exit', () => {
  const heroRadius = 0.62;
  const pathPadding = 1.05;
  const middle = LANES.find(lane => lane.id === 'middle');
  assert.ok(middle, 'middle lane must exist');
  for (const team of ['radiant', 'dire'] as const) {
    const obstacles = [
      ...getBaseBarracksPositions(team).map(item => ({ ...item.position, r: 3.2 })),
      ...getBaseAncientTowerPositions(team).map(position => ({ ...position, r: 1.9 })),
      { ...getBaseAncientPosition(team), r: 5.2 },
      ...TOWER_ANCHORS.map(tower => ({ ...tower.position, r: 1.55 }))
    ];
    const blocked = (x: number, z: number) => obstacles.some(obstacle =>
      Math.hypot(x - obstacle.x, z - obstacle.z) < obstacle.r + heroRadius + pathPadding
    );
    const start = getBaseHeroSpawnPosition(team);
    const goal = getPointOnPolyline(middle.points, team === 'radiant' ? 0.16 : 0.84);
    const route = findPath(start, goal, MAP_BOUNDS, blocked, 1.5);
    assert.ok(route.length > 0, team + ' hero must be able to leave base and reach the middle lane');
  }
});
