import {getConfig,readToken,validToken,normalizeID,saveConfig,disable,hasPermission,NOTION_ORIGIN} from '../sync/config.mjs';
const A=globalThis.CleanAI,$=id=>document.getElementById(id),diag=new A.Diagnostic('Notion 设置');
A.UI.setupDialog();

// 示例只用固定内容，设置页无须读取聊天标签。
let samplePDF=true,restorePoint=null,generation=0,pending=Promise.resolve();
function preferences(){
  return {pdfMode:$('default-pdf-mode').value,includeRoles:$('default-roles').checked,
    userLabel:A.cleanLabel($('user-label').value,'用户'),assistantLabel:A.cleanLabel($('assistant-label').value,''),
    includeThinking:$('default-thinking').checked,includeTools:$('default-tools').checked,
    theme:$('default-theme').value,fontSize:Number($('default-font').value)};
}
function sample(){
  const p=preferences(),reading=p.pdfMode==='reading';
  $('role-fields').hidden=!p.includeRoles;
  $('pdf-help').textContent=reading?'阅读版自动略去思考和工具记录，保留正文、代码、表格、图片和独立作品。':'自定义版根据上方开关决定是否保留思考和工具记录。';
  $('sample-pdf').setAttribute('aria-pressed',String(samplePDF));
  $('sample-screen').setAttribute('aria-pressed',String(!samplePDF));
  $('sample-kind').textContent=samplePDF?(reading?'PDF 阅读版':'PDF 自定义版'):'普通预览';
  $('sample-paper').className='sample-paper font-'+p.fontSize;
  $('sample-paper').dataset.theme=p.theme;
  $('sample-user').textContent=p.userLabel;
  $('sample-assistant').textContent=A.roleLabel({role:'assistant',model:'claude-opus-4-1-20250805'},{platform:'Claude'},p);
  $('sample-user').hidden=$('sample-assistant').hidden=!p.includeRoles;
  $('sample-thinking').hidden=(samplePDF&&reading)||!p.includeThinking;
  $('sample-tools').hidden=(samplePDF&&reading)||!p.includeTools;
}
function setForm(p){
  $('default-roles').checked=p.includeRoles;$('user-label').value=p.userLabel;$('assistant-label').value=p.assistantLabel;
  $('default-thinking').checked=p.includeThinking;$('default-tools').checked=p.includeTools;
  $('default-pdf-mode').value=p.pdfMode;$('default-theme').value=p.theme;$('default-font').value=String(p.fontSize);
  sample();
}
function feedback(text,error=false){
  $('export-status').textContent=text;
  $('export-status').classList.toggle('error',error);
  $('save-export').hidden=!error;
}
// 串行写入，旧请求的响应不能覆盖新反馈。未提交的输入法拼写不保存。
function persist(success='已保存'){
  const p=preferences(),version=++generation;
  feedback('正在保存…');
  pending=pending.then(async()=>{
    if(version!==generation)return;
    try{
      await A.UI.savePreferences(p,true);
      if(version===generation)feedback(success);
    }catch{
      if(version===generation)feedback('保存失败，修改仍保留在本页。',true);
    }
  });
}
for(const name of ['pdf','screen'])$('sample-'+name).addEventListener('click',()=>{samplePDF=name==='pdf';sample();});
function edit(event){
  if(event.isComposing)return;
  if(['default-thinking','default-tools'].includes(event.target.id)&&$('default-pdf-mode').value==='reading')samplePDF=false;
  if(event.target.id==='default-pdf-mode')samplePDF=true;
  restorePoint=null;$('undo-reset').hidden=true;
  sample();persist();
}
$('preferences').addEventListener('input',edit);
for(const id of ['user-label','assistant-label']){
  $(id).addEventListener('compositionend',edit);
  $(id).addEventListener('blur',()=>{$(id).value=A.cleanLabel($(id).value,id==='user-label'?'用户':'');});
}
$('save-export').addEventListener('click',()=>persist('已保存'));
$('reset-export').addEventListener('click',()=>{
  restorePoint??=preferences();
  $('undo-reset').hidden=false;samplePDF=true;setForm(A.UI.defaults);persist('已恢复默认值');
});
$('undo-reset').addEventListener('click',()=>{
  if(!restorePoint)return;
  setForm(restorePoint);restorePoint=null;$('undo-reset').hidden=true;persist('已撤销恢复');
});
setForm(await A.UI.preferences());
$('preferences').disabled=false;$('save-export').disabled=false;feedback('修改后自动保存');

