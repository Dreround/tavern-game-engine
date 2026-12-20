import assert from 'node:assert/strict';
import {compileWorld} from './compiler.mjs';
import {create,legal,step,replay} from './engine.mjs';
import {pursueGoal} from './quality.mjs';
import {resolvePlan,assemblePlan,modes,catalog} from './composition.mjs';
import {gameView} from './game-view.mjs';
import {executeIntent} from './runtime-ai.mjs';
import {saveVersioned,loadVersioned} from './versioned-save.mjs';
import {readFileSync} from 'node:fs';
import {playReview} from './player-review.mjs';
import {sourceSpans,testComposition} from './auto-compiler.mjs';

const d={title:'试算',goal:'修复营地',rest:'休息',currency:'积分',stock:'零件',product:'装置',build:'修建',work:'工作',gather:'搜集',risk:'天气',chance:35,wage:4,craft:'组装',sell:'出售',vendor:'杂货铺',person:'老许',delegate:'帮忙',skill:'技巧',train:'练习',home:'家里',site:'野外',incident:'转折',quick:'抢救',slow:'等待',size:3,hours:40};
// Exhaust the feature space independently of Qwen: four objectives, ten switches.
const ids=Object.keys(catalog);
let checked=0;
for (const goal of Object.keys(modes)) {
    for(let mask=0;mask<2**ids.length;mask++) {
        const enabled=ids.filter((_,i)=>mask&(1<<i));
        let plan;
        try {plan=resolvePlan(goal,enabled)}
        catch (err) {assert.ok(err.constructor===Error);continue}
        const p=assemblePlan(plan,d);
        assert.deepEqual(JSON.parse(JSON.stringify(p)),p);
        assert.ok(p.meta.edges.every(e=>(!e.input||p.fields[e.input])&&p.fields[e.output]));
        let s=create(p,42);
        while (s.status==='playing'&&s.tick<d.hours) {
            const options=legal(p,s);
            assert.ok(options.length);
            s=step(p,s,pursueGoal(p,s,options).id);
        }
        assert.deepEqual(replay(p,42,s.history),s);
        assert.equal(s.status,'won',goal+' '+enabled.join(','));
        checked++;
    }
}
assert.equal(checked,744);
for(const [target,keys,pref] of [
    ['build',['craft']],['money',['buy','sell','work']],['order',['travel','work','buy']],
    ['reserve',['gather','work']],['build',['gather','gather']],['build',['gather','unknown']],
    ['build',['gather','partner'],'不要同伴'],['build',['gather'],'必须制作'],
    ['order',['work','buy'],'禁用交易']
]) assert.throws(()=>resolvePlan(target,keys,pref));
assert.deepEqual(sourceSpans('出发采集铁矿，冶炼铁板。','优先训练'),{1:'优先训练',2:'出发采集铁矿',3:'冶炼铁板'});
const pack=(...ids)=>assemblePlan(resolvePlan('build',ids),d);
const a=pack('gather','craft','travel','incident');
const b=pack('work','buy','partner','train');
const advance=(p,s,...ids)=>ids.reduce((state,id)=>step(p,state,id),s);
assert.throws(()=>step(a,create(a),'gen_gather'));
const field=advance(a,create(a),'move_0_1','gen_gather');
assert.equal(field.values.stock,2);
assert.throws(()=>step(a,field,'craft'));
const fork=step(a,field,'move_1_0');
assert.deepEqual(legal(a,fork).map(x=>x.id),['gen_turn_choice_0','gen_turn_choice_1']);
assert.ok(!gameView(a,fork).fields.some(x=>x.id==='gen_turn_state'));
const r=executeIntent(a,fork,'gen_turn_choice_0');
assert.doesNotMatch(JSON.stringify(r.facts),/gen_turn_state/);
const saved=await saveVersioned(a,42,r.state.history.map(id=>({type:'action',id})));
const resumed=(await loadVersioned(JSON.parse(JSON.stringify(saved)))).state;
assert.deepEqual(resumed,r.state);
const constructed=advance(a,resumed,'craft','build');
assert.equal(constructed.values.progress,1);
assert.equal(constructed.pending.length,0);
assert.equal(constructed.values.stock,2);
const working=step(b,create(b),'work');
const bought=step(b,working,'gen_vendor_buy_0:e1');
assert.equal(bought.values.money,d.wage-1);
assert.equal(bought.values.stock,1);
const sent=step(b,bought,'delegate:e2');
assert.ok(!legal(b,sent).some(x=>x.id==='delegate:e2'));
assert.equal(step(b,sent,'work').values.money,2*d.wage+1);
assert.equal(advance(b,create(b),'train','work').values.money,d.wage+1);
assert.throws(()=>step(b,working,'gen_gather'));

