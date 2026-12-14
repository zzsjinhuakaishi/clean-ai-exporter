/* Gemini 使用用户允许的 DOM 优先方案；不猜 batchexecute 参数，不注入主环境。
 * 可选补读只向上滚动并收集已出现的节点，从不把“没继续变动”当作完整证明。
 */
(() => {
  'use strict';
  const A=globalThis.CleanAI;
  const config={candidates:[{selector:'user-query',role:'user'},{selector:'model-response',role:'assistant'}],
    thinking:'model-thoughts,[data-test-id="model-thoughts"],[data-testid="model-thoughts"]',
    tools:'[data-test-id="tool-result"],[data-testid="tool-result"]'};
  function stableID(el,role){
    const direct=el.getAttribute('data-message-id')||el.getAttribute('data-response-id')||el.getAttribute('data-turn-id')||el.id;
    if(direct)return role+':'+direct;
    const parent=el.closest('[data-turn-id],.conversation-container[id],[data-conversation-turn-id]');
    const id=parent?.getAttribute('data-turn-id')||parent?.getAttribute('data-conversation-turn-id')||parent?.id;
    return id?role+':'+id:null;
  }
  async function snapshot(ctx){
    const list=A.DOM.candidates(config),records=[];A.assert(list.length,'NO_DOM');
    for(const item of list){ctx.check();const blocks=await A.DOM.blocks(item.el,ctx,config);
      if(blocks.length)records.push({id:stableID(item.el,item.role),message:{role:item.role,blocks}});}
    A.assert(records.length,'NO_DOM');return records;
  }
  function mergeEarlier(order,store,records){
    const ids=records.map(r=>r.id);
    if(ids.some(id=>!id)||new Set(ids).size!==ids.length)return false;
    for(const r of records)store.set(r.id,r.message);
    if(!order.length){order.push(...ids);return true;}
    if(!ids.some(id=>order.includes(id))){order.unshift(...ids);return true;}
    for(let i=0;i<ids.length;i++){
      const id=ids[i];if(order.includes(id))continue;
      const next=ids.slice(i+1).find(x=>order.includes(x));
      if(next)order.splice(order.indexOf(next),0,id);
      else {const previous=ids.slice(0,i).reverse().find(x=>order.includes(x));order.splice(previous?order.indexOf(previous)+1:0,0,id);}
    }
    return true;
  }
  function scroller(){
    let node=document.querySelector('user-query,model-response')?.parentElement;
    while(node&&node!==document.body){const style=getComputedStyle(node);if(node.scrollHeight>node.clientHeight+40&&/(auto|scroll)/.test(style.overflowY))return node;node=node.parentElement;}
    return document.scrollingElement||document.documentElement;
  }
  async function dom(ctx){
    ctx.diag.warn('DOM_PARTIAL');ctx.diag.warn('DOM_THINKING');ctx.diag.warn('GEMINI_PARTIAL');
    let records=await ctx.diag.step('读取 Gemini 已加载消息','DOM',()=>snapshot(ctx));
    if(!ctx.options.loadHistory)return {title:A.pageTitle('Gemini'),messages:records.map(r=>r.message)};
    const root=scroller(),originalTop=root.scrollTop,originalHeight=root.scrollHeight;
    const order=[],store=new Map();let reliable=mergeEarlier(order,store,records),stable=0,finished=false;
    let fingerprint=records.map(r=>r.id||'无ID').join('|')+':'+records.length;
    const started=Date.now();
    try{
      for(let round=0;round<60&&Date.now()-started<70000;round++){
        ctx.check();root.scrollTo({top:0,behavior:'instant'});await A.wait(1000,ctx.signal);ctx.check();
        const next=await snapshot(ctx),nextFP=next.map(r=>r.id||'无ID').join('|')+':'+next.length;
        const before=order.length;if(!mergeEarlier(order,store,next))reliable=false;
        const unchanged=nextFP===fingerprint&&order.length===before&&root.scrollTop<=2;
        stable=unchanged?stable+1:0;fingerprint=nextFP;records=next;
        ctx.diag.add('向上补读 Gemini 历史','DOM','成功','',null,[],reliable?order.length:records.length);
        if(stable>=5){finished=true;ctx.diag.warn('GEMINI_STABLE_TOP');break;}
      }
      if(!finished)ctx.diag.warn('GEMINI_SCROLL_LIMIT');
    }finally{
      // 近似恢复原来的阅读位置；新增历史会改变页面高度。
      if(A.sameRoute(ctx.route,A.route(location.href)))root.scrollTo({top:Math.max(0,originalTop+root.scrollHeight-originalHeight),behavior:'instant'});
    }
    if(!reliable)ctx.diag.warn('GEMINI_NO_STABLE_ID');
    return {title:A.pageTitle('Gemini'),messages:reliable?order.map(id=>store.get(id)):records.map(r=>r.message)};
  }
  A.extractors.gemini={preferDOM:true,dom,config,snapshot,mergeEarlier,stableID,probe:()=>A.DOM.candidates(config).length};
})();
