import {compile,replay} from './engine.mjs';
export const SAVE_VERSION=4, ENGINE_VERSION='1';
const canonical=x=>Array.isArray(x)?'['+x.map(canonical).join(',')+']':x!==null&&typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}':JSON.stringify(x);
export async function fingerprint(x){const bytes=new TextEncoder().encode(canonical(x));return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')}
export async function saveGame(pack,state){const body={version:SAVE_VERSION,engine:ENGINE_VERSION,pack,seed:state.seed,history:state.history};return {...body,checksum:await fingerprint(body)}}
export async function loadGame(d){if(!d||typeof d!=='object'||!Array.isArray(d.history)||d.history.length>10000||d.history.some(x=>typeof x!=='string'||x.length>256))throw Error('invalid history');if(d.version!==4||d.engine!==ENGINE_VERSION)throw Error('incompatible save version');const {checksum,...body}=d;if(await fingerprint(body)!==checksum)throw Error('save checksum mismatch');const pack=compile(d.pack),state=replay(pack,d.seed,d.history);return {pack,state}}
