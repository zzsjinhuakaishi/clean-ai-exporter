/* Grok 独立模块。树只用于确认分支；load-responses 只请求该分支 ID。 */
(() => {
  'use strict';
  const A=globalThis.CleanAI;
  const bubbleRole=el=>{
    let node=el;for(let i=0;i<4&&node;i++,node=node.parentElement){
      const direct=A.role(node.getAttribute('data-role')||node.getAttribute('data-message-author-role'));if(direct)return direct;
      const test=node.getAttribute('data-testid')||'';if(/user-message|human-message/.test(test))return 'user';if(/assistant-message|model-response/.test(test))return 'assistant';
    }
    node=el;for(let i=0;i<3&&node;i++,node=node.parentElement){
      if(node.classList.contains('items-end')||node.classList.contains('justify-end'))return 'user';
      if(node.classList.contains('items-start'))return 'assistant';
    }
    return null;
  };
  const config={candidates:[
    {selector:'[data-message-author-role="user"],[data-testid="user-message"],[data-role="user"],[data-role="human"]',role:'user'},
    {selector:'[data-message-author-role="assistant"],[data-testid="assistant-message"],[data-role="assistant"]',role:'assistant'},
    {selector:'.message-bubble',role:bubbleRole}
  ],thinking:'[data-testid="thinking"],[data-testid="reasoning"],[data-type="thinking"],.thinking-content',
    tools:'[data-testid="tool-result"],[data-type="tool_result"]'};
  function nodeData(payload,ctx){
    const p=payload?.data||payload;
    let nodes=Array.isArray(p)?p:p?.responseNodes||p?.nodes;
    if(!nodes&&p?.responseNode){
      const acc=[],seen=new Set();
      const visit=(node,parent=null)=>{A.assert(node&&typeof node==='object','BAD_SHAPE');const id=node.responseId||node.id;
        A.assert(!seen.has(id),'BAD_BRANCH');seen.add(id);acc.push({...node,parentResponseId:node.parentResponseId??parent});
        for(const child of node.children||[])if(child&&typeof child==='object')visit(child,id);
      };visit(p.responseNode);nodes=acc;
    }
    A.assert(Array.isArray(nodes)&&nodes.length,'BAD_SHAPE');
    // 某些树只给 children ID。仅用显式边补 parent，不用创建时间猜。
    const edge=new Map();
    for(const n of nodes)for(const child of n.childResponseIds||n.children||[]){
      const id=typeof child==='string'?child:child?.responseId||child?.id;if(!id)continue;
      const parent=n.responseId||n.id;A.assert(!edge.has(id)||edge.get(id)===parent,'BAD_BRANCH');edge.set(id,parent);
    }
    const idOf=n=>n.responseId||n.id;
    const rootsByEdges=nodes.filter(n=>!edge.has(idOf(n)));
    const implicitRoot=edge.size===nodes.length-1&&rootsByEdges.length===1?idOf(rootsByEdges[0]):null;
    const parentOf=n=>n.parentResponseId!==undefined?n.parentResponseId:n.parentId!==undefined?n.parentId:edge.has(idOf(n))?edge.get(idOf(n)):idOf(n)===implicitRoot?null:undefined;
    const leaf=p.currentLeafResponseId||p.currentResponseId||p.leafResponseId;
    if(!leaf)ctx?.diag?.warn('BRANCH_INFERRED');
    const visible=typeof document==='undefined'?[]:Array.from(document.querySelectorAll('[data-response-id]')).filter(A.DOM.visible).map(el=>el.getAttribute('data-response-id'));
    const branch=A.treeBranch(nodes,{getId:idOf,getParent:parentOf,leaf,visibleIds:visible});
    const ids=branch.map(idOf);A.assert(ids.every(x=>A.id(x)),'BAD_SHAPE');return ids;
  }
  function parseResponses(payloads,ids,ctx){
    const byId=new Map();let title='';
    for(const payload of payloads){
      const p=payload?.data||payload,items=Array.isArray(p)?p:p?.responses;
      A.assert(Array.isArray(items),'BAD_SHAPE');title=title||p.conversation?.title||p.title||'';
      for(const item of items){const response=item.response||item,id=response.responseId||response.id;
        A.assert(id&&!byId.has(id),'BAD_SHAPE');byId.set(id,response);}
    }
    const messages=[];
    for(const id of ids){
      const r=byId.get(id);A.assert(r,'BAD_BRANCH');
      const role=A.role(r.sender||r.role);if(!role)continue;
      const blocks=[],text=typeof r.message==='string'?r.message:A.string(r.text||r.content);
      const thought=typeof r.thinking==='string'?r.thinking:typeof r.reasoning==='string'?r.reasoning:'';
      if(thought)blocks.push(A.textBlock(thought,'thinking'));
      if(text)blocks.push(A.textBlock(text,r.isThinking?'thinking':'text'));
      for(const t of r.toolCalls||[])blocks.push({type:'tool',name:A.string(t.name)||'Grok 工具',phase:'call',text:A.safeJSON(t.arguments??t.input??t)});
      for(const t of r.toolResults||[])blocks.push({type:'tool',name:A.string(t.name)||'Grok 工具结果',phase:'result',text:A.safeJSON(t.result??t)});
      for(const image of r.generatedImages||r.images||[]){
        blocks.push({type:'image',alt:typeof image==='string'?'图片':image.alt||image.title||'图片',url:typeof image==='string'?image:image.url||image.imageUrl||''});
      }
      for(const image of r.imageAttachments||[]){blocks.push({type:'image',alt:image.fileName||'附件图片',url:typeof image==='string'?image:image.url||image.imageUrl||''});}
      if(!blocks.length){ctx?.diag?.warn('UNKNOWN_BLOCK');blocks.push({type:'tool',name:'未识别的 Grok 消息内容',text:A.safeJSON(r)});}
      messages.push({role,model:r.model||r.modelName,time:r.createTime||r.createdAt,blocks});
    }
    A.assert(messages.length,'BAD_SHAPE');return {title:title||A.pageTitle('Grok'),messages};
  }
  async function api(ctx){
    const nodes=await ctx.diag.step('读取 Grok 消息节点树','接口',()=>A.Network.request(ctx,'grokNodes'));
    const ids=await ctx.diag.step('确认 Grok 当前分支','接口',async()=>nodeData(nodes,ctx));
    ctx.allowedResponseIds=new Set(ids);const payloads=[];
    for(let i=0;i<ids.length;i+=100){ctx.check();payloads.push(await ctx.diag.step('读取 Grok 当前分支消息批次','接口',()=>A.Network.request(ctx,'grokResponses',{responseIds:ids.slice(i,i+100)})));}
    return ctx.diag.step('按节点顺序还原 Grok 消息','接口',async()=>parseResponses(payloads,ids,ctx));
  }
  async function dom(ctx){
    if(document.querySelector('.message-bubble')&&!document.querySelector('[data-message-author-role],[data-role="user"],[data-testid="user-message"]'))ctx.diag.warn('GROK_HEURISTIC');
    return A.DOM.read(ctx,config);
  }
  A.extractors.grok={api,dom,nodeData,parseResponses,config,probe:()=>A.DOM.candidates(config).length};
})();
