/* 只处理扩展本地设置和 Chrome 授权；本模块没有网络能力。 */
const A=globalThis.CleanAI;
export const NOTION_ORIGIN='https://api.notion.com/*';
export const defaults=Object.freeze({enabled:false,targetType:'page',targetId:'',dataSourceId:'',rememberToken:false});
export function normalizeID(input){
  let text=String(input||'').trim();
  if(/^https:\/\//i.test(text)){
    let u;try{u=new URL(text);}catch{throw new A.SafeError('NOTION_CONFIG');}
    A.assert((u.hostname==='notion.so'||u.hostname==='www.notion.so'||u.hostname.endsWith('.notion.site'))&&!u.username&&!u.password&&!u.port,'NOTION_CONFIG');
    text=u.pathname.split('/').filter(Boolean).at(-1)||'';
    const tail=text.match(/([a-f0-9]{32}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i);text=tail?.[1]||'';
  }
  const hex=text.replace(/-/g,'').toLowerCase();A.assert(/^[a-f0-9]{32}$/.test(hex),'NOTION_CONFIG');
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}
export async function lockStorage(){
  await chrome.storage.local.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'});
  await chrome.storage.session.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'});
}
export async function getConfig(){
  const raw=(await chrome.storage.local.get('notionConfig')).notionConfig;
  if(!raw?.enabled)return {...defaults};
  return {enabled:true,targetType:['page','database','data_source'].includes(raw.targetType)?raw.targetType:'page',targetId:normalizeID(raw.targetId),dataSourceId:raw.dataSourceId?normalizeID(raw.dataSourceId):'',rememberToken:raw.rememberToken===true};
}
export async function hasPermission(){return chrome.permissions.contains({origins:[NOTION_ORIGIN]});}
export function validToken(token){return typeof token==='string'&&/^[A-Za-z0-9_-]{16,4000}$/.test(token);}
export async function readToken(config){
  const area=config.rememberToken?chrome.storage.local:chrome.storage.session;
  const token=(await area.get('notionToken')).notionToken;A.assert(validToken(token),'NOTION_OFF');return token;
}
export async function saveConfig(config,token){
  A.assert(validToken(token),'NOTION_CONFIG');await lockStorage();A.assert(await hasPermission(),'NOTION_OFF');
  const clean={enabled:true,targetType:config.targetType,targetId:normalizeID(config.targetId),dataSourceId:config.dataSourceId?normalizeID(config.dataSourceId):'',rememberToken:config.rememberToken===true};
  A.assert(['page','database','data_source'].includes(clean.targetType),'NOTION_CONFIG');
  await chrome.storage.local.set({notionConfig:{...clean,enabled:false}});
  await chrome.storage.local.remove('notionToken');await chrome.storage.session.remove('notionToken');
  await (clean.rememberToken?chrome.storage.local:chrome.storage.session).set({notionToken:token});
  await chrome.storage.local.set({notionConfig:clean});
}
export async function disable(){
  // 先关开关；即使撤权失败，请求出口仍会拒绝。撤权/清理失败会交给界面报错。
  await chrome.storage.local.set({notionConfig:{...defaults}});
  await chrome.storage.local.remove('notionToken');await chrome.storage.session.remove('notionToken');
  await chrome.permissions.remove({origins:[NOTION_ORIGIN]});
}
