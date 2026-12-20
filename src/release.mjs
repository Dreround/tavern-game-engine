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
    let decisions=0, meaningful=0;
    for (let seed=1;seed<=3;seed++) {
        let s=create(pack,seed);
        for(let turn=0;turn<100 && s.status==='playing';turn++) {
            signal?.throwIfAborted();
            const options=legal(pack,s);
            if (!options.length) break;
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
    return {status:reasons.length?'blocked':'ready',quality,decisions,meaningful,reasons};
}
