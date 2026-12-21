import {create,legal,step} from './engine.mjs';
import {evaluateQuality} from './quality.mjs';

// Measure state changes, not the names of buttons or the size of the log.
export function distinctOutcomes(pack,state) {
    return new Set(legal(pack,state).map(a=>{
        const {log,history,rng,...result}=step(pack,state,a.id);
        result.pending=result.pending.map(({name,...task})=>task);
        return JSON.stringify(result);
    })).size;
}

export function verifyRelease(pack,{seeds=60,signal}={}) {
    const quality=evaluateQuality(pack,{seeds,signal});
    let decisions=0, meaningful=0, unlocks=0;
    const initiallyLegal=new Set(), laterLegal=new Set();
    for (let seed=1;seed<=3;seed++) {
        let s=create(pack,seed);
        const initial=new Set(legal(pack,s).map(a=>a.baseId||a.id));
        for(const id of initial) initiallyLegal.add(id);
        for(let turn=0;turn<100 && s.status==='playing';turn++) {
            signal?.throwIfAborted();
            const options=legal(pack,s);
            if (!options.length) break;
            for(const a of options) if(!initial.has(a.baseId||a.id)) laterLegal.add(a.baseId||a.id);
            if (options.length>1) {
                decisions++;
                if (distinctOutcomes(pack,s)>1) meaningful++;
            }
            s=step(pack,s,options[(seed+turn)%options.length].id);
        }
    }
    const reasons=[...quality.warnings];
    if(!quality.passed) reasons.push('存在死锁、回放异常或未终局');
    if(quality.actionCoverage<0.9) reasons.push('动作覆盖不足');
    if(!decisions||meaningful/decisions<0.7) reasons.push('可区分的决策不足');
    unlocks=[...laterLegal].filter(id=>!initiallyLegal.has(id)).length;
    const progression={initialActions:initiallyLegal.size,newActions:unlocks,periodicEvents:pack.events.filter(e=>e.every!==undefined).length};
    return {status:reasons.length?'blocked':'ready',quality,decisions,meaningful,progression,reasons};
}
