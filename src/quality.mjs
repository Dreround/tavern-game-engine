import{compile,create,legal,step,replay}from './engine.mjs';
// Independent deterministic policy. Walk backward from a missing goal through
// the public action requirements. No access to the model or future random rolls.
export function pursueGoal(p,s,options) {
 const find=id=>options.find(a=>(a.baseId||a.id)===id);
 if(options[0].urgent) return options[0];
 if(find('accept_delivery')) return find('accept_delivery');
 // Batch a trip when several goals draw on the same raw material. Costs
 // and outputs are read from the compiled actions, not from a scripted route.
 if(p.spatial&&find('gen_gather')) {
    const demand=Object.fromEntries(p.win.map(c=>[c.field,c.value]));
    for(const edge of [...p.meta.edges].reverse()) {
        if(!edge.input) continue;
        const def=p.actions.find(a=>a.id===(edge.id==='order'?'submit_delivery':edge.id));
        const cost=def?.when.find(c=>c.field===edge.input&&c.op==='gte')?.value;
        const gain=def?.effects.find(e=>e.field===edge.output&&e.op==='add')?.value;
        if(!cost||!gain) continue;
        const remaining=Math.max(0,(demand[edge.output]||0)-s.values[edge.output]);
        demand[edge.input]=(demand[edge.input]||0)+Math.ceil(remaining/gain)*cost;
    }
    if(s.values.stock<demand.stock) return find('gen_gather');
 }
 const visited=new Set();
 function get(field) {
    if(visited.has(field)) return;
    visited.add(field);
    for(const edge of p.meta.edges.filter(e=>e.output===field)) {
        const id=({buy:'gen_vendor_buy_0',order:'submit_delivery',gather:'gen_gather'})[edge.id]||edge.id;
        if(find(id)) return find(id);
        const def=p.actions.find(a=>a.id===id);
        if(!def) continue;
        if(edge.input&&def.when.some(c=>c.field===edge.input&&c.op==='gte'&&s.values[c.field]<c.value)) {
            const step=get(edge.input);
            if(step) return step;
        }
        if(def.when.some(c=>c.field==='location'&&s.values.location!==c.value))
            return options.find(a=>a.id.startsWith('move_'));
        if(def.when.some(c=>c.field==='energy'&&s.values.energy<c.value)) return find('recover');
    }
 }
 for(const goal of p.win) if(s.values[goal.field]<goal.value) {
    const next=get(goal.field);
    if(next) return next;
 }
 return options.find(a=>a.id!=='recover')||options[0];
}
export function evaluateQuality(input,{seeds=30,maxSteps=200,signal}={}){
 if(!Number.isInteger(seeds)||seeds<1||seeds>100||!Number.isInteger(maxSteps)||maxSteps<1||maxSteps>1000)throw Error('quality budget');
 const p=compile(input),seen=new Set(),used=new Set(),events=new Set(),routes=new Set(),errors=[],strategies={first:{runs:0,wins:0},cycle:{runs:0,wins:0},random:{runs:0,wins:0}};let wins=0,losses=0,unfinished=0,decisions=0,choices=0;
 const repeatedWins=new Set();
 const observed=p.id==='designed-v1'?{}:null;
 function record(values){
    for(const [key,n] of Object.entries(values)) {
        if(!key.startsWith('v')) continue;
        const r=observed[key]??=[n,n];
        r[0]=Math.min(r[0],n);
        r[1]=Math.max(r[1],n);
    }
 }
 const policies=['first','cycle','random'];
 if(p.id==='composition-v1'){
    policies.push('goal');
    strategies.goal={runs:0,wins:0};
 }
 for(let seed=1;seed<=seeds;seed++){
 if(signal?.aborted)throw Error('cancelled');
 const strategy=policies[(seed-1)%policies.length],stat=strategies[strategy];stat.runs++;let s=create(p,seed),rng=seed;
 try{for(let i=0;i<maxSteps&&s.status==='playing';i++){if(signal?.aborted)throw Error('cancelled');const a=legal(p,s);if(!a.length)throw Error('deadlock');decisions++;if(a.length>1)choices++;for(const x of a)seen.add(x.baseId||x.id);rng=(Math.imul(rng,1664525)+1013904223)>>>0;const x=strategy==='goal'?pursueGoal(p,s,a):a[strategy==='first'?0:strategy==='cycle'?(seed+i)%a.length:(p.id==='composition-v1'||p.id==='designed-v1')?Math.floor(rng/4294967296*a.length):rng%a.length];used.add(x.baseId||x.id);s=step(p,s,x.id);if(observed)record(s.values)}
 if(JSON.stringify(s)!==JSON.stringify(replay(p,seed,s.history)))throw Error('replay mismatch');
 for(const [id,v] of Object.entries(s.eventState))if(v.count>0)events.add(id);
 if(s.status==='won'){
    wins++;stat.wins++;routes.add(JSON.stringify(s.history));
    if(observed&&s.history.length>1&&new Set(s.history).size===1) repeatedWins.add(s.history[0]);
 }else if(s.status==='lost')losses++;else unfinished++;
 }catch(e){if(signal?.aborted)throw e;errors.push({seed,message:String(e.message).slice(0,200)})}
 }
 const neverLegal=p.actions.filter(a=>!seen.has(a.id)).map(a=>a.id),neverUsed=p.actions.filter(a=>!used.has(a.id)).map(a=>a.id),unseenEvents=p.events.filter(e=>e.id&&!events.has(e.id)).map(e=>e.id);
 const open=p.meta?.lifecycle==='open';const warnings=[];if(!open&&!wins)warnings.push('no observed win');if(!open&&wins===seeds)warnings.push('all runs won');if(neverLegal.length)warnings.push('unobserved legal actions');if(unseenEvents.length)warnings.push('unobserved named events');
 return {...(observed?{observed,repeatedWins:[...repeatedWins]}:{}),seeds,wins,losses,unfinished,errors,strategies,winningRoutes:routes.size,choiceRate:decisions?choices/decisions:0,actionCoverage:used.size/p.actions.length,neverLegal,neverUsed,unseenEvents,warnings,passed:!errors.length&&(open?unfinished>0:!unfinished)};
}
