/* 仅响应本扩展弹窗／预览页的显式请求。加载脚本本身不抓取、不联网。 */
(() => {
  'use strict';
  const A=globalThis.CleanAI;if(globalThis.__cleanAIInstalled||window.top!==window)return;
  globalThis.__cleanAIInstalled=true;
  const MODULE_VERSION='0.5.0';
  let running=null,lastDiagnostic=null,lastRoute=null;
  function trusted(sender){
    if(sender.id!==chrome.runtime.id||!sender.url)return false;
    try{const u=new URL(sender.url);return sender.url.startsWith(chrome.runtime.getURL(''))&&['/popup.html','/preview.html','/print.html'].includes(u.pathname);}catch{return false;}
  }
  function metadata(){
    const route=A.route(location.href),extractor=A.getExtractor(route);
    const diag=new A.Diagnostic(route?.platform||A.platformForURL(location.href));
    diag.address('网页读取模块当前地址类别',location.href);
    diag.measure('核对网页读取模块','页面',{contentRouteMatched:!!route,hasExtractor:!!extractor,coworkRoute:route?.surface==='cowork',domOnly:route?.domOnly===true});
    if(!route||!extractor)return {ok:false,version:MODULE_VERSION,address:A.addressSummary(location.href),diagnostic:diag.snapshot(),error:{code:'UNSUPPORTED',message:new A.SafeError('UNSUPPORTED').message}};
    let count=null,domProbeFailed=false;
    try{count=extractor.probe();if(extractor.inspect)diag.measure('检查当前消息结构（不含正文）','DOM',extractor.inspect());}catch(raw){domProbeFailed=true;const e=A.safeError(raw);diag.add('预检页面消息数量','DOM','失败','DOM_PROBE_FAILED',null,e.frames);}
    if(route.ephemeral&&!count)return {ok:false,version:MODULE_VERSION,address:A.addressSummary(location.href),diagnostic:diag.snapshot(),error:{code:'NO_DOM',message:new A.SafeError('NO_DOM').message}};
    return {ok:true,version:MODULE_VERSION,address:A.addressSummary(location.href),route,title:extractor.title?extractor.title():A.pageTitle(route.platform),domMessageCount:count,domProbeFailed,diagnostic:diag.snapshot()};
  }
  async function run(message){
    if(running)throw new A.SafeError('BUSY');
    const route=A.route(location.href);A.assert(A.getExtractor(route),'UNSUPPORTED');
    A.assert(route.key===message.expected?.key&&route.id===message.expected?.id&&(!message.expected?.origin||route.origin===message.expected.origin),'NAVIGATED');
    const diag=new A.Diagnostic(route.platform),controller=new AbortController();
    running={jobId:message.jobId,controller,diag};
    const ctx={route,diag,signal:controller.signal,options:{loadHistory:message.options?.loadHistory===true},
      check(){if(controller.signal.aborted)throw new A.SafeError('CANCELLED');if(!A.sameRoute(route,A.route(location.href)))throw new A.SafeError('NAVIGATED');}};
    ctx.images=new A.ImageCollector(ctx);let method='未完成';
    try{
      ctx.check();if(route.ephemeral)diag.warn('EPHEMERAL');diag.add('取得当前对话 ID','页面','成功');diag.measure('选择对话读取策略','页面',{coworkRoute:route.surface==='cowork',domOnly:route.domOnly===true});
      if(document.querySelector('[data-testid="stop-button"],button[aria-label="Stop generating"],button[aria-label="停止生成"],button[aria-label="停止回答"]'))diag.warn('STREAMING');
      const extractor=A.getExtractor(route);let raw=null;
      if(extractor.api&&!message.options?.forceDOM&&!extractor.preferDOM&&!route.domOnly){
        try{method='接口';raw=await extractor.api(ctx);}
        catch(error){const e=A.safeError(error);if(['CANCELLED','NAVIGATED'].includes(e.code))throw e;
          diag.add('接口失败，转为 DOM 读取','DOM','开始');}
      }else diag.add('按平台策略或用户选择使用 DOM','DOM','开始');
      if(!raw){ctx.check();method='DOM';raw=await diag.step('识别并读取页面消息','DOM',()=>extractor.dom(ctx));}
      if(method==='接口')await diag.step('处理当前分支的图片','接口',()=>ctx.images.hydrate(raw.messages));
      ctx.check();const conversation=await diag.step('校验统一导出格式',method,async()=>A.normalize(raw,route));
      const bytes=new TextEncoder().encode(JSON.stringify(conversation)).length;
      A.assert(bytes<=A.LIMITS.maxTransferBytes,'TOO_LARGE');
      diag.add('准备本地预览数据',method,'成功','',null,[],conversation.messages.length);
      if(raw.messages.length!==conversation.messages.length)diag.warn('EMPTY_MESSAGE');
      if(!conversation.messages.some(m=>m.role==='user')||!conversation.messages.some(m=>m.role==='assistant'))diag.warn('ROLE_MISSING');
      const completeness=A.captureAssessment(raw,conversation,method,diag.data.warningCodes);
      diag.measure('核对取得的双方消息数量',method,{userCount:completeness.userCount,assistantCount:completeness.assistantCount});
      lastDiagnostic=diag.finish(method,conversation.messages.length);lastRoute=route;
      return {ok:true,conversation,completeness,diagnostic:lastDiagnostic,warnings:lastDiagnostic.warningCodes.map(code=>A.warningText[code]).filter(Boolean)};
    }catch(raw){
      const e=A.safeError(raw);diag.add('结束本次读取',method,'失败',e.code,e.http,e.frames);
      lastDiagnostic=diag.finish(method,0);lastRoute=route;
      return {ok:false,error:{code:e.code,message:e.message,http:e.http},diagnostic:lastDiagnostic};
    }finally{running=null;}
  }
  chrome.runtime.onMessage.addListener((message,sender,respond)=>{
    if(!trusted(sender)||!message||message.channel!=='CLEAN_AI_V1')return false;
    if(A.VERSION!==MODULE_VERSION||(message.clientVersion&&message.clientVersion!==MODULE_VERSION)){
      respond({ok:false,version:MODULE_VERSION,error:{code:'VERSION_MISMATCH',message:new A.SafeError('VERSION_MISMATCH').message}});return false;
    }
    if(message.type==='PROBE'){try{respond(metadata());}catch(e){respond({ok:false,version:MODULE_VERSION,error:{code:'INTERNAL',message:new A.SafeError('INTERNAL').message}});}return false;}
    if(message.type==='DIAGNOSTIC'){
      if(message.jobId&&message.jobId!==running?.jobId){respond({ok:true,diagnostic:null});return false;}
      respond({ok:true,diagnostic:running?.diag.snapshot()||(A.sameRoute(lastRoute,A.route(location.href))?lastDiagnostic:null)});return false;}
    if(message.type==='CANCEL'){
      if(running?.jobId===message.jobId)running.controller.abort();respond({ok:true});return false;
    }
    if(message.type==='EXTRACT'&&typeof message.jobId==='string'&&message.jobId.length<=100){
      run(message).then(respond).catch(raw=>{const e=A.safeError(raw);respond({ok:false,error:{code:e.code,message:e.message}});});return true;
    }
    return false;
  });
})();
