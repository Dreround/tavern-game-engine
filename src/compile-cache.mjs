// Cache exact successful model responses, not mutable engine state.
export function cachedRequest({request,storage,namespace,limit=256,onHit=()=>{}}){
 if(typeof namespace!=='string'||!namespace||!Number.isInteger(limit)||limit<1||limit>512)throw Error('cache configuration');
 const key='tge-compile-cache-v1:'+namespace;let entries=[];
 try{const raw=storage.getItem(key);if(raw&&raw.length<=4000000){const d=JSON.parse(raw);if(Array.isArray(d))entries=d.filter(e=>typeof e?.key==='string'&&e.value&&typeof e.value==='object').slice(-limit)}}catch{}
 return async(messages,options={})=>{
 if(options.signal?.aborted)throw Error('cancelled');
 const k=JSON.stringify([messages,options.maxTokens??1024]);const index=entries.findIndex(e=>e.key===k);
 if(index>=0){const e=entries[index];entries.splice(index,1);entries.push(e);onHit();return JSON.parse(JSON.stringify(e.value))}
 const value=await request(messages,options);if(options.signal?.aborted)throw Error('cancelled');
 if(value&&typeof value==='object'&&!Array.isArray(value)&&JSON.stringify(value).length<=24000&&k.length<=100000){
 entries.push({key:k,value:JSON.parse(JSON.stringify(value))});while(entries.length>limit||JSON.stringify(entries).length>4000000)entries.shift();
 try{storage.setItem(key,JSON.stringify(entries))}catch{}
 }return value;
 };
}
export function clearCompileCache(storage,namespace){storage.removeItem('tge-compile-cache-v1:'+namespace)}
