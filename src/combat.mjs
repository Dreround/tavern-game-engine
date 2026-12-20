import{compile}from './engine.mjs';
export function combatPack(base,spec){
 const p=structuredClone(base);if(!Array.isArray(spec.enemies)||!spec.enemies.length||spec.enemies.length>32)throw Error('combat enemies');
 for(const enemy of spec.enemies){const c={health:spec.health,attack:spec.attack,defense:spec.defense,enemyHealth:enemy.health,enemyAttack:enemy.attack,enemyDefense:enemy.defense,hit:enemy.hit??85};const local=!!p.spatial&&Object.hasOwn(p.templates?.[enemy.template]?.fields||{},'location');for(const mode of ['attack','guard'])p.actions.push({id:mode+'_'+enemy.template,name:(mode==='attack'?'攻击':'防御')+' '+enemy.template,hours:1,target:enemy.template,...(local?{spatialLocal:true}:{}),when:[{field:c.health,op:'gte',value:1}],entityWhen:[{field:c.enemyHealth,op:'gte',value:1}],effects:[],combat:{...c,mode}})}
 return compile(p)
}
