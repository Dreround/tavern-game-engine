import {compile} from './engine.mjs';
import {spatialPack} from './spatial.mjs';

// Names are data. Only generated numeric IDs enter the engine's field namespace.
export function requireRule(ok,message) { if(!ok) throw Error(message); }
const check=requireRule;
export function textValue(value,key,limit=40) {
    check(typeof value==='string'&&value.trim()&&value.length<=limit&&!/[<>\r\n]/.test(value),key+' 应为短文字');
    return value.trim();
}
export function integer(n,lo,hi,key) {
    check(Number.isSafeInteger(n)&&n>=lo&&n<=hi,key+' 必须为 '+lo+' 到 '+hi+' 的整数');
    return n;
}
export function names(list,lo,hi,key) {
    check(Array.isArray(list)&&list.length>=lo&&list.length<=hi,key+' 数量应为 '+lo+' 至 '+hi);
    const out=list.map(v=>textValue(v,key,30));
    check(new Set(out).size===out.length,key+' 名称重复');
    return out;
}
export function object(value,keys) {
    check(value&&typeof value==='object'&&!Array.isArray(value),'需要 JSON 对象');
    for(const k of Object.keys(value)) check(keys.includes(k),'不支持字段 '+k+'。仅允许 '+keys.join('、'));
}
const cond=(field,op,value)=>({field,op,value});
const set=(field,value)=>({field,op:'set',value});
const aux=(max=1)=>({min:0,max,initial:0,visibility:'hidden'});
const test=(v,c)=>c.op==='gte'?v>=c.value:c.op==='lte'?v<=c.value:v===c.value;
const ops=new Map([['>','gte'],['<','lte'],['>=','gte'],['<=','lte'],['=','eq'],['==','eq'],['≥','gte'],['≤','lte']]);
const description=conditions=>conditions.map(row=>row.join(' ')).join(' 且 ');
function reference(list,name,what) {
    const index=list.indexOf(name);
    check(index>=0,what+'「'+name+'」未声明，允许 '+list.join('、'));
    return index;
}

export function readFields(data) {
    object(data,['fields']);
    const {fields}=data;
    check(Array.isArray(fields)&&fields.length>=1&&fields.length<=24,'须提供1至24项字段');
    const used=new Set();
    return fields.map(f=>{
        object(f,['name','start','cap','hidden','use']);
        const name=textValue(f.name,'字段名',16);
        check(!used.has(name)&&!['__proto__','prototype','constructor'].includes(name),'字段重名或保留字');
        used.add(name);
        const cap=integer(f.cap,1,100000,'cap');
        check(f.hidden===undefined||typeof f.hidden==='boolean','hidden 只能是布尔值');
        return {name,start:integer(f.start,0,cap,'start'),cap,hidden:f.hidden===true,use:textValue(f.use,'用途',90)};
    });
}

