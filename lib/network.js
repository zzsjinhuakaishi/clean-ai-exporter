/* AI 网站主动请求出口。只允许固定读取接口，或当前对话中的同源图片。
 * 没有后台代理，没有请求拦截，没有 Origin/Referer/Cookie 伪造。
 */
(() => {
  'use strict';
  const A=globalThis.CleanAI;
  function descriptor(ctx,kind,args){
    const r=ctx.route,id=encodeURIComponent(r.id);let path,method='GET',body,headers={};
    if(kind==='claudeConversation'&&r.key==='claude'){
      // Cowork 与普通聊天不是同一类 ID／接口；即使误调用也必须在 fetch 前拒绝。
      A.assert(r.surface!=='cowork'&&!r.domOnly&&!/^(?:cse_|session_)/.test(r.id),'BAD_ENDPOINT');
      A.assert(A.id(args.org),'BAD_ENDPOINT');
      path=`/api/organizations/${encodeURIComponent(args.org)}/chat_conversations/${id}?tree=True&rendering_mode=messages&render_all_tools=true`;
    }else if(kind==='chatgptSession'&&r.key==='chatgpt')path='/api/auth/session';
    else if(kind==='chatgptConversation'&&r.key==='chatgpt'){
      A.assert(typeof args.token==='string'&&args.token.length>0&&args.token.length<32000&&!/[\r\n]/.test(args.token),'NO_TOKEN');
      path=`/backend-api/conversation/${id}`;headers.Authorization=`Bearer ${args.token}`;
    }else if(kind==='grokNodes'&&r.key==='grok')path=`/rest/app-chat/conversations/${id}/response-node`;
    else if(kind==='grokResponses'&&r.key==='grok'){
      A.assert(Array.isArray(args.responseIds)&&args.responseIds.length>0&&args.responseIds.length<=100&&args.responseIds.every(x=>A.id(x)),'BAD_ENDPOINT');
      A.assert(args.responseIds.every(x=>ctx.allowedResponseIds?.has(x)),'BAD_ENDPOINT');
      path=`/rest/app-chat/conversations/${id}/load-responses`;method='POST';
      headers['Content-Type']='application/json';body=JSON.stringify({responseIds:args.responseIds});
    }else if(kind==='deepseekHistory'&&r.key==='deepseek'){
      A.assert(typeof args.token==='string'&&args.token.length>0&&args.token.length<32000&&!/[\r\n]/.test(args.token),'NO_TOKEN');
      path=`/api/v0/chat/history_messages?chat_session_id=${id}&cache_version=0`;headers.Authorization=`Bearer ${args.token}`;
    }else if(kind==='qwenChat'&&r.key==='qwen'&&r.origin==='https://chat.qwen.ai'){
      A.assert(typeof args.token==='string'&&args.token.length>0&&args.token.length<32000&&!/[\r\n]/.test(args.token),'NO_TOKEN');
      path=`/api/v2/chats/${id}`;headers.Authorization=`Bearer ${args.token}`;
    }else if(kind==='yuanbaoDetail'&&r.key==='yuanbao'){
      path='/api/user/agent/conversation/v1/detail';method='POST';headers['Content-Type']='application/json';body=JSON.stringify({conversationId:r.id});
    }else if(kind==='perplexityThread'&&r.key==='perplexity')path=`/rest/thread/${id}`;
    else if(kind==='copilotHistory'&&r.key==='copilot'&&!r.domOnly)path=`/c/api/conversations/${id}/history?api-version=2`;
    else if(kind==='image'){
      let u;try{u=new URL(args.url,r.origin);}catch{throw new A.SafeError('BAD_ORIGIN');}
      A.assert(u.origin===r.origin&&!u.username&&!u.password&&['https:','blob:'].includes(u.protocol),'BAD_ORIGIN');
      // URL 必须刚刚从当前对话的消息／图片节点收集，网页不能传任意 fetch 指令。
      A.assert(ctx.allowedImageURLs?.has(u.href),'BAD_ENDPOINT');path=u.href;
    }else throw new A.SafeError('BAD_ENDPOINT');
    const url=new URL(path,r.origin);
    A.assert(url.origin===r.origin,'BAD_ORIGIN');
    return {url:url.href,method,headers,body};
  }
  async function boundedBody(response,limit,controller){
    const announced=Number(response.headers.get('content-length'));
    if(Number.isFinite(announced)&&announced>limit){controller.abort();throw new A.SafeError('TOO_LARGE',response.status);}
    const reader=response.body?.getReader();A.assert(reader,'NETWORK');
    const parts=[];let size=0;
    try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;
      if(size>limit){controller.abort();throw new A.SafeError('TOO_LARGE',response.status);}parts.push(value);}}
    finally{reader.releaseLock();}
    const bytes=new Uint8Array(size);let offset=0;for(const p of parts){bytes.set(p,offset);offset+=p.length;}return bytes;
  }
  async function request(ctx,kind,args={}){
    ctx.check();const d=descriptor(ctx,kind,args),controller=new AbortController();let timeout=false;
    const abort=()=>controller.abort();ctx.signal?.addEventListener('abort',abort,{once:true});
    const timer=setTimeout(()=>{timeout=true;controller.abort();},kind==='image'?12000:22000);
    let status=null;
    try{
      // NETWORK-1：AI 网站读取的唯一 fetch；Notion 使用独立出口。所有调用地址由上面的固定分发表生成。
      const response=await fetch(d.url,{method:d.method,headers:d.headers,body:d.body,
        credentials:d.url.startsWith('blob:')?'omit':'include',mode:'same-origin',redirect:'error',cache:'no-store',signal:controller.signal});
      status=response.status;
      if(!response.ok)throw new A.SafeError('HTTP',status);
      if(response.url&&new URL(response.url).origin!==ctx.route.origin)throw new A.SafeError('BAD_ORIGIN',status);
      const mime=(response.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
      if(kind==='image'&&!/^image\/(png|jpeg|gif|webp|avif)$/.test(mime))throw new A.SafeError('IMAGE_TYPE',status);
      const bytes=await boundedBody(response,kind==='image'?A.LIMITS.maxImageBytes:A.LIMITS.maxJSONBytes,controller);
      ctx.check();
      ctx.diag.add(kind==='image'?'读取同源图片':'请求本站接口','接口','成功','',status);
      if(kind==='image')return new Blob([bytes],{type:mime});
      try{return JSON.parse(new TextDecoder().decode(bytes));}catch{throw new A.SafeError('BAD_JSON',status);}
    }catch(raw){
      const e=ctx.signal?.aborted?new A.SafeError('CANCELLED',status,raw):timeout?new A.SafeError('TIMEOUT',status,raw):
        raw instanceof A.SafeError?raw:new A.SafeError('NETWORK',status,raw);
      throw e;
    }finally{clearTimeout(timer);ctx.signal?.removeEventListener('abort',abort);}
  }
  A.Network={request,descriptor};
})();
