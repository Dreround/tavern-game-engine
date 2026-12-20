import{compile,create,step,assertInventory}from './engine.mjs';
export function extend(pack,state,patch){
 if(state.status!=='playing')throw Error('game not active');
 if(!patch||typeof patch!=='object'||Array.isArray(patch)||Object.keys(patch).some(k=>!['fields','actions','events','templates','relations','updates'].includes(k)))throw Error('patch shape');
 const next=structuredClone(pack),s=structuredClone(state);
 for(const key of ['fields','templates','relations']){const entries=patch[key]??{};if(!entries||typeof entries!=='object'||Array.isArray(entries)||Object.keys(entries).length>20)throw Error('patch map');next[key]??={};for(const [id,value] of Object.entries(entries)){if(!/^[a-z][a-z0-9_]*$/i.test(id)||['constructor','prototype'].includes(id)||Object.hasOwn(next[key],id))throw Error('duplicate or invalid '+id);next[key][id]=structuredClone(value);if(key==='fields')s.values[id]=value.initial}}
 for(const key of ['actions','events']){const entries=patch[key]??[];if(!Array.isArray(entries)||entries.length>20)throw Error('patch list');for(const item of entries){if(!item.id||next[key].some(x=>x.id===item.id))throw Error('duplicate or missing id');next[key].push(structuredClone(item))}}
 const updates=patch.updates??[];if(!Array.isArray(updates)||updates.length>20)throw Error('updates');
 for(const u of updates){if(!['actions','events'].includes(u.kind)||typeof u.id!=='string'||!u.changes||Array.isArray(u.changes)||typeof u.changes!=='object')throw Error('update shape');const item=next[u.kind].find(x=>x.id===u.id);if(!item)throw Error('unknown update id');const allowed=u.kind==='actions'?['name','hours','when','effects']:['name','chance','when','effects','cooldown','maxTriggers'];for(const [k,v] of Object.entries(u.changes)){if(!allowed.includes(k))throw Error('update key');item[k]=structuredClone(v)}}
 const checked=compile(next);assertInventory(checked,s);return {pack:checked,state:s};
}
export function replayVersions(initial,seed,journal){
 let pack=compile(initial),state=create(pack,seed);
 for(const entry of journal){if(entry.type==='action')state=step(pack,state,entry.id);else if(entry.type==='patch')({pack,state}=extend(pack,state,entry.patch));else throw Error('journal entry')}
 return {pack,state};
}

export function rollbackVersion(initial,seed,journal){const i=journal.findLastIndex(e=>e.type==='patch');if(i<0)throw Error('no patch');const kept=structuredClone(journal.slice(0,i));return {...replayVersions(initial,seed,kept),journal:kept,discarded:journal.length-i};}
