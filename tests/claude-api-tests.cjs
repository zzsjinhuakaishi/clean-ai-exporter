/* node tests/claude-api-tests.cjs：真实读取链 + 虚构 HTTP 响应，不访问网站。 */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{webcrypto}=require('node:crypto');
const root=path.resolve(__dirname,'..'),results=[];
function env(mutator){
 let listener,calls=0,dom=0;const url='https://claude.ai/chat/fixture';
 const payload={name:'虚构长对话',current_leaf_message_uuid:'m99',chat_messages:Array.from({length:100},(_,i)=>({uuid:'m'+i,parent_message_uuid:i?'m'+(i-1):'00000000-0000-4000-8000-000000000000',sender:i%2?'assistant':'human',content:[{type:'text',text:'虚构正文'+i}]}))};mutator?.(payload);
 const sandbox={console,URL,Blob,Response,Headers,TextEncoder,TextDecoder,Uint8Array,Uint32Array,AbortController,setTimeout,clearTimeout,crypto:webcrypto,location:{href:url},document:{title:'虚构测试',cookie:'lastActiveOrg=fixture-org',querySelector:()=>null,querySelectorAll:()=>[]},chrome:{runtime:{id:'abcdefghijklmnopabcdefghijklmnop',getURL:p=>'chrome-extension://abcdefghijklmnopabcdefghijklmnop/'+p,onMessage:{addListener:fn=>listener=fn}}},fetch:async(u,o)=>{calls++;assert.ok(u.startsWith('https://claude.ai/api/organizations/fixture-org/chat_conversations/fixture?'));assert.equal(o.credentials,'include');return new Response(JSON.stringify(payload),{status:200,headers:{'Content-Type':'application/json'}});}};
 sandbox.window=sandbox;sandbox.top=sandbox;const context=vm.createContext(sandbox);
 for(const name of ['lib/core.js','lib/markdown.js','lib/network.js','lib/images.js','lib/dom.js','lib/history.js','extractors/claude.js'])vm.runInContext(fs.readFileSync(path.join(root,name),'utf8'),context,{filename:name});
 const A=context.CleanAI;A.ImageCollector=class{async hydrate(){} };
 A.extractors.claude.dom=async ctx=>{dom++;ctx.diag.warn('DOM_PARTIAL');return {title:'虚构局部DOM',messages:Array.from({length:3},()=>({role:'assistant',blocks:[{type:'text',text:'尾部回复'}]}))};};
 vm.runInContext(fs.readFileSync(path.join(root,'content.js'),'utf8'),context,{filename:'content.js'});
 function send(message,page='popup.html'){return new Promise(resolve=>{const accepted=listener({channel:'CLEAN_AI_V1',...message},{id:sandbox.chrome.runtime.id,url:sandbox.chrome.runtime.getURL(page)},resolve);if(accepted===false)resolve(null);});}
 return {A,send,getCalls:()=>calls,getDOM:()=>dom};
}
async function test(name,fn){try{await fn();results.push({name,ok:true});}catch(e){results.push({name,ok:false,error:e.message});}}
(async()=>{
 await test('Claude 根修复贯通 HTTP200→解析→规范化：100条，无 DOM 回退',async()=>{const e=env(),r=await e.send({type:'EXTRACT',jobId:'fixture',expected:{key:'claude',id:'fixture'}});assert.equal(r.ok,true);assert.equal(r.diagnostic.method,'接口');assert.equal(r.conversation.messages.length,100);assert.equal(e.getCalls(),1);assert.equal(e.getDOM(),0);assert.equal(r.completeness.userCount,50);assert.equal(r.completeness.assistantCount,50);assert.equal(r.completeness.needsConfirmation,false);});
 await test('非占位根的缺失父 ID 仍失败，兜底3条触发显式确认',async()=>{const e=env(p=>p.chat_messages[0].parent_message_uuid='real-missing-parent'),r=await e.send({type:'EXTRACT',jobId:'fixture',expected:{key:'claude',id:'fixture'}});assert.equal(r.ok,true);assert.equal(e.getDOM(),1);assert.equal(r.diagnostic.method,'DOM');assert.equal(r.completeness.needsConfirmation,true);assert.equal(r.completeness.notice,'只取到 3 条，可能不完整');assert.equal(r.completeness.userCount,0);assert.ok(r.diagnostic.steps.some(s=>s.code==='CLAUDE_MISSING_PARENT'));assert.ok(!JSON.stringify(r.diagnostic).includes('real-missing-parent'));});
 await test('truncated 响应不会被完整 API 路径的 HTTP200掩盖',async()=>{const e=env(p=>p.chat_messages[30].truncated=true),r=await e.send({type:'EXTRACT',jobId:'fixture',expected:{key:'claude',id:'fixture'}});assert.equal(e.getDOM(),0);assert.equal(r.completeness.needsConfirmation,true);assert.ok(r.diagnostic.warningCodes.includes('API_TRUNCATED'));});
 await test('PDF 执行页可按需读取，而未知扩展页面仍拒绝',async()=>{const e=env();assert.equal(await e.send({type:'PROBE'},'options.html'),null);const r=await e.send({type:'EXTRACT',jobId:'fixture',expected:{key:'claude',id:'fixture'}},'print.html');assert.equal(r.ok,true);});
 await test('读取前切换对话时拒绝，零网络请求',async()=>{const e=env(),r=await e.send({type:'EXTRACT',jobId:'fixture',expected:{key:'claude',id:'other'}});assert.equal(r.ok,false);assert.equal(r.error.code,'NAVIGATED');assert.equal(e.getCalls(),0);});
 await test('空消息在完整调用链中保留100条并提示无法确认完整',async()=>{const e=env(p=>p.chat_messages[15].content=[]),r=await e.send({type:'EXTRACT',jobId:'fixture',expected:{key:'claude',id:'fixture'}});assert.equal(r.ok,true);assert.equal(r.conversation.messages.length,100);assert.equal(r.completeness.needsConfirmation,true);});
 const report={passed:results.filter(r=>r.ok).length,total:results.length,results};console.log(JSON.stringify(report,null,2));process.exitCode=report.passed===report.total?0:1;
})();
