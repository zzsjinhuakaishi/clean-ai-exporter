import {selectionTools} from './selection.mjs';
import {preparePDF} from '../exporters/pdf.mjs';
import {renderPDFDocument,renderPrintBlocked} from './pdf-document.mjs';
import {getConfig,hasPermission,readToken} from '../sync/config.mjs';
import {messageBody,resetMathFailures,getMathFailures} from './render.mjs';
const A=globalThis.CleanAI,$=id=>document.getElementById(id);
const params=new URLSearchParams(location.search),demo=params.get('demo')==='1';
const tabId=Number(params.get('tab')),expected={key:params.get('platform'),id:params.get('conversation'),origin:params.get('origin')};
const localDiag=new A.Diagnostic(demo?'离线演示':'未识别');
let conversation=null,coverage=null,confirming=false,diagnostic=null,selected=new Set(),options={...A.UI.defaults},busy=false,jobId=null,poller=null;
A.UI.setupDialog();
let exporting=false,exportController=null,cancelled=false;
const choices=selectionTools({current:()=>({conversation,selected}),changed:next=>{selected=next;controls();}});
let lastRead={},saved={},saving=false;
const preferenceKeys=['includeThinking','includeRoles','includeTools','theme','fontSize','pdfMode'];
const transfers=new Map();
const exportIDs=['export-md','export-txt','export-json','copy-md','export-pdf','export-docx','export-png','export-notion'];
function controls(){
  const ready=!!conversation,locked=busy||exporting||confirming;
  for(const id of exportIDs)$(id).disabled=!ready||!selected.size||locked;
  choices.update(locked,options);
  $('export-notion').hidden=demo;
  document.body.classList.toggle('is-busy',busy||exporting);
  $('reread').disabled=$('dom-only').disabled=demo||locked||!Number.isInteger(tabId)||tabId<=0;
  $('load-history').hidden=expected.key!=='gemini'||demo;$('load-history').disabled=locked;
  $('cancel-read').hidden=!busy||demo;
  $('make-default').disabled=locked||saving;
  $('make-default').hidden=!preferenceKeys.some(k=>options[k]!==saved[k]);
  $('pdf-tip').textContent=options.pdfMode==='custom'?'自定义版会使用上方的勾选项。':'阅读版略去思考和工具，保留正文与作品。';
  for(const id of ['include-thinking','include-roles','include-tools','theme','font-size','pdf-mode','clear-data'])$(id).disabled=locked;
  if(conversation)headerMeta();
  $('pdf-label').textContent=options.pdfMode==='custom'?'打印 / PDF（自定义）':'打印 / PDF（阅读版）';
}
function status(text,error=false){
  $('notion-settings').hidden=true;
  if(!error)$('retry-read').hidden=true;
  $('status').parentElement.classList.toggle('active-feedback',!!conversation&&!text.startsWith('已读取')&&!text.startsWith('离线演示'));
  $('status').textContent=text;$('status').classList.toggle('error',error);}
