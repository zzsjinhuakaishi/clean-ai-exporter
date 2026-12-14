/* Microsoft Copilot 独立读取器。选择器为待实测兼容候选；失败有中文诊断，不遍历整页猜消息。 */
(() => {
  'use strict';const A=globalThis.CleanAI,U=A.ExtractorUtils;
  const config={candidates:[
    {selector:'[data-message-author-role="user"],[data-content="user-message"],[data-testid="user-message"],[data-role="user"]',role:'user'},
    {selector:'[data-message-author-role="assistant"],[data-content="ai-message"],[data-testid="assistant-message"],[data-role="assistant"]',role:'assistant'}
  ],thinking:'[data-type="thinking"],[data-testid="reasoning"]',tools:'[data-type="tool_result"],[data-testid="tool-result"]'};
  function parse(payload,ctx){
    const p=payload?.data?.conversation||payload?.data||payload?.conversation||payload;
    const items=U.ordered(p?.messages,p?.current_message_id,ctx);
    return U.done(p.title,items.map(m=>U.message({...m,content:m.content??m.text??m.contents},ctx)).filter(Boolean),ctx);
  }
  async function api(ctx){ctx.diag.warn('API_UNTESTED');
    const data=await ctx.diag.step('读取 Copilot 当前历史','接口',()=>A.Network.request(ctx,'copilotHistory'));
    return ctx.diag.step('解析 Copilot 消息','接口',async()=>parse(data,ctx));
  }
  A.extractors.copilot={api,parse,config,dom:ctx=>A.DOM.read(ctx,config),probe:()=>A.DOM.candidates(config).length};
})();
