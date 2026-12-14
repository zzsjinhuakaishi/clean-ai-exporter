/* Perplexity 独立读取器。选择器为待实测兼容候选；失败有中文诊断，不遍历整页猜消息。 */
(() => {
  'use strict';const A=globalThis.CleanAI,U=A.ExtractorUtils;
  const config={candidates:[
    {selector:'[data-message-author-role="user"],[data-testid="user-query"],[data-testid="query-text"],[data-role="user"]',role:'user'},
    {selector:'[data-message-author-role="assistant"],[data-testid="answer"],[data-testid="answer-text"],[data-role="assistant"],.prose',role:'assistant'}
  ],thinking:'[data-type="thinking"],[data-testid="reasoning"]',tools:'[data-type="tool_result"],[data-testid="tool-result"]'};
  function parse(payload,ctx){
    const p=payload?.data||payload;let messages=[];
    if(Array.isArray(p?.messages))messages=U.ordered(p.messages,p.current_message_id,ctx).map(m=>U.message(m,ctx)).filter(Boolean);
    else {
      A.assert(Array.isArray(p?.entries)&&p.entries.length,'BAD_SHAPE');
      for(const entry of p.entries){
        const q=entry.query??entry.question;A.assert(typeof q==='string','BAD_SHAPE');
        let answer=entry.answer??entry.text;
        if(typeof answer==='string'&&answer.trim().startsWith('{')){try{const object=JSON.parse(answer);if(typeof object.answer==='string')answer=object.answer;else if(typeof object.text==='string')answer=object.text;}catch{/* 非 JSON 正文原样保留。 */}}
        A.assert(typeof answer==='string'||Array.isArray(answer),'BAD_SHAPE');
        messages.push({role:'user',blocks:[A.textBlock(q)]},{role:'assistant',blocks:U.blocks(answer,ctx)});
      }ctx.diag.warn('API_PARTIAL');
    }return U.done(p.title,messages,ctx);
  }
  async function api(ctx){ctx.diag.warn('API_UNTESTED');
    const data=await ctx.diag.step('读取 Perplexity 当前线程','接口',()=>A.Network.request(ctx,'perplexityThread'));
    return ctx.diag.step('解析 Perplexity 问答','接口',async()=>parse(data,ctx));
  }
  A.extractors.perplexity={api,parse,config,dom:ctx=>A.DOM.read(ctx,config),probe:()=>A.DOM.candidates(config).length};
})();
