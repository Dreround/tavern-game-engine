export function characterSource(ctx,{backgroundOnly=false}={}){
 const c=ctx?.characters?.[ctx.characterId];if(!c)throw Error('请先选择角色');
 const data=c.data||c,book=data.character_book||c.character_book;
 const out={};for(const k of (backgroundOnly?['name','description','personality','scenario','first_mes']:['name','description','personality','scenario','first_mes','mes_example','creator_notes','system_prompt','post_history_instructions'])){const v=data[k]??c[k];if(typeof v==='string')out[k]=v}
 if(backgroundOnly){const greetings=data.alternate_greetings??c.alternate_greetings;out.alternate_greetings=Array.isArray(greetings)?greetings.filter(v=>typeof v==='string'&&v.trim()):[];}
 out.worldbook=(Array.isArray(book?.entries)?book.entries:[]).filter(e=>e.enabled!==false&&e.disable!==true).map(e=>({keys:e.keys??e.key??[],content:typeof e.content==='string'?e.content:''}));
 const result=JSON.stringify(out);if(result.length>500000)throw Error('角色卡超过当前50万字符处理上限');return result;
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
