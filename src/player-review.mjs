import {create,legal,replay,step} from './engine.mjs';
import {gameView,objectiveGaps} from './game-view.mjs';

// Fresh, isolated playthrough. The reviewer never receives the compiler conversation,
// hidden fields, other seeds, an answer key or authority to publish the game.
export async function playReview(pack,{request,signal,history=[],checkpoint=async()=>{},onProgress=()=>{}}) {
    const seed=104729;
    let state=replay(pack,seed,history);
    while (state.status==='playing') {
        signal?.throwIfAborted();
        if(state.history.length>=48) throw Error('独立试玩超出回合预算');
        const view=gameView(pack,state);
        if(!view.actions.length) throw Error('独立试玩遇到空动作');
        const menu=view.actions.map((a,i)=>[i+1,a.name,a.hours,...a.costs]);
        onProgress({detail:'独立试玩 · 第 '+(state.history.length+1)+' 步 · 已过 '+view.tick+' 小时'});
        let action;
        for(let attempt=0;attempt<2&&!action;attempt++) {
            const reply=await request([
                {role:'system',content:'你是独立试玩玩家。只根据玩家可见资料选择下一项以完成目标。行动列为编号、名称、耗时、收益及成本，优先推进未完成目标。若所需行动尚不可选，先查看解锁条件。已完成的目标无需继续刷。只返回JSON {"pick":整数编号}。不要输出解释。'},
                {role:'user',content:JSON.stringify({goal:pack.meta.goal,remaining:objectiveGaps(pack,state),stats:view.fields.map(f=>[f.name,f.value]),partner:view.entities,recent:view.log.slice(-3),menu})}
            ],{signal,maxTokens:64});
            if(Number.isInteger(reply?.pick)) action=view.actions[reply.pick-1];
        }
        signal?.throwIfAborted();
        if(!action||!legal(pack,state).some(a=>a.id===action.id)) throw Error('试玩选择无效');
        state=step(pack,state,action.id);
        await checkpoint([...state.history]);
    }
    if(JSON.stringify(state)!==JSON.stringify(replay(pack,seed,state.history))) throw Error('独立试玩回放不一致');
    if(state.history.some((id,i,a)=>i>=4&&a.slice(i-4,i+1).every(x=>x===id)))
        throw Error('独立试玩出现五次连续同一动作，请检查规则');
    return {seed,status:state.status,tick:state.tick,history:state.history};
}
