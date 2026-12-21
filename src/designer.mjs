import {principles,prompts,locationHelp,previousEventHelp,compareHelp,repairPrompt,repairs,compact} from './design-prompts.mjs';
import {requireRule as check,integer,textValue,names,object,readFields,rulesFor,buildDesign} from './design-rules.mjs';
import {sourceSpans} from './auto-compiler.mjs';
import {verifyRelease} from './release.mjs';

export function designSteps(parts) {
    const menu=parts[4];
    return 5+(menu?.actions?.length||0)+(menu?.events?.length||0);
}
function readDesign(v,material) {
    object(v,['title','fun','loop','goal','mechanics','unit','duration','places','lifecycle']);
    check(v.lifecycle===undefined||['open','finite'].includes(v.lifecycle),'生命周期无效');
    for(const k of ['title','fun','loop','goal','unit']) textValue(v[k],k,k==='unit'?8:120);
    integer(v.duration,4,180,'duration');
    check(Array.isArray(v.mechanics)&&v.mechanics.length>=1&&v.mechanics.length<=4,'提供1至4条机制说明');
    v.mechanics.forEach(m=>textValue(m,'mechanics',110));
    const places=names(v.places||[],0,8,'places');
    check(places.length!==1,'单一地点无需移动，places 应为 []');
    for(const p of places) check(material.includes(p),'地点 '+p+' 不在原文。请用 places:[] 取消地图');
    return {...v,places};
}
function readMenu(v,full=false) {
    object(v,['actions','events','plan']);
    const actions=names(v.actions,2,full?24:10,'actions'),events=names(v.events,1,full?16:5,'events');
    check(events.every(n=>!actions.includes(n)),'事件不能与行动重名');
    return {actions,events,plan:textValue(v.plan,'plan',full?1200:260)};
}
function diagnose(data,seeds,signal) {
    signal?.throwIfAborted();
    let pack;
    try {pack=buildDesign(data)}
    catch(e) { return {report:{status:'blocked',reasons:[String(e.message)]}}; }
    const report=verifyRelease(pack,{seeds,signal});
    const translated={
        'no observed win':'试玩未找到获胜路径',
        'all runs won':'所有试玩都获胜',
        'unobserved legal actions':'有行动从未解锁',
        'unobserved named events':'有事件从未触发'
    };
    report.reasons=report.reasons.map(r=>translated[r]||r);
    const mustChange=[],mustTest=[];
    data.fields.forEach(({name},i)=>{
        const key='v'+i;
        const writes=[...pack.actions,...pack.events].some(a=>
            [...a.effects,...(a.delayed||[]).flatMap(d=>d.effects)].some(x=>x.field===key));
        const reads=[...pack.actions,...pack.events].some(a=>a.when.some(c=>c.field===key))||
            [...pack.win,...(pack.meta.milestones||[])].some(c=>c.field===key);
        const range=report.quality.observed[key];
        if(!writes||range?.every(n=>n===data.fields[i].start)) mustChange.push(name);
        if(!reads) mustTest.push(name);
    });
    if(mustChange.length) report.reasons.push('状态未改变 '+mustChange.join('、'));
    if(mustTest.length) report.reasons.push('状态没有用于判定 '+mustTest.join('、'));
    if(report.reasons.length) report.status='blocked';
    return {pack,report,mustTest,mustChange};
}

