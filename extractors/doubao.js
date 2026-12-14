/* 豆包 独立读取器。选择器为待实测兼容候选；失败有中文诊断，不遍历整页猜消息。 */
(() => {
  'use strict';const A=globalThis.CleanAI,U=A.ExtractorUtils;
  const config={candidates:[
    {selector:'[data-message-author-role="user"],[data-testid="user_message"],[data-testid="user-message"],[data-role="user"],[class*="user-message"]',role:'user'},
    {selector:'[data-message-author-role="assistant"],[data-testid="assistant_message"],[data-testid="assistant-message"],[data-role="assistant"],[class*="assistant-message"]',role:'assistant'}
  ],thinking:'[data-testid="thinking-content"],[data-type="thinking"],[class*="thinking-content"]',tools:'[data-type="tool_result"],[data-testid="tool-result"]'};
  A.extractors.doubao={preferDOM:true,dom:ctx=>A.DOM.read(ctx,config),config,probe:()=>A.DOM.candidates(config).length};
})();
