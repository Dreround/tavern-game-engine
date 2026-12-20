// Native Tavern generation only; no independent endpoint or model settings.
const context=()=>globalThis.SillyTavern.getContext();
export function checkConnection(ctx=context()){
 if(typeof ctx.generateRaw!=='function')throw Error('当前酒馆未提供原生 generateRaw 接口');
 return JSON.stringify([ctx.mainApi??'',ctx.chatCompletionSettings?.chat_completion_source??'',ctx.getChatCompletionModel?.()??'',ctx.chatCompletionSettings?.custom_url??'']);
}
let queue=Promise.resolve();
export function ttRequest(messages,{signal,maxTokens=512}={}){
 const identity=checkConnection();
 const run=queue.then(async()=>{
 signal?.throwIfAborted();
 const ctx=context();if(checkConnection(ctx)!==identity)throw Error('酒馆模型连接已变化');
 const raw=await ctx.generateRaw({prompt:messages.map(m=>({role:m.role,content:m.content})),responseLength:Math.min(2048,maxTokens)});
 signal?.throwIfAborted();if(checkConnection()!==identity)throw Error('酒馆模型连接已变化');
 if(typeof raw!=='string')throw Error('模型输出无效');
 try{return JSON.parse(raw.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,''))}catch{throw Error('模型没有返回有效的 JSON')}
 });
 queue=run.catch(()=>{});return run;
}
export async function cardContext(avatar) {
    const ctx = context();
    const index = ctx.characters.findIndex(c=>c.avatar===avatar);
    if (index<0) throw Error('请先选择角色卡');
    await ctx.unshallowCharacter(index);
    const fresh = context(), card = fresh.characters.find(c=>c.avatar===avatar);
    if (!card || card.shallow) throw Error('无法读取角色卡');
    // A separately selected character must not inherit the current chat's lorebook.
    return {characters:[card],characterId:0,loadWorldInfo:fresh.loadWorldInfo};
}
