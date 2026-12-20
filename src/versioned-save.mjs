import{replayVersions,extend}from './upgrade.mjs';
import{legal,step}from './engine.mjs';
export function validateUpgrade(initial,seed,journal,patch,{runs=12,maxSteps=200}={}){
 if(!Number.isInteger(runs)||runs<1||runs>100||!Number.isInteger(maxSteps)||maxSteps<1||maxSteps>1000)throw Error('test budget');
 const old=replayVersions(initial,seed,journal),candidate=extend(old.pack,old.state,patch);
 let wins=0,losses=0;for(let i=0;i<runs;i++){let s=structuredClone(candidate.state);for(let j=0;j<maxSteps&&s.status==='playing';j++){const actions=legal(candidate.pack,s);if(!actions.length)throw Error('deadlock');s=step(candidate.pack,s,actions[(i+j)%actions.length].id)}if(s.status==='playing')throw Error('simulation budget exceeded');if(s.status==='won')wins++;else losses++}
 return {...candidate,journal:[...structuredClone(journal),{type:'patch',patch:structuredClone(patch)}],report:{runs,wins,losses}};
}
const canonical=x=>Array.isArray(x)?'['+x.map(canonical).join(',')+']':x&&typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}':JSON.stringify(x);
async function digest(x){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical(x))))).map(x=>x.toString(16).padStart(2,'0')).join('')}
export async function saveVersioned(initial,seed,journal){const body=structuredClone({version:5,engine:'1',initial,seed,journal});if(body.journal.length>10000||JSON.stringify(body).length>2000000)throw Error('save size');replayVersions(body.initial,seed,body.journal);return {...body,checksum:await digest(body)}}
export async function loadVersioned(input){const d=structuredClone(input);if(!d||d.version!==5||d.engine!=='1'||!Array.isArray(d.journal)||d.journal.length>10000||JSON.stringify(d).length>2100000)throw Error('save format');const {checksum,...body}=d;if(await digest(body)!==checksum)throw Error('checksum');return {...replayVersions(body.initial,body.seed,body.journal),initial:body.initial,seed:body.seed,journal:body.journal}}
