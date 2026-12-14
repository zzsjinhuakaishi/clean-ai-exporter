/* 弹窗一键导出。读取期间不关闭弹窗；关闭即发出取消，不伪称后台完成。 */
(() => {
  'use strict';
  const A=globalThis.CleanAI,$=id=>document.getElementById(id),actions=['quick-md','quick-pdf','quick-word','quick-copy','open-preview'];
  let tab=null,route=null,diagnostic=null,busy=false,jobId=null,poller=null,leaving=false,ready=false,resolving=false;
  let local=new A.Diagnostic('未识别');A.UI.setupDialog();
  function status(text,error=false){$('status').textContent=text;$('status').classList.toggle('error',error);}
  function controls(){
    for(const id of actions)$(id).disabled=busy||resolving||!ready;
    document.body.classList.toggle('is-busy',busy||resolving);
    document.body.classList.toggle('problem',!ready&&!resolving);
    $('ready-actions').hidden=!ready&&!resolving;
    $('retry-wrap').hidden=ready||resolving||!$('open-normal').hidden;
    $('cancel-read').hidden=!busy;
    $('open-guide').disabled=$('open-demo').disabled=$('open-tests').disabled=busy;
    $('copy-diagnostic').disabled=busy;
    $('cancel-read').disabled=leaving;
    const problem=$('status').classList.contains('error');
    if(problem||$('scope').textContent.includes('可能不完整'))$('more-actions').before($('copy-diagnostic'));
    else $('more-actions').querySelector('div').prepend($('copy-diagnostic'));
    $('open-settings').disabled=busy||resolving;
    $('retry-source').disabled=busy||resolving;$('open-normal').disabled=busy||resolving;
  }
  function display(info){
    route=info.route;ready=true;
    const cowork=route.surface==='cowork';
    $('scope').textContent='全部消息';
    $('platform').textContent=route.platform;$('surface').hidden=!cowork;
    $('title').textContent=info.title||route.platform+' 对话';$('title').title=$('title').textContent;
    $('info').textContent=cowork?'自动补读历史消息':
      (info.metadataMismatch?'已按当前对话重新识别':'')||'默认导出整段对话';
  }
  async function identify(newSelection=false){
    if(newSelection){const tabs=await chrome.tabs.query({active:true,currentWindow:true});tab=tabs[0];}
    else{A.assert(tab&&Number.isInteger(tab.id),'NO_ID');tab=await chrome.tabs.get(tab.id);}
    const summary=A.addressSummary(tab?.url),target=A.sourceViewTarget(tab?.url);
    $('platform').textContent=summary.platform==='未识别'?'正在核对当前页':summary.platform;
    $('open-normal').hidden=!target;
    const info=await A.Source.resolve(tab,local);display(info);diagnostic=local.snapshot();return info;
  }
  async function init(){
    if(busy||resolving)return;
    resolving=true;ready=false;route=null;leaving=false;diagnostic=null;local=new A.Diagnostic('未识别');
    $('title').textContent='正在识别对话…';$('title').title='';$('surface').hidden=true;$('open-normal').hidden=true;
    $('info').textContent='';$('scope').textContent='全部消息';
    status('');controls();
    try{
      await identify(true);
    }catch(raw){
      const e=A.safeError(raw),summary=A.addressSummary(tab?.url);
      local.data.platform=summary.platform;$('platform').textContent=summary.platform==='未识别'?'当前页面':summary.platform;
      const hint={
        SOURCE_VIEW:['请打开正常对话页','当前是网页源代码页，打开对话后再点净导出。'],
        NO_SCRIPT:['需要刷新一次','刷新当前对话后，再打开净导出。'],
        UNSUPPORTED:['还没识别到对话','请在 AI 网站打开一条已有对话。'],
        PAGE_LOADING:['请稍候','正在跳转，请等对话显示后重新识别。'],
        VERSION_MISMATCH:['网页仍在使用旧版','刷新当前对话页，加载新版读取模块。'],
        NO_DOM:['对话正在加载','等消息显示后，点击重新识别。']
      }[e.code]||['暂时无法导出',e.message];
      $('title').textContent=hint[0];$('info').textContent='';
      status(hint[1],true);diagnostic=A.UI.diagnosticError(local,e,'识别页面');
    }finally{resolving=false;controls();}
  }
  async function openTask(page){
    if(busy||resolving||!ready)return;
    resolving=true;leaving=false;controls();
    try{
      await identify();
      A.assert(!leaving,'CANCELLED');
      const url=new URL(chrome.runtime.getURL(page));url.searchParams.set('tab',String(tab.id));url.searchParams.set('platform',route.key);url.searchParams.set('conversation',route.id);url.searchParams.set('origin',route.origin);
      await chrome.tabs.create({url:url.href});window.close();
    }catch(raw){ready=false;diagnostic=A.UI.diagnosticError(local,raw,'打开本地导出页面');status(A.safeError(raw).message,true);}
    finally{resolving=false;controls();}
  }
  async function quick(kind){
    if(busy||!ready)return;busy=true;leaving=false;$('more-actions').open=false;jobId=A.nonce();controls();
    // Call Clipboard.write during the original click; the text Promise is resolved
    // only after extraction AND the incomplete-content confirmation. No early write.
    let resolveText,rejectText,clipboard=null;
    if(kind==='copy'&&globalThis.ClipboardItem&&navigator.clipboard?.write){
      const text=new Promise((resolve,reject)=>{resolveText=resolve;rejectText=reject;});text.catch(()=>{});
      try{clipboard=navigator.clipboard.write([new ClipboardItem({'text/plain':text})]).then(()=>true,()=>false);}catch{clipboard=Promise.resolve(false);}
    }
    status('正在读取，请保持弹窗打开…');
    try{
      // 每次点击都重新核对指定源标签页；不沿用弹窗打开时的会话 ID。
      await identify();A.assert(!leaving,'CANCELLED');
      const opts=await A.UI.preferences();A.assert(!leaving,'CANCELLED');
      poller=A.UI.watchProgress(tab.id,jobId,(d,text)=>{if(!leaving){diagnostic=d;status(text+' 请保持弹窗打开。');}});
      const result=await A.UI.send(tab.id,'EXTRACT',{jobId,expected:{key:route.key,id:route.id,origin:route.origin},options:{loadHistory:true}});
      poller?.();poller=null;
      if(result?.diagnostic)diagnostic=A.Source.withProbeDiagnostic(local,result.diagnostic);
      if(!result?.ok)throw new A.SafeError(result?.error?.code||'INTERNAL',result?.error?.http);
      A.assert(!leaving,'CANCELLED');const coverage=result.completeness||A.captureAssessment(null,result.conversation,diagnostic?.method,diagnostic?.warningCodes);
      $('info').textContent=`已读 ${coverage.count} 条 · 用户 ${coverage.userCount} 条 · AI ${coverage.assistantCount} 条`;
      $('scope').textContent=coverage.needsConfirmation?coverage.notice:'全部消息';
      status(coverage.needsConfirmation?'请核对读取范围。':'正在准备导出…');
      const imageNote=result.diagnostic?.warningCodes?.includes('IMAGE_FALLBACK')?'部分图片仅保留链接或标注。':'';
      if(!await A.UI.confirmPartial(coverage,coverage.count)){rejectText?.(new Error('cancelled'));status('已取消，没有导出。');return;}
      A.assert(!leaving,'CANCELLED');const c=A.select(result.conversation,new Set(result.conversation.messages.map((_,i)=>i)),opts);
      c.exportedAt=new Date().toISOString();opts.captureNotice=coverage.needsConfirmation?coverage.notice:'';
      if(kind==='md'){A.UI.download(A.Export.markdown(c,opts),A.filename(c,'md'),'text/markdown;charset=utf-8');status(`已发起 Markdown 保存，共 ${c.messages.length} 条。${imageNote}`);}
      else if(kind==='word'){
        status('正在本地生成 Word…');const out=await A.Word.generate(c,opts);A.assert(!leaving,'CANCELLED');
        A.UI.download(out.blob,A.filename(c,'docx'),'application/vnd.openxmlformats-officedocument.wordprocessingml.document');status(`已发起 Word 保存，共 ${c.messages.length} 条。${out.warnings.length?'部分图片保留为链接或标注。':imageNote}`);
      }else{
        const text=A.Export.markdown(c,opts);resolveText?.(new Blob([text],{type:'text/plain'}));
        if(clipboard&&await clipboard)status(`已复制全文，共 ${c.messages.length} 条（Markdown 格式）。`);
        else if(!leaving&&await A.UI.copy(text,$('status')))status(`已复制全文，共 ${c.messages.length} 条。`);
      }
    }catch(raw){rejectText?.(new Error('cancelled'));if(leaving){status('已取消，没有导出。');return;}const e=A.safeError(raw);if(['UNSUPPORTED','NO_SCRIPT','VERSION_MISMATCH','SOURCE_VIEW','PAGE_LOADING','NAVIGATED','PROBE_SHAPE'].includes(e.code))ready=false;diagnostic=A.UI.mergeError(diagnostic||local.snapshot(),e,'一键导出');status(e.message,true);}
    finally{busy=false;poller?.();poller=null;controls();}
  }
  $('retry-big').addEventListener('click',()=>init());
  document.addEventListener('click',e=>{if(!e.target.closest('#more-actions'))$('more-actions').open=false;});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('more-actions').open){e.preventDefault();$('more-actions').open=false;$('more-actions').querySelector('summary').focus();}});
  $('retry-source').addEventListener('click',()=>init());
  $('open-normal').addEventListener('click',async()=>{
    if(busy||resolving||!tab)return;
    try{
      const current=await chrome.tabs.get(tab.id),target=A.sourceViewTarget(current.url);
      A.assert(target,'UNSUPPORTED');A.assert(!leaving,'CANCELLED');
      // 仅用户点此按钮后新开确切支持的 HTTPS 对话；不抓源码、不替换原标签。
      await chrome.tabs.create({url:target});window.close();
    }catch(raw){status(A.safeError(raw).message,true);diagnostic=A.UI.diagnosticError(local,raw,'打开正常对话页');}
  });
  $('quick-md').addEventListener('click',()=>quick('md'));$('quick-word').addEventListener('click',()=>quick('word'));$('quick-copy').addEventListener('click',()=>quick('copy'));
  $('quick-pdf').addEventListener('click',()=>openTask('print.html'));
  $('open-preview').addEventListener('click',()=>openTask('preview.html'));
  $('cancel-read').addEventListener('click',async()=>{leaving=true;controls();status('正在取消…');try{await A.UI.send(tab.id,'CANCEL',{jobId});}catch{}});
  $('copy-diagnostic').addEventListener('click',async()=>{$('more-actions').open=false;$('status').classList.remove('error');await A.UI.copy(JSON.stringify(diagnostic||local.snapshot(),null,2),$('status'));});
  $('open-guide').addEventListener('click',()=>chrome.tabs.create({url:chrome.runtime.getURL('manual/index.html')}));
  $('open-demo').addEventListener('click',()=>chrome.tabs.create({url:chrome.runtime.getURL('preview.html?demo=1')}));
  $('open-tests').addEventListener('click',()=>chrome.tabs.create({url:chrome.runtime.getURL('tests/offline.html')}));
  $('open-settings').addEventListener('click',()=>chrome.runtime.openOptionsPage());
  window.addEventListener('pagehide',()=>{leaving=true;poller?.();if(busy)A.UI.send(tab.id,'CANCEL',{jobId}).catch(()=>{});});
  init();
})();
