import{compile}from './engine.mjs';
export function questPack(base,quests){
 if(!Array.isArray(quests)||!quests.length||quests.length>32||base.quests)throw Error('quest schema');
 const p=structuredClone(base),ids=new Set();
 for(const q of quests){if(typeof q.id!=='string'||!/^[a-z][a-z0-9_]*$/.test(q.id)||ids.has(q.id)||typeof q.name!=='string'||!q.name.trim()||!Array.isArray(q.discover)||!Array.isArray(q.goal)||!q.goal.length||!Array.isArray(q.reward))throw Error('quest definition');ids.add(q.id);const f='quest_'+q.id;if(Object.hasOwn(p.fields,f))throw Error('quest collision');p.fields[f]={min:0,max:4,initial:0}}
 const byId=new Map(quests.map(q=>[q.id,q])),active=new Set(),done=new Set();
 function visit(id){if(active.has(id))throw Error('quest cycle');if(done.has(id))return;active.add(id);const deps=byId.get(id).requires??[];if(!Array.isArray(deps))throw Error('quest dependencies');for(const dep of deps){if(!ids.has(dep))throw Error('unknown quest');visit(dep)}active.delete(id);done.add(id)}
 for(const id of ids)visit(id);
 const eq=(id,value)=>({field:'quest_'+id,op:'eq',value}),set=(id,value)=>({field:'quest_'+id,op:'set',value});
 for(const q of quests){const deps=(q.requires||[]).map(id=>eq(id,3));if(q.reward.some(x=>String(x.field||'').startsWith('quest_')||String(x.to||'').startsWith('quest_')))throw Error('quest reward state');const accept={id:'accept_'+q.id,name:'接受：'+q.name,hours:1,when:[eq(q.id,1)],effects:[set(q.id,2)]};if(q.deadline!==undefined){if(!Number.isInteger(q.deadline)||q.deadline<2||q.deadline>1000)throw Error('quest deadline');accept.delayed=[{after:q.deadline,when:[eq(q.id,2)],effects:[set(q.id,4)],key:'quest_'+q.id,name:'任务超时：'+q.name}]}
 p.events.push({id:'discover_'+q.id,name:'发现任务：'+q.name,chance:100,when:[eq(q.id,0),...deps,...q.discover],effects:[set(q.id,1)],maxTriggers:1});p.actions.push(accept,{id:'submit_'+q.id,name:'提交：'+q.name,hours:1,when:[eq(q.id,2),...q.goal,...(q.submitWhen||[])],effects:[...q.reward,set(q.id,3)],cancel:['quest_'+q.id]})}
 p.quests=structuredClone(quests);return compile(p)
}
export function questView(p,s){return (p.quests||[]).filter(q=>s.values['quest_'+q.id]>0).map(q=>({id:q.id,name:q.name,status:['hidden','available','active','completed','failed'][s.values['quest_'+q.id]],goal:q.goal.map(c=>({...c,current:s.values[c.field],met:c.op==='eq'?s.values[c.field]===c.value:c.op==='gte'?s.values[c.field]>=c.value:s.values[c.field]<=c.value})),due:s.pending.find(d=>d.key==='quest_'+q.id)?.due??null}))}
