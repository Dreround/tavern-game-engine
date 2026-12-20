// Finite, typed resource graph. Only the compiler assigns field IDs and execution order.
import {compile} from './engine.mjs';
import {applyComponent} from './components.mjs';
import {applyMechanism} from './mechanisms.mjs';

export const modes = {build:'建设',order:'交付',reserve:'储备',money:'盈利'};
export const catalog = {
    work:'工作',gather:'搜集',buy:'采购',craft:'制作',sell:'销售',fund:'筹款',
    partner:'协作',train:'训练',travel:'往返',incident:'抉择'
};
const aliases = {
    work:'工作|打工|兼职',gather:'采集|探索|搜集|搜寻|搜刮|外出',buy:'采购|购买|买入',
    craft:'制作|加工|合成',sell:'出售|销售|卖出',fund:'筹款|房租',
    partner:'同伴|伙伴|协作|派遣|合作',train:'培训|训练|练习|学习',
    travel:'地图|移动|往返',incident:'突发事件|突发|分支|抉择'
};
export function constraints(preference) {
    const require=[],exclude=[];
    for(const [id,words] of Object.entries(aliases)) {
        const match=prefix=>new RegExp('(?:'+prefix+')(?:加入|增加|保留|使用|启用|设置)?(?:'+words+')').test(preference);
        if(match('不要|不需要|禁用|排除|禁止|取消|去掉|不允许|避免|关闭')||
            (id==='partner'&&/单人|独自|独行/.test(preference))||
            (['buy','sell'].includes(id)&&/不要交易|禁止交易|禁用交易|不交易/.test(preference))) exclude.push(id);
        if(match('必须|强制|务必')) require.push(id);
    }
    return {require,exclude};
}
function check(test,message) { if(!test) throw Error(message); }
export function resolvePlan(target,ids,preference='') {
    check(Object.hasOwn(modes,target),'目标必须是 build、order、reserve 或 money');
    check(Array.isArray(ids)&&ids.length>0&&ids.length<=10&&ids.every(k=>typeof k==='string'&&Object.hasOwn(catalog,k)),'发现未知机制');
    const enabled=new Set(ids),has=k=>enabled.has(k);
    check(enabled.size===ids.length,'请去掉重复机制');
    const limits=constraints(preference);
    for(const k of limits.exclude) check(!has(k),'偏好已禁用 '+k);
    for(const k of limits.require) check(has(k),'偏好必须包含 '+k);
    check(!has('travel')||has('gather'),'travel 需要 gather 才有外出目的地');
    check(!(has('buy')&&has('sell')),'同种货物不能同时采购和销售，避免资金循环');
    check(!has('fund')||target!=='money','盈利已经是主目标，请去掉 fund');
    const good=has('craft')?'product':'stock';
    const roots={build:'progress',order:'delivered',reserve:good,money:'money'};
    const outputs=[roots[target],...(has('fund')?['money']:[])];
    const recipes={
        work:[null,'money'],gather:[null,'stock'],buy:['money','stock'],
        craft:['stock','product'],sell:[good,'money'],build:[good,'progress'],order:[good,'delivered']
    };
    const chosen=Object.keys(recipes).filter(k=>has(k)||k===target);
    const need=new Set(outputs),edges=[];
    const active=new Set();
    function visit(key) {
        if(active.has(key)) throw Error('资源相互依赖且没有起点');
        active.add(key);
        const producers=chosen.filter(k=>recipes[k][1]===key);
        check(producers.length, ({money:'缺少资金来源，增加 work 或 sell',stock:'缺少材料来源，增加 gather 或有工作收入的 buy'})[key]||'没有产出 '+key);
        for(const id of producers) {
            const [input,output]=recipes[id];
            if(edges.some(e=>e.id===id)) continue;
            if(input) {need.add(input);visit(input)}
            edges.push({id,input,output});
        }
        active.delete(key);
    }
    for(const goal of outputs) visit(goal);
    for(const id of chosen) check(edges.some(e=>e.id===id),id+' 与通关无关，请删除或补足用途。例如资金可用于 buy 或 fund');
    const modules=Object.keys(catalog).filter(has);
    return {target,modules,outputs,edges,good,resources:[...need]};
}

