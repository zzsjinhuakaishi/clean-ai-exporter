/* PDF 一键执行页：默认阅读版；原始对话只保存在内存，切换版式无需再读网站。 */
import {preparePDF, pdfSummary} from '../exporters/pdf.mjs';
import {renderPDFDocument, renderPrintBlocked} from './pdf-document.mjs';
const A=globalThis.CleanAI,$=id=>document.getElementById(id),params=new URLSearchParams(location.search),tabId=Number(params.get('tab'));
const expected={key:params.get('platform'),id:params.get('conversation'),origin:params.get('origin')},local=new A.Diagnostic('PDF 导出');
let diagnostic=null,conversation=null,coverage=null,options=null,prepared=null,busy=false,jobId=A.nonce(),cancelled=false,poller=null,printing=false,printApproved=false;
A.UI.setupDialog();
function status(text,error=false){$('status').textContent=text;$('status').classList.toggle('error',error);}
function prepare(){
  prepared=preparePDF(conversation,null,options);
  renderPDFDocument($('document'),prepared,{captureNotice:coverage?.needsConfirmation?coverage.notice:''});
  $('pdf-summary').textContent=pdfSummary(prepared);
  document.title=A.filename(prepared.conversation,'pdf').slice(0,-4);
  return prepared;
}
async function printNow(){
  if(!conversation||printing)return;printing=true;$('print-again').disabled=true;$('pdf-mode').disabled=true;
  try{
    A.assert(!cancelled,'CANCELLED');if(coverage?.needsConfirmation)prepared=preparePDF(conversation,null,options);
    if(!await A.UI.confirmPartial(coverage,prepared?.stats.messageCount??conversation.messages.length)){prepare();status('已取消打印，已读内容保留在本页。');return;}
    A.assert(!cancelled,'CANCELLED');printApproved=true;conversation.exportedAt=new Date().toISOString();prepare();
    await Promise.all(Array.from($('messages').querySelectorAll('img'),img=>img.decode().catch(()=>{})));
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));A.assert(!cancelled,'CANCELLED');
    status('请选择“另存为 PDF”，并关闭浏览器页眉和页脚。'+(options.theme==='dark'?'深色版请勾选“背景图形”。':''));window.print();
  }catch(raw){diagnostic=A.UI.mergeError(diagnostic||local.snapshot(),raw,'PDF 打印');status(A.safeError(raw).message,true);}
  finally{printApproved=false;printing=false;$('print-again').disabled=false;$('pdf-mode').disabled=false;}
}
// Ctrl+P 不能绕过残缺确认。事件不能取消系统对话框，因此未授权时只打印提示页。
window.addEventListener('beforeprint',()=>{
  try{
    A.assert(conversation&&!busy&&!cancelled,'NO_DOM');
    if(coverage?.needsConfirmation&&!printApproved){renderPrintBlocked($('document'),'当前历史可能不完整。请返回此页，点击“再次打开打印”，先确认读取范围。');return;}
    if(!printing){conversation.exportedAt=new Date().toISOString();prepare();}
  }catch(raw){renderPrintBlocked($('document'),A.safeError(raw).message);}
});
window.addEventListener('afterprint',()=>{printApproved=false;if(conversation&&!cancelled&&!$('messages'))try{prepare();}catch{}});
$('pdf-mode').addEventListener('change',async()=>{
  if(printing||busy||!conversation)return;
  options={...options,pdfMode:$('pdf-mode').value};
  try{prepare();status('已切换本次 PDF 内容，点击“再次打开打印”即可保存。');}
  catch(raw){prepared=null;renderPrintBlocked($('document'),A.safeError(raw).message);status(A.safeError(raw).message,true);}
});
$('print-again').addEventListener('click',printNow);
$('copy-diagnostic').addEventListener('click',()=>A.UI.copy(JSON.stringify(diagnostic||local.snapshot(),null,2),$('status')));
$('cancel-read').addEventListener('click',async()=>{cancelled=true;$('cancel-read').disabled=true;status('正在取消…');try{await A.UI.send(tabId,'CANCEL',{jobId});}catch{}});
window.addEventListener('pagehide',()=>{cancelled=true;prepared=null;conversation=null;poller?.();if(busy)A.UI.send(tabId,'CANCEL',{jobId}).catch(()=>{});});
async function run(){
  if(busy||printing)return;
  busy=true;cancelled=false;jobId=A.nonce();diagnostic=null;
  document.body.classList.add('is-busy');$('retry-read').hidden=true;
  $('cancel-read').hidden=false;$('cancel-read').disabled=false;status('正在读取完整对话…');
  try{
    A.assert(Number.isInteger(tabId)&&tabId>0,'NO_ID');const probe=await A.Source.probe(tabId,local,expected);
    local.data.platform=probe.route.platform;options=await A.UI.preferences();A.UI.applyTheme(options);$('pdf-mode').value=options.pdfMode;
    A.assert(!cancelled,'CANCELLED');
    poller=A.UI.watchProgress(tabId,jobId,(d,text)=>{if(!cancelled){diagnostic=d;status(text);}});
    const result=await A.UI.send(tabId,'EXTRACT',{jobId,expected,options:{loadHistory:true}});diagnostic=result?.diagnostic?A.Source.withProbeDiagnostic(local,result.diagnostic):diagnostic;A.assert(!cancelled,'CANCELLED');
    if(!result?.ok)throw new A.SafeError(result?.error?.code||'INTERNAL',result?.error?.http);
    coverage=result.completeness||A.captureAssessment(null,result.conversation,diagnostic?.method,diagnostic?.warningCodes);
    conversation=result.conversation;
  }catch(raw){const e=A.safeError(raw);if(!diagnostic)diagnostic=A.UI.diagnosticError(local,e,'读取 PDF 源数据');status(cancelled?'已取消读取。':e.message,!cancelled);$('retry-read').hidden=false;}
  finally{document.body.classList.remove('is-busy');busy=false;poller?.();$('cancel-read').hidden=true;}
  if(conversation){$('print-again').disabled=false;$('pdf-mode').disabled=false;await printNow();}
}
$('retry-read').addEventListener('click',run);
run();
