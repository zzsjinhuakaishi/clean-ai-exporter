/* 腾讯元宝 独立读取器。选择器为待实测兼容候选；失败有中文诊断，不遍历整页猜消息。 */
(() => {
  'use strict';const A=globalThis.CleanAI,U=A.ExtractorUtils;
  const config={candidates:[
    {selector:'[data-message-author-role="user"],[data-role="user"],.agent-chat__list__item--human,.agent-chat__list__item--user,[class*="user-message"]',role:'user'},
    {selector:'[data-message-author-role="assistant"],[data-role="assistant"],.agent-chat__list__item--ai,.agent-chat__list__item--assistant,[class*="assistant-message"]',role:'assistant'}
  ],thinking:'[data-type="thinking"],.agent-chat__think,[class*="thinking-content"]',tools:'[data-type="tool_result"],[data-testid="tool-result"]'};
  function parse(payload,ctx){
    const p=payload?.data?.conversation||payload?.data||payload;
    const items=U.ordered(p?.messages||p?.convs||p?.conversation?.messages,p?.current_message_id,ctx),messages=[];
    for(const raw of items){const m={...raw};
      if(!m.content&&Array.isArray(m.speeches))m.content=m.speeches.flatMap(s=>Array.isArray(s.content)?s.content.map(b=>({...b,text:b.text??b.msg})):typeof s.content==='string'?[{type:'text',text:s.content}]:[]);
      const out=U.message(m,ctx,m.role||m.speaker);if(out)messages.push(out);
    }return U.done(p.title||p.conversationTitle,messages,ctx);
  }
  async function api(ctx){ctx.diag.warn('API_UNTESTED');
    const data=await ctx.diag.step('读取腾讯元宝当前对话','接口',()=>A.Network.request(ctx,'yuanbaoDetail'));
    return ctx.diag.step('解析腾讯元宝消息','接口',async()=>parse(data,ctx));
  }
  A.extractors.yuanbao={api,parse,config,dom:ctx=>A.DOM.read(ctx,config),probe:()=>A.DOM.candidates(config).length};
})();
