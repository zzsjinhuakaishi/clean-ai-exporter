/* ChatGPT 独立模块。只在本次请求的局部变量中使用 accessToken。 */
(() => {
  'use strict';
  const A=globalThis.CleanAI;
  const config={candidates:[
    {selector:'[data-message-author-role="user"]',role:'user'},
    {selector:'[data-message-author-role="assistant"]',role:'assistant'}
  ],thinking:'[data-testid="reasoning"],[data-testid="reasoning-content"],[data-message-type="thinking"],[data-thoughts]',
    tools:'[data-testid="tool-result"],[data-message-type="tool"]'};
  const stringContent=value=>typeof value==='string'?value:Array.isArray(value)?value.map(v=>typeof v==='string'?v:A.string(v.text||v.content)).filter(Boolean).join('\n'):'';
  function blocksFor(m,ctx){
    const c=m.content||{},meta=m.metadata||{},channel=m.channel||meta.channel||'';
    const thinking=channel==='analysis'||meta.is_reasoning===true||['thoughts','reasoning_recap','reasoning','analysis'].includes(c.content_type);
    const result=[];
    if(c.content_type==='code')result.push(thinking?A.textBlock(A.fence(A.string(c.text),c.language),'thinking'):{type:'code',language:A.string(c.language),text:A.string(c.text)});
    else if(c.content_type==='thoughts'&&Array.isArray(c.thoughts)){
      for(const t of c.thoughts)result.push(A.textBlock([A.string(t.summary),A.string(t.content||t.text)].filter(Boolean).join('\n\n'),'thinking'));
    }else if(typeof c.text==='string')result.push(A.textBlock(c.text,thinking?'thinking':'text'));
    else if(typeof c.content==='string')result.push(A.textBlock(c.content,thinking?'thinking':'text'));
    for(const p of Array.isArray(c.parts)?c.parts:[]){
      if(typeof p==='string'){result.push(A.textBlock(p,thinking?'thinking':'text'));continue;}
      if(!p||typeof p!=='object')continue;
      const t=p.content_type||p.type;
      if(t==='image_asset_pointer'||t==='image'){
        const s=p.source||{};
        result.push({type:'image',alt:p.alt||'图片',url:p.url||p.image_url?.url||'',
          dataUrl:s.type==='base64'?`data:${s.media_type};base64,${s.data}`:'',sourceRef:A.string(p.asset_pointer)});
      }else if(t==='text'||typeof p.text==='string')result.push(A.textBlock(p.text,thinking?'thinking':'text'));
      else if(t==='audio_transcription')result.push(A.textBlock(p.text||p.transcription||''));
      else {ctx?.diag?.warn('UNKNOWN_BLOCK');result.push({type:'tool',name:'未识别的 ChatGPT 内容块',text:A.safeJSON(p)});}
    }
    if(m.author?.role==='tool'||(m.recipient&&m.recipient!=='all')){
      const text=result.map(b=>b.text||A.imageMarkdown(b)).join('\n\n')||A.safeJSON(c);
      return [{type:'tool',name:A.string(m.author?.name||m.recipient)||'工具',phase:m.author?.role==='tool'?'result':'call',text}];
    }
    if(!result.length&&Object.keys(c).length&&!['user_editable_context','system_error'].includes(c.content_type)){
      ctx?.diag?.warn('UNKNOWN_BLOCK');result.push({type:'tool',name:'未识别的 ChatGPT 消息内容',text:A.safeJSON(c)});
    }
    return result;
  }
  function parse(payload,ctx){
    const p=payload?.mapping?payload:payload?.data;A.assert(p&&p.mapping&&typeof p.mapping==='object'&&!Array.isArray(p.mapping),'BAD_SHAPE');
    const nodes=Object.entries(p.mapping).map(([id,node])=>({...node,_nodeId:id}));
    const leaf=p.current_node; if(!leaf)ctx?.diag?.warn('BRANCH_INFERRED');
    const visible=typeof document==='undefined'?[]:Array.from(document.querySelectorAll('[data-message-id]')).filter(A.DOM.visible).map(el=>el.getAttribute('data-message-id'))
      .map(id=>nodes.find(n=>n.message?.id===id)?._nodeId).filter(Boolean);
    const branch=A.treeBranch(nodes,{getId:n=>n._nodeId,getParent:n=>n.parent,leaf,visibleIds:visible});
    const messages=[];
    for(const node of branch){
      const m=node.message;if(!m)continue;
      const originalRole=m.author?.role,meta=m.metadata||{};
      if(['system','developer'].includes(originalRole)||meta.is_visually_hidden_from_conversation===true||meta.is_hidden===true||meta.is_user_system_message===true)continue;
      const role=A.role(originalRole);
      if(!role&&originalRole!=='tool')continue;
      const blocks=blocksFor(m,ctx);if(!blocks.length)continue;
      // file-service:// 是不透明引用。不猜下载接口；只补同一消息已经显示的图片。
      if(typeof document!=='undefined'&&m.id){
        const root=document.querySelector(`[data-message-id="${CSS.escape(String(m.id))}"]`);
        const imgs=root?Array.from(root.querySelectorAll('img')).filter(img=>!img.closest('button,.avatar,[data-testid*="avatar"]')):[];
        let i=0;
        for(const b of blocks)if(b.type==='image'&&!b.url&&!b.dataUrl&&imgs[i]){
          b._element=imgs[i];b.url=imgs[i].currentSrc||imgs[i].getAttribute('src')||'';b.alt=imgs[i].alt||b.alt;i++;
        }
      }
      if(originalRole==='tool'){
        const previous=messages.at(-1);
        if(previous?.role==='assistant')previous.blocks.push(...blocks);
        else messages.push({role:'assistant',blocks});
      }else messages.push({role,model:meta.model_slug||meta.default_model_slug,time:m.create_time,blocks});
    }
    A.assert(messages.length,'BAD_SHAPE');return {title:p.title||A.pageTitle('ChatGPT'),messages};
  }
  async function api(ctx){
    const session=await ctx.diag.step('请求本站登录会话','接口',()=>A.Network.request(ctx,'chatgptSession'));
    let token=await ctx.diag.step('取得本站 accessToken','接口',async()=>{A.assert(typeof session?.accessToken==='string'&&session.accessToken,'NO_TOKEN');return session.accessToken;});
    // 不保存整个 session，更不把它交给预览页或诊断系统。
    if(session&&typeof session==='object')delete session.accessToken;
    try{
      const payload=await ctx.diag.step('读取当前 ChatGPT 对话','接口',()=>A.Network.request(ctx,'chatgptConversation',{token}));
      return await ctx.diag.step('沿 current_node 回溯 ChatGPT 分支','接口',async()=>parse(payload,ctx));
    }finally{token='';}
  }
  A.extractors.chatgpt={api,dom:ctx=>A.DOM.read(ctx,config),parse,blocksFor,config,probe:()=>A.DOM.candidates(config).length};
})();
