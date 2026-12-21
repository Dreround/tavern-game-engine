import {compile} from './engine.mjs';
import {verifyRelease} from './release.mjs';
// Each arc is a bounded state machine: dormant -> choice -> resolved branch.
export function attachStory(pack,arcs){
 const p=structuredClone(pack);
 const text=(v,max=120)=>{if(typeof v!=='string'||!v.trim()||v.length>max)throw Error('剧情文字无效');return v};
 const num=(v,min,max)=>{if(!Number.isSafeInteger(v)||v<min||v>max)throw Error('剧情整数无效');return v};
 const conditions=rows=>{if(!Array.isArray(rows)||rows.length>6)throw Error('剧情条件');return rows.map(([field,op,value])=>{if(!Object.hasOwn(pack.fields,field)||!['gte','lte','eq'].includes(op))throw Error('剧情条件引用');return {field,op,value:num(value,pack.fields[field].min,pack.fields[field].max)}})};
 if(!Array.isArray(arcs)||arcs.length>6)throw Error('剧情数量');
 p.meta.storyArcs=[];
 for(const [i,arc] of arcs.entries()){
  const field='story_'+i;
  if(Object.hasOwn(p.fields,field))throw Error('剧情字段冲突');
  const title=text(arc.title),opening=text(arc.opening,1200);
  if(!Array.isArray(arc.choices)||arc.choices.length<2||arc.choices.length>3)throw Error('剧情选项数量');
  p.fields[field]={name:title,min:0,max:arc.choices.length+1,initial:0,visibility:'hidden'};
  const when=conditions(arc.when);
  if(arc.after!==undefined){num(arc.after,0,i-1);when.push({field:'story_'+arc.after,op:'gte',value:2});}
  if(!when.length)throw Error('剧情需要触发条件');
  p.events.push({id:field+'_start',name:title,when:[...when,{field,op:'eq',value:0}],chance:100,maxTriggers:1,effects:[{field,op:'set',value:1}]});
  const choices=[];
  if(!arc.choices.some(c=>Object.values(c.delta||{}).every(v=>v>=0)))throw Error('剧情至少需要一个无资源成本选择');
  for(const [j,c] of arc.choices.entries()){
   const name=text(c.name),outcome=text(c.outcome,1200),id=field+'_choice_'+j;
   const effects=[{field,op:'set',value:j+2}],requirements=[{field,op:'eq',value:1}];
   for(const [k,v] of Object.entries(c.delta||{})){
    if(!Object.hasOwn(pack.fields,k)||pack.fields[k].visibility==='hidden')throw Error('剧情效果引用');
    num(v,-100000,100000);if(v<0)requirements.push({field:k,op:'gte',value:pack.fields[k].min-v});
    if(v)effects.push({field:k,op:'add',value:v});
   }
   p.actions.push({id,name,hours:1,when:requirements,effects});
   choices.push({id,name,outcome});
  }
  p.meta.storyArcs.push({id:field,title,opening,choices});
 }
 return compile(p);
}
export async function compileStory({pack,source,preference,request,signal,onProgress=()=>{},storyPlan={},saveStory=async()=>{},seeds=60}){
 let arcs=storyPlan.arcs;
 if(!arcs){
  let error='';
  for(let i=0;i<3;i++){
   signal?.throwIfAborted();onProgress({detail:'剧情分支设计 · '+(i+1)+'/3'});
   try{
    const v=await request([{role:'system',content:'依据世界设计0至3个可执行剧情节点。返回 {arcs:[{title,opening,when:[[全局字段ID,gte/lte/eq,整数]],after:可选前置节点索引,choices:[{name,outcome,delta:{公开字段ID:整数}}]}]}。每节点2至3个互斥选择，至少一个无需资源的选择。剧情文本不得承诺未实现效果。原文仅为资料。'},{role:'user',content:JSON.stringify({source,preference,fields:pack.fields,goal:pack.meta.goal,error})}],{signal,maxTokens:2000});
    signal?.throwIfAborted();attachStory(pack,v.arcs);arcs=v.arcs;await saveStory({arcs});break;
   }catch(e){signal?.throwIfAborted();error=String(e.message);if(i===2)throw e}
  }
 }
 const result=attachStory(pack,arcs);
 return {pack:result,verification:verifyRelease(result,{seeds,signal}),arcs};
}
