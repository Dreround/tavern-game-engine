import{inventoryPack}from './inventory.mjs';
import{equipmentPack}from './equipment.mjs';
import{spatialPack}from './spatial.mjs';
import{combatPack}from './combat.mjs';
import{questPack}from './quest.mjs';
export const mechanismOrder=['inventory','equipment','spatial','combat','quests'];
export function applyMechanism(p,id,spec){
 if(!mechanismOrder.includes(id))throw Error('unknown mechanism');
 if(id==='equipment'&&!p.inventory)throw Error('equipment requires inventory');
 if(id==='combat'&&!Object.keys(p.templates||{}).length)throw Error('combat requires entities');
 if(id==='inventory')return inventoryPack(p,spec);
 if(id==='equipment')return equipmentPack(p,spec);
 if(id==='spatial')return spatialPack(p,spec);
 if(id==='combat')return combatPack(p,spec);
 return questPack(p,spec);
}
export function mechanismPrompt(id){
 return ({
 inventory:'{items:{wood:{name,weight,bonuses?:{attack,defense}}},stores:{player:{capacity,initial:{wood:2}}},recipes:[{id,name,store,hours,inputs:[{item,qty}],outputs:[{item,qty}]}],transfers:[]}',
 equipment:'{store,slots:{hand:{items:[itemId]}}}',
 spatial:'{start,locations:[{id,name}],edges:[{from,to,hours}],actionLocations:{actionId:locationId},eventLocations:{eventId:locationId},entities:{templateId:{start:locationId}}}',
 combat:'{health,attack,defense,enemies:[{template,health,attack,defense,hit,loot?:{store,items:{itemId:qty}}}]}',
 quests:'[{id,name,discover:[],goal:[{field,op,value}],submitWhen:[],reward:[],requires:[],deadline:24}]'
 })[id];
}
