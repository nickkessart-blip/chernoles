import assert from 'node:assert/strict';
import test from 'node:test';
import { createCreepVisualGeometries } from '../src/game/creep-visuals';

test('melee, ranged and siege creeps use separate merged low-poly silhouettes',()=>{
  const geometry=createCreepVisualGeometries();
  const roles=['melee','ranged','siege'] as const;
  const counts=roles.map(role=>geometry[role].getAttribute('position').count);
  assert.ok(counts.every(count=>count>0));
  assert.equal(new Set(counts).size,3,'each creep role should have a distinct geometry');
  const heights=roles.map(role=>{
    const bounds=geometry[role].boundingBox!;
    return bounds.max.y-bounds.min.y;
  });
  assert.ok(heights.every(height=>height>1.1&&height<1.6));
  const siegeDepth=geometry.siege.boundingBox!.max.z-geometry.siege.boundingBox!.min.z;
  const rangedDepth=geometry.ranged.boundingBox!.max.z-geometry.ranged.boundingBox!.min.z;
  assert.ok(siegeDepth>rangedDepth,'siege creep should read as a wheeled machine rather than a humanoid');
  for(const role of roles)geometry[role].dispose();
});

test('each generated creep geometry is named and has normals for flat shading',()=>{
  const geometry=createCreepVisualGeometries();
  for(const role of ['melee','ranged','siege'] as const){
    assert.match(geometry[role].name,new RegExp('chernoles-creep-'+role));
    assert.ok(geometry[role].getAttribute('normal').count>0);
    geometry[role].dispose();
  }
});
