/* Kimi 独立读取器。选择器为待实测兼容候选；失败有中文诊断，不遍历整页猜消息。 */
(() => {
  'use strict';const A=globalThis.CleanAI,U=A.ExtractorUtils;
  const config={candidates:[
    {selector:'[data-message-author-role="user"],[data-role="user"],.chat-content-item-user,.segment-user,[class*="user-message"]',role:'user'},
    {selector:'[data-message-author-role="assistant"],[data-role="assistant"],.chat-content-item-assistant,.segment-assistant,[class*="assistant-message"]',role:'assistant'}
  ],thinking:'[data-type="thinking"],.thinking-content,[class*="thinking-content"]',tools:'[data-type="tool_result"],[data-testid="tool-result"]'};
  A.extractors.kimi={preferDOM:true,dom:ctx=>A.DOM.read(ctx,config),config,probe:()=>A.DOM.candidates(config).length};
})();
