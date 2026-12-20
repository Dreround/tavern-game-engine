import{inventoryView}from './inventory.mjs';
import{questView}from './quest.mjs';
import{currentLocation}from './spatial.mjs';
import{legal,relation}from './engine.mjs';
const labels={hour:'时间',health:'生命',energy:'体力',hunger:'饱食度',water:'水分',money:'金钱',skill:'技能',food:'食物',bottles:'饮用水',medicine:'药品',materials:'材料',defense:'防御',attack:'攻击',workers:'工人',workshops:'工坊'};
export function objectiveGaps(p,s) {
 return p.win.filter(c=>c.op==='gte'&&p.fields[c.field].visibility!=='hidden').map(c=>{
  const missing=Math.max(0,c.value-s.values[c.field]);
  return labelFor(c.field)+(missing?' 还差 '+missing:' 已完成');
 });
 function labelFor(id){return p.fields[id].name||labels[id]||id}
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
 const rewards=a=>{
    const changes=effects=>effects.flatMap(e=>{
        if(e.op==='relationAdd'){
            const f=p.relations[e.relation];
            return f.visibility==='hidden'?[]:[(f.name||e.relation)+' +'+e.value];
        }
        if(e.op!=='add'||e.value<=0||p.fields[e.field].visibility==='hidden') return [];
        const amount=effects===a.effects?Math.min(e.value,p.fields[e.field].max-s.values[e.field]):e.value;
        return [label(e.field)+' +'+amount];
    });
    return [...changes(a.effects),...(a.delayed||[]).flatMap(d=>changes(d.effects).map(x=>d.after+'h 后 '+x))];
 };
 const actions=legal(p,s).map(a=>({id:a.id,name:displayName(p,s,a.name),hours:a.hours,group:a.urgent?'限时选择':a.exchange?'交易':a.combat?'战斗':/^(move_)/.test(a.id)?'移动':/^(accept_|submit_)/.test(a.id)?'任务':/^(equip_|unequip_|loot_)/.test(a.id)?'装备与物品':a.target?'人物交互':'其他行动',costs:[...(p.meta?rewards(a):[]),...(a.exchange||[]).filter(x=>p.fields[x.field].visibility!=='hidden').map(x=>label(x.field)+' '+(-x.amount)),...a.effects.filter(e=>e.op==='add'&&e.value<0&&p.fields[e.field]?.visibility!=='hidden').map(e=>label(e.field)+' '+Math.max(e.value,p.fields[e.field].min-s.values[e.field]))]}));
 return {status:s.status,tick:s.tick,location:currentLocation(p,s)?.name,fields,actions,inventory:inventoryView(p,s),quests:questView(p,s),equipment:Object.entries(p.equipment?.slots||{}).map(([slot,d])=>({slot,item:p.inventory.items[d.items[s.values['equip_'+slot]-1]]?.name||'未装备'})),entities:Object.entries(s.entities).map(([id,e])=>({id,template:p.templates[e.template].name||e.template,attributes:Object.entries(e.values).filter(([name])=>p.templates[e.template].fields[name].visibility!=='hidden').map(([name,value])=>({name:p.templates[e.template].fields[name].name||name,value})),relations:Object.keys(p.relations||{}).filter(k=>p.relations[k].visibility!=='hidden').map(name=>({name:p.relations[name].name||name,value:relation(p,s,'player',id,name)}))})),log:s.log.slice(p.meta?-3:-12).map(x=>typeof x==='string'?displayName(p,s,x):JSON.stringify(x))};
}
export function renderGame(root,view,onAction,disabled=false){
 const doc=root.ownerDocument,el=(tag,text,cls)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=String(text);if(cls)e.className=cls;return e};
 root.replaceChildren();const section=(title)=>{const e=el('section',undefined,'tge-section');e.append(el('h3',title));root.append(e);return e};
 const top=section(({playing:'游戏进行中',won:'游戏胜利',lost:'游戏失败'})[view.status]||view.status);top.append(el('p','经过 '+view.tick+' 小时'+(view.location?' · '+view.location:'')));
 const hud=section('角色与资源'),grid=el('div',undefined,'tge-hud');hud.append(grid);
 for(const f of view.fields){const card=el('div',undefined,'tge-stat');card.append(el('small',f.name),el('strong',f.value));grid.append(card)}
 for(const [title,items,format] of [['背包',view.inventory,x=>x.id+' · '+x.weight+'/'+x.capacity+' · '+x.items.filter(i=>i.qty>0).map(i=>i.name+' ×'+i.qty).join('、')],['装备',view.equipment,x=>x.slot+'：'+x.item],['任务',view.quests,x=>x.name+' · '+({available:'可接受',active:'进行中',completed:'完成',failed:'失败'})[x.status]+' · '+x.goal.filter(g=>g.met).length+'/'+x.goal.length],['人物',view.entities,x=>[x.template,...[...x.attributes,...x.relations].map(a=>a.name+' '+a.value)].join(' · ')],['事件记录',view.log,x=>x]])if(items.length){const e=section(title);if(title==='事件记录')e.classList.add('tge-history');for(const item of items)e.append(el('p',format(item)))}
 const groups=new Map();for(const a of view.actions){if(!groups.has(a.group))groups.set(a.group,[]);groups.get(a.group).push(a)}
 for(const [name,items] of groups){const e=section(name);e.classList.add('tge-options');for(const a of items){const b=el('button',a.name+' · '+a.hours+'h'+(a.costs.length?' · '+a.costs.join('、'):''),'tge-action');b.dataset.action=a.id;b.disabled=disabled;b.onclick=()=>onAction(a.id);e.append(b)}}
}
