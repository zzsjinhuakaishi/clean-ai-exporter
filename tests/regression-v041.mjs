/* 本轮入口回归：只用虚构页面元数据和模块响应；不调用真实 Chrome/网站。 */
export async function sourceRegression({test,check,equal,host}){
  const A=globalThis.CleanAI,URL1='https://claude.ai/chat/11111111-2222-4333-8444-555555555555',URL2='https://claude.ai/chat/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  async function fake({tabURL=URL1,liveURL=URL1,version=A.VERSION,error=null,pending=null,noURL=false,reply=null,throws=false}={},fn){
    const previous=A.UI,calls=[];A.UI={send:async(id,type)=>{calls.push({id,type});if(throws)throw new A.SafeError('NO_SCRIPT');return reply||{ok:!error,version,route:A.route(liveURL),title:'虚构标题',domMessageCount:0,...(error?{error:{code:error}}:{})};}};
    try{return await fn({calls,diag:new A.Diagnostic('测试'),tab:{id:7,...(noURL?{}:{url:tabURL}),...(pending?{pendingUrl:pending}:{})}});}finally{A.UI=previous;}
  }
  async function fail(promise,code){try{await promise;throw Error('应失败而未失败');}catch(e){equal(e.code,code);}}
  await test('正常 Claude UUID 对话路径、参数和片段均可识别',()=>{for(const suffix of ['','/','?artifact=fixture#end'])equal(A.route(URL1+suffix).key,'claude');});
  await test('源码页不作为对话路由，但有仅限支持站点的正常页入口',()=>{equal(A.route('view-source:'+URL1),null);equal(A.sourceViewTarget('view-source:'+URL1),URL1);equal(A.addressSummary('view-source:'+URL1).kind,'source-view');});
  await test('源码恢复不接受嵌套协议、其他域名、用户信息和假站点',()=>{for(const u of ['view-source:view-source:'+URL1,'view-source:https://evil.example/chat/a','view-source:https://claude.ai.evil.example/chat/a','view-source:https://user:secret@claude.ai/chat/a','view-source:javascript:alert(1)'])equal(A.sourceViewTarget(u),null);});
  await test('源码恢复去除粘贴外围空白，不擅自修写 URL 编码路径',()=>{equal(A.sourceViewTarget('view-source:'+URL1+'\u00a0  '),URL1);equal(A.route(URL1+'%C2%A0'),null);});
  await test('地址诊断隐藏 ID、参数值、片段和不认识的路径',()=>{const d=new A.Diagnostic('Claude');for(const u of [URL1+'?token=PRIVATE_SECRET#PRIVATE_HASH','https://claude.ai/PRIVATE_BODY','view-source:'+URL2])d.address('样例地址类别',u);const text=JSON.stringify(d.snapshot());for(const secret of ['PRIVATE_SECRET','PRIVATE_HASH','PRIVATE_BODY','11111111','aaaaaaaa'])check(!text.includes(secret));check(text.includes('source-view'));});
  await test('标签页快照还在首页，网页已进入对话：先 PROBE 再放行',()=>fake({tabURL:'https://claude.ai/new'},async({calls,diag,tab})=>{const info=await A.Source.resolve(tab,diag);equal(info.route.url,URL1);equal(info.metadataMismatch,true);equal(calls.length,1);equal(calls[0].type,'PROBE');}));
  await test('标签页快照还是旧对话，以网页当前对话为准',()=>fake({tabURL:URL1,liveURL:URL2},async({tab,diag})=>equal((await A.Source.resolve(tab,diag)).route.url,URL2)));
  await test('网址元数据缺失但静态模块有响应时仍可识别',()=>fake({noURL:true},async({tab,diag})=>equal((await A.Source.resolve(tab,diag)).route.url,URL1)));
  await test('源码页零探测零读取，给出独立错误',()=>fake({tabURL:'view-source:'+URL1},async({tab,diag,calls})=>{await fail(A.Source.resolve(tab,diag),'SOURCE_VIEW');equal(calls.length,0);}));
  await test('网页确认仍是首页时不导出，不拿静态 composer 当用户消息',()=>fake({tabURL:'https://claude.ai/new',liveURL:'https://claude.ai/new',error:'UNSUPPORTED'},async({tab,diag,calls})=>{await fail(A.Source.resolve(tab,diag),'UNSUPPORTED');equal(calls.length,1);}));
  await test('正在跳转时不读取旧对话或猜 pendingUrl',()=>fake({pending:URL2},async({tab,diag,calls})=>{await fail(A.Source.resolve(tab,diag),'PAGE_LOADING');equal(calls.length,0);}));
  await test('新版界面连到旧版模块时明确版本不一致',()=>fake({version:'0.4.0'},async({tab,diag})=>{await fail(A.Source.resolve(tab,diag),'VERSION_MISMATCH');equal(diag.snapshot().contentScriptVersion,'0.4.0');}));
  await test('同源约束仍有效，不接受跨平台模块路由',()=>fake({liveURL:'https://grok.com/c/a'},async({tab,diag})=>fail(A.Source.resolve(tab,diag),'NAVIGATED')));
  await test('Google 普通搜索与 GitHub 仓库仍零探测',async()=>{for(const u of ['https://www.google.com/search?q=test','https://github.com/org/repo','https://github.com/copilotevil','https://evil.example/'])await fake({tabURL:u},async({tab,diag,calls})=>{await fail(A.Source.resolve(tab,diag),'UNSUPPORTED');equal(calls.length,0);});});
  await test('模块返回空条数不阻断 API 候选路径',()=>fake({reply:{ok:true,version:A.VERSION,route:A.route(URL1),title:'加载中',domMessageCount:null,domProbeFailed:true}},async({tab,diag})=>{const info=await A.Source.resolve(tab,diag);equal(info.domMessageCount,null);equal(info.domProbeFailed,true);}));
  await test('预览和打印页面的会话绑定不被实时识别覆盖',()=>fake({liveURL:URL2},async({diag})=>fail(A.Source.probe(7,diag,{key:'claude',id:A.route(URL1).id}),'NAVIGATED')));
  await test('不接受未通过本地路由复核的模块返回结构',()=>fake({reply:{ok:true,version:A.VERSION,route:{...A.route(URL1),url:'https://evil.example/chat/a'}}},async({tab,diag})=>fail(A.Source.resolve(tab,diag),'PROBE_SHAPE')));
  await test('只有空网页壳时不会从 composer 生成用户或 AI 消息',()=>{const before=host.innerHTML;try{host.innerHTML='<div id="root"></div><div id="portal-root"></div><div id="static-composer" hidden><textarea disabled placeholder="How can I help you today?"></textarea></div>';equal(A.extractors.claude.candidates().length,0);}finally{host.innerHTML=before;}});
}
