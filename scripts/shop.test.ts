import assert from 'node:assert/strict';
import test from 'node:test';
import {STARTING_GOLD,INVENTORY_CAPACITY,SHOP_ITEMS,accruePassiveGold,canPurchaseAtDistance,purchaseShopItem} from '../src/game/shop';
test('match starts with enough gold for a meaningful first purchase',()=>{
 assert.equal(STARTING_GOLD,600);
 const result=purchaseShopItem({gold:STARTING_GOLD,items:[]},'blade',true);
 assert.equal(result.ok,true);
 if(result.ok){assert.equal(result.state.gold,340);assert.deepEqual(result.state.items,['blade']);}
});
test('purchases are restricted to the fountain area',()=>{
 assert.deepEqual(purchaseShopItem({gold:600,items:[]},'boots',false),{ok:false,reason:'not-at-base'});
});
test('insufficient gold does not mutate inventory',()=>{
 const state={gold:120,items:[] as const};
 assert.deepEqual(purchaseShopItem(state,'heart',true),{ok:false,reason:'insufficient-gold'});
 assert.deepEqual(state,{gold:120,items:[]});
});
test('inventory has six slots and accepts the sixth item only',()=>{
 const items=SHOP_ITEMS.slice(0,INVENTORY_CAPACITY).map(x=>x.id);
 const result=purchaseShopItem({gold:5000,items:items.slice(0,-1)},'gloves',true);
 assert.equal(result.ok,true);
 if(result.ok)assert.equal(result.state.items.length,INVENTORY_CAPACITY);
 assert.deepEqual(purchaseShopItem({gold:5000,items},'blade',true),{ok:false,reason:'inventory-full'});
});
test('passive gold carries fractional time without dropping income',()=>{
 const first=accruePassiveGold(100,.65);
 assert.equal(first.gold,100);assert.ok(Math.abs(first.remainder-.65)<1e-8);
 const second=accruePassiveGold(first.gold,.55,first.remainder);
 assert.equal(second.gold,101);assert.ok(Math.abs(second.remainder-.2)<1e-8);
});
test('catalog items have unique ids and positive prices',()=>{
 assert.equal(new Set(SHOP_ITEMS.map(x=>x.id)).size,SHOP_ITEMS.length);
 assert.ok(SHOP_ITEMS.every(x=>x.cost>0&&x.statLine.length>0&&x.iconSvg.startsWith('<svg')));
});

test('shop range has an exact fountain boundary',()=>{
 assert.equal(canPurchaseAtDistance(0),true);
 assert.equal(canPurchaseAtDistance(21.99),true);
 assert.equal(canPurchaseAtDistance(22),false);
 assert.equal(canPurchaseAtDistance(22.01),false);
 assert.equal(canPurchaseAtDistance(Number.NaN),false);
});
