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

export function explorationComponent(base,spec){
 const p=structuredClone(base),{id,name,hours,costs,rewards,risks}=spec;
 if(typeof id!=='string'||!/^gen_[a-z0-9_]{1,24}$/.test(id)||typeof name!=='string'||!name.trim()||name.length>40||!Number.isInteger(hours)||hours<1||hours>24||p.actions.some(a=>a.id===id))throw Error('exploration spec');
 const terms=(xs,max)=>{if(!Array.isArray(xs)||xs.length>max)throw Error('exploration terms');const seen=new Set();for(const x of xs){if(!Object.hasOwn(p.fields,x.field)||/^(inv_|weight_|equip_|quest_)/.test(x.field)||['hour','location'].includes(x.field)||seen.has(x.field)||!Number.isSafeInteger(x.amount)||x.amount<1||x.amount>1000000)throw Error('exploration resource');seen.add(x.field)}return xs};
 terms(costs,4);terms(rewards,4);
 if(!Array.isArray(risks)||risks.length>3)throw Error('risks');
 p.actions.push({id,name,hours,when:costs.map(x=>({field:x.field,op:'gte',value:p.fields[x.field].min+x.amount})),effects:[...costs.map(x=>({op:'add',field:x.field,value:-x.amount})),...rewards.map(x=>({op:'add',field:x.field,value:x.amount}))]});
 for(let i=0;i<risks.length;i++){const x=risks[i];if(typeof x.name!=='string'||!x.name.trim()||x.name.length>40||!Number.isInteger(x.chance)||x.chance<0||x.chance>100)throw Error('risk');terms(x.losses,4);if(!x.losses.length)throw Error('risk losses');p.events.push({id:id+'_risk_'+i,name:x.name,action:id,chance:x.chance,when:[],effects:x.losses.map(y=>({op:'add',field:y.field,value:-y.amount}))})}
 return compile(p);
}

export function needsComponent(base,spec){
 const p=structuredClone(base),{needs}=spec;
 if(!Array.isArray(needs)||!needs.length||needs.length>4)throw Error('needs spec');
 const seen=new Set(),reserved=k=>/^(inv_|weight_|equip_|quest_)/.test(k)||['hour','location'].includes(k);
 for(const n of needs){
 if(typeof n.id!=='string'||!/^gen_[a-z0-9_]{1,24}$/.test(n.id)||seen.has(n.id)||Object.hasOwn(p.fields,n.id)||typeof n.name!=='string'||!n.name.trim()||n.name.length>40||!Number.isInteger(n.drain)||n.drain<1||n.drain>100||!Array.isArray(n.recovery)||!n.recovery.length||n.recovery.length>3)throw Error('need');
 seen.add(n.id);p.fields[n.id]={name:n.name,min:0,max:100,initial:100};
 p.events.push({id:n.id+'_drain',chance:100,when:[],effects:[{op:'add',field:n.id,value:-n.drain}]});
 if(n.penalty){const x=n.penalty;if(!Object.hasOwn(base.fields,x.field)||reserved(x.field)||!Number.isInteger(x.amount)||x.amount<1||x.amount>100)throw Error('need penalty');p.events.push({id:n.id+'_penalty',name:n.name+'耗尽',chance:100,when:[{field:n.id,op:'eq',value:0}],effects:[{op:'add',field:x.field,value:-x.amount}]})}
 for(let i=0;i<n.recovery.length;i++){const a=n.recovery[i];if(typeof a.name!=='string'||!a.name.trim()||a.name.length>40||!Number.isInteger(a.hours)||a.hours<1||a.hours>24||!Number.isInteger(a.restore)||a.restore<1||a.restore>100||a.restore<=a.hours*n.drain)throw Error('recovery');const when=[{field:n.id,op:'lte',value:99}],effects=[{op:'add',field:n.id,value:a.restore}];if(a.cost){const x=a.cost;if(!Object.hasOwn(base.fields,x.field)||reserved(x.field)||!Number.isInteger(x.amount)||x.amount<1||x.amount>1000000)throw Error('recovery cost');when.push({field:x.field,op:'gte',value:p.fields[x.field].min+x.amount});effects.push({op:'add',field:x.field,value:-x.amount})}p.actions.push({id:n.id+'_recover_'+i,name:a.name,hours:a.hours,when,effects})}
 }
 return compile(p);
}


