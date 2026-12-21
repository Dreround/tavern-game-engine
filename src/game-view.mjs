import{inventoryView}from './inventory.mjs';
import{questView}from './quest.mjs';
import{currentLocation}from './spatial.mjs';
import{legal,relation}from './engine.mjs';
const labels={hour:'时间',health:'生命',energy:'体力',hunger:'饱食度',water:'水分',money:'金钱',skill:'技能',food:'食物',bottles:'饮用水',medicine:'药品',materials:'材料',defense:'防御',attack:'攻击',workers:'工人',workshops:'工坊'};
export function objectiveGaps(p,s) {
 return (p.meta?.milestones||p.win).filter(c=>['gte','lte','eq'].includes(c.op)&&p.fields[c.field].visibility!=='hidden').map(c=>{
  const gap=c.value-s.values[c.field];
  const done=c.op==='gte'?gap<=0:c.op==='lte'?gap>=0:gap===0;
  return labelFor(c.field)+(done?' 已完成':gap>0?' 还差 '+gap:' 需减少 '+(-gap));
 });
 function labelFor(id){return p.fields[id].name||labels[id]||id}
}
// Describe only compiled, visible rules. The separate design notes may be aspirational.
export function designOverview(p,design) {
 const rows=['设计意图 · '+design.fun,'构想 · '+design.loop];
 const ops={gte:'≥',lte:'≤',eq:'='};
 const visible=id=>id!=='location'&&p.fields[id]?.visibility!=='hidden';
 const changes=effects=>effects.filter(e=>visible(e.field)&&e.op==='add').map(e=>
     p.fields[e.field].name+' '+(e.value>0?'+':'')+e.value);
 const name=id=>p.events.find(e=>e.id===id)?.name;
 const actions=p.actions.filter(a=>!a.id.startsWith('move_'));
 for(const r of [...actions,...p.events.filter(e=>e.id)]) {
    const needs=r.when.filter(c=>visible(c.field)||c.field==='hour'&&r.id.startsWith('e')).map(c=>
        (c.field==='hour'?'时间':p.fields[c.field].name)+ops[c.op]+c.value);
    const location=r.when.find(c=>c.field==='location');
    if(location) needs.push(currentLocation(p,{values:{location:location.value}})?.name);
    if(r.action) needs.push(actions.find(a=>a.id===r.action)?.name);
    for(const e of r.requires||[]) needs.push('已触发'+name(e));
    for(const e of r.excludes||[]) needs.push('未触发'+name(e));
    const effects=changes(r.effects);
    for(const d of r.delayed||[]) {
        const out=changes(d.effects);
        if(out.length) effects.push(d.after+p.meta.unit+'后 '+out.join('、'));
        if(d.effects.some(e=>e.field?.startsWith('lock'))) effects.push('间隔 '+d.after+p.meta.unit);
    }
    const label=r.hours?'行动 · '+r.name+'（'+r.hours+p.meta.unit+'）':'事件 · '+r.name+'（'+r.chance+'%，最多'+r.maxTriggers+'次）';
    rows.push([label,...new Set(needs)].join(' · ')+' → '+(effects.join('、')||'无公开数值变化'));
 }
 return rows;
}
export function displayName(p,s,text) {
 if(!p.meta||typeof text!=='string') return text;
 return text.replace(/^(e\d+)：| (e\d+)$/g,(original,start,end)=>{
  const entity=s.entities[start||end];
  const name=entity&&p.templates[entity.template].name;
  if(!name) return original;
  return start?name+' · ':text.includes(name)?'':' · '+name;
 });
}
export function gameView(p,s){
 const label=id=>p.fields[id]?.name||labels[id]||id;
 const fields=Object.entries(p.fields).filter(([id,f])=>f.visibility!=='hidden'&&!/^(inv_|weight_|equip_|quest_)/.test(id)&&!(p.spatial&&id==='location')).map(([id,f])=>({id,name:label(id),value:s.values[id],min:f.min,max:f.max}));
 const unit=p.meta?.unit||'小时';
 const rewards=a=>{
    const changes=effects=>effects.flatMap(e=>{
        if(e.op==='relationAdd'){
            const f=p.relations[e.relation];
            return f.visibility==='hidden'?[]:[(f.name||e.relation)+' +'+e.value];
        }
        if(e.op!=='add'||(e.value<=0&&effects===a.effects)||p.fields[e.field].visibility==='hidden') return [];
        const amount=effects===a.effects?Math.min(e.value,p.fields[e.field].max-s.values[e.field]):e.value;
        return [label(e.field)+(amount>=0?' +':' ')+amount];
    });
    return [...changes(a.effects),...(a.delayed||[]).flatMap(d=>changes(d.effects).map(x=>d.after+(p.meta?.unit||'h')+' 后 '+x))];
 };
 const actions=legal(p,s).map(a=>({id:a.id,name:displayName(p,s,a.name),hours:a.hours,group:a.id.startsWith('story_')?'剧情选择':a.urgent?'限时选择':a.exchange?'交易':a.combat?'战斗':/^(move_)/.test(a.id)?'移动':/^(accept_|submit_)/.test(a.id)?'任务':/^(equip_|unequip_|loot_)/.test(a.id)?'装备与物品':a.target?'人物交互':p.id==='designed-v1'?'可用行动':'其他行动',costs:[...(p.meta?rewards(a):[]),...(a.exchange||[]).filter(x=>p.fields[x.field].visibility!=='hidden').map(x=>label(x.field)+' '+(-x.amount)),...a.effects.filter(e=>e.op==='add'&&e.value<0&&p.fields[e.field]?.visibility!=='hidden').map(e=>label(e.field)+' '+Math.max(e.value,p.fields[e.field].min-s.values[e.field]))]}));
 return {status:s.status,tick:s.tick,unit,location:currentLocation(p,s)?.name,fields,actions,inventory:inventoryView(p,s),quests:questView(p,s),equipment:Object.entries(p.equipment?.slots||{}).map(([slot,d])=>({slot,item:p.inventory.items[d.items[s.values['equip_'+slot]-1]]?.name||'未装备'})),entities:Object.entries(s.entities).map(([id,e])=>({id,template:p.templates[e.template].name||e.template,attributes:Object.entries(e.values).filter(([name])=>p.templates[e.template].fields[name].visibility!=='hidden').map(([name,value])=>({name:p.templates[e.template].fields[name].name||name,value})),relations:Object.keys(p.relations||{}).filter(k=>p.relations[k].visibility!=='hidden'&&(!k.startsWith('bond_')||e.template==='npc_'+k.slice(5))).map(name=>({name:p.relations[name].name||name,value:relation(p,s,'player',id,name)}))})),log:s.log.slice(p.meta?-3:-12).map(x=>typeof x==='string'?displayName(p,s,x):JSON.stringify(x))};
}
export function renderGame(root,view,onAction,disabled=false){
 const doc=root.ownerDocument,el=(tag,text,cls)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=String(text);if(cls)e.className=cls;return e};
 root.replaceChildren();const section=(title)=>{const e=el('section',undefined,'tge-section');e.append(el('h3',title));root.append(e);return e};
 const top=section(({playing:'游戏进行中',won:'游戏胜利',lost:'游戏失败'})[view.status]||view.status);top.append(el('p','经过 '+view.tick+' '+(view.unit||'小时')+(view.location?' · '+view.location:'')));
 const hud=section('角色与资源'),grid=el('div',undefined,'tge-hud');hud.append(grid);
 for(const f of view.fields){const card=el('div',undefined,'tge-stat');card.append(el('small',f.name),el('strong',f.value));grid.append(card)}
 for(const [title,items,format] of [['背包',view.inventory,x=>x.id+' · '+x.weight+'/'+x.capacity+' · '+x.items.filter(i=>i.qty>0).map(i=>i.name+' ×'+i.qty).join('、')],['装备',view.equipment,x=>x.slot+'：'+x.item],['任务',view.quests,x=>x.name+' · '+({available:'可接受',active:'进行中',completed:'完成',failed:'失败'})[x.status]+' · '+x.goal.filter(g=>g.met).length+'/'+x.goal.length],['人物',view.entities,x=>[x.template,...[...x.attributes,...x.relations].map(a=>a.name+' '+a.value)].join(' · ')],['事件记录',view.log,x=>x]])if(items.length){const e=section(title);if(title==='事件记录')e.classList.add('tge-history');for(const item of items)e.append(el('p',format(item)))}
 const groups=new Map();for(const a of view.actions){if(!groups.has(a.group))groups.set(a.group,[]);groups.get(a.group).push(a)}
 for(const [name,items] of groups){const e=section(name);e.classList.add('tge-options');for(const a of items){const b=el('button',a.name+' · '+a.hours+(view.unit&&view.unit!=='小时'?view.unit:'h')+(a.costs.length?' · '+a.costs.join('、'):''),'tge-action');b.dataset.action=a.id;b.disabled=disabled;b.onclick=()=>onAction(a.id);e.append(b)}}
}