// Narrow the failing contract, never choose the new values on the model's behalf.
function focusRepair(data,result) {
    const {quality:q}=result.report;
    const {mustTest=[],mustChange=[]}=result;
    const index=id=>Number(id?.slice(1))||0;
    const action=(i,reason)=>({part:'action',name:data.menu.actions[i],old:data.actions[i],reason});
    const event=(i,reason)=>({part:'event',name:data.menu.events[i],old:data.events[i],reason});
    const unseen=index(q?.unseenEvents?.[0]);
    if(!q) return event(0,'event');
    if(q.errors.length) return action(0,'deadlock');
    if(mustChange.length) return action(index(q.neverLegal[0]),'unchanged');
    if(mustTest.length) return event(q.unseenEvents.length?unseen:data.events.length-1,'unused');
    if(q.unseenEvents.length) {
        const e=data.events[unseen];
        return event(unseen,e.when?.length===1&&!e.on&&!e.requires?.length?'threshold':'event');
    }
    const unusedAction=q.neverUsed.find(id=>id.startsWith('a'));
    if(unusedAction) return action(index(unusedAction),'unreachable');
    return {part:'goals',name:'',old:data.goals,reason:'goals'};
}
// Ask for exactly one missing change or comparison, preserving the rest of the AI's rule.
function fieldRepair(data,reason,field) {
    const write=reason==='unchanged';
    const part=write?'action':'event',key=part+'s';
    return proposal=>{
        object(proposal,write?['name','amount']:['name','op','value','replace']);
        const {name,amount,op,value}=proposal;
        const i=data.menu[key].indexOf(name);
        check(i>=0,'只能选用 '+data.menu[key].join('、'));
        const rule=structuredClone(data[key][i]);
        if(write) {
            integer(amount,-field.start,field.cap-field.start,'变化量');
            check(amount!==0&&!rule.pay?.[field.name],'请选择可增加或减少该指标的行动');
            rule.delta={...rule.delta,[field.name]:amount};
        } else {
            check(proposal.replace===undefined||typeof proposal.replace==='boolean','replace 只能为布尔值');
            rule.when=[...(proposal.replace?[]:rule.when||[]),[field.name,op,value]];
        }
        return {part,name,rule};
    };
}
function patch(data,value) {
    object(value,['part','name','rule']);
    const next=structuredClone(data),read=rulesFor(next.design,next.fields,next.menu);
    if(value.part==='goals') {
        read.goals(value.rule);
        const shape=v=>[v.win,v.lose??[]].map(rows=>rows.map(row=>row.slice(0,2)));
        check(JSON.stringify(shape(value.rule))===JSON.stringify(shape(data.goals)),'仅能调整原指标阈值');
        next.goals=value.rule;
    } else {
        check(['event','action'].includes(value.part),'修复只能针对一个行动、事件或目标');
        const key=value.part+'s',i=next.menu[key].indexOf(value.name);
        check(i>=0,'修复引用了未登记名称');
        read[value.part](value.rule,i);
        next[key][i]=value.rule;
    }
    check(JSON.stringify(next)!==JSON.stringify(data),'新规则没有任何改变');
    return next;
}
const summaryFields=fields=>fields.map(f=>[f.name,f.start,f.cap,f.use]);
export async function compileDesign({source,preference='',request,completed=[],checkpoint=async()=>{},
    onProgress=()=>{},signal,seeds=60,feedback,gameplayPlan}) {
    check(typeof source==='string'&&source.trim()&&source.length<=6000&&typeof preference==='string'&&preference.length<=2000,
        '需要 1 至 6000 字符的原文和 2000 字符以内的偏好');
    check(Array.isArray(completed)&&completed.length<=64,'设计断点无效');
    const spans=sourceSpans(source,preference);
    const parts=[];
    async function collect(label,prompt,context,parse,limit=320,wrap=v=>v,kind) {
        signal?.throwIfAborted();
        if(parts.length<completed.length) {
            const original=completed[parts.length];
            const result=parse(original);
            parts.push(structuredClone(original));
            return result;
        }
        check(typeof request==='function','缺少已完成的步骤 '+label);
        let correction='',previous;
        for(let trial=1;trial<=3;trial++) {
            signal?.throwIfAborted();
            onProgress({stage:label,detail:'第 '+(parts.length+1)+' 步 · '+label+' · 尝试 '+trial});
            let raw,result,proposal;
            try {
                const messages=[{role:'system',content:principles+'\n'+prompt},
                    {role:'user',content:JSON.stringify({preference,...(gameplayPlan?{gameplayPlan}:{}),...context})}];
                if(correction&&compact[kind]&&!gameplayPlan) {
                    const {current,fields_name_start_cap_use:fields,goals,untested,old,observed,mustChange,mustTest}=context;
                    const allowed=fields.map(([name,start,cap])=>[name,start,cap]);
                    messages[0].content=principles+'\n'+compact[kind];
                    messages[1].content=JSON.stringify({preference,current,allowed,goals,untested,old,observed,mustChange,mustTest,
                        intent:context.menu?.plan,correction});
                } else if(correction) {
                    if(previous) messages.push({role:'assistant',content:JSON.stringify(previous)});
                    messages.push({role:'user',content:'上次不合格。'+correction+'。请只修正错误，返回本步完整 JSON。'});
                }
                raw=await request(messages,{signal,maxTokens:limit});
                signal?.throwIfAborted();
                proposal=wrap(raw);
                result=parse(proposal);
            } catch(e) {
                signal?.throwIfAborted();
                previous=raw;
                correction=String(e.message).slice(0,180);
                if(trial===3) throw Error(label+' · '+correction);
                continue;
            }
            parts.push(structuredClone(proposal));
            await checkpoint(structuredClone(parts));
            return result;
        }
    }
    const premise=await collect('世界事实',prompts.anchors,{spans},v=>{
        object(v,['refs','premise']);
        check(Array.isArray(v.refs)&&v.refs.length>=1&&v.refs.length<=6&&
            v.refs.every(n=>Number.isInteger(n)&&Object.hasOwn(spans,n)),'refs 需要有效的片段整数编号');
        return {premise:textValue(v.premise,'premise',160),quotes:v.refs.map(n=>spans[n])};
    },240);
    const design=await collect('核心乐趣与玩法设计',prompts.design+(gameplayPlan?' 依据全局设计方案，增加 lifecycle 键，open 表示持续发展，finite 表示限时挑战；open 的 duration 仅为设计及试玩时间预算，不是终局期限。机制最多4条。':'') ,premise,
        v=>readDesign(v,source+'\n'+preference),420);
    const {goals,indicators}=await collect('目标与失败条件',prompts.goals+(design.lifecycle==='open'?' 本局无超时失败，win 是阶段目标而非结束条件，lose 仅用于不可恢复失败。':''),{design},v=>{
        object(v,['win','lose']);
        check(Array.isArray(v.win)&&v.win.length&&v.win.length<=3&&Array.isArray(v.lose??[])&&(v.lose??[]).length<=2,'需要一到三个胜利条件');
        const indicators=[];
        function rows(items,use) {
            return items.map(row=>{
                check(Array.isArray(row)&&row.length===5,'指标格式应为 [名称,比较符,阈值,初值,上限]');
                const [name,op,n,start,cap]=row;
                const saved=indicators.find(f=>f.name===name);
                if(saved) check(saved.start===start&&saved.cap===cap,'同一指标的范围应一致');
                else indicators.push({name,start,cap,use});
                return [name,op,n];
            });
        }
        const goals={win:rows(v.win,'胜利指标'),lose:rows(v.lose??[],'失败指标')};
        const schema=readFields({fields:indicators});
        rulesFor(design,schema).goals(goals);
        return {goals,indicators:schema};
    },200);
    const fields=await collect('辅助状态契约',(gameplayPlan?'统一登记各子系统共享状态，返回 {fields:[{name,start,cap,use,hidden}]}。名称唯一，不重复已登记目标；每项必须有来源与用途，整数下限0，最多24项含目标。use说明所属系统及跨系统用途。':prompts.fields) ,{registered:indicators,design},v=>{
        object(v,['fields']);
        check(Array.isArray(v.fields)&&v.fields.length<=(gameplayPlan?24-indicators.length:3),'辅助变量超出预算');
        return readFields({fields:[...indicators,...v.fields]});
    },gameplayPlan?2048:420);
    const labels=summaryFields(fields);
    const schema={design,fields_name_start_cap_use:labels};
    const menu=await collect('行动与事件草案',(gameplayPlan?'依据各子系统契约统一设计行动事件清单，返回 {actions:[名称],events:[名称],plan:规则蓝图}。行动2至24项，事件1至16项，按需要选择规模；plan最多1200字，明确每个系统的行动、事件、共享字段、成本收益与阶段解锁。保证开局可行动及可达目标，避免孤立系统。':prompts.menu) ,{...schema,goals,premise,previousProblems:feedback},v=>readMenu(v,Boolean(gameplayPlan)),gameplayPlan?1800:400);
    const read=rulesFor(design,fields,menu);
    const actions=[],events=[];
    const location=design.places.length?locationHelp:'';
    const brief={fields_name_start_cap_use:labels,goals,menu,duration:design.duration,lifecycle:design.lifecycle,unit:design.unit,places:design.places,loop:design.loop};
    for(const [i,name] of menu.actions.entries()) {
        const earlier=actions.map((a,j)=>[menu.actions[j],a.when,a.delta,a.pay,a.set]);
        const rule=await collect('行动 · '+name,(gameplayPlan?prompts.action.replace('负责推进目标的行动每次至少能填补约四分之一差距，','按阶段设计收益与成长速度，'):prompts.action)+(gameplayPlan?' 可选 set:{字段名:整数} 用于阶段转换、技能解锁或状态重置；不可与 delta/pay 重复。使用 when 让成长解锁新行动。':'')+location+compareHelp+(i===0?'建议首项开局可执行，cost 为1，when 为空数组，无 pay。':''),
            {...brief,earlier,current:name},v=>{
                read.action(v,i);
                check(!actions.some(a=>JSON.stringify(read.action(a,i).effects)===JSON.stringify(read.action(v,i).effects)
                    &&!a.later&&!v.later&&a.at===v.at&&a.cost===v.cost),'和已有行动产生相同结果，请设计不同取舍');
                return v;
            },gameplayPlan?640:224,undefined,'action');
        actions.push(rule);
    }
    for(const [i,name] of menu.events.entries()) {
        const untested=fields.filter(f=>![...goals.win,...(goals.lose??[])].some(row=>row[0]===f.name)
            &&![...actions,...events].some(a=>a.when?.some(row=>row[0]===f.name)||a.pay?.[f.name])).map(f=>f.name);
        const rule=await collect('事件 · '+name,prompts.event+(gameplayPlan?' 可选 every:整数 表示每隔指定时间单位触发检查，不与 on 共用；times 必须覆盖预期周期次数；开放模式 times:0 表示无限重复。可选 set:{字段名:整数} 用于阶段转换，不与 delta 重复。':'')+location+(i?previousEventHelp:'')+compareHelp,
            {...brief,untested,actions:actions.map(a=>[a.delta,a.pay,a.set]),written:events.map((r,j)=>[menu.events[j],r.when,r.delta,r.set]),current:name},
            v=>{read.event(v,i);return v},gameplayPlan?640:224,undefined,'event');
        events.push(rule);
    }
    let data={design,fields,goals,menu,actions,events};
    const history=[];
    onProgress({stage:'verify',detail:'独立校验 · 动作、字段用途、事件与多种子回放'});
    let result=diagnose(data,seeds,signal);
    for(let i=0;i<4&&result.report.status!=='ready';i++) {
        const {quality:q,reasons}=result.report;
        const failure={reasons,wins:q?.wins,deadlocks:q?.errors.slice(0,2),
            unseenActions:q?.neverLegal.map(id=>menu.actions[+id.slice(1)]||id),
            unseenEvents:q?.unseenEvents.map(id=>menu.events[+id.slice(1)]||id)};
        const {part,name,reason,old}=focusRepair(data,result);
        const observed=Object.fromEntries(fields.map((f,j)=>[f.name,q?.observed['v'+j]]));
        const context={current:name||'胜败阈值',old,goals:data.goals,observed,wins:q?.wins,seeds,
            fields_name_start_cap_use:labels,mustChange:result.mustChange,mustTest:result.mustTest,
            duration:design.duration,menu:part==='goals'?undefined:menu};
        const format=part==='goals'?'':prompts[part]+location+compareHelp;
        const missing=reason==='unchanged'?result.mustChange[0]:reason==='unused'?result.mustTest[0]:null;
        const field=fields.find(f=>f.name===missing);
        let prompt=repairPrompt+format+repairs[reason],target=context,wrap=rule=>({part,name,rule});
        if(field) {
            prompt=repairs[reason];
            target={field,observed:observed[missing],loop:design.loop,goals:data.goals,
                [part+'s']:menu[part+'s'].map((n,j)=>[n,data[part+'s'][j].when])};
            wrap=fieldRepair(data,reason,field);
        } else if(reason==='threshold') {
            const id=old.when[0][0];
            prompt=repairs[reason];
            target={event:name,old:old.when[0],observed:observed[id]};
            wrap=v=>{
                object(v,['op','value']);
                return {part,name,rule:{...old,when:[[id,v.op,v.value]]}};
            };
        }
        const next=await collect('局部修订 '+(i+1)+' · '+(missing||context.current),
            prompt,target,v=>patch(data,v),280,wrap,target===context?part:null);
        const fix=parts.at(-1);
        history.push({part:fix.part,name:fix.name||'',failure});
        data=next;
        result=diagnose(data,seeds,signal);
    }
    check(completed.length<=parts.length,'断点与本轮设计不匹配');
    result.report.design={...(gameplayPlan?{gameplayPlan}:{}),...premise,...design,fields,menu,repairs:history};
    return {...result,parts};
}
