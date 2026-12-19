export type ItemId='blade'|'boots'|'heart'|'mana'|'armor'|'gloves';
export type ItemCategory='attack'|'mobility'|'survival'|'magic';
export interface ItemBonuses{attackDamage?:number;moveSpeed?:number;maxHealth?:number;maxMana?:number;armor?:number;attackSpeed?:number;}
export interface ShopItem{id:ItemId;name:string;category:ItemCategory;cost:number;summary:string;statLine:string;bonuses:ItemBonuses;iconSvg:string;}
export const STARTING_GOLD=600;
export const PASSIVE_GOLD_PER_SECOND=1;
export const BASE_SHOP_RADIUS=22;
export const INVENTORY_CAPACITY=6;
export const SHOP_ITEMS:readonly ShopItem[]=[
{id:'blade',name:'Железный клинок',category:'attack',cost:260,summary:'Сбалансированный клинок для первых стычек.',statLine:'+12 к урону атаки',bonuses:{attackDamage:12},iconSvg:'<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M32 5 41 3 39 12 20 34 14 29Z" fill="#c6c1a8" stroke="#eee4c5" stroke-width="1.5"/><path d="m14 29 6 5-7 7-5-5Z" fill="#876d48" stroke="#d4b77a" stroke-width="1.5"/><path d="m8 36 4 4M17 31l-5 5" stroke="#4b3929" stroke-width="2"/></svg>'},
{id:'boots',name:'Сапоги следопыта',category:'mobility',cost:300,summary:'Лёгкая кожаная обувь для быстрых переходов.',statLine:'+0.8 к скорости передвижения',bonuses:{moveSpeed:.8},iconSvg:'<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M12 7h12l2 15 9 5 8 8v5H7v-7l5-4Z" fill="#795a3a" stroke="#d3ba83" stroke-width="1.6"/><path d="M24 23 11 31l-4 4h35l-8-8-9-5Z" fill="#493a2b"/><path d="M16 12h8M17 17h8M18 22h7" stroke="#c6a870" stroke-width="2"/></svg>'},
{id:'heart',name:'Сердце дубравы',category:'survival',cost:450,summary:'Зачарованный древесный сердечник, укрепляющий тело.',statLine:'+180 к максимальному здоровью',bonuses:{maxHealth:180},iconSvg:'<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 41S6 29 7 17C8 6 20 5 24 15 29 4 41 7 41 18 42 29 24 41 24 41Z" fill="#8b6048" stroke="#d7bb82" stroke-width="1.7"/><path d="M24 35V17m0 8-7-6m7 11 8-8" stroke="#b3c18a" stroke-width="2.2" fill="none"/></svg>'},
{id:'mana',name:'Янтарный фокус',category:'magic',cost:320,summary:'Сгусток смолы, удерживающий поток маны.',statLine:'+120 к максимальной мане',bonuses:{maxMana:120},iconSvg:'<svg viewBox="0 0 48 48" aria-hidden="true"><path d="m24 4 15 13-4 20-11 7L13 37 9 17Z" fill="#b97834" stroke="#e8c27d" stroke-width="1.7"/><path d="m24 9 9 10-9 19-9-19Z" fill="#e1ae55" opacity=".8"/><path d="m24 9 0 29" stroke="#ffe0a0" stroke-width="1.5"/></svg>'},
{id:'armor',name:'Каменная кожа',category:'survival',cost:300,summary:'Пластина древнего камня, принимающая удар на себя.',statLine:'+5 к броне',bonuses:{armor:5},iconSvg:'<svg viewBox="0 0 48 48" aria-hidden="true"><path d="m24 4 17 7-3 20-14 12L10 31 7 11Z" fill="#77786d" stroke="#c1bba4" stroke-width="1.7"/><path d="m24 4 0 39M8 13l16 10 17-11M11 31l13-8 14 8" stroke="#aaa58f" stroke-width="1.5" fill="none"/></svg>'},
{id:'gloves',name:'Кровавые перчатки',category:'attack',cost:380,summary:'Ускоряют каждый следующий выпад.',statLine:'+12% к скорости атаки',bonuses:{attackSpeed:.12},iconSvg:'<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M13 25V9q0-4 4-4t4 4v11V7q0-4 4-4t4 4v14V10q0-4 4-4t4 4v16l3-4q4-3 6 1l-9 17H17l-8-10q-3-5 1-7 2-1 3 2Z" fill="#784c3c" stroke="#d7b48a" stroke-width="1.5"/><path d="M16 31h17" stroke="#b97860" stroke-width="2"/></svg>'}
];
export interface InventoryState{gold:number;items:readonly ItemId[];}
export type PurchaseFailure='not-at-base'|'insufficient-gold'|'inventory-full';
export type PurchaseResult={ok:true;state:InventoryState;item:ShopItem}|{ok:false;reason:PurchaseFailure};
export function canPurchaseAtDistance(distance:number):boolean{return Number.isFinite(distance)&&distance<BASE_SHOP_RADIUS;}
export function getShopItem(id:ItemId):ShopItem{const item=SHOP_ITEMS.find(entry=>entry.id===id);if(!item)throw new Error('Unknown shop item: '+id);return item;}
export function purchaseShopItem(state:InventoryState,id:ItemId,atBase:boolean):PurchaseResult{
 const item=getShopItem(id);
 if(!atBase)return {ok:false,reason:'not-at-base'};
 if(state.gold<item.cost)return {ok:false,reason:'insufficient-gold'};
 if(state.items.length>=INVENTORY_CAPACITY)return {ok:false,reason:'inventory-full'};
 return {ok:true,item,state:{gold:state.gold-item.cost,items:[...state.items,id]}};
}
export function accruePassiveGold(gold:number,elapsedSeconds:number,remainder=0):{gold:number;remainder:number}{
 const accrued=Math.max(0,elapsedSeconds)*PASSIVE_GOLD_PER_SECOND+Math.max(0,remainder);
 const whole=Math.floor(accrued+1e-8);
 return {gold:gold+whole,remainder:accrued-whole};
}
