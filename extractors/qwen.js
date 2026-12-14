/* 通义千问 独立读取器。选择器为待实测兼容候选；失败有中文诊断，不遍历整页猜消息。 */
(() => {
  'use strict';const A=globalThis.CleanAI,U=A.ExtractorUtils;
  const config={candidates:[
    {selector:'[data-message-author-role="user"],[data-role="user"],.user-message,[class*="questionItem"],[class*="question-item"]',role:'user'},
    {selector:'[data-message-author-role="assistant"],[data-role="assistant"],.assistant-message,[class*="answerItem"],[class*="answer-item"]',role:'assistant'}
  ],thinking:'[data-type="thinking"],.thinking-content,[class*="thinkingContent"]',tools:'[data-type="tool_result"],[data-testid="tool-result"]'};
  function parse(payload,ctx){
    const p=payload?.data?.chat||payload?.data||payload?.chat||payload;
    const history=p?.history;let items;
    if(history?.messages&&typeof history.messages==='object'&&!Array.isArray(history.messages)){
      const source=Object.entries(history.messages).map(([key,m])=>({...m,id:m.id??key}));
      const leaf=history.currentId??history.current_id;
      items=A.treeBranch(source,{getId:m=>String(m.id),getParent:m=>{const v=m.parentId!==undefined?m.parentId:m.parent_id;return v==null?v:String(v);},leaf:leaf==null?null:String(leaf),rootIds:['0','-1'].filter(root=>!source.some(m=>String(m.id)===root))});
    }else items=U.ordered(p?.messages,p?.currentId||p?.current_id,ctx,{parent:x=>x.parentId!==undefined?x.parentId:x.parent_id});
    return U.done(p.title,items.map(m=>U.message(m,ctx)).filter(Boolean),ctx);
  }
  async function api(ctx){ctx.diag.warn('API_UNTESTED');let token;
    try{token=await ctx.diag.step('读取本站 Qwen token','接口',async()=>U.token('token'));
      const data=await ctx.diag.step('读取国际版 Qwen 当前对话','接口',()=>A.Network.request(ctx,'qwenChat',{token}));
      return await ctx.diag.step('解析 Qwen 当前分支','接口',async()=>parse(data,ctx));
    }finally{token=null;}
  }
  A.extractors.qwen={api,parse,config,dom:ctx=>A.DOM.read(ctx,config),probe:()=>A.DOM.candidates(config).length};
})();
