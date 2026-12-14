/* 原创 VM 测试，不联网，不模拟真实登录。检测全部脚本空闲行为和调用时路由。 */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{webcrypto}=require('node:crypto');
const root=path.resolve(__dirname,'..'),manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json'))),results=[];
const urls={claude:'https://claude.ai/chat/a',chatgpt:'https://chatgpt.com/c/a',gemini:'https://gemini.google.com/app/a',grok:'https://grok.com/c/a',deepseek:'https://chat.deepseek.com/a/chat/s/a',kimi:'https://kimi.com/chat/a',qwen:'https://chat.qwen.ai/c/a',doubao:'https://www.doubao.com/chat/a',yuanbao:'https://yuanbao.tencent.com/chat/a',perplexity:'https://www.perplexity.ai/search/a.b',copilot:'https://copilot.microsoft.com/chats/a',poe:'https://poe.com/chat/a',aistudio:'https://aistudio.google.com/prompts/a',notebooklm:'https://notebooklm.google.com/notebook/a',googleai:'https://www.google.com/search?udm=50&q=test',github:'https://github.com/copilot/c/a',m365:'https://m365.cloud.microsoft/chat/a'};
for(const group of manifest.content_scripts){const key=group.js.find(s=>s.startsWith('extractors/')).split('/')[1].replace('.js','');let touches=0,listener;
  try{
    const location={href:new URL(urls[key]).origin+'/'},document={};for(const name of ['title','cookie','body'])Object.defineProperty(document,name,{get(){touches++;return name==='body'?{}:'';}});
    const context={console,crypto:webcrypto,URL,TextEncoder,TextDecoder,Blob,AbortController,Uint8Array,Uint32Array,DataView,Map,Set,Date,Promise,location,document,
      fetch(){touches++;throw Error('no network');},localStorage:{getItem(){touches++;throw Error('no storage');}},setTimeout(){touches++;},setInterval(){touches++;},MutationObserver:class{constructor(){touches++;}},
      chrome:{runtime:{id:'fixture',getURL:p=>'chrome-extension://fixture/'+p,onMessage:{addListener(fn){listener=fn;}}}}};context.window=context;context.top=context;
    vm.createContext(context);for(const file of group.js)vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
    assert.equal(touches,0,'载入不应触发 DOM、凭据、定时器或网络');assert.equal(typeof listener,'function');
    // 消息探测用桩；各真实 DOM 选择器另由浏览器合成 DOM 用例覆盖。
    context.CleanAI.extractors[key].probe=()=>2;
    location.href=urls[key];let response;
    listener({channel:'CLEAN_AI_V1',type:'PROBE'},{id:'fixture',url:'chrome-extension://fixture/popup.html'},r=>response=r);
    assert.equal(response.ok,true);assert.equal(response.route.key,key);assert.equal(response.domMessageCount,2);
    results.push({name:key+'：加载空闲零副作用、站内改址后按需识别（探测桩）',ok:true});
  }catch(e){results.push({name:key+'：空闲与站内改址',ok:false,error:e.message});}
}
const report={passed:results.filter(r=>r.ok).length,total:results.length,results};console.log(JSON.stringify(report,null,2));fs.writeFileSync(path.join(__dirname,'results/activation-results.json'),JSON.stringify(report,null,2));if(report.passed!==report.total)process.exitCode=1;
