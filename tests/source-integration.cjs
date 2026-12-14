/* 实际源码跨上下文测试：真实 Source/Content/Claude 解析；Chrome transport 与 HTTP 是模拟。 */
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{webcrypto}=require('node:crypto');
const root=path.resolve(__dirname,'..'),results=[],URL1='https://claude.ai/chat/11111111-2222-4333-8444-555555555555';
function load(c,file){vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),c,{filename:file});}
function environment({brokenDOM=false,parent='00000000-0000-4000-8000-000000000000'}={}){
 let listener;const calls=[],url=new URL(URL1),doc={title:'SECRET_TITLE',cookie:'lastActiveOrg=test-org',querySelector:()=>null,querySelectorAll:()=>[]};doc.body={querySelectorAll:()=>[]};
 const payload={name:'SECRET_TITLE',current_leaf_message_uuid:'m99',chat_messages:Array.from({length:100},(_,i)=>({uuid:'m'+i,parent_message_uuid:i?'m'+(i-1):parent,sender:i%2?'assistant':'human',content:[...(i%2?[{type:'thinking',thinking:'SECRET_THINKING'}]:[]),{type:'text',text:'SECRET_BODY_'+i}]}))};
 const runtime={id:'abcdefghijklmnopabcdefghijklmnop',getURL:p=>'chrome-extension://abcdefghijklmnopabcdefghijklmnop/'+p,onMessage:{addListener:fn=>listener=fn}};
 const c={console,URL,Response,Blob,Headers,TextEncoder,TextDecoder,Uint8Array,Uint32Array,AbortController,crypto:webcrypto,setTimeout,clearTimeout,location:{href:URL1},document:doc,chrome:{runtime},fetch:async(u,opt)=>{calls.push(u);assert.equal(new URL(u).origin,url.origin);assert.ok(new URL(u).pathname.endsWith('/'+url.pathname.split('/').pop()));return new Response(JSON.stringify(payload),{status:200,headers:{'Content-Type':'application/json'}});}};
 c.window=c;c.top=c;vm.createContext(c);
 for(const f of ['lib/core.js','lib/markdown.js','lib/network.js','lib/images.js','lib/dom.js','lib/history.js','extractors/claude.js','content.js'])load(c,f);
 if(brokenDOM)c.CleanAI.extractors.claude.probe=()=>{throw Error('SECRET_DOM_ERROR');};
 c.CleanAI.extractors.claude.dom=async ctx=>{ctx.diag.warn('DOM_PARTIAL');return {messages:[{role:'assistant',blocks:[{type:'text',text:'仅尾部'}]}]};};
 const u={console,URL,TextEncoder,crypto:webcrypto,setTimeout,clearTimeout};vm.createContext(u);load(u,'lib/core.js');
 function send(tabId,type,extra={}){assert.equal(tabId,7);return new Promise(resolve=>{let resolved=false;const sent=listener({channel:'CLEAN_AI_V1',type,clientVersion:u.CleanAI.VERSION,...extra},{id:runtime.id,url:runtime.getURL('popup.html')},r=>{resolved=true;resolve(JSON.parse(JSON.stringify(r)));});if(sent===false&&!resolved)resolve(null);});}
 u.CleanAI.UI={send};load(u,'ui/source.js');
 return {u,c,calls,send,diag:new u.CleanAI.Diagnostic('未识别')};
}
async function test(name,fn){try{await fn();results.push({name,ok:true});}catch(e){results.push({name,ok:false,error:e.message});}}
(async()=>{
 await test('旧标签快照为/new，实际页面/chat：Source→PROBE→HTTP200→100条双方消息',async()=>{
  const e=environment(),info=await e.u.CleanAI.Source.resolve({id:7,url:'https://claude.ai/new'},e.diag);assert.equal(info.metadataMismatch,true);assert.equal(e.calls.length,0);
  const r=await e.send(7,'EXTRACT',{jobId:'test',expected:info.route});assert.equal(r.ok,true);assert.equal(r.diagnostic.method,'接口');assert.equal(r.conversation.messages.length,100);assert.equal(r.completeness.userCount,50);assert.equal(r.completeness.assistantCount,50);assert.equal(r.completeness.needsConfirmation,false);assert.equal(e.calls.length,1);
 });
 await test('DOM预检异常不阻断接口，仍取得100条；诊断不输出异常正文',async()=>{
  const e=environment({brokenDOM:true}),info=await e.u.CleanAI.Source.resolve({id:7,url:URL1},e.diag);assert.equal(info.domProbeFailed,true);
  const r=await e.send(7,'EXTRACT',{jobId:'test',expected:info.route});assert.equal(r.conversation.messages.length,100);assert.equal(r.diagnostic.method,'接口');assert.ok(!JSON.stringify(e.diag.snapshot()).includes('SECRET_DOM_ERROR'));
 });
 await test('源码页先报独立 SOURCE_VIEW，未访问 Claude 接口',async()=>{
  const e=environment();await assert.rejects(e.u.CleanAI.Source.resolve({id:7,url:'view-source:'+URL1},e.diag),err=>err.code==='SOURCE_VIEW');assert.equal(e.calls.length,0);
 });
 await test('源码壳与当前地址明确为/home时绝不当成对话',async()=>{
  const e=environment();e.c.location.href='https://claude.ai/new';await assert.rejects(e.u.CleanAI.Source.resolve({id:7,url:URL1},e.diag),err=>err.code==='UNSUPPORTED');assert.equal(e.calls.length,0);assert.ok(JSON.stringify(e.diag.snapshot()).includes('home'));
 });
 await test('读取前版本不符立即拒绝，无网络副作用',async()=>{
  const e=environment(),r=await e.send(7,'EXTRACT',{jobId:'test',expected:{key:'claude',id:'test'},clientVersion:'0.4.0'});assert.equal(r.error.code,'VERSION_MISMATCH');assert.equal(e.calls.length,0);
 });
 await test('识别后改了对话，读取必须停止，不串话',async()=>{
  const e=environment(),info=await e.u.CleanAI.Source.resolve({id:7,url:URL1},e.diag);e.c.location.href='https://claude.ai/chat/different';const r=await e.send(7,'EXTRACT',{jobId:'test',expected:info.route});assert.equal(r.error.code,'NAVIGATED');assert.equal(e.calls.length,0);
 });
 await test('仍有真正缺失父节点：DOM残缺状态保留，不靠入口修复冒充完整',async()=>{
  const e=environment({parent:'missing-parent'}),info=await e.u.CleanAI.Source.resolve({id:7,url:URL1},e.diag),r=await e.send(7,'EXTRACT',{jobId:'test',expected:info.route});assert.equal(r.completeness.needsConfirmation,true);assert.equal(r.completeness.notice,'只取到 1 条，可能不完整');assert.equal(r.diagnostic.method,'DOM');
 });
 await test('入口和读取诊断均不含网址、ID、正文、标题、Cookie',async()=>{
  const e=environment(),info=await e.u.CleanAI.Source.resolve({id:7,url:URL1+'?secret=PRIVATE_QUERY'},e.diag),r=await e.send(7,'EXTRACT',{jobId:'test',expected:info.route});const s=JSON.stringify([e.diag.snapshot(),r.diagnostic]);for(const item of ['SECRET_TITLE','SECRET_BODY','SECRET_THINKING','test-org',URL1,'11111111','PRIVATE_QUERY'])assert.ok(!s.includes(item),item);
 });
 await test('切换对话后不返回旧对话的上次读取诊断',async()=>{
  const e=environment(),info=await e.u.CleanAI.Source.resolve({id:7,url:URL1},e.diag);await e.send(7,'EXTRACT',{jobId:'test',expected:info.route});assert.ok((await e.send(7,'DIAGNOSTIC')).diagnostic);e.c.location.href='https://claude.ai/chat/different';assert.equal((await e.send(7,'DIAGNOSTIC')).diagnostic,null);
 });
 const report={passed:results.filter(x=>x.ok).length,total:results.length,results};console.log(JSON.stringify(report,null,2));process.exitCode=report.passed===report.total?0:1;
})();
