import{compileWorld}from './compiler.mjs';
import{create,legal,step,replay}from './engine.mjs';
import{resolveIntent}from './runtime-ai.mjs';
export async function benchmarkModel({request,template,source='一个小镇生活模拟，工作赚钱、学习技能。',preference='生活模拟',signal,onProgress=()=>{}}){
 const calls=[],checks=[];const now=()=>Date.now();
 const measured=async(messages,options)=>{const start=now();try{const result=await request(messages,{...options,signal});calls.push({ms:now()-start,ok:true});return result}catch(e){calls.push({ms:now()-start,ok:false});throw e}};
 async function check(id,fn){if(signal?.aborted)throw Error('cancelled');onProgress({stage:id});try{const detail=await fn();checks.push({id,passed:true,detail})}catch(e){if(signal?.aborted)throw e;checks.push({id,passed:false,detail:String(e.message).slice(0,300)})}}
 await check('json',async()=>{const d=await measured([{role:'user',content:'Return only JSON {"value":7}'}],{maxTokens:64});if(d?.value!==7)throw Error('incorrect JSON value');return 'valid'});
 let generated;
 await check('compile',async()=>{generated=await compileWorld({source,preference,template,request:measured,signal,onProgress,seeds:20});if(generated.fallback||generated.report.status!=='ready')throw Error('compile '+generated.report.status);return generated.report});
 const pack=generated?.pack||template;
 await check('intent',async()=>{const state=create(pack,1),actions=legal(pack,state);if(!actions.length)throw Error('no actions');const a=actions[0];const d=await resolveIntent({pack,state,input:'我想执行这个行动：'+a.name,request:measured,signal});if(d.kind!=='action'||d.id!==a.id)throw Error('intent mismatch');return d.id});
 await check('replay',async()=>{let s=create(pack,1);for(let i=0;i<200&&s.status==='playing';i++){const a=legal(pack,s);if(!a.length)throw Error('deadlock');s=step(pack,s,a[0].id)}if(s.status==='playing'||JSON.stringify(s)!==JSON.stringify(replay(pack,1,s.history)))throw Error('replay');return s.status});
 return {passed:checks.every(c=>c.passed),checks,calls,totalMs:calls.reduce((a,c)=>a+c.ms,0),failedCalls:calls.filter(c=>!c.ok).length};
}
