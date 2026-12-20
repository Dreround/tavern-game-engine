export function characterSource(ctx){
 const c=ctx?.characters?.[ctx.characterId];if(!c)throw Error('请先选择角色');
 const data=c.data||c;const book=data.character_book||c.character_book;
 const entries=Array.isArray(book?.entries)?book.entries.filter(e=>e.enabled!==false).map(e=>({keys:e.keys,content:e.content})): [];
 return JSON.stringify({name:data.name||c.name,description:data.description||c.description,personality:data.personality||c.personality,scenario:data.scenario||c.scenario,worldbook:entries}).slice(0,30000);
}
export function tavernRequest(ctx){
 if(typeof ctx?.generateRaw!=='function')throw Error('当前酒馆未提供 generateRaw 接口');
 return async(messages,{signal,maxTokens=1024}={})=>{
 if(signal?.aborted)throw Error('cancelled');
 const prompt=messages.map(m=>m.role.toUpperCase()+': '+m.content).join('\n\n');
 const raw=await ctx.generateRaw({prompt,responseLength:maxTokens});
 if(signal?.aborted)throw Error('cancelled');
 if(typeof raw!=='string')throw Error('invalid model response');
 return JSON.parse(raw.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,''));
 };
}