// The same validators run for model proposals, resumed steps, repairs and offline fixtures.
export function rulesFor(design,fields,menu={actions:[],events:[]}) {
    const {duration,places}=design;
    const open=design.lifecycle==='open';
    const labels=fields.map(f=>f.name);
    const index=name=>reference(labels,name,'字段');
    const id=i=>'v'+i;
    const matchesStart=cs=>cs.every(c=>test(fields[+c.field.slice(1)].start,c));
    function conditions(list,publicOnly=false) {
        check(Array.isArray(list)&&list.length<=6,'条件应为最多6个三元组的数组');
        const bounds=fields.map(f=>[0,f.cap]);
        return list.map(row=>{
            check(Array.isArray(row)&&row.length===3&&ops.has(row[1]),'条件格式应为 [字段名,比较符,整数]');
            const i=index(row[0]), op=ops.get(row[1]), n=integer(row[2],0,fields[i].cap,'阈值')+(row[1]==='>'?1:row[1]==='<'?-1:0);
            check(!publicOnly||!fields[i].hidden,'公开目标不能使用隐藏字段');
            const b=bounds[i];
            if(op!=='lte') b[0]=Math.max(b[0],n);
            if(op!=='gte') b[1]=Math.min(b[1],n);
            check(b[0]<=b[1],'条件冲突 '+row[0]);
            return cond(id(i),op,n);
        });
    }
    function changes(delta) {
        object(delta,labels);
        return Object.entries(delta).map(([name,n])=>{
            const i=index(name),f=fields[i];
            return {field:id(i),op:'add',value:integer(n,-f.cap,f.cap,name)};
        }).filter(x=>x.value!==0);
    }
    function goals(data) {
        object(data,['win','lose']);
        const win=conditions(data.win,true),lose=conditions(data.lose??[],true);
        check(win.length&&!matchesStart(win),'胜利目标不能为空或开局即满足');
        check(!lose.length||!matchesStart(lose),'开局已满足失败条件');
        return {win,lose};
    }
    function position(at) {
        if(at!=null&&at!=='') {
            check(places.length,'没有地图，请彻底删除 at 键');
            reference(places,at,'地点');
        }
    }
    function action(rule,i) {
        object(rule,['cost','when','delta','pay','cooldown','later','at','set']);
        const hours=integer(rule.cost,1,open?24:Math.min(24,duration-1),'cost');
        const when=conditions(rule.when||[]),effects=changes(rule.delta||{});
        const a={id:'a'+i,name:menu.actions[i],hours,when,effects,delayed:[]};
        position(rule.at);
        if(rule.set!==undefined){
            object(rule.set,labels);
            for(const [name,n] of Object.entries(rule.set)){
                const j=index(name);
                check(!Object.hasOwn(rule.delta||{},name)&&!Object.hasOwn(rule.pay||{},name),'set 与 delta/pay 不可重复');
                effects.push(set(id(j),integer(n,0,fields[j].cap,'set')));
            }
        }
        if(rule.pay!==undefined) {
            object(rule.pay,labels);
            for(const [name,n] of Object.entries(rule.pay)) {
                const j=index(name),key=id(j);
                integer(n,1,fields[j].cap,'pay');
                check(!Object.hasOwn(rule.delta||{},name),'已在 pay 中支付 '+name+'，请从 delta 中移除该字段');
                when.push(cond(key,'gte',n));
                effects.push({field:key,op:'add',value:-n});
            }
        }
        for(const c of when) if(c.op!=='lte') {
            check(!when.some(k=>k.field===c.field&&k.op!=='gte'&&k.value<c.value),'消耗与条件冲突');
        }
        if(rule.later) {
            object(rule.later,['after','delta']);
            const after=integer(rule.later.after,hours+1,open?1000:duration-1,'after');
            const delayed=changes(rule.later.delta);
            check(delayed.length,'延迟后果为空');
            a.delayed.push({after,name:a.name+' · 后续',effects:delayed});
        }
        check(effects.length||a.delayed.length,'行动没有实际后果');
        if(rule.cooldown) {
            const after=integer(rule.cooldown,hours+1,open?1000:duration-1,'cooldown'),key='lock'+i;
            when.push(cond(key,'eq',0));effects.push(set(key,1));
            a.delayed.push({after,name:a.name+' · 可再次使用',effects:[set(key,0)]});
        }
        if(design.lifecycle!=='open') when.push(cond('hour','lte',duration-hours));
        return a;
    }
    function event(rule,i) {
        object(rule,['when','delta','chance','times','on','since','until','cooldown','at','requires','excludes','every','set']);
        const when=conditions(rule.when||[]),effects=changes(rule.delta||{});
        if(rule.set!==undefined){object(rule.set,labels);for(const [name,n] of Object.entries(rule.set)){const j=index(name);check(!Object.hasOwn(rule.delta||{},name),'set 与 delta 不可重复');effects.push(set(id(j),integer(n,0,fields[j].cap,'set')));}}
        position(rule.at);
        check(effects.length,'事件的 delta 里请至少写一项已登记指标的非零变化，不能全部填0');
        const e={id:'e'+i,name:menu.events[i],when,effects,
            chance:integer(rule.chance??100,1,100,'chance'),...(open&&rule.times===0?{}:{maxTriggers:integer(rule.times??1,1,open?1000000:duration,'times')})};
        if(rule.on) {
            check(menu.actions.includes(rule.on),'on 只能是 '+menu.actions.join('、')+' 之一。可直接删除 on 改用 when 条件');
            e.action='a'+menu.actions.indexOf(rule.on);
        }
        if(rule.since!=null) when.push(cond('hour','gte',integer(rule.since,0,duration,'since')));
        if(rule.until!=null) when.push(cond('hour','lte',integer(rule.until,Math.max(1,rule.since||1),duration,'until')));
        if(rule.every!==undefined){e.every=integer(rule.every,1,duration,'every');check(!rule.on,'周期事件不能同时绑定行动');}
        if(rule.cooldown) e.cooldown=integer(rule.cooldown,1,duration,'cooldown');
        for(const k of ['requires','excludes']) {
            if(!rule[k]) continue;
            e[k]=names(rule[k],0,menu.events.length,k).map(name=>{
                const ref=reference(menu.events,name,'事件');
                check(i!==ref,'事件不能依赖或排除自己');
                return 'e'+ref;
            });
        }
        check(when.length||e.action||e.requires?.length||rule.at||e.every,'请给事件添加触发条件');
        return e;
    }
    return {goals,action,event};
}

