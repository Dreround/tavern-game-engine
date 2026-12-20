import{compile,create,legal,step,replay}from './engine.mjs';
export function evaluateQuality(input,{seeds=30,maxSteps=200,signal}={}){
 if(!Number.isInteger(seeds)||seeds<1||seeds>100||!Number.isInteger(maxSteps)||maxSteps<1||maxSteps>1000)throw Error('quality budget');
 const p=compile(input),seen=new Set(),used=new Set(),events=new Set(),routes=new Set(),errors=[],strategies={first:{runs:0,wins:0},cycle:{runs:0,wins:0},random:{runs:0,wins:0}};let wins=0,losses=0,unfinished=0,decisions=0,choices=0;
 for(let seed=1;seed<=seeds;seed++){
 if(signal?.aborted)throw Error('cancelled');
 const strategy=['first','cycle','random'][(seed-1)%3],stat=strategies[strategy];stat.runs++;let s=create(p,seed),rng=seed;
 try{for(let i=0;i<maxSteps&&s.status==='playing';i++){if(signal?.aborted)throw Error('cancelled');const a=legal(p,s);if(!a.length)throw Error('deadlock');decisions++;if(a.length>1)choices++;for(const x of a)seen.add(x.baseId||x.id);rng=(Math.imul(rng,1664525)+1013904223)>>>0;const x=a[strategy==='first'?0:strategy==='cycle'?(seed+i)%a.length:rng%a.length];used.add(x.baseId||x.id);s=step(p,s,x.id)}
 if(JSON.stringify(s)!==JSON.stringify(replay(p,seed,s.history)))throw Error('replay mismatch');
 for(const [id,v] of Object.entries(s.eventState))if(v.count>0)events.add(id);
 if(s.status==='won'){wins++;stat.wins++;routes.add(JSON.stringify(s.history))}else if(s.status==='lost')losses++;else unfinished++;
 }catch(e){if(signal?.aborted)throw e;errors.push({seed,message:String(e.message).slice(0,200)})}
 }
 const neverLegal=p.actions.filter(a=>!seen.has(a.id)).map(a=>a.id),neverUsed=p.actions.filter(a=>!used.has(a.id)).map(a=>a.id),unseenEvents=p.events.filter(e=>e.id&&!events.has(e.id)).map(e=>e.id);
 const warnings=[];if(!wins)warnings.push('no observed win');if(wins===seeds)warnings.push('all runs won');if(neverLegal.length)warnings.push('unobserved legal actions');if(unseenEvents.length)warnings.push('unobserved named events');
 return {seeds,wins,losses,unfinished,errors,strategies,winningRoutes:routes.size,choiceRate:decisions?choices/decisions:0,actionCoverage:used.size/p.actions.length,neverLegal,neverUsed,unseenEvents,warnings,passed:!errors.length&&!unfinished};
}
