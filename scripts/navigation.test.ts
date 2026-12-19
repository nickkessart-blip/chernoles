import assert from 'node:assert/strict';
import test from 'node:test';
import {findPath} from '../src/game/navigation.ts';
const bounds={minX:0,maxX:10,minZ:0,maxZ:10};
test('A* routes around a forest wall through its open gap',()=>{const blocked=(x:number,z:number)=>x>=4&&x<=6&&z<8;const route=findPath({x:2.5,z:5.5},{x:8.5,z:5.5},bounds,blocked,1);assert.ok(route.length>0);assert.ok(route.some(p=>p.z>=8));assert.ok(route.every(p=>!blocked(p.x,p.z));});
test('A* does not cut diagonally through two blocked corner cells',()=>{const blocked=(x:number,z:number)=>(x===2.5&&z===1.5)||(x===1.5&&z===2.5);const route=findPath({x:1.5,z:1.5},{x:2.5,z:2.5},bounds,blocked,1);assert.ok(route.length>1);});
test('A* returns no route when a wall seals the destination',()=>{const blocked=(_x:number,z:number)=>z>=4&&z<=6;assert.deepEqual(findPath({x:2.5,z:2.5},{x:2.5,z:8.5},bounds,blocked,1),[]);});
test('A* snaps a blocked destination to a nearby walkable cell',()=>{const blocked=(x:number,z:number)=>x===5.5&&z===5.5;const route=findPath({x:2.5,z:5.5},{x:5.5,z:5.5},bounds,blocked,1);assert.ok(route.length>0);assert.notDeepEqual(route.at(-1),{x:5.5,z:5.5});assert.ok(route.every(p=>!blocked(p.x,p.z));});
