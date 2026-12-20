// Local OpenAI-compatible adapter. Inject transport for Tavern integration.
export function localModel({endpoint,model,fetcher=fetch,timeout=120000,structured=false}){
 const url=new URL(endpoint);if(!['http:','https:'].includes(url.protocol))throw Error('invalid endpoint');
 let tail=Promise.resolve();
 return function request(messages,{signal,maxTokens=1024}={}){
 const job=async()=>{if(signal?.aborted)throw Error('cancelled');const c=new AbortController();const abort=()=>c.abort();signal?.addEventListener('abort',abort,{once:true});const timer=setTimeout(abort,timeout);try{const body={model,messages,temperature:0.2,max_tokens:maxTokens,...(structured?{response_format:{type:'json_object'}}:{})};const r=await fetcher(url.href,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:c.signal});if(!r.ok)throw Error('model HTTP '+r.status);const d=await r.json();const content=d.choices?.[0]?.message?.content;if(typeof content!=='string')throw Error('invalid model response');return JSON.parse(content)}finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}};
 const result=tail.then(job);tail=result.catch(()=>{});return result;
 }
}