function renderWarnings(items=[]){
  const wrap=$('warnings');wrap.replaceChildren();
  const notes=[...new Set(items)].filter(Boolean);
  if(notes.length){
    const details=document.createElement('details'),summary=document.createElement('summary');
    summary.textContent=notes.shift();details.append(summary);
    for(const text of notes){const p=document.createElement('p');p.textContent=text;details.append(p);}
    wrap.append(details.childElementCount===1?document.createTextNode(summary.textContent):details);
  }
  wrap.hidden=!wrap.childElementCount&&!wrap.textContent;
}
function headerMeta(){
  if(!conversation)return;
  const meta=$('document-meta');meta.replaceChildren(document.createTextNode(`平台：${conversation.platform} · 导出时间：${A.localTime(conversation.exportedAt)} · 消息条数：${selected.size} · `));
  const link=document.createElement('a');link.href=conversation.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='原对话';if(!demo)meta.append(link);else meta.firstChild.textContent=meta.firstChild.textContent.replace(/ · $/,'');
}
function render(){
  if(!conversation)return;
  resetMathFailures();A.UI.applyTheme(options);
  $('document').classList.toggle('no-roles',!options.includeRoles);
  $('document-platform').textContent='对话存档';$('document-title').textContent=conversation.title;
  headerMeta();
  document.title='净导出 · '+conversation.title;
  const fragment=document.createDocumentFragment();
  conversation.messages.forEach((message,index)=>{
    const card=document.createElement('section');card.className='message'+(selected.has(index)?'':' is-unselected');card.dataset.index=String(index);
    const header=document.createElement('header');header.className='message-header';
    const choice=document.createElement('label');choice.className='message-choice no-print';
    const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.checked=selected.has(index);checkbox.setAttribute('aria-label',`选择第 ${index+1} 条消息`);
    choice.append(checkbox);
    const number=document.createElement('span');number.className='message-number no-print';number.textContent=String(index+1).padStart(2,'0');
    const role=document.createElement('span');role.className='message-role '+message.role;role.textContent=A.roleLabel(message,conversation,options);
    const details=document.createElement('span');details.className='message-details';details.textContent=message.time?A.localTime(message.time):'';
    header.append(choice,number,role,details);card.append(header,messageBody(message,options));fragment.append(card);
  });
  $('messages').replaceChildren(fragment);choices.attach();
  $('formula-status').textContent=getMathFailures()?`${getMathFailures()} 处公式无法渲染，已保留 LaTeX 原文。`:'';
  controls();
}
function selection(){A.assert(conversation&&selected.size,'NO_DOM');return A.select(conversation,selected,options);}
async function read(readOptions={}){
  if(busy||exporting||confirming||demo)return;
  busy=true;cancelled=false;lastRead=readOptions;jobId=A.nonce();diagnostic=null;localDiag.data.steps=[];
  $('cancel-read').disabled=false;
  if(!conversation){$('document-title').textContent='正在读取';$('document-meta').textContent='';}
  controls();status('正在读取对话…');
  const check=()=>A.assert(!cancelled,'CANCELLED');
  try{
    A.assert(Number.isInteger(tabId)&&tabId>0&&(A.id(expected.id)||(expected.key==='perplexity'&&/^[\w.-]{1,160}$/.test(expected.id))),'NO_ID');
    const probe=await A.Source.probe(tabId,localDiag,expected);check();
    localDiag.data.platform=probe.route.platform;
    poller=A.UI.watchProgress(tabId,jobId,(d,text)=>{if(!cancelled){diagnostic=d;status(text);}});
    const result=await A.UI.send(tabId,'EXTRACT',{jobId,expected,options:{loadHistory:true,...readOptions}});
    check();
    if(result?.diagnostic)diagnostic=A.Source.withProbeDiagnostic(localDiag,result.diagnostic);
    if(!result?.ok)throw new A.SafeError(result?.error?.code||'INTERNAL',result?.error?.http);
    const next=result.conversation;
    A.assert(next?.messages?.length,'NO_DOM');
    const nextCoverage=result.completeness||A.captureAssessment(null,next,result.diagnostic?.method,result.diagnostic?.warningCodes);
    // 到这一刻才提交新结果。等待、取消或失败都不会抹掉上一次的选择。
    transfers.clear();clearPDF();choices.reset();conversation=next;coverage=nextCoverage;
    options.captureNotice=coverage.needsConfirmation?coverage.notice:'';
    selected=new Set(conversation.messages.map((_,i)=>i));
    const notes=(result.warnings||[]).filter(x=>![A.warningText.COWORK_DOM,A.warningText.CLAUDE_DOM_SWEEP,A.warningText.DOM_PARTIAL].includes(x));
    // 把网站没有提供的详情与缺少消息分开，避免已完整时仍出现整页警告。
    if(!options.captureNotice&&notes.length===1&&notes[0]===A.warningText.DOM_THINKING){
      notes.length=0;notes.push('页面未展开的思考和工具详情可能无法读取。');
    }
    renderWarnings([options.captureNotice,...notes]);
    $('print-note').textContent=options.captureNotice;$('print-note').classList.add('screen-silent');
    status(`已读取 ${coverage.count} 条 · 用户 ${coverage.userCount} 条 · AI ${coverage.assistantCount} 条`);
    render();
  }catch(raw){
    const e=cancelled?new A.SafeError('CANCELLED'):A.safeError(raw);
    if(!diagnostic)diagnostic=A.UI.diagnosticError(localDiag,e,'读取源页面');
    if(!conversation)$('document-title').textContent=cancelled?'已取消读取':'暂时无法读取';
    status((cancelled?'已取消读取。':e.message)+(conversation?' 仍显示上次读取的内容和勾选。':''),!cancelled);
    $('retry-read').hidden=false;
  }finally{busy=false;poller?.();poller=null;controls();}
}
function applyOptions(event){
  options={...options,includeThinking:$('include-thinking').checked,includeRoles:$('include-roles').checked,includeTools:$('include-tools').checked,
    theme:$('theme').value,fontSize:Number($('font-size').value),pdfMode:$('pdf-mode').value};
  A.UI.applyTheme(options);
  $('document').classList.toggle('no-roles',!options.includeRoles);
  if(conversation&&['include-thinking','include-tools'].includes(event.target.id))render();
  else controls();
}
for(const id of ['include-thinking','include-roles','include-tools','theme','font-size','pdf-mode'])$(id).addEventListener('change',applyOptions);
$('make-default').addEventListener('click',async()=>{
  saving=true;$('make-default').disabled=true;const requested={...options};
  try{
    const latest=await A.UI.preferences(true);
    for(const key of preferenceKeys)if(requested[key]!==saved[key])latest[key]=requested[key];
    await A.UI.savePreferences(latest,true);
    saved=requested;status('已设为默认，下次导出会沿用。');
  }catch{status('保存失败，本次排版仍可正常使用。',true);}finally{saving=false;controls();}
});
$('retry-read').addEventListener('click',()=>read(lastRead));
$('reread').addEventListener('click',()=>read());$('dom-only').addEventListener('click',()=>read({forceDOM:true}));
$('load-history').addEventListener('click',()=>read({forceDOM:true,loadHistory:true}));
$('cancel-read').addEventListener('click',async()=>{cancelled=true;$('cancel-read').disabled=true;status('正在取消读取…');try{await A.UI.send(tabId,'CANCEL',{jobId});}catch{}});
$('copy-diagnostic').addEventListener('click',async()=>{if(await A.UI.copy(JSON.stringify(diagnostic||localDiag.snapshot(),null,2),$('status')))status('已复制诊断信息。');});
const safely=fn=>async()=>{
  if(busy||exporting||confirming||!conversation||!selected.size)return;
  confirming=true;controls();
  try{
    if(!await A.UI.confirmPartial(coverage,selected.size)){status('已取消，未导出任何内容。');return;}
    conversation.exportedAt=new Date().toISOString();headerMeta();await fn();
  }catch(raw){diagnostic=A.UI.mergeError(diagnostic||localDiag.snapshot(),raw,'本地导出');status(A.safeError(raw).message,true);$('notion-settings').hidden=A.safeError(raw).code!=='NOTION_OFF';}
  finally{confirming=false;controls();}
};
$('export-md').addEventListener('click',safely(()=>{const c=selection();A.UI.download(A.Export.markdown(c,options),A.filename(c,'md'),'text/markdown;charset=utf-8');status('已发起 Markdown 文件保存。');}));
$('export-txt').addEventListener('click',safely(()=>{const c=selection();A.UI.download('\uFEFF'+A.Export.text(c,options),A.filename(c,'txt'),'text/plain;charset=utf-8');status('已发起纯文本文件保存。');}));
$('export-json').addEventListener('click',safely(()=>{const c=selection();A.UI.download(A.Export.json(c),A.filename(c,'json'),'application/json;charset=utf-8');status('已发起 JSON 文件保存。');}));
$('copy-md').addEventListener('click',safely(async()=>{if(await A.UI.copy(A.Export.markdown(selection(),options),$('status')))status('已复制 '+selected.size+' 条消息。');}));

