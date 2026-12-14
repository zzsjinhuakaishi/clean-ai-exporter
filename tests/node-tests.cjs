/* 可选开发者测试：node tests/node-tests.cjs
 * 只在 Node VM 中提供虚构页面和虚构 fetch，不连接网站，不改任何网页请求。
 * 浏览器加载扩展不需要 Node；这个文件不在 manifest 中，也不会注入网站。
 */
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto');
const root=path.resolve(__dirname,'..'),results=[];
const clone=v=>JSON.parse(JSON.stringify(v));
function environment(url='https://chatgpt.com/c/test'){
 const messages=[];let listener=null;
 const sandbox={console,URL,Blob,Response,Headers,TextEncoder,TextDecoder,Uint8Array,Uint32Array,AbortController,
  setTimeout,clearTimeout,crypto:webcrypto,location:{href:url},document:{title:'虚构测试 - ChatGPT',cookie:'',querySelector:()=>null},
  chrome:{runtime:{id:'abcdefghijklmnopabcdefghijklmnop',getURL:p=>'chrome-extension://abcdefghijklmnopabcdefghijklmnop/'+p,
    onMessage:{addListener:fn=>{listener=fn;}}}},fetch:async(...args)=>{messages.push(args);throw new Error('未提供测试响应');}};
 sandbox.window=sandbox;sandbox.top=sandbox;
 const context=vm.createContext(sandbox);
 const load=p=>vm.runInContext(fs.readFileSync(path.join(root,p),'utf8'),context,{filename:p});
 ['lib/core.js','lib/network.js','lib/images.js'].forEach(load);
 const A=context.CleanAI;
 const ctx=()=>({route:A.route(context.location.href),diag:new A.Diagnostic('ChatGPT'),signal:new AbortController().signal,check(){}});
 const sender={id:sandbox.chrome.runtime.id,url:sandbox.chrome.runtime.getURL('preview.html')};
 return {context,A,ctx,load,messages,sender,getListener:()=>listener};
}
async function test(name,fn){try{await fn();results.push({name,ok:true});}catch(e){results.push({name,ok:false,error:e.message});}}
(async()=>{
 await test('接口仅请求当前 ID，采用 include／same-origin／拒绝重定向',async()=>{
  const e=environment();let request;
  e.context.fetch=async(url,options)=>{request={url,options};return new Response('{"ok":true}',{status:200,headers:{'Content-Type':'application/json'}});};
  const result=await e.A.Network.request(e.ctx(),'chatgptConversation',{token:'LOCAL_FIXTURE_TOKEN'});
  assert.equal(result.ok,true);assert.equal(request.url,'https://chatgpt.com/backend-api/conversation/test');
  assert.equal(request.options.credentials,'include');assert.equal(request.options.mode,'same-origin');assert.equal(request.options.redirect,'error');
  assert.equal(request.options.headers.Authorization,'Bearer LOCAL_FIXTURE_TOKEN');
  for(const h of ['Origin','Referer','Cookie','oai-device-id'])assert.equal(request.options.headers[h],undefined);
 });
 await test('HTTP 401 保留状态码但不读取或泄漏响应正文',async()=>{
  const e=environment();e.context.fetch=async()=>new Response('SECRET_RESPONSE_BODY',{status:401});
  try{await e.A.Network.request(e.ctx(),'chatgptSession');assert.fail('应当失败');}catch(error){assert.equal(error.code,'HTTP');assert.equal(error.http,401);assert.ok(!JSON.stringify(error).includes('SECRET_RESPONSE_BODY'));}
 });
 await test('非 JSON 响应按解析失败处理，不泄漏响应文本',async()=>{
  const e=environment();e.context.fetch=async()=>new Response('SECRET_LOGIN_HTML',{status:200});
  try{await e.A.Network.request(e.ctx(),'chatgptSession');assert.fail('应当失败');}catch(error){assert.equal(error.code,'BAD_JSON');assert.equal(error.http,200);assert.ok(!JSON.stringify(error).includes('SECRET_LOGIN_HTML'));}
 });
 await test('跨源图片在 fetch 之前拒绝',async()=>{
  const e=environment(),c=e.ctx();c.allowedImageURLs=new Set(['https://outside.example/a.png']);let calls=0;e.context.fetch=async()=>{calls++;};
  await assert.rejects(e.A.Network.request(c,'image',{url:'https://outside.example/a.png'}),x=>x.code==='BAD_ORIGIN');assert.equal(calls,0);
 });
 await test('伪装成图片的 HTML 不被内嵌',async()=>{
  const e=environment(),c=e.ctx(),url='https://chatgpt.com/test.png';c.allowedImageURLs=new Set([url]);
  e.context.fetch=async()=>new Response('<html>fake</html>',{headers:{'Content-Type':'text/html'}});
  await assert.rejects(e.A.Network.request(c,'image',{url}),x=>x.code==='IMAGE_TYPE');
 });
 await test('响应体实际超限时拒绝，不能只信 Content-Length',async()=>{
  const e=environment(),c=e.ctx(),url='https://chatgpt.com/test.png';c.allowedImageURLs=new Set([url]);
  e.context.fetch=async()=>new Response(new Uint8Array(4*1024*1024+1),{headers:{'Content-Type':'image/png','Content-Length':'8'}});
  await assert.rejects(e.A.Network.request(c,'image',{url}),x=>x.code==='TOO_LARGE');
 });
 await test('已取消的读取在发请求前终止',async()=>{
  const e=environment(),c=e.ctx();let calls=0;c.check=()=>{throw new e.A.SafeError('CANCELLED');};e.context.fetch=async()=>{calls++;};
  await assert.rejects(e.A.Network.request(c,'chatgptSession'),x=>x.code==='CANCELLED');assert.equal(calls,0);
 });
 await test('内容脚本加载与 PROBE 不读取对话、不发请求',async()=>{
  const e=environment();let extracts=0;e.A.extractors.chatgpt={probe:()=>2,api:async()=>{extracts++;},dom:async()=>{extracts++;}};
  e.load('content.js');assert.equal(extracts,0);let result;
  e.getListener()({channel:'CLEAN_AI_V1',type:'PROBE'},e.sender,r=>{result=r;});assert.equal(result.ok,true);assert.equal(result.domMessageCount,2);assert.equal(extracts,0);assert.equal(e.messages.length,0);
 });
 await test('拒绝普通网页、其他扩展、非预览页的运行时消息',async()=>{
  const e=environment();e.A.extractors.chatgpt={probe:()=>2};e.load('content.js');let replies=0;
  for(const sender of [{id:e.sender.id,url:'https://chatgpt.com/c/test'},{id:'other',url:e.sender.url},{id:e.sender.id,url:e.context.chrome.runtime.getURL('tests/offline.html')}]){
   assert.equal(e.getListener()({channel:'CLEAN_AI_V1',type:'PROBE'},sender,()=>{replies++;}),false);
  }assert.equal(replies,0);
 });
 await test('接口失败自动回退 DOM，诊断包含失败阶段和 HTTP 状态',async()=>{
  const e=environment();e.context.fetch=async()=>new Response('PRIVATE_SERVER_BODY',{status:403});
  e.A.extractors.chatgpt={probe:()=>2,api:c=>c.diag.step('读取接口','接口',()=>e.A.Network.request(c,'chatgptSession')),
   dom:async()=>({title:'PRIVATE_TITLE',messages:[{role:'user',blocks:[{type:'text',text:'PRIVATE_BODY'}]},{role:'assistant',blocks:[{type:'text',text:'测试回答'}]}]})};
  e.load('content.js');const result=await new Promise(resolve=>e.getListener()({channel:'CLEAN_AI_V1',type:'EXTRACT',jobId:'fixture',expected:{key:'chatgpt',id:'test'},options:{}},e.sender,resolve));
  assert.equal(result.ok,true);assert.equal(result.diagnostic.method,'DOM');assert.equal(result.conversation.messages.length,2);
  assert.ok(result.diagnostic.steps.some(s=>s.http===403&&s.status==='失败'));assert.ok(!/PRIVATE_TITLE|PRIVATE_BODY|PRIVATE_SERVER_BODY/.test(JSON.stringify(result.diagnostic)));
 });
 await test('对话 ID 不符时停止，不访问接口或 DOM',async()=>{
  const e=environment();let calls=0;e.A.extractors.chatgpt={probe:()=>2,api:async()=>{calls++;},dom:async()=>{calls++;}};
  e.load('content.js');const result=await new Promise(resolve=>e.getListener()({channel:'CLEAN_AI_V1',type:'EXTRACT',jobId:'fixture',expected:{key:'chatgpt',id:'different'}},e.sender,resolve));
  assert.equal(result.ok,false);assert.equal(result.error.code,'NAVIGATED');assert.equal(calls,0);
 });
 await test('统一格式不夹带原始 token、内部 DOM 或任意顶层字段',()=>{
  const e=environment(),raw={title:'样例',token:'LOCAL_SECRET',messages:[{role:'assistant',secret:'LOCAL_SECRET',blocks:[{type:'text',text:'内容',_element:{},token:'LOCAL_SECRET'}]}]};
  const result=e.A.normalize(raw,e.A.route(e.context.location.href));assert.ok(!/LOCAL_SECRET|_element|token/.test(JSON.stringify(result)));
  assert.deepEqual(Object.keys(clone(result)),['platform','title','url','exportedAt','messages']);
 });
 const output={passed:results.filter(r=>r.ok).length,total:results.length,results};console.log(JSON.stringify(output,null,2));process.exitCode=output.passed===output.total?0:1;
})();
