export function compactContext(ctx,stage){
 const fields=Object.fromEntries(Object.entries(ctx.fields||{}).map(([id,f])=>[id,{min:f.min,max:f.max,initial:f.initial}]));
 const base={summary:ctx.summary,preference:ctx.preference,fields};
 if(stage==='names')return {...base,actions:ctx.actions.map(({id,name})=>({id,name}))};
 if(stage==='fields')return base;
 if(stage==='actions'||stage==='events')return {...base,actions:ctx.actions.map(({id,name})=>({id,name})),events:ctx.events};
 if(stage==='entities')return {...base,templates:ctx.templates,relations:ctx.relations,events:ctx.events};
 if(stage==='npc')return {...base,templates:ctx.templates,relations:ctx.relations,actions:ctx.actions.map(({id,name})=>({id,name}))};
 if(stage==='goals')return {...base,win:ctx.win,lose:ctx.lose};
 return ctx;
}
