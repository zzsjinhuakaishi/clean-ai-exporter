(() => {
  'use strict';
  const A=globalThis.CleanAI;
  const downloadURLs=new Set();
  const defaults=Object.freeze({includeThinking:true,includeRoles:true,includeTools:true,theme:'light',fontSize:16,userLabel:'用户',assistantLabel:'',pdfMode:'reading'});
  A.UI={
    defaults,
    async preferences(strict=false){
      try{await chrome.storage.local.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'});
        const value=(await chrome.storage.local.get('preferences')).preferences||{};
        return {pdfMode:value.pdfMode==='custom'?'custom':'reading',userLabel:A.cleanLabel(value.userLabel,'用户'),assistantLabel:A.cleanLabel(value.assistantLabel,''),includeThinking:typeof value.includeThinking==='boolean'?value.includeThinking:true,
          includeRoles:typeof value.includeRoles==='boolean'?value.includeRoles:true,
          includeTools:typeof value.includeTools==='boolean'?value.includeTools:true,
          theme:value.theme==='dark'?'dark':'light',fontSize:[14,16,18,20,22,24].includes(value.fontSize)?value.fontSize:16};
      }catch(raw){if(strict)throw new A.SafeError('INTERNAL',null,raw);return {...defaults};}
    },
    async savePreferences(value,strict=false){
      // 只保存显示偏好和角色标签；不保存对话、标题、网址或诊断。
      try{await chrome.storage.local.set({preferences:{pdfMode:value.pdfMode==='custom'?'custom':'reading',includeThinking:!!value.includeThinking,includeRoles:!!value.includeRoles,
        includeTools:!!value.includeTools,theme:value.theme==='dark'?'dark':'light',fontSize:value.fontSize,userLabel:A.cleanLabel(value.userLabel,'用户'),assistantLabel:A.cleanLabel(value.assistantLabel,'')}});}catch(raw){if(strict)throw new A.SafeError('INTERNAL',null,raw);/* 预览保存失败不阻止本次导出。 */}
    },
    // 仅在导出过程中查询进展，不把当前窗口的条数当成历史总数。
    watchProgress(tabId,jobId,update){
      let stopped=false,waiting=false;
      const timer=setInterval(async()=>{
        if(stopped||waiting)return;
        waiting=true;
        try{
          const r=await A.UI.send(tabId,'DIAGNOSTIC',{jobId}),d=r?.diagnostic;
          if(stopped||!d)return;
          const step=d.steps?.findLast(s=>Number.isInteger(s.count)&&s.method==='DOM');
          const name=step?.step?.startsWith('正在')?step.step:d.method==='接口'?'正在获取对话':'正在读取消息';
          update(d,name+(step?' · 已读 '+step.count+' 条':'')+'…');
        }catch{/* 暂时查不到进度不影响原请求。 */}
        finally{waiting=false;}
      },720);
      return ()=>{stopped=true;clearInterval(timer);};
    },
    async confirmPartial(coverage, selectedCount){
      if(!coverage?.needsConfirmation)return true;
      const modal=document.createElement('dialog'),heading=document.createElement('h2'),info=document.createElement('p'),detail=document.createElement('p'),row=document.createElement('div'),cancel=document.createElement('button'),accept=document.createElement('button');
      modal.className='partial-dialog';heading.id='partial-title';modal.setAttribute('aria-labelledby',heading.id);
      heading.textContent=coverage.notice||`只取到 ${coverage.count} 条，可能不完整`;
      info.textContent=`当前取得：用户 ${coverage.userCount} 条，AI ${coverage.assistantCount} 条。${Number.isInteger(selectedCount)&&selectedCount!==coverage.count?'本次选择导出 '+selectedCount+' 条。':''}`;
      detail.textContent=Number.isInteger(coverage.expectedCount)&&coverage.expectedCount>coverage.count?
        '页面标有 '+coverage.expectedCount+' 条。你可以取消后重读，或仅导出已取得的内容。':
        '没能核对全部历史。你可以取消后重读，或仅导出已取得的内容。';
      cancel.textContent='取消，不导出';accept.textContent='仍导出这些消息';accept.className='danger';row.className='settings-actions';row.append(cancel,accept);modal.append(heading,info,detail,row);document.body.append(modal);
      return new Promise(resolve=>{let approved=false;const finish=()=>{modal.remove();resolve(approved);};modal.addEventListener('close',finish,{once:true});cancel.addEventListener('click',()=>modal.close());accept.addEventListener('click',()=>{approved=true;modal.close();});modal.showModal();cancel.focus();});
    },
    async send(tabId,type,extra={}){
      try{return await chrome.tabs.sendMessage(tabId,{channel:'CLEAN_AI_V1',type,...extra,clientVersion:A.VERSION},{frameId:0});}
      catch(raw){throw new A.SafeError('NO_SCRIPT',null,raw);}
    },
    async copy(text,status){
      try{await navigator.clipboard.writeText(text);if(status)status.textContent='已复制。';return true;}
      catch{
        const modal=document.getElementById('copy-dialog'),box=document.getElementById('copy-text');
        if(modal&&box){box.value=text;modal.showModal();box.focus();box.select();}
        if(status)status.textContent='自动复制未获允许，请在文本框中按 Ctrl+C。';return false;
      }
    },
    download(contents,filename,mime){
      const blob=new Blob([contents],{type:mime}),url=URL.createObjectURL(blob),a=document.createElement('a');
      downloadURLs.add(url);a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();
      setTimeout(()=>{URL.revokeObjectURL(url);downloadURLs.delete(url);},30000);
    },
    clearTransient(){for(const url of downloadURLs)URL.revokeObjectURL(url);downloadURLs.clear();const box=document.getElementById('copy-text');if(box)box.value='';},
    mergeError(snapshot,error,step){
      const e=A.safeError(error),local=new A.Diagnostic(snapshot?.platform||'本地导出');local.add(step,'本地','失败',e.code,e.http,e.frames);
      const base=snapshot||local.snapshot();return {...base,steps:[...(snapshot?.steps||[]),...local.snapshot().steps].slice(-200)};
    },
    diagnosticError(diag,error,step='扩展页面操作'){
      const e=A.safeError(error);diag.add(step,'本地','失败',e.code,e.http,e.frames);return diag.snapshot();
    },
    setupDialog(){document.getElementById('close-copy')?.addEventListener('click',()=>document.getElementById('copy-dialog').close());document.getElementById('copy-dialog')?.addEventListener('close',()=>{document.getElementById('copy-text').value='';});},
    applyTheme(options){document.documentElement.dataset.theme=options.theme;document.documentElement.className='font-'+options.fontSize;}
  };
  window.addEventListener('pagehide',()=>A.UI.clearTransient());
})();