export function buildDesign({design,fields,goals,menu,actions,events}) {
    const read=rulesFor(design,fields,menu);
    const {win,lose}=read.goals(goals);
    const {duration,unit,places}=design;
    const schema={hour:aux(design.lifecycle==='open'?Number.MAX_SAFE_INTEGER:duration),ended:aux()};
    fields.forEach((f,i)=>schema['v'+i]={name:f.name,min:0,max:f.cap,initial:f.start,visibility:f.hidden?'hidden':'public'});
    check(menu.actions.length===actions.length&&menu.events.length===events.length,'规则未收齐');
    const moves=actions.map((rule,i)=>{
        const a=read.action(rule,i);
        if(rule.cooldown) schema['lock'+i]=aux();
        return a;
    });
    const triggers=events.map(read.event);
    const clock={name:'',when:[],chance:100,effects:[{op:'add',field:'hour',value:1}]};
    const deadline={name:'',when:[cond('hour','gte',duration)],guard:{not:{all:win}},chance:100,effects:[set('ended',1)]};
    const stop=lose.length?[{name:'',when:lose,chance:100,effects:[set('ended',1)]}]:[];
    const goal=duration+' '+unit+'内达成 '+description(goals.win)+(lose.length?'。提前失败条件为 '+description(goals.lose):'');
    const p={id:'designed-v1',fields:schema,actions:moves,events:[clock,...triggers,...stop,...(design.lifecycle==='open'?[]:[deadline])],
        win:design.lifecycle==='open'?[]:win,lose:[cond('ended','eq',1)],meta:{unit,duration,title:design.title,goal:design.lifecycle==='open'?'持续发展 · 阶段目标：'+description(goals.win):goal,...(design.lifecycle==='open'?{lifecycle:'open',milestones:win}:{})}};
    if(!places.length) return compile(p);
    const loc=n=>'l'+places.indexOf(n);
    const bindings=(list,prefix)=>Object.fromEntries(list.flatMap((r,i)=>r.at?[[prefix+i,loc(r.at)]]:[]));
    const edges=places.flatMap(from=>places.filter(to=>to!==from).map(to=>({from:loc(from),to:loc(to),hours:1})));
    return spatialPack(p,{start:'l0',locations:places.map(name=>({id:loc(name),name})),edges,
        actionLocations:bindings(actions,'a'),eventLocations:bindings(events,'e')});
}
