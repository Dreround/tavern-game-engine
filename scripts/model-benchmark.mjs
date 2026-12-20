import{readFileSync,writeFileSync}from 'node:fs';
import{localModel}from '../src/local-model.mjs';
import{benchmarkModel}from '../src/model-benchmark.mjs';
const endpoint=process.env.TGE_ENDPOINT,model=process.env.TGE_MODEL;
if(!endpoint||!model)throw Error('Set TGE_ENDPOINT and TGE_MODEL');
const u=new URL(endpoint);if(!['localhost','127.0.0.1','[::1]'].includes(u.hostname))throw Error('Benchmark accepts loopback endpoints only; use a local tunnel for remote inference.');
const template=JSON.parse(readFileSync(new URL('../src/life.json',import.meta.url),'utf8'));
const report=await benchmarkModel({request:localModel({endpoint,model,structured:process.env.TGE_JSON==='1'}),template,onProgress:e=>console.error(e.stage)});
writeFileSync('model-benchmark-report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));process.exitCode=report.passed?0:1;