export function eventComponent(base,spec){
 const p=structuredClone(base);
 if(!Array.isArray(spec.events)||!spec.events.length||spec.events.length>5)throw Error('event component');
 for(const x of spec.events){
 if(typeof x.id!=='string'||!/^gen_[a-z0-9_]{1,24}$/.test(x.id)||typeof x.name!=='string'||!x.name.trim()||x.name.length>60||!Array.isArray(x.when)||x.when.length>6||!Array.isArray(x.changes)||x.changes.length>4)throw Error('event spec');
 for(const y of x.changes)if(!Object.hasOwn(p.fields,y.field)||/^(inv_|weight_|equip_|quest_)/.test(y.field)||['hour','location'].includes(y.field)||!Number.isSafeInteger(y.amount)||Math.abs(y.amount)>1000000)throw Error('event change');
 const event={id:x.id,name:x.name,when:x.when,chance:x.chance??100,maxTriggers:x.repeat??1,cooldown:x.cooldown??0,effects:x.changes.map(y=>({op:'add',field:y.field,value:y.amount}))};
 for(const k of ['action','requires','excludes','guard'])if(x[k]!==undefined)event[k]=x[k];
 p.events.push(event);
 }return compile(p);
}
export function interactionComponent(base,spec){
 const p=structuredClone(base);if(!Array.isArray(spec.interactions)||!spec.interactions.length||spec.interactions.length>5)throw Error('interactions');
 for(const x of spec.interactions){
 if(typeof x.id!=='string'||!/^gen_[a-z0-9_]{1,24}$/.test(x.id)||typeof x.name!=='string'||!x.name.trim()||x.name.length>60||!Object.hasOwn(p.templates||{},x.target)||!Object.hasOwn(p.relations||{},x.relation)||!Number.isInteger(x.change)||Math.abs(x.change)>100||!x.change)throw Error('interaction');
 const a={id:x.id,name:x.name,target:x.target,hours:x.hours??1,when:[],effects:[{op:'relationAdd',relation:x.relation,value:x.change}]};
 if(x.guard!==undefined)a.guard=x.guard;
 if(x.minimum!==undefined)a.relationWhen=[{field:x.relation,op:'gte',value:x.minimum}];
 if(x.cost){const y=x.cost;if(!Object.hasOwn(p.fields,y.field)||/^(inv_|weight_|equip_|quest_)/.test(y.field)||['hour','location'].includes(y.field)||!Number.isSafeInteger(y.amount)||y.amount<1)throw Error('interaction cost');a.when.push({field:y.field,op:'gte',value:p.fields[y.field].min+y.amount});a.effects.push({op:'add',field:y.field,value:-y.amount})}
 if(p.spatial&&Object.hasOwn(p.templates[x.target].fields,'location'))a.spatialLocal=true;
 p.actions.push(a);
 }return compile(p);
}


export function storyComponent(base,spec){
 const p=structuredClone(base);
 if(!Array.isArray(spec.scenes)||!spec.scenes.length||spec.scenes.length>4)throw Error('story scenes');
 const ids=new Set();
 for(const s of spec.scenes){
 if(typeof s.id!=='string'||!/^gen_[a-z0-9_]{1,20}$/.test(s.id)||ids.has(s.id)||typeof s.name!=='string'||!s.name.trim()||s.name.length>60||!Array.isArray(s.when)||s.when.length>6||!Array.isArray(s.choices)||s.choices.length<2||s.choices.length>4)throw Error('story scene');
 if(s.urgent!==undefined&&typeof s.urgent!=='boolean')throw Error('urgent scene');if(s.urgent&&!s.choices.some(x=>!x.cost))throw Error('urgent scene needs free choice');
 ids.add(s.id);const field=s.id+'_state';if(Object.hasOwn(p.fields,field))throw Error('story collision');
 p.fields[field]={min:0,max:s.choices.length+1,initial:0};
 const event={id:s.id+'_open',name:s.name,when:[...s.when,{field,op:'eq',value:0}],chance:s.chance??100,maxTriggers:1,effects:[{op:'set',field,value:1}]};
 for(const k of ['requires','excludes','action','guard'])if(s[k]!==undefined)event[k]=s[k];
 p.events.push(event);
 for(let i=0;i<s.choices.length;i++){const x=s.choices[i];if(typeof x.name!=='string'||!x.name.trim()||x.name.length>60||!Array.isArray(x.changes)||x.changes.length>4)throw Error('story choice');
 const effects=[];for(const y of x.changes){if(!Object.hasOwn(base.fields,y.field)||/^(inv_|weight_|equip_|quest_)/.test(y.field)||['hour','location'].includes(y.field)||!Number.isSafeInteger(y.amount)||Math.abs(y.amount)>1000000)throw Error('story change');effects.push({op:'add',field:y.field,value:y.amount})}
 const when=[{field,op:'eq',value:1}];
 if(x.cost){const y=x.cost;if(!Object.hasOwn(base.fields,y.field)||/^(inv_|weight_|equip_|quest_)/.test(y.field)||['hour','location'].includes(y.field)||!Number.isSafeInteger(y.amount)||y.amount<1||effects.some(z=>z.field===y.field))throw Error('story cost');when.push({field:y.field,op:'gte',value:p.fields[y.field].min+y.amount});effects.push({op:'add',field:y.field,value:-y.amount})}
 const delayed=[];if(x.later){const d=x.later;if(!Number.isInteger(d.after)||d.after<1||d.after>1000||!Array.isArray(d.changes)||!d.changes.length||d.changes.length>4)throw Error('story delay');for(const y of d.changes)if(!Object.hasOwn(base.fields,y.field)||/^(inv_|weight_|equip_|quest_)/.test(y.field)||['hour','location'].includes(y.field)||!Number.isSafeInteger(y.amount)||Math.abs(y.amount)>1000000)throw Error('story delayed change');delayed.push({after:d.after,name:s.name+'：后续影响',effects:d.changes.map(y=>({op:'add',field:y.field,value:y.amount}))})}
 p.actions.push({id:s.id+'_choice_'+i,name:s.name+'：'+x.name,hours:x.hours??1,urgent:s.urgent??false,when,effects:[...effects,{op:'set',field,value:i+2}],delayed});
 }
 }
 return compile(p);
}

const registry=Object.freeze({merchant:merchantComponent,exploration:explorationComponent,needs:needsComponent,events:eventComponent,interactions:interactionComponent,story:storyComponent});
export const componentTypes=Object.freeze(Object.keys(registry));
export function applyComponent(base,type,spec){if(!Object.hasOwn(registry,type))throw Error('unknown component');return registry[type](base,spec)}