// 可选同步与本地偏好相互独立。仅在首次展开配置时读取已保存的令牌。
function status(s,error=false){$('status').textContent=s;$('status').classList.toggle('error',error);}
function failure(raw,step){const e=A.safeError(raw);diag.add(step,'本地设置','失败',e.code,e.http,e.frames);status(e.message,true);}
function controls(busy){for(const id of ['save','disable','test','token','remember-token','target-type','target-id','source-id'])$(id).disabled=busy;}
function targetType(){
  const type=$('target-type').value;
  $('source-field').hidden=type!=='database';
  $('target-label').textContent={page:'页面链接或 ID',database:'数据库链接或 ID',data_source:'数据源 ID'}[type];
}
$('target-type').addEventListener('change',targetType);
let configLoaded=false;
async function revealConfig(){
  if(!$('notion').open||configLoaded)return;
  configLoaded=true;controls(true);let canTest=false;
  try{
    const config=await getConfig();
    $('target-type').value=config.targetType;$('target-id').value=config.targetId;
    $('source-id').value=config.dataSourceId;$('remember-token').checked=config.rememberToken;
    targetType();
    if(config.enabled){
      try{$('token').value=await readToken(config);}catch{}
      canTest=!!$('token').value&&await hasPermission();
      $('notion-badge').textContent=canTest?'已开启':'需要更新';
      status(canTest?'已开启。只读检查不会新建页面。':$('token').value?'需要重新授权，请点“开启并保存”。':'会话令牌已失效，请重新填写并保存。');
    }else status('尚未开启，不影响本地导出。');
  }catch(e){failure(e,'读取本地设置');}
  finally{controls(false);$('test').disabled=!canTest;}
}
$('notion').addEventListener('toggle',revealConfig);
function openFromLink(){if(location.hash==='#notion'){$('notion').open=true;$('notion').scrollIntoView?.();}}
window.addEventListener('hashchange',openFromLink);
$('save').addEventListener('click',async()=>{
  let canTest=false;
  try{
    const target=$('target-type').value;
    const config={enabled:true,targetType:target,targetId:normalizeID($('target-id').value),
      dataSourceId:target==='database'&&$('source-id').value.trim()?normalizeID($('source-id').value):'',
      rememberToken:$('remember-token').checked},token=$('token').value.trim();
    A.assert(validToken(token),'NOTION_CONFIG');
    const permission=chrome.permissions.request({origins:[NOTION_ORIGIN]});controls(true);
    A.assert(await permission,'NOTION_OFF');await saveConfig(config,token);
    canTest=true;$('notion-badge').textContent='已开启';
    diag.add('用户开启并保存 Notion 设置','本地设置','成功');status('已保存。发送对话前仍会单独确认。');
  }catch(e){failure(e,'保存 Notion 设置');}
  finally{controls(false);$('test').disabled=!canTest;}
});
$('disable').addEventListener('click',async()=>{
  controls(true);
  try{
    await disable();
    for(const id of ['token','target-id','source-id'])$(id).value='';
    $('remember-token').checked=false;$('target-type').value='page';targetType();
    $('notion-badge').textContent='已关闭';diag.add('关闭同步、清除令牌并撤权','本地设置','成功');
    status('已关闭同步，清除令牌并撤销权限。此前上传的内容仍在 Notion。');
  }catch(e){failure(e,'关闭 Notion');}
  finally{controls(false);$('test').disabled=true;}
});
$('notion').addEventListener('input',()=>{$('test').disabled=true;status('尚未保存此处改动。请先点“开启并保存”，再检查目标。');});
$('test').addEventListener('click',()=>chrome.tabs.create({url:chrome.runtime.getURL('notion.html?mode=test')}));
$('copy-diagnostic').addEventListener('click',()=>A.UI.copy(JSON.stringify(diag.snapshot(),null,2),$('status')));
try{$('notion-badge').textContent=(await getConfig()).enabled?'已开启':'已关闭';}
catch{$('notion-badge').textContent='需要检查';}
openFromLink();await revealConfig();
