import {compile,create,legal,step} from './engine.mjs';
import {verifyRelease} from './release.mjs';
export function assessGameplay(pack,{signal,turns=100}={}){
 const used=new Map(),unlocked=new Set(),initial=new Set(),branches=new Set(),changed=new Set();
 let total=0,decisions=0,repeat=0,deadlocks=0;
 for(let seed=1;seed<=9;seed++){
  let s=create(pack,seed),last='',rng=seed;
  for(const a of legal(pack,s))initial.add(a.baseId||a.id);
  for(let i=0;i<turns&&s.status==='playing';i++){
   signal?.throwIfAborted();const options=legal(pack,s);
   if(!options.length){deadlocks++;break}
   if(options.length>1)decisions++;
   for(const a of options)unlocked.add(a.baseId||a.id);
   rng=(Math.imul(rng,1664525)+1013904223)>>>0;
   const a=options[seed%3===0?0:seed%3===1?i%options.length:Math.floor(rng/4294967296*options.length)];
   const id=a.baseId||a.id,next=step(pack,s,a.id);
   total++;if(id===last)repeat++;last=id;used.set(id,(used.get(id)||0)+1);
   if(id.startsWith('story_'))branches.add(id);
   for(const k of Object.keys(s.values))if(s.values[k]!==next.values[k]&&pack.fields[k].visibility!=='hidden')changed.add(k);
   s=next;
  }
 }
 const publicFields=Object.keys(pack.fields).filter(k=>pack.fields[k].visibility!=='hidden');
 const branchCount=pack.actions.filter(a=>a.id.startsWith('story_')).length;
 const ratio=(a,b)=>b?a/b:null;
 const metrics={choiceRate:ratio(decisions,total),repeatRate:ratio(repeat,total),actionCoverage:ratio(used.size,pack.actions.length),newActions:[...unlocked].filter(id=>!initial.has(id)).length,stateCoverage:ratio(changed.size,publicFields.length),branchCoverage:ratio(branches.size,branchCount),deadlocks};
 const scores=[metrics.choiceRate,metrics.repeatRate===null?null:1-metrics.repeatRate,metrics.actionCoverage,metrics.stateCoverage,metrics.branchCoverage].filter(v=>v!==null);
 return {metrics,score:scores.length?Math.round(100*scores.reduce((a,b)=>a+b,0)/scores.length):0,usage:Object.fromEntries(used),runs:9,turns};
}
// Only numeric action rewards may be tuned. Costs, gates, story and NPC rules stay intact.
export async function refineGameplay(pack,{request,signal,onProgress=()=>{},seeds=60}={}){
 let current=pack,assessment=assessGameplay(pack,{signal}),verification=verifyRelease(pack,{seeds,signal});
 const revisions=[];
 if(verification.status!=='ready')return {pack:current,assessment,verification,revisions};
 for(let i=0;i<2;i++){
  signal?.throwIfAborted();onProgress({stage:'balance',detail:'游戏性评价与数值修订 '+(i+1)+'/2'});
  try{
   const v=await request([{role:'system',content:'根据模拟指标提出最多3项普通行动的正向整数收益调整，返回 {changes:[{action,field,value}],reason:string}。只允许已有正向add效果，幅度不超过原值50%，不得改变剧情、NPC、成本或条件。无必要则空数组。'},{role:'user',content:JSON.stringify({assessment,actions:current.actions.filter(a=>/^a[0-9]+$/.test(a.id)),fields:current.fields})}],{signal,maxTokens:900});
   signal?.throwIfAborted();if(!Array.isArray(v.changes)||v.changes.length>3)throw Error('balance proposal');
   if(!v.changes.length)break;
   const candidate=structuredClone(current);
   for(const c of v.changes){
    const a=candidate.actions.find(a=>a.id===c.action&&/^a[0-9]+$/.test(a.id));
    const e=a?.effects.find(e=>e.op==='add'&&e.field===c.field&&e.value>0);
    if(!e||!Number.isSafeInteger(c.value)||c.value<1||Math.abs(c.value-e.value)>Math.max(1,Math.floor(e.value/2)))throw Error('balance bounds');
    e.value=c.value;
   }
   const next=compile(candidate),check=verifyRelease(next,{seeds,signal}),quality=assessGameplay(next,{signal});
   const accepted=check.status==='ready'&&quality.score>assessment.score&&quality.metrics.deadlocks===0;
   revisions.push({accepted,before:assessment.score,after:quality.score,changes:v.changes});
   if(accepted){current=next;assessment=quality;verification=check}
  }catch(e){signal?.throwIfAborted();revisions.push({accepted:false,error:String(e.message).slice(0,200)})}
 }
 return {pack:current,assessment,verification,revisions};
}
