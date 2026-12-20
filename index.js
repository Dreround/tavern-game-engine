import {compile,create,legal,step} from './src/engine.mjs';
import {saveGame,loadGame} from './src/save.mjs';
function mount(){
if(document.getElementById('tge-panel'))return;
const panel=document.createElement('section');panel.id='tge-panel';panel.hidden=true;const toggle=document.createElement('button');toggle.id='tge-toggle';toggle.textContent='游戏引擎';toggle.onclick=()=>panel.hidden=!panel.hidden;document.body.append(toggle,panel);
const add=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;panel.append(e);return e};add('h2','游戏引擎 · 模板试玩');const status=add('p','AI编译尚未接入酒馆');const start=add('button','开始末日求生');const save=add('button','存档');const load=add('button','读档');const stats=add('pre','');const actions=add('div','');let p,s,busy=false;
function render(){stats.textContent=JSON.stringify({status:s.status,values:s.values,entities:s.entities,relations:s.relations,events:s.eventState},null,2);actions.replaceChildren(...legal(p,s).map(a=>{const b=document.createElement('button');b.textContent=a.name;b.onclick=()=>run(()=>{s=step(p,s,a.id);render()});return b}))}
async function run(fn){if(busy)return;busy=true;try{await fn()}catch(e){status.textContent=e.message}finally{busy=false}}
start.onclick=()=>run(async()=>{const r=await fetch(new URL('./src/survival.json',import.meta.url));if(!r.ok)throw Error('模板加载失败');p=compile(await r.json());s=create(p);render()});save.onclick=()=>run(async()=>{if(!s)throw Error('无游戏');localStorage.setItem('tge-extension-v4',JSON.stringify(await saveGame(p,s)));status.textContent='已保存'});load.onclick=()=>run(async()=>{const d=await loadGame(JSON.parse(localStorage.getItem('tge-extension-v4')));p=d.pack;s=d.state;render()});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();