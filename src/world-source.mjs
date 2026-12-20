import{characterSource}from './tavern-adapter.mjs';
export async function collectWorldSource(ctx,{extraNames=[],signal,backgroundOnly=false}={}){
 const check=()=>{if(signal?.aborted)throw Error('cancelled')};check();
 const data=JSON.parse(characterSource(ctx,{backgroundOnly})),c=ctx.characters[ctx.characterId];
 const names=[...new Set([c.data?.extensions?.world,backgroundOnly?undefined:ctx.chatMetadata?.world_info,...extraNames].filter(x=>typeof x==='string'&&x.trim()))];
 if(names.length>32)throw Error('too many worldbooks');
 if(names.length&&typeof ctx.loadWorldInfo!=='function')throw Error('当前酒馆版本不支持世界书读取接口');
 const seen=new Set(data.worldbook.map(e=>JSON.stringify([e.keys,e.content])));data.externalWorldbooks=[];
 for(const name of names){check();const book=await ctx.loadWorldInfo(name);check();if(!book?.entries||typeof book.entries!=='object')throw Error('无法读取世界书：'+name);
 const entries=[];for(const e of Object.values(book.entries)){if(!e||e.disable===true||e.enabled===false||typeof e.content!=='string'||!e.content.trim())continue;const item={keys:e.key??e.keys??[],content:e.content};const k=JSON.stringify([item.keys,item.content]);if(seen.has(k))continue;seen.add(k);entries.push(item)}
 data.externalWorldbooks.push({name,entries});}
 if(backgroundOnly&&!['description','personality','scenario','first_mes'].some(k=>data[k]?.trim())&&!data.alternate_greetings?.length&&!data.worldbook.some(e=>e.content.trim())&&!data.externalWorldbooks.some(b=>b.entries.length))throw Error('角色卡没有可读取的背景设定或启用的世界书条目');
 const source=JSON.stringify(data);if(source.length>500000)throw Error('合并世界书超过50万字符');return {source,names};
}
