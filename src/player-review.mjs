import {create,legal,replay,step} from './engine.mjs';
import {gameView,objectiveGaps} from './game-view.mjs';

// Fresh, isolated playthrough. The reviewer never receives the compiler conversation,
// hidden fields, other seeds, an answer key or authority to publish the game.
export async function playReview(pack,{request,signal,history=[],checkpoint=async()=>{},onProgress=()=>{}}) {
    const seed=104729;
    let state=replay(pack,seed,history);
    const budget=pack.meta?.duration??48;
    if(history.length>budget) throw Error('试玩轨迹过长');
    while (state.status==='playing') {
        signal?.throwIfAborted();
        if(state.history.length>=budget){if(pack.meta?.lifecycle==='open')break;throw Error('独立试玩超出回合预算');}
        const view=gameView(pack,state);
        if(!view.actions.length) throw Error('独立试玩遇到空动作');
        // Prevent the test agent from bouncing between rooms without doing anything.
        // The human player's legal menu is unchanged.
        const lastMoves=state.history.slice(-2);
        const alternatives=view.actions.filter(a=>!a.id.startsWith('move_'));
        const choices=lastMoves.length===2&&lastMoves.every(id=>id.startsWith('move_'))&&alternatives.length
            ?alternatives:view.actions;
        const menu=choices.map((a,i)=>[i+1,a.name,a.hours,...a.costs]);
        onProgress({detail:'独立试玩 · 第 '+(state.history.length+1)+' 步 · 已过 '+view.tick+' '+view.unit});
        let action;
        for(let attempt=0;attempt<3&&!action;attempt++) {
            if(choices.length===1){action=choices[0];break}
            const reply=await request([
                {role:'system',content:'你是独立试玩玩家。只根据玩家可见资料选择下一项以完成目标。行动列为编号、名称、耗时、收益及成本，优先推进未完成目标。若所需行动尚不可选，先查看解锁条件。从目标倒推，留意时限、资源、相互影响与代价。避免重复无效操作。已完成的目标无需继续刷。只返回JSON {"pick":整数编号}。不要输出解释。'},
                {role:'user',content:JSON.stringify({valid:menu.map(m=>m[0]),goal:pack.meta.goal,time:[view.tick,view.unit],production:pack.meta.flow,remaining:objectiveGaps(pack,state),location:view.location,quests:view.quests.map(q=>[q.name,q.status]),stats:view.fields.map(f=>[f.name,f.value]),partner:view.entities,recent:view.log.slice(-3),menu})}
            ],{signal,maxTokens:64});
            const index=String(reply?.pick);
            if(/^[1-9]\d*$/.test(index)) action=choices[Number(index)-1];
        }
        signal?.throwIfAborted();
        if(!action||!legal(pack,state).some(a=>a.id===action.id)) throw Error('试玩选择无效');
        state=step(pack,state,action.id);
        await checkpoint([...state.history]);
    }
    if(JSON.stringify(state)!==JSON.stringify(replay(pack,seed,state.history))) throw Error('独立试玩回放不一致');
    if(state.history.some((id,i,a)=>{
        if(i<4||!a.slice(i-4,i+1).every(x=>x===id)) return false;
        const before=replay(pack,seed,a.slice(0,i-4)),after=replay(pack,seed,a.slice(0,i+1));
        if(pack.id==='designed-v1') return !Object.keys(pack.fields).some(k=>pack.fields[k].visibility!=='hidden'&&after.values[k]!==before.values[k])&&JSON.stringify(before.entities)===JSON.stringify(after.entities)&&JSON.stringify(before.relations)===JSON.stringify(after.relations);
        if(pack.id!=='composition-v1') return true;
        return !pack.meta.edges.some(e=>after.values[e.output]>before.values[e.output]);
    }))
        throw Error('独立试玩出现五次连续同一动作，请检查规则');
    return {seed,status:state.status,tick:state.tick,history:state.history};
}
