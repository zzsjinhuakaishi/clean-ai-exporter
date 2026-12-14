/* 只在用户打开弹窗或导出时运行。实时核对顶层页面；不读取凭据、不发网络。 */
(() => {
  'use strict';
  const A=globalThis.CleanAI;
  async function once(tabId){
    let timer;
    try{return await Promise.race([
      A.UI.send(tabId,'PROBE'),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(new A.SafeError('NO_SCRIPT')),2500);})
    ]);}finally{clearTimeout(timer);}
  }
  function validRoute(route){
    if(!route||typeof route.url!=='string')return null;
    const checked=A.route(route.url);
    return checked&&A.sameRoute(checked,route)&&checked.platform===route.platform?checked:null;
  }
  async function probe(tabId,diag,expected=null){
    A.assert(Number.isInteger(tabId)&&tabId>0,'NO_ID');
    let info=null;
    // 有界等待静态脚本 document_idle；不是常驻轮询，不注入任何脚本。
    for(let attempt=0;attempt<3;attempt++){
      try{info=await once(tabId);if(!info)throw new A.SafeError('NO_SCRIPT');break;}
      catch(raw){const e=A.safeError(raw);if(e.code!=='NO_SCRIPT'||attempt===2)throw e;await A.wait(250*(attempt+1));}
    }
    const version=typeof info.version==='string'&&/^\d{1,3}\.\d{1,3}\.\d{1,3}(?:\.\d{1,5})?$/.test(info.version)?info.version:null;
    if(version)diag.data.contentScriptVersion=version;
    diag.measure('核对界面与网页模块版本','页面',{versionMatches:version===A.VERSION});
    // 旧模块的失败响应可能没有版本；保留其明确错误，不把它误报成首页。
    if(version!==null)A.assert(version===A.VERSION,'VERSION_MISMATCH');
    if(info.address)diag.addressInfo('网页读取模块报告的地址类别',info.address);
    if(!info.ok){
      diag.add('网页模块未确认对话','页面','失败',info.error?.code||'PROBE_SHAPE');
      throw new A.SafeError(info.error?.code||'PROBE_SHAPE',info.error?.http);
    }
    A.assert(version===A.VERSION,'VERSION_MISMATCH');
    const route=validRoute(info.route);A.assert(route,'PROBE_SHAPE');
    diag.address('网页读取模块的当前地址类别',route.url);
    diag.data.platform=route.platform;
    if(expected)A.assert(route.key===expected.key&&route.id===expected.id&&(!expected.origin||route.origin===expected.origin),'NAVIGATED');
    const domMessageCount=Number.isInteger(info.domMessageCount)&&info.domMessageCount>=0?info.domMessageCount:null;
    diag.measure('确认页面读取入口','页面',{contentRouteMatched:true,domProbeFailed:info.domProbeFailed===true,coworkRoute:route.surface==='cowork',domOnly:route.domOnly===true});
    if(info.domProbeFailed)diag.add('预检页面消息数量','DOM','失败','DOM_PROBE_FAILED');
    if(route.surface==='cowork')for(const step of info.diagnostic?.steps||[])if(step.step==='检查当前消息结构（不含正文）')diag.measure(step.step,'DOM',step.metrics);
    diag.add('识别当前页面与读取模块','页面','成功','',null,[],domMessageCount);
    return {...info,route,domMessageCount};
  }
  async function resolve(tab,diag){
    A.assert(tab&&Number.isInteger(tab.id)&&tab.id>0,'NO_ID');
    const raw=typeof tab.url==='string'?tab.url:'',summary=A.addressSummary(raw);
    diag.address('浏览器标签页地址类别',raw);
    diag.measure('核对标签页状态','页面',{tabHasURL:!!raw,tabRouteMatched:!!A.route(raw),pendingNavigation:!!tab.pendingUrl});
    if(summary.kind==='source-view')throw new A.SafeError('SOURCE_VIEW');
    // 不从 pendingUrl 提前导出，避免新页面还没提交时抓到旧会话。
    if(tab.pendingUrl)throw new A.SafeError('PAGE_LOADING');
    if(raw&&!A.probeScope(raw))throw new A.SafeError('UNSUPPORTED');
    let info;
    try{info=await probe(tab.id,diag);}catch(rawError){const e=A.safeError(rawError);if(!raw&&e.code==='NO_SCRIPT')throw new A.SafeError('PAGE_URL_UNAVAILABLE');throw e;}
    if(raw)A.assert(info.route.origin===new URL(raw).origin,'NAVIGATED');
    // 核心修复：同站 SPA 的实时位置来自 PROBE，不以 tabs.query 的路径快照提前否决。
    const metadataMismatch=!A.sameRoute(A.route(raw),info.route);
    diag.measure('比较标签页快照与网页当前路由','页面',{metadataMismatch});
    return {...info,metadataMismatch};
  }
  function withProbeDiagnostic(diag, reading){
    const before=diag.snapshot();return {...reading,
      ...(before.contentScriptVersion?{contentScriptVersion:before.contentScriptVersion}:{}),
      steps:[...before.steps,...(reading?.steps||[])].slice(-200)};
  }
  A.Source=Object.freeze({probe,resolve,withProbeDiagnostic});
})();
