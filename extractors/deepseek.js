/* DeepSeek 独立读取器。选择器为待实测兼容候选；失败有中文诊断，不遍历整页猜消息。 */
(() => {
  'use strict';const A=globalThis.CleanAI,U=A.ExtractorUtils;
  const config={candidates:[
    {selector:'[data-message-author-role="user"],[data-role="user"],[data-testid="user-message"],.ds-message--user,[class*="user-message"],[class*="userMessage"]',role:'user'},
    {selector:'[data-message-author-role="assistant"],[data-role="assistant"],[data-testid="assistant-message"],.ds-message--assistant,.ds-markdown',role:'assistant'}
  ],thinking:'[data-type="thinking"],.ds-think-content,[class*="thinking-content"]',tools:'[data-type="tool_result"],[data-testid="tool-result"]'};
  function parse(payload,ctx){
    const p=payload?.data?.biz_data||payload?.data||payload;
    A.assert((payload?.code==null||payload.code===0)&&(payload?.data?.biz_code==null||payload.data.biz_code===0),'BAD_SHAPE');
    const items=p?.chat_messages||p?.messages;
    const branch=U.ordered(items,p.current_message_id??p.current_leaf_message_id??p.chat_session?.current_message_id,ctx);
    const messages=[];for(const raw of branch){const m={...raw};
      if(Array.isArray(raw.fragments)&&raw.fragments.length){m.content=raw.fragments.map(f=>{
        const t=String(f.type||'').toUpperCase();
        return {type:['THINK','THINKING','REASONING'].includes(t)?'thinking':['REQUEST','RESPONSE','ANSWER','TEXT'].includes(t)?'text':f.type,text:f.content??f.text};
      });m.reasoning_content='';m.thinking='';m.reasoning='';}
      const out=U.message(m,ctx);if(out)messages.push(out);
    }
    return U.done(p.chat_session?.title||p.title,messages,ctx);
  }
  async function api(ctx){ctx.diag.warn('API_UNTESTED');let token;
    try{token=await ctx.diag.step('读取本站 userToken','接口',async()=>U.token('userToken','value'));
      const data=await ctx.diag.step('读取 DeepSeek 当前历史','接口',()=>A.Network.request(ctx,'deepseekHistory',{token}));
      return await ctx.diag.step('解析 DeepSeek 消息与分支','接口',async()=>parse(data,ctx));
    }finally{token=null;}
  }
  A.extractors.deepseek={api,parse,config,dom:ctx=>A.DOM.read(ctx,config),probe:()=>A.DOM.candidates(config).length};
})();