async function localExport(kind){
  if(busy||exporting)return;const snapshot=selection(),snapshotOptions={...options};exporting=true;exportController=new AbortController();controls();
  $('cancel-export').hidden=kind!=='png';
  try{
    if(kind==='docx'){
      status('正在本地生成 Word 文件…');const result=await A.Word.generate(snapshot,snapshotOptions);
      A.UI.download(result.blob,A.filename(snapshot,'docx'),'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      status('已发起 Word 文件保存。'+(result.warnings.length?'部分图片已退为标注或原链接。':''));
    }else{
      const {generatePNG}=await import('../exporters/png.mjs');
      const result=await generatePNG($('document'),snapshot,{signal:exportController.signal,onProgress:(i,n)=>status(`正在本地绘制长图：${i} / ${n} 段…`)});
      A.UI.download(result.blob,result.filename,result.parts>1?'application/zip':'image/png');
      status(result.parts>1?`完整长图已连续分成 ${result.parts} 段并打包 ZIP；没有省略中间内容。`:'已发起 PNG 长图保存。');
    }
  }finally{exporting=false;exportController=null;$('cancel-export').hidden=true;controls();}
}
$('export-docx').addEventListener('click',safely(()=>localExport('docx')));
$('export-png').addEventListener('click',safely(()=>localExport('png')));
$('cancel-export').addEventListener('click',()=>exportController?.abort());
$('notion-settings').addEventListener('click',()=>chrome.tabs.create({url:chrome.runtime.getURL('options.html#notion')}));
$('open-settings').addEventListener('click',()=>chrome.runtime.openOptionsPage());
// 不通过 storage、URL、网页主环境或窗口 postMessage 搬运正文。
// 一次性随机票据，只允许本扩展自己的同步页来领取内存快照。
if(globalThis.chrome?.runtime?.onMessage)chrome.runtime.onMessage.addListener((message,sender,reply)=>{
  if(message?.channel!=='CLEAN_AI_NOTION_TRANSFER_V1'||sender.id!==chrome.runtime.id)return false;
  let trusted=false;try{trusted=new URL(sender.url).origin===new URL(chrome.runtime.getURL('notion.html')).origin&&new URL(sender.url).pathname==='/notion.html';}catch{}
  if(!trusted||!transfers.has(message.job))return false;
  const entry=transfers.get(message.job);transfers.delete(message.job);
  if(Date.now()-entry.time>5*60*1000){reply({ok:false});return false;}
  reply({ok:true,payload:entry.payload});return false;
});
$('export-notion').addEventListener('click',safely(async()=>{
  const config=await getConfig();A.assert(config.enabled&&await hasPermission(),'NOTION_OFF');await readToken(config);
  const job=A.nonce();transfers.clear();transfers.set(job,{time:Date.now(),payload:{conversation:selection(),options:{...options}}});
  try{await chrome.tabs.create({url:chrome.runtime.getURL('notion.html')+'#job='+job});status('已打开独立确认页。点击那里的确认按钮之前，不会上传对话。');}
  catch(raw){transfers.delete(job);throw raw;}
}));

let normalTitle='',pdfSnapshot=null,pdfApproved=false;
function clearPDF(){
  pdfSnapshot=null;pdfApproved=false;$('pdf-document').replaceChildren();$('pdf-document').hidden=true;
  if(normalTitle){document.title=normalTitle;normalTitle='';}
}
function preparePrint(){
  pdfSnapshot=preparePDF(conversation,selected,options);
  renderPDFDocument($('pdf-document'),pdfSnapshot,{prefix:'pdf-',captureNotice:coverage?.needsConfirmation?coverage.notice:''});
  if(!normalTitle)normalTitle=document.title;
  document.title=A.filename(pdfSnapshot.conversation,'pdf').slice(0,-4);
}
window.addEventListener('beforeprint',()=>{
  try{
    A.assert(conversation&&selected.size&&!busy&&!exporting,'NO_DOM');
    if(coverage?.needsConfirmation&&!pdfApproved){renderPrintBlocked($('pdf-document'),'当前历史可能不完整。请返回预览，点击“打印 / PDF”，先确认读取范围。');return;}
    if(!pdfSnapshot){conversation.exportedAt=new Date().toISOString();headerMeta();preparePrint();}
  }catch(raw){renderPrintBlocked($('pdf-document'),A.safeError(raw).message);}
});
window.addEventListener('afterprint',clearPDF);
$('export-pdf').addEventListener('click',safely(async()=>{
  pdfApproved=true;
  try{
    // 直接从原始消息创建 PDF 副本，不能先套用其他格式的思考/工具过滤。
    preparePrint();await Promise.all(Array.from($('pdf-document').querySelectorAll('img'),img=>img.decode().catch(()=>{})));
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));window.print();
    status('已请求打印。保存为 PDF 时，选择“另存为 PDF”。');
  }finally{clearPDF();}
}));
$('clear-data').addEventListener('click',async()=>{
  if(exporting)return;transfers.clear();clearPDF();
  if(busy){try{await A.UI.send(tabId,'CANCEL',{jobId});}catch{}status('请在读取取消后再清空本页。');return;}
  choices.reset();A.UI.clearTransient();conversation=null;coverage=null;options.captureNotice='';selected.clear();diagnostic=null;localDiag.data.steps=[];
  $('document-title').textContent='本页对话数据已清空';$('document-meta').textContent='';$('messages').replaceChildren();$('print-note').textContent='';$('formula-status').textContent='';renderWarnings();document.title='净导出 · 预览';controls();$('document-platform').textContent='';status('需要继续时可以重新读取。');$('retry-read').hidden=demo;$('retry-read').textContent='重新读取';
});
window.addEventListener('pagehide',()=>{cancelled=true;poller?.();transfers.clear();exportController?.abort();if(busy)A.UI.send(tabId,'CANCEL',{jobId}).catch(()=>{});});
options=await A.UI.preferences();saved={...options};
$('include-thinking').checked=options.includeThinking;$('include-roles').checked=options.includeRoles;$('include-tools').checked=options.includeTools;
$('pdf-mode').value=options.pdfMode;$('theme').value=options.theme;$('font-size').value=String(options.fontSize);A.UI.applyTheme(options);
if(demo){
  const {demoConversation}=await import('./sample.mjs');conversation=demoConversation();coverage={needsConfirmation:false};selected=new Set(conversation.messages.map((_,i)=>i));
  localDiag.add('加载原创离线演示数据','本地','成功','',null,[],conversation.messages.length);diagnostic=localDiag.finish('本地演示',conversation.messages.length);
  $('print-note').textContent='';renderWarnings();status('离线演示 · 可试选消息和导出文件');render();controls();
}else read();
