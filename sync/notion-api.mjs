/* 唯一 Notion 请求出口。只由用户确认后的独立同步页加载，不注入 AI 网页。 */
import {getConfig,hasPermission,readToken,normalizeID} from './config.mjs';
import {conversationBlocks,batches} from './blocks.mjs';
const A=globalThis.CleanAI;
export const API_VERSION='2025-09-03';
const API='https://api.notion.com';
const same=(a,b)=>a.enabled&&b.enabled&&['targetType','targetId','dataSourceId','rememberToken'].every(k=>a[k]===b[k]);
function delay(ms,signal){return new Promise((resolve,reject)=>{if(signal?.aborted){reject(new A.SafeError('CANCELLED'));return;}const stop=()=>{clearTimeout(timer);reject(new A.SafeError('CANCELLED'));};const timer=setTimeout(()=>{signal?.removeEventListener('abort',stop);resolve();},ms);signal?.addEventListener('abort',stop,{once:true});});}
function retryDelay(value){if(!value)return 1000;const seconds=Number(value);if(Number.isFinite(seconds))return Math.max(1000,Math.ceil(seconds*1000));const date=Date.parse(value);return Number.isFinite(date)?Math.max(1000,date-Date.now()):1000;}
async function boundedJSON(response){
  if(Number(response.headers.get('content-length'))>8*1024*1024)throw new A.SafeError('TOO_LARGE');
  const reader=response.body?.getReader();A.assert(reader,'BAD_JSON');const chunks=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;A.assert(size<=8*1024*1024,'TOO_LARGE');chunks.push(value);}}
  catch(e){await reader.cancel().catch(()=>{});throw e;}finally{reader.releaseLock();}
  const bytes=new Uint8Array(size);let i=0;for(const chunk of chunks){bytes.set(chunk,i);i+=chunk.length;}
  try{return JSON.parse(new TextDecoder().decode(bytes));}catch{throw new A.SafeError('BAD_JSON');}
}
export function createClient({config,signal,diagnostic,onProgress=()=>{}}){
  A.assert(config?.enabled,'NOTION_OFF');const original={...config};let lastRequest=0,createdID=null,sourceID=null;
  const state={pageURL:'',confirmedBlocks:0,totalBlocks:0,uncertain:false,created:false};
  const diag=diagnostic||new A.Diagnostic('Notion');
  async function gate(){
    if(signal?.aborted)throw new A.SafeError('CANCELLED');
    const now=await getConfig();A.assert(now.enabled&&await hasPermission(),'NOTION_OFF');A.assert(same(original,now),'NOTION_CONFIG');return readToken(now);
  }
  function descriptor(kind,p={}){
    if(kind==='page'&&original.targetType==='page')return {method:'GET',path:'/v1/pages/'+normalizeID(original.targetId),label:'读取目标页面'};
    if(kind==='database'&&original.targetType==='database')return {method:'GET',path:'/v1/databases/'+normalizeID(original.targetId),label:'读取数据库数据源清单'};
    if(kind==='source'&&sourceID)return {method:'GET',path:'/v1/data_sources/'+normalizeID(sourceID),label:'读取数据源标题字段'};
    if(kind==='create'&&!createdID&&p.destination){
      A.assert(p.destination.type==='page_id'&&original.targetType==='page'&&p.destination.id===original.targetId||p.destination.type==='data_source_id'&&p.destination.id===sourceID,'BAD_ENDPOINT');
      const properties=Object.create(null);properties[p.destination.titleKey]={type:'title',title:[{type:'text',text:{content:String(p.title).slice(0,1900)}}]};
      return {method:'POST',path:'/v1/pages',body:{parent:{type:p.destination.type,[p.destination.type]:p.destination.id},properties},label:'创建新的存档页面'};
    }
    if(kind==='append'&&createdID){A.assert(Array.isArray(p.children)&&p.children.length>0&&p.children.length<=100,'BAD_ENDPOINT');return {method:'PATCH',path:'/v1/blocks/'+normalizeID(createdID)+'/children',body:{children:p.children},label:'追加所选对话内容'};}
    throw new A.SafeError('BAD_ENDPOINT');
  }
  async function request(kind,p={}){
    const d=descriptor(kind,p),write=d.method!=='GET';const body=d.body?JSON.stringify(d.body):undefined;
    if(body)A.assert(new TextEncoder().encode(body).length<480000,'TOO_LARGE');
    return diag.step(d.label,'Notion API',async()=>{
      for(let attempt=0;attempt<4;attempt++){
        // 等待与授权重读在请求发出前进行；关开关、撤权、改目标都会停止。
        await delay(Math.max(0,350-(Date.now()-lastRequest)),signal);let token=await gate();
        const controller=new AbortController(),abort=()=>controller.abort();signal?.addEventListener('abort',abort,{once:true});
        const timer=setTimeout(abort,25000);let response=null,started=false;
        try{
          if(signal?.aborted)throw new A.SafeError('CANCELLED');lastRequest=Date.now();started=true;
          // NETWORK-NOTION-1：本项目唯一对 api.notion.com 的 fetch。无 Cookie、无跳转、无来源伪装。
          response=await fetch(API+d.path,{method:d.method,headers:{Authorization:'Bearer '+token,'Notion-Version':API_VERSION,'Content-Type':'application/json'},body,credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal:controller.signal});
          token='';
          if([429,529].includes(response.status)&&attempt<3){
            const ms=Math.max(retryDelay(response.headers.get('retry-after')),1000*2**attempt)+Math.floor(Math.random()*200);await response.body?.cancel().catch(()=>{});
            if(ms>60000)throw new A.SafeError('NOTION_HTTP',response.status);
            onProgress('官方 API 限流，按 Retry-After 等待后再试；不会重复已确认内容。');
            clearTimeout(timer);signal?.removeEventListener('abort',abort);await delay(ms,signal);continue;
          }
          if(!response.ok){await response.body?.cancel().catch(()=>{});if(write&&response.status>=500&&![529].includes(response.status)){state.uncertain=true;throw new A.SafeError('NOTION_UNCERTAIN',response.status);}throw new A.SafeError('NOTION_HTTP',response.status);}
          let data;try{data=await boundedJSON(response);}catch(raw){if(write){state.uncertain=true;throw new A.SafeError('NOTION_UNCERTAIN',response.status);}throw raw;}
          return data;
        }catch(raw){
          if(raw instanceof A.SafeError)throw raw;
          if(write&&started){state.uncertain=true;throw new A.SafeError('NOTION_UNCERTAIN',response?.status||null,raw);}
          throw new A.SafeError(signal?.aborted?'CANCELLED':controller.signal.aborted?'TIMEOUT':'NETWORK',response?.status||null,raw);
        }finally{token='';clearTimeout(timer);signal?.removeEventListener('abort',abort);}
      }
      throw new A.SafeError('NOTION_HTTP');
    });
  }
  async function resolveTarget(){
    await gate();
    if(original.targetType==='page'){
      const page=await request('page');A.assert(page?.object==='page'&&normalizeID(page.id)===original.targetId&&!page.archived&&!page.in_trash,'NOTION_SCHEMA');
      return {type:'page_id',id:original.targetId,titleKey:'title'};
    }
    if(original.targetType==='database'){
      const db=await request('database');A.assert(db?.object==='database'&&normalizeID(db.id)===original.targetId&&Array.isArray(db.data_sources)&&!db.archived&&!db.in_trash,'NOTION_SCHEMA');
      const ids=db.data_sources.map(x=>normalizeID(x.id));
      if(original.dataSourceId){A.assert(ids.includes(original.dataSourceId),'NOTION_SCHEMA');sourceID=original.dataSourceId;}
      else{A.assert(ids.length===1,ids.length>1?'NOTION_MULTI':'NOTION_SCHEMA');sourceID=ids[0];}
    }else sourceID=original.targetId;
    const source=await request('source');A.assert(source?.object==='data_source'&&normalizeID(source.id)===sourceID&&source.properties&&!source.archived&&!source.in_trash,'NOTION_SCHEMA');
    const title=Object.entries(source.properties).find(([,v])=>v?.type==='title');A.assert(title,'NOTION_SCHEMA');
    return {type:'data_source_id',id:sourceID,titleKey:title[1].id||title[0]};
  }
  async function upload(conversation,options){
    A.assert(!state.created&&!state.uncertain,'NOTION_UNCERTAIN');
    const blocks=conversationBlocks(conversation,options),groups=batches(blocks);state.totalBlocks=blocks.length;
    onProgress('正在检查目标与标题字段…');const destination=await resolveTarget();
    onProgress('正在创建一个新的存档页面…');const page=await request('create',{destination,title:conversation.title});
    try{A.assert(page.object==='page','NOTION_UNCERTAIN');createdID=normalizeID(page.id);}catch{state.uncertain=true;throw new A.SafeError('NOTION_UNCERTAIN');}
    state.created=true;state.pageURL='https://www.notion.so/'+createdID.replace(/-/g,'');
    for(const group of groups){
      onProgress(`正在追加内容：已确认 ${state.confirmedBlocks} / ${state.totalBlocks} 个顶层块…`);
      const result=await request('append',{children:group});
      if(result?.object!=='list'||!Array.isArray(result.results)||result.results.length!==group.length){state.uncertain=true;throw new A.SafeError('NOTION_UNCERTAIN');}
      state.confirmedBlocks+=group.length;
    }
    diag.finish('Notion API',conversation.messages.length);return {...state};
  }
  return {resolveTarget,upload,state,diagnostic:diag};
}
