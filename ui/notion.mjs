import {getConfig,hasPermission,readToken} from '../sync/config.mjs';
const A=globalThis.CleanAI,$=id=>document.getElementById(id),diag=new A.Diagnostic('Notion'),controller=new AbortController();
const test=new URLSearchParams(location.search).get('mode')==='test';let config=null,payload=null,client=null,busy=false,started=false;
A.UI.setupDialog();
function status(text,error=false){$('status').textContent=text;$('status').classList.toggle('error',error);}
function result(){
  const state=client?.state;if(!state)return;$('result').replaceChildren();
  if(state.pageURL){const link=document.createElement('a');link.href=state.pageURL;link.target='_blank';link.rel='noopener noreferrer';link.textContent='打开本次新建的 Notion 页面';$('result').append(link);}
  $('partial').textContent=state.created?`已确认 ${state.confirmedBlocks} / ${state.totalBlocks} 个顶层内容块。${state.uncertain?'最后一次写入是否完成不能确认，请先查看页面。':''}`:state.uncertain?'创建请求的结果不确定，页面可能已存在，请到目标处查找后再决定是否重新操作。':'';
}
function failure(raw,step){const e=A.safeError(raw);diag.add(step,'Notion','失败',e.code,e.http,e.frames);status('Notion：'+e.message+(e.http?'（HTTP '+e.http+'）':''),true);result();}
function stop(){controller.abort();if(busy)status('已停止后续请求。正在传输的请求可能已经被服务器接受，取消不会撤销已写入内容。');}
$('cancel').addEventListener('click',stop);$('settings').addEventListener('click',()=>chrome.runtime.openOptionsPage());
$('copy-diagnostic').addEventListener('click',()=>A.UI.copy(JSON.stringify(diag.snapshot(),null,2),$('status')));
chrome.permissions.onRemoved.addListener(p=>{if(p.origins?.some(x=>x.includes('api.notion.com')))stop();});
chrome.storage.onChanged.addListener(changes=>{if(changes.notionConfig||changes.notionToken)stop();});
window.addEventListener('pagehide',()=>{stop();payload=null;});
$('upload').addEventListener('click',async()=>{
  if(busy||started||!config?.enabled)return;started=busy=true;$('upload').disabled=true;$('cancel').disabled=false;
  try{
    A.assert(await hasPermission(),'NOTION_OFF');await readToken(config);
    // 只有本地开关+权限+用户确认均满足，才加载具有联网能力的模块。
    const {createClient}=await import('../sync/notion-api.mjs');client=createClient({config,signal:controller.signal,diagnostic:diag,onProgress:text=>{status(text);result();}});
    if(test){await client.resolveTarget();diag.finish('Notion API',0);status('目标可读取，类型和标题字段已确认。没有创建页面；写入能力需首次上传验证。');}
    else{await client.upload(payload.conversation,payload.options);status(`已完成：所选 ${payload.conversation.messages.length} 条消息已写入新的 Notion 页面。`);result();payload=null;}
  }catch(e){failure(e,test?'检查目标':'上传所选对话');}
  finally{busy=false;$('cancel').disabled=true;}
});
try{
  config=await getConfig();A.assert(config.enabled&&await hasPermission(),'NOTION_OFF');await readToken(config);
  $('destination').textContent=`目标类型：${{page:'页面',database:'数据库',data_source:'数据源'}[config.targetType]}；ID：${config.targetId}`;
  if(test){$('summary').textContent='仅检查目标是否可读取，不发送任何对话、不创建页面。';$('notice').textContent='点击后，使用你保存的 integration token 读取 Notion 官方 API 的目标信息。';$('upload').textContent='确认只读检查目标';}
  else{
    const job=location.hash.match(/^#job=([a-f0-9]{32})$/)?.[1];A.assert(job,'NO_ID');
    const response=await chrome.runtime.sendMessage({channel:'CLEAN_AI_NOTION_TRANSFER_V1',job});
    A.assert(response?.ok&&response.payload?.conversation?.messages?.length,'SOURCE_CLOSED');payload=response.payload;
    $('summary').textContent=`待上传：${payload.conversation.title}（${payload.conversation.platform}），${payload.conversation.messages.length} 条已选择消息。`;
    $('upload').textContent=`确认上传所选 ${payload.conversation.messages.length} 条消息`;
  }
  $('upload').disabled=false;
}catch(e){failure(e,'准备同步');$('summary').textContent='尚未取得可同步的数据或有效设置。请从仍然打开的预览页重新进入。';}
