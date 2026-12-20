import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {create,legal,step,replay} from './engine.mjs';
import {buildDesign,readFields,rulesFor} from './design-rules.mjs';
import {gameView,objectiveGaps,designOverview} from './game-view.mjs';
import {executeIntent} from './runtime-ai.mjs';
import {saveVersioned,loadVersioned} from './versioned-save.mjs';
import {compileWorld} from './compiler.mjs';
import {playReview} from './player-review.mjs';

const design={unit:'拍',duration:9,places:[],title:'合拍'};
const fields=readFields({fields:[
    {name:'误差',start:6,cap:8,use:'合奏'},
    {name:'拍点',start:1,cap:5,use:'确定时机'},
    {name:'暗拍',start:0,cap:3,use:'影响返场',hidden:true}
]});
const goals={win:[['误差','<',1]],lose:[['误差','>=',8]]};
const menu={actions:['练习','收尾','抢拍'],events:['合拍','返场']};
const actions=[
    {cost:1,delta:{拍点:1,暗拍:1},cooldown:2,later:{after:2,delta:{误差:-1}}},
    {cost:2,when:[['拍点','>',1]],pay:{拍点:2},delta:{误差:-3}},
    {cost:1,delta:{误差:2}}
];
const events=[
    {on:'练习',when:[['暗拍','>=',1]],delta:{误差:-1},times:1},
    {requires:['合拍'],since:3,until:4,when:[],delta:{误差:-1}}
];
const data={design,fields,goals,menu,actions,events};
const p=buildDesign(data);
const initial=create(p,41);
assert.deepEqual(objectiveGaps(p,initial),['误差 需减少 6']);
assert.equal(step(p,initial,'a2').status,'lost');
assert.throws(()=>step(p,initial,'a1'),/illegal/);
const {state:s,facts}=executeIntent(p,initial,'a0');
assert.equal(s.eventState.e0.count,1);
assert.equal(s.values.v2,1);
assert.deepEqual(legal(p,s).map(a=>a.id),['a1','a2']);
assert.equal(gameView(p,s).unit,'拍');
assert.ok(!JSON.stringify([gameView(p,s),facts,designOverview(p,design)]).includes('暗拍'));
const won=step(p,s,'a1');
assert.equal(won.tick,3);
assert.equal(won.values.v1,0);
assert.equal(won.eventState.e1.count,1);
assert.equal(won.status,'won');
assert.deepEqual(replay(p,41,won.history),won);
const save=await saveVersioned(p,41,won.history.map(id=>({type:'action',id})));
assert.deepEqual((await loadVersioned(JSON.parse(JSON.stringify(save)))).state,won);
const read=rulesFor(design,fields,menu);
assert.throws(()=>read.action({...actions[0],delta:{臆造:2}},0));
assert.throws(()=>read.action({...actions[1],pay:{拍点:7}},1));
assert.throws(()=>read.action({...actions[1],pay:{误差:1}},1));
assert.throws(()=>read.action({...actions[1],at:'远处'},1));
assert.throws(()=>read.event({...events[0],on:'路过'},0));
assert.throws(()=>read.goals({win:[['暗拍','>=',2]]}));
assert.throws(()=>read.goals({win:[['误差','<',0]]}));
assert.throws(()=>read.goals({win:[['误差','=',6]]}));
assert.throws(()=>buildDesign({...data,events:[{...events[0],requires:['返场']},events[1]]}),/cycle/);
const clock=buildDesign({...data,design:{...design,duration:4},events:[events[0],{...events[1],since:4}],
    actions:[{cost:1,delta:{拍点:1}},{cost:2,delta:{误差:-6}},actions[2]]});
assert.equal(step(clock,create(clock,3),'a1').tick,2);
assert.equal(replay(clock,3,['a0','a0','a1']).status,'won');
const last=replay(clock,3,['a0','a0','a0']);
assert.throws(()=>step(clock,last,'a1'),/illegal/);
assert.equal(step(clock,last,'a0').status,'lost');
const located=buildDesign({...data,design:{...design,places:['台前','后台','楼梯']},
    actions:[actions[0],{...actions[1],at:'楼梯'},actions[2]]});
assert.equal(gameView(located,step(located,create(located,8),'move_0_2')).location,'楼梯');
assert.ok(designOverview(located,design).some(x=>x.includes('楼梯')));

// Raw TT checkpoints and reviewer moves. No network or substitute model in CI.
for(const key of ['flowers','music']) {
    const example=JSON.parse(readFileSync(new URL('./'+key+'-example.json',import.meta.url)));
    const {pack,report,parts}=await compileWorld(example);
    assert.equal(report.status,'ready');
    assert.equal(report.quality.seeds,60);
    assert.equal(report.quality.actionCoverage,1);
    assert.ok(report.quality.wins>0&&report.quality.losses>0);
    assert.deepEqual(report.quality.unseenEvents,[]);
    assert.deepEqual(parts,example.completed);
    assert.deepEqual(await playReview(pack,{history:example.review.history}),example.review);
    assert.deepEqual(report.quality.repeatedWins,key==='music'?['a0']:[]);
    const corrupt=structuredClone(example);
    corrupt.completed[5].delta={未定义:1};
    await assert.rejects(compileWorld(corrupt),/不支持字段/);
    const incomplete=structuredClone(example);
    incomplete.completed.pop();
    await assert.rejects(compileWorld(incomplete),/缺少已完成/);
    const forged=structuredClone(example);
    forged.completed[0].refs=[-1];
    await assert.rejects(compileWorld(forged),/编号/);
    const stopped=new AbortController();
    stopped.abort();
    await assert.rejects(compileWorld({...example,signal:stopped.signal}),/abort/i);
}
console.log('Designer rules, field visibility, repairs, TT examples and replay passed');