const tightPlan=resolvePlan('build',['gather','work','craft','fund']);
const tight=assemblePlan(tightPlan,{...d,size:4,hours:40});
const revised=testComposition(tight);
assert.equal(revised.report.status,'ready');
assert.equal(revised.report.repair.trials.at(-1).status,'ready');
assert.equal(tight.actions.find(a=>a.id==='craft').hours,2);
assert.equal(revised.pack.actions.find(a=>a.id==='craft').hours,1);
assert.deepEqual(revised.pack.win,tight.win);
assert.deepEqual(revised.pack.lose,tight.lose);
const blocked=assemblePlan(tightPlan,{...d,size:4,hours:36});
const failed=testComposition(blocked);
assert.equal(failed.report.status,'blocked');
assert.equal(failed.pack,blocked);

// Replay genuine TT outputs without any calls to a model on CI.
for(const id of ['tea','port']) {
    const sample=JSON.parse(readFileSync(new URL('./'+id+'-example.json',import.meta.url),'utf8'));
    const opt={...sample,profile:'auto'};
    const {pack,report}=await compileWorld(opt);
    assert.equal(report.status,'ready');
    assert.equal(report.quality.errors.length,0);
    assert.deepEqual(await playReview(pack,{history:sample.review.history}),sample.review);
    assert.deepEqual(pack,JSON.parse(JSON.stringify(pack)));
    if(id==='port') {
        // Same material, second genuine Qwen run with the map and urgent event disabled.
        const modified=await compileWorld({...opt,preference:'不要地图，不要突发事件。必须制作，保留搜集。',
            completed:[{"target":"build","title":"潮汐修船所","goal":"抢修防潮闸门","quote":"修船匠要在四十小时内修复防潮闸门","hours":40,"size":3},{"picks":[{"id":"gather","quote":"冒着涨潮的风险搜集废铁"},{"id":"craft","quote":"回到船坞将废铁加工成铆钉"}],"removed":[]},{"rest":"暂避潮水","stock":"废铁","product":"铆钉","craft":"加工铆钉"},{"build":"抢修闸门"},{"gather":"搜集废铁","risk":"遭遇潮水","chance":35}]});
        assert.equal(modified.report.status,'ready');
        assert.ok(pack.spatial && !modified.pack.spatial);
        assert.ok(pack.actions.some(a=>a.urgent));
        assert.ok(!modified.pack.actions.some(a=>a.urgent));
        assert.ok(modified.pack.actions.some(a=>a.id==='craft'));
        assert.equal(replay(modified.pack,104729,["gen_gather","craft","build","gen_gather","craft","recover","build","gen_gather","craft","build"]).status,'won');
    }
    if(id==='tea') {
        assert.equal(pack.fields.money.name,'资金');
        const fake=structuredClone(opt);
        fake.completed[2].stock='不存在的材料';
        await assert.rejects(compileWorld(fake));
    }
    const damaged=structuredClone(opt);
    damaged.completed[1].picks[0].quote=9000;
    await assert.rejects(compileWorld(damaged));
    const changed=structuredClone(opt);
    changed.completed[0].quote='无此引文';
    await assert.rejects(compileWorld(changed));
}
console.log('Automatic composition passed',checked);
