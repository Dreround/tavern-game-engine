import{compile}from './engine.mjs';
export function merchantComponent(base,spec){
 const p=structuredClone(base);const {id,name,currency,goods,restockHours}=spec;
 if(!/^gen_[a-z0-9_]{1,24}$/.test(id)||typeof name!=='string'||!name.trim()||name.length>40||!Object.hasOwn(p.fields,currency)||p.fields[currency].min!==0||!Array.isArray(goods)||!goods.length||goods.length>4||!Number.isInteger(restockHours)||restockHours<0||restockHours>1000)throw Error('merchant spec');
 p.templates??={};if(Object.hasOwn(p.templates,id)||p.events.some(e=>e.id===id+'_spawn'))throw Error('merchant collision');
 const fields={cash:{min:0,max:1000000,initial:0}},behaviors=[],seen=new Set();
 for(let i=0;i<goods.length;i++){const g=goods[i],a='stock_'+i;
 if(!Object.hasOwn(p.fields,g.field)||g.field===currency||seen.has(g.field)||p.fields[g.field].min!==0||!Number.isInteger(g.stock)||g.stock<1||g.stock>10000||!Number.isInteger(g.price)||g.price<1||g.price>p.fields[currency].max||typeof g.name!=='string'||!g.name.trim()||g.name.length>40)throw Error('merchant good');
 seen.add(g.field);fields[a]={min:0,max:g.stock,initial:g.stock};
 p.actions.push({id:id+'_buy_'+i,name:name+'：购买'+g.name,target:id,hours:1,when:[],effects:[],exchange:[{field:currency,attribute:'cash',amount:g.price},{field:g.field,attribute:a,amount:-1}]});
 }
 if(restockHours)behaviors.push({name:'补货',every:restockHours,priority:1,when:[],entityWhen:[],effects:goods.map((g,i)=>({op:'entityAdd',template:id,attribute:'stock_'+i,value:g.stock}))});
 p.templates[id]={fields,behaviors};p.events.push({id:id+'_spawn',name:name+'出现',chance:100,maxTriggers:1,when:[],effects:[{op:'spawn',template:id}]});return compile(p);
}