const cmp=(field,op,value)=>({field,op,value});
const min=(field,value)=>cmp(field,'gte',value);
const max=(field,value)=>cmp(field,'lte',value);
const add=(field,value)=>({op:'add',field,value});
const term=(field,amount)=>({field,amount});
const field=(name,cap=100,initial=0)=>({name,min:0,max:cap,initial});
export function assemblePlan(plan,d) {
    const {target,outputs,good,modules,edges,resources}=plan;
    const has=k=>modules.includes(k);
    const names={money:d.currency||'资金',stock:d.stock,product:d.product,progress:d.goal,delivered:d.goal};
    const unit=good==='product'?1:2;
    // A one-step economy must still put pressure on the clock.
    const shifts=Math.max(4,Math.floor(d.hours/6)+d.size-3);
    const quantity=edges.length===1?(target==='money'?shifts*d.wage:shifts*2):target==='money'?d.size*4:target==='reserve'?d.size*unit:target==='order'?1:d.size;
    const goals=outputs.map((k,i)=>min(k,i?(has('sell')?5:6):quantity));
    const fields={hour:field('已用小时',d.hours),energy:field('体力',100,80)};
    for(const k of resources) fields[k]=field(names[k]);
    const goalText=goals.map(g=>names[g.field]+' ×'+g.value).join('、');
    let p={id:'composition-v1',fields,actions:[],events:[{name:'',when:[],chance:100,effects:[add('hour',1)]}],
        templates:{},relations:{},win:goals,lose:[min('hour',d.hours)],meta:{
            title:d.title,hours:d.hours,modules,edges,target,...(has('partner')?{person:d.person}:{}),
            goal:d.hours+' 小时内完成「'+d.goal+'」 · '+goalText
        }};
    // The clock advances on every action. Rest is a recovery choice, never a source of resources.
    p.actions.push({id:'recover',name:d.rest,hours:4,when:[max('energy',99)],effects:[add('energy',50)]});
    const make=(id,name,hours,energy,inputs,rewards)=>({
        id,name,hours,when:[min('energy',energy),...inputs.map(x=>min(x.field,x.amount))],
        effects:[add('energy',-energy),...inputs.map(x=>add(x.field,-x.amount)),...rewards.map(x=>add(x.field,x.amount))]
    });
    if(has('work')) p.actions.push(make('work',d.work,3,18,[],[term('money',d.wage)]));
    if(has('gather')) {
        p=applyComponent(p,'exploration',{id:'gen_gather',name:d.gather,hours:3,
            costs:[term('energy',16)],rewards:[term('stock',2)],
            risks:[{name:d.risk,chance:d.chance,losses:[term('energy',12)]}]});
    }
    if(has('buy')) {
        p=applyComponent(p,'merchant',{id:'gen_vendor',name:d.vendor,currency:'money',
            goods:[{field:'stock',stock:4,price:1,name:d.stock}],restockHours:5});
        p.templates.gen_vendor.name=d.vendor;
        p.templates.gen_vendor.fields.cash.visibility='hidden';
        p.templates.gen_vendor.fields.stock_0.name='存货';
    }
    if(has('craft')) p.actions.push(make('craft',d.craft,2,8,[term('stock',2)],[term('product',1)]));
    if(has('sell')) p.actions.push(make('sell',d.sell,1,4,[term(good,unit)],[term('money',5)]));
    if(target==='build') p.actions.push(make('build',d.build,2,8,[term(good,unit)],[term('progress',1)]));
    if(target==='order') {
        const qty=d.size*unit;
        p=applyMechanism(p,'quests',[{id:'delivery',name:d.goal,discover:[],goal:[min(good,qty)],submitWhen:[],
            reward:[add(good,-qty),add('delivered',1)],deadline:d.hours}]);
        p.meta.goal+='。先接单，备齐 '+names[good]+' ×'+qty+' 后提交。';
    }
    const primary=has('gather')?'stock':'money', action=has('gather')?'gen_gather':'work';
    if(has('partner')) {
        p.templates.aide={name:d.person,fields:{ready:field('可派遣',1,1)},behaviors:[{
            every:6,priority:1,name:'准备完毕',entityWhen:[max('ready',0)],
            effects:[{op:'entityAdd',template:'aide',attribute:'ready',value:1}]
        }]};
        p.events.push({id:'join',when:[],chance:100,maxTriggers:1,name:d.person+' 加入',
            effects:[{op:'spawn',template:'aide'}]});
        p.actions.push({id:'delegate',name:d.delegate,target:'aide',hours:1,when:[],entityWhen:[min('ready',1)],
            effects:[{op:'entityAdd',template:'aide',attribute:'ready',value:-1}],
            delayed:[{name:d.person+' 带回'+names[primary],after:4,effects:[add(primary,2)]}]});
    }
    if(has('train')) {
        p.fields.skill=field(d.skill,1);
        p.actions.push({...make('train',d.train,3,8,[],[term('skill',1)]),when:[min('energy',8),max('skill',0)]});
        p.events.push({id:'trained',name:d.skill+' 加成',when:[min('skill',1)],action,chance:100,effects:[add(primary,1)]});
        p.meta.goal+='。'+d.train+'后，'+(has('gather')?d.gather:d.work)+'每次额外获得 '+names[primary]+' ×1。';
    }
    if(has('travel')) {
        const places={gen_gather:'away'};
        for(const id of ['work','craft','sell','build','train','delegate','gen_vendor_buy_0','submit_delivery']) {
            if(p.actions.some(a=>a.id===id)) places[id]='home';
        }
        p=applyMechanism(p,'spatial',{start:'home',locations:[{id:'home',name:d.home},{id:'away',name:d.site}],
            edges:[{from:'home',to:'away',hours:1},{from:'away',to:'home',hours:1}],actionLocations:places});
        p.meta.goal+='。在'+d.site+'搜集，在'+d.home+'处理物资。';
    }
    if(has('incident')) {
        p=applyComponent(p,'story',{scenes:[{id:'gen_turn',name:d.incident,when:[min('hour',5)],urgent:true,
            choices:[{name:d.quick,hours:1,changes:[],cost:term('energy',12),
                later:{after:3,changes:[term(primary,2)]}},
                {name:d.slow,hours:3,changes:[term('energy',16)]}]}]});
        p.fields.gen_turn_state.visibility='hidden';
    }
    const flow=edges.map(({id,input,output})=>{
        const cost=id==='order'?unit*d.size:id==='buy'?1:id==='craft'?2:unit;
        const gain=({sell:5,work:d.wage,gather:2})[id]||1;
        return (input?names[input]+'×'+cost+' → ':'')+(catalog[id]||modes[id])+' → '+names[output]+'×'+gain;
    });
    p.meta.flow=flow;
    return compile(p);
}
