export function compile(p){
 if(!p||typeof p.id!=='string'||!p.fields||!Array.isArray(p.actions)||!Array.isArray(p.events))throw Error('invalid package');
 const fields=Object.keys(p.fields);if(fields.some(k=>! /^[a-z][a-z0-9_]*$/i.test(k)||['constructor','prototype'].includes(k)))throw Error('field name');
 for(const f of Object.values(p.fields))if(![f.min,f.max,f.initial].every(Number.isSafeInteger)||f.min>f.initial||f.initial>f.max)throw Error('field bounds');
 const check=x=>{if(!fields.includes(x.field)||!Number.isSafeInteger(x.value))throw Error('invalid reference/value')};
 const conditions=xs=>{if(!Array.isArray(xs))throw Error('conditions');for(const x of xs){check(x);if(!['gte','lte','eq'].includes(x.op))throw Error('condition op')}};
 const effects=xs=>{if(!Array.isArray(xs))throw Error('effects');for(const x of xs){check(x);if(!['add','set'].includes(x.op))throw Error('effect op')}};
 const ids=new Set();for(const a of p.actions){if(typeof a.id!=='string'||ids.has(a.id)||!Number.isInteger(a.hours)||a.hours<1||a.hours>24)throw Error('action');ids.add(a.id);conditions(a.when);effects(a.effects)}
 for(const e of p.events){conditions(e.when);effects(e.effects);if(!Number.isInteger(e.chance)||e.chance<0||e.chance>100)throw Error('chance');if(e.action!==undefined&&!ids.has(e.action))throw Error('event action')}
 conditions(p.win);conditions(p.lose);if(!p.win.length||!p.lose.length||!p.actions.length)throw Error('empty rules');return structuredClone(p)
}
const match=(s,cs)=>cs.every(c=>c.op==='gte'?s[c.field]>=c.value:c.op==='lte'?s[c.field]<=c.value:s[c.field]===c.value);
export function create(p,seed=42){if(!Number.isInteger(seed)||seed<1||seed>4294967295)throw Error('seed');return {seed,rng:seed,values:Object.fromEntries(Object.entries(p.fields).map(([k,v])=>[k,v.initial])),history:[],status:'playing',log:[]}}
export function legal(p,s){return s.status==='playing'?p.actions.filter(a=>match(s.values,a.when)):[]}
export function step(p,old,id){const a=legal(p,old).find(x=>x.id===id);if(!a)throw Error('illegal action');const s=structuredClone(old);const apply=xs=>{for(const x of xs){const f=p.fields[x.field];s.values[x.field]=Math.max(f.min,Math.min(f.max,x.op==='add'?s.values[x.field]+x.value:x.value))}};const rand=()=>{let x=s.rng;x^=x<<13;x^=x>>>17;x^=x<<5;s.rng=x>>>0;return s.rng%100};apply(a.effects);s.log.push(a.name);for(let i=0;i<a.hours;i++){for(const e of p.events)if((e.action===undefined||(i===0&&e.action===id))&&match(s.values,e.when)&&rand()<e.chance){apply(e.effects);if(e.name)s.log.push(e.name)}if(match(s.values,p.lose)){s.status='lost';break}if(match(s.values,p.win)){s.status='won';break}}s.history.push(id);return s}
export function replay(p,seed,history){return history.reduce((s,id)=>step(p,s,id),create(p,seed))}
