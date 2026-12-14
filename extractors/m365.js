/* Microsoft 365 Copilot 独立读取器。选择器为待实测兼容候选；失败有中文诊断，不遍历整页猜消息。 */
(() => {
  'use strict';const A=globalThis.CleanAI,U=A.ExtractorUtils;
  const config={candidates:[
    {selector:'[data-message-author-role="user"],[data-role="user"],[data-testid="user-message"],[data-content="user-message"]',role:'user'},
    {selector:'[data-message-author-role="assistant"],[data-role="assistant"],[data-testid="assistant-message"],[data-content="ai-message"]',role:'assistant'}
  ],thinking:'[data-type="thinking"],[data-testid="reasoning"]',tools:'[data-type="tool_result"],[data-testid="tool-result"]'};
  A.extractors.m365={preferDOM:true,dom:ctx=>A.DOM.read(ctx,config),config,probe:()=>A.DOM.candidates(config).length};
})();
