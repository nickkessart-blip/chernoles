import assert from 'node:assert/strict';
import test from 'node:test';
import { buildLaneRibbon, LANES, MAP_BASES, MAP_BOUNDS, MAP_SCALE } from '../src/game/map-layout.ts';

test('the playable field is a 160 by 160 world-unit arena', () => {
  assert.equal(MAP_SCALE, 3.5);
  assert.equal(MAP_BOUNDS.maxX - MAP_BOUNDS.minX, 160);
  assert.equal(MAP_BOUNDS.maxZ - MAP_BOUNDS.minZ, 160);
});

test('three authored lanes connect the same opposing base anchors', () => {
  assert.equal(LANES.length, 3);
  for (const lane of LANES) {
    assert.deepEqual(lane.points[0], MAP_BASES.southwest.position);
    assert.deepEqual(lane.points.at(-1), MAP_BASES.northeast.position);
    assert.ok(lane.points.every((point) =>
      point.x >= MAP_BOUNDS.minX && point.x <= MAP_BOUNDS.maxX &&
      point.z >= MAP_BOUNDS.minZ && point.z <= MAP_BOUNDS.maxZ
    ));
  }
});

test('lane centerlines remain distinct through the middle of the map', () => {
  const middlePoints = LANES.map((lane) => lane.points[Math.floor(lane.points.length / 2)]);
  const unique = new Set(middlePoints.map((point) => `${point.x},${point.z}`));
  assert.equal(unique.size, 3);
});

test('lane ribbon builder returns valid triangle geometry', () => {
  for (const lane of LANES) {
    const ribbon = buildLaneRibbon(lane.points, lane.width);
    assert.equal(ribbon.positions.length, lane.points.length * 6);
    assert.equal(ribbon.indices.length, (lane.points.length - 1) * 6);
    assert.ok([...ribbon.positions].every(Number.isFinite));
    assert.ok([...ribbon.indices].every((index) => index < lane.points.length * 2));
  }
});

test('lane ribbon builder rejects invalid input', () => {
  assert.throws(() => buildLaneRibbon([{ x: 0, z: 0 }], 2));
  assert.throws(() => buildLaneRibbon([{ x: 0, z: 0 }, { x: 1, z: 1 }], 0));
});
