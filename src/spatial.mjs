import{compile}from './engine.mjs';
export function spatialPack(base,map){
 if(!map||!Array.isArray(map.locations)||map.locations.length<2||map.locations.length>64||!Array.isArray(map.edges)||map.edges.length>256)throw Error('map shape');
 const p=structuredClone(base),ids=new Map();if(Object.hasOwn(p.fields,'location'))throw Error('location reserved');
 for(const l of map.locations){if(typeof l.id!=='string'||!/^[a-z][a-z0-9_]*$/i.test(l.id)||ids.has(l.id)||typeof l.name!=='string'||!l.name.trim())throw Error('location');ids.set(l.id,ids.size)}
 if(!ids.has(map.start))throw Error('start location');
 p.fields.location={min:0,max:ids.size-1,initial:ids.get(map.start)};
 const condition=id=>{if(!ids.has(id))throw Error('unknown location');return {field:'location',op:'eq',value:ids.get(id)}};
 const edges=new Set();for(const e of map.edges){if(e.from===e.to||!ids.has(e.from)||!ids.has(e.to)||!Number.isInteger(e.hours)||e.hours<1||e.hours>24)throw Error('edge');const id='move_'+ids.get(e.from)+'_'+ids.get(e.to);if(edges.has(id)||p.actions.some(a=>a.id===id))throw Error('duplicate edge');edges.add(id);p.actions.push({id,name:'前往'+map.locations[ids.get(e.to)].name,hours:e.hours,when:[condition(e.from),...(e.when||[])],effects:[...(e.effects||[]),{field:'location',op:'set',value:ids.get(e.to)}]})}
 for(const [id,loc] of Object.entries(map.actionLocations||{})){const a=p.actions.find(a=>a.id===id);if(!a||edges.has(id))throw Error('unknown action');a.when.push(condition(loc))}
 for(const [id,loc] of Object.entries(map.eventLocations||{})){const e=p.events.find(e=>e.id===id);if(!e)throw Error('unknown event');e.when.push(condition(loc))}
 const reached=new Set([map.start]);for(let i=0;i<ids.size;i++)for(const e of map.edges)if(reached.has(e.from))reached.add(e.to);if(reached.size!==ids.size)throw Error('unreachable location');
 for(const [id,t] of Object.entries(p.templates||{})){const spec=map.entities?.[id];if(!spec)continue;if(!ids.has(spec.start)||Object.hasOwn(t.fields,'location'))throw Error('entity location');t.fields.location={min:0,max:ids.size-1,initial:ids.get(spec.start)};for(const a of p.actions.filter(a=>a.target===id)){if(spec.local!==false){a.spatialLocal=true}}for(const b of t.behaviors||[]){if(b.destination!==undefined){if(!ids.has(b.destination))throw Error('NPC destination');const to=ids.get(b.destination);const from=b.from;if(!ids.has(from)||!map.edges.some(e=>e.from===from&&e.to===b.destination))throw Error('NPC edge');b.entityWhen=[...(b.entityWhen||[]),{field:'location',op:'eq',value:ids.get(from)}];b.effects=[...b.effects,{op:'entityAdd',template:id,attribute:'location',value:to-ids.get(from)}];delete b.destination;delete b.from}}}
 for(const id of Object.keys(map.entities||{}))if(!Object.hasOwn(p.templates||{},id))throw Error('unknown entity template');
 p.spatial=structuredClone(map);return compile(p);
}
export function currentLocation(pack,state){return pack.spatial?.locations[state.values.location]??null}
