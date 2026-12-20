import{compile,create,step}from './engine.mjs';
export function extend(pack,state,patch){
 if(state.status!=='playing')throw Error('game not active');
 if(!patch||typeof patch!=='object'||Array.isArray(patch)||Object.keys(patch).some(k=>!['fields','actions','events','templates','relations'].includes(k)))throw Error('patch shape');
 const next=structuredClone(pack),s=structuredClone(state);
 for(const key of ['fields','templates','relations']){const entries=patch[key]??{};if(!entries||typeof entries!=='object'||Array.isArray(entries)||Object.keys(entries).length>20)throw Error('patch map');next[key]??={};for(const [id,value] of Object.entries(entries)){if(!/^[a-z][a-z0-9_]*$/i.test(id)||['constructor','prototype'].includes(id)||Object.hasOwn(next[key],id))throw Error('duplicate or invalid '+id);next[key][id]=structuredClone(value);if(key==='fields')s.values[id]=value.initial}}
 for(const key of ['actions','events']){const entries=patch[key]??[];if(!Array.isArray(entries)||entries.length>20)throw Error('patch list');for(const item of entries){if(!item.id||next[key].some(x=>x.id===item.id))throw Error('duplicate or missing id');next[key].push(structuredClone(item))}}
 return {pack:compile(next),state:s};
}
export function replayVersions(initial,seed,journal){
 let pack=compile(initial),state=create(pack,seed);
 for(const entry of journal){if(entry.type==='action')state=step(pack,state,entry.id);else if(entry.type==='patch')({pack,state}=extend(pack,state,entry.patch));else throw Error('journal entry')}
 return {pack,state};
}
