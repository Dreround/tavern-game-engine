import {mountStudio} from './src/tt-studio.mjs';
import {ttRequest} from './src/tt-local.mjs';
import {gameView,renderGame} from './src/game-view.mjs';
import {integratedSurvival} from './src/integrated-survival.mjs';
import {questView} from './src/quest.mjs';
import {inventoryView} from './src/inventory.mjs';
import {currentLocation} from './src/spatial.mjs';
import {compile,create,legal,step} from './src/engine.mjs';
import {saveVersioned,loadVersioned} from './src/versioned-save.mjs';
import {rollbackVersion} from './src/upgrade.mjs';
import {resolveIntent,executeIntent,narrate} from './src/runtime-ai.mjs';
import {generatePatch} from './src/patch-compiler.mjs';
import {compileWorld} from './src/compiler.mjs';
import {localModel} from './src/local-model.mjs';
import {cachedRequest,clearCompileCache} from './src/compile-cache.mjs';
import {prepareSource} from './src/source-preparation.mjs';
import {collectWorldSource} from './src/world-source.mjs';
import {selectGenre} from './src/genre.mjs';
export function mount(){
 if(document.getElementById('tge-panel'))return;
 const panel=document.createElement('section');panel.id='tge-panel';panel.hidden=true;const toggle=document.createElement('button');toggle.id='tge-toggle';toggle.textContent='游戏引擎';toggle.onclick=()=>panel.hidden=!panel.hidden;document.body.append(toggle,panel);
 const add=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;panel.append(e);return e};
 add('h2','游戏引擎 · 实验版');const status=add('p','使用当前角色生成游戏');const preference=add('textarea','');preference.placeholder='玩法提示词（可选）';preference.maxLength=2000;
 const native=!!globalThis.__TAURITAVERN__?.api?.extension?.store;
 const endpoint=add('input','');endpoint.placeholder='本地模型接口 URL';endpoint.value=localStorage.getItem('tge-local-endpoint')||'http://127.0.0.1:8000/v1/chat/completions';const model=add('input','');model.placeholder='本地模型名称';model.value=localStorage.getItem('tge-local-model')||'';const diagnose=add('button','测试本地模型');const requestLocal=()=>{if(native)return ttRequest;const request=localModel({endpoint:endpoint.value,model:model.value});localStorage.setItem('tge-local-endpoint',endpoint.value);localStorage.setItem('tge-local-model',model.value);return request};
 if(native){endpoint.hidden=model.hidden=true;mountStudio(toggle,panel);const close=add('button','返回游戏工坊');close.onclick=()=>toggle.click()}
 const cacheEnabled=add('input','');cacheEnabled.type='checkbox';cacheEnabled.checked=true;add('span','复用编译缓存');const clearCache=add('button','清除当前模型编译缓存');const cacheScope=()=>JSON.stringify([endpoint.value,model.value,'compiler-1']);clearCache.onclick=()=>{if(!busy){clearCompileCache(localStorage,cacheScope());status.textContent='编译缓存已清除'}};
 const extraBooks=add('input','');extraBooks.placeholder='额外世界书名称（逗号分隔，可选）';
 const integrated=add('button','医疗救援参考游戏'),start=add('button','开始末日求生'),generate=add('button','一键生成'),cancel=add('button','取消编译'),save=add('button','存档'),load=add('button','读档');
 const mode=add('button','进入设计模式'),design=add('textarea',''),upgrade=add('button','应用玩法扩展');design.placeholder='例如：探索医院时触发救援任务';design.maxLength=2000;design.hidden=upgrade.hidden=true;
 const rollback=add('button','回滚最近规则版本');rollback.hidden=true;
 const intent=add('textarea','');intent.placeholder='描述你要执行的单一行动';intent.maxLength=2000;const send=add('button','执行自然语言行动'),story=add('pre','');
 const actions=add('div','');actions.className='tge-game';const debug=add('details','');const summary=document.createElement('summary');summary.textContent='开发调试与编译报告';debug.append(summary);const report=add('pre',''),stats=add('pre',''),versions=add('pre','');debug.append(report,stats,versions);let p,s,initial,journal=[],controller,busy=false,designMode=false;
 const context=()=>globalThis.SillyTavern?.getContext();
 const key=()=>{const c=context();const chat=c?.chatId??c?.getCurrentChatId?.();if(chat==null||chat==='')return null;return 'tge-v5:'+JSON.stringify([c?.groupId??null,c?.characterId??null,chat])};
 let active=key(),epoch=0;const sessions=new Map();
 function sync(){const next=key();if(next===active)return;controller?.abort();epoch++;if(active&&s)sessions.set(active,{p,s,initial,journal});active=next;const cached=sessions.get(active);({p,s,initial,journal} = cached||{p:undefined,s:undefined,initial:undefined,journal:[]});story.textContent='';report.textContent='';intent.value='';designMode=false;design.hidden=upgrade.hidden=rollback.hidden=true;mode.textContent='进入设计模式';if(s)render();else{stats.textContent='';versions.textContent='';actions.replaceChildren()}status.textContent=active?'聊天已切换':'请先选择聊天'}
 const guard=(token)=>{sync();if(token!==epoch||!active)throw Error('聊天已切换或未选择聊天')};
 setInterval(sync,500);
 const ctx=context();if(ctx?.eventSource?.on&&ctx?.eventTypes?.CHAT_CHANGED)ctx.eventSource.on(ctx.eventTypes.CHAT_CHANGED,sync);
 function init(pack){story.textContent='';report.textContent='';initial=structuredClone(pack);p=pack;s=create(p);journal=[];render()}
 function render(){stats.textContent=JSON.stringify({status:s.status,location:currentLocation(p,s)?.name,quests:questView(p,s),inventory:inventoryView(p,s),values:s.values,entities:s.entities,relations:s.relations,events:s.eventState},null,2);versions.textContent='规则版本 '+(1+journal.filter(e=>e.type==='patch').length);const renderedEpoch=epoch;renderGame(actions,gameView(p,s),id=>run(()=>{guard(renderedEpoch);if(designMode)return;s=step(p,s,id);journal.push({type:'action',id});render()}),designMode)} 
 async function run(fn){sync();if(busy)return;if(!active){status.textContent='请先选择聊天';return}busy=true;const token=epoch;try{await fn(token)}catch(e){status.textContent=e.message}finally{busy=false}}
 mode.onclick=()=>{sync();if(busy||!active)return;designMode=!designMode;design.hidden=upgrade.hidden=rollback.hidden=!designMode;mode.textContent=designMode?'返回游戏模式':'进入设计模式';if(s)render()};
 cancel.onclick=()=>controller?.abort();
 diagnose.onclick=()=>run(async token=>{controller=new AbortController();try{const d=await requestLocal()([{role:'user',content:'Return only JSON {"value":7}'}],{signal:controller.signal,maxTokens:64});guard(token);if(d?.value!==7)throw Error('模型结构化输出测试失败');status.textContent='本地模型连接及JSON测试通过'}finally{controller=null}});
 send.onclick=()=>run(async(token)=>{if(designMode||!s)throw Error('请先开始游戏并返回游戏模式');const request=requestLocal();controller=new AbortController();try{const result=await resolveIntent({pack:p,state:s,input:intent.value,request,signal:controller.signal});guard(token);if(controller.signal.aborted)throw Error('cancelled');if(result.kind!=='action'){status.textContent=result.message;return}const r=executeIntent(p,s,result.id);s=r.state;journal.push({type:'action',id:result.id});intent.value='';render();story.textContent=JSON.stringify(r.facts,null,2);const settled=s;narrate({facts:r.facts,request,signal:controller.signal}).then(text=>{if(epoch===token&&s===settled)story.textContent=text+'\n\n'+JSON.stringify(r.facts,null,2)});status.textContent='行动已结算'}finally{controller=null}});
 generate.onclick=()=>run(async(token)=>{const ctx=context(),baseRequest=requestLocal(),pref=preference.value;let hits=0;const request=cacheEnabled.checked?cachedRequest({request:baseRequest,storage:localStorage,namespace:cacheScope(),onHit:()=>hits++}):baseRequest;controller=new AbortController();try{const {source}=await collectWorldSource(ctx,{extraNames:extraBooks.value.split(/[,，]/).map(x=>x.trim()).filter(Boolean),signal:controller.signal});guard(token);const prepared=await prepareSource({source,request,signal:controller.signal,onProgress:e=>status.textContent=e.detail});const selection=await selectGenre({source:prepared.source,preference:pref,request,signal:controller.signal});const r=await fetch(new URL('./src/'+selection.genre+'.json',import.meta.url));if(!r.ok)throw Error('模板加载失败');const result=await compileWorld({source:prepared.source,preference:pref,template:await r.json(),request,signal:controller.signal,onProgress:e=>status.textContent=e.detail});if(controller.signal.aborted)throw Error('cancelled');guard(token);if(result.report.status==='ready'&&!selection.fallback)init(result.pack);report.textContent=JSON.stringify({...result.report,cacheHits:hits},null,2);status.textContent=(result.fallback||selection.fallback)?'部分回退，未发布':result.report.status==='warning'?'存在质量警告，未发布':'生成完成（自动评价通过）'}finally{controller=null}});
 upgrade.onclick=()=>run(async(token)=>{if(!designMode||!s)throw Error('请先开始游戏并进入设计模式');const scope=key();controller=new AbortController();try{const result=await generatePatch({initial,seed:s.seed,journal,instruction:design.value,request:requestLocal(),signal:controller.signal,onProgress:e=>status.textContent=e.stage+' '+(e.attempt||'')+' '+(e.error||'')});if(controller.signal.aborted||scope!==key())throw Error('取消或聊天已切换');guard(token);report.textContent='';p=result.pack;s=result.state;journal=result.journal;render();status.textContent='扩展成功：'+result.report.runs+'局模拟通过'}finally{controller=null}});
 rollback.onclick=()=>run(()=>{if(!designMode||!s)throw Error('请进入设计模式');if(!globalThis.confirm('回滚将撤销最近一次规则修改及其后所有行动，是否继续？'))return;const r=rollbackVersion(initial,s.seed,journal);report.textContent='';p=r.pack;s=r.state;journal=r.journal;render();status.textContent='已回滚，撤销 '+r.discarded+' 条记录'});
 integrated.onclick=()=>run(token=>{guard(token);init(compile(integratedSurvival()));status.textContent='医疗救援参考游戏已启动'});
 start.onclick=()=>run(async(token)=>{const r=await fetch(new URL('./src/survival.json',import.meta.url));if(!r.ok)throw Error('模板加载失败');const pack=compile(await r.json());guard(token);init(pack)});
 save.onclick=()=>run(async(token)=>{if(!s)throw Error('无游戏');const scope=key();const d=await saveVersioned(initial,s.seed,journal);if(scope!==key())throw Error('聊天已切换');guard(token);localStorage.setItem(scope,JSON.stringify(d));status.textContent='V5 已保存'});
 load.onclick=()=>run(async(token)=>{const scope=key(),raw=localStorage.getItem(scope);let d;if(raw)d=await loadVersioned(JSON.parse(raw));else{throw Error('当前聊天无V5存档；旧V4存档保留，暂不自动迁移')}if(scope!==key())throw Error('聊天已切换');guard(token);report.textContent='';p=d.pack;s=d.state;initial=d.initial;journal=d.journal;render();status.textContent='V5 已读取'});
}
if(!globalThis.__TAURITAVERN__ && document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else if(!globalThis.__TAURITAVERN__)mount();
