/* Google AI Studio 独立读取器。选择器为待实测兼容候选；失败有中文诊断，不遍历整页猜消息。 */
(() => {
  'use strict';const A=globalThis.CleanAI,U=A.ExtractorUtils;
  const config={candidates:[
    {selector:'[data-message-author-role="user"],ms-chat-turn[data-role="user"],ms-chat-turn[role="user"],.chat-turn-container.user',role:'user'},
    {selector:'[data-message-author-role="assistant"],ms-chat-turn[data-role="model"],ms-chat-turn[role="model"],.chat-turn-container.model',role:'assistant'}
  ],thinking:'ms-thought-chunk,[data-type="thinking"],.thoughts-content',tools:'[data-type="tool_result"],[data-testid="tool-result"]'};
  // 有些 AI Studio 版本只在回合标题中标注 User / Model；仅接受精确角色标签，不按奇偶猜测。
  config.candidates.push({selector:'ms-chat-turn',role:el=>{
    const label=(el.querySelector('.turn-role,.author-label,[data-testid="role"]')?.textContent||'').trim().toLowerCase();
    return ['user','用户'].includes(label)?'user':['model','assistant','模型'].includes(label)?'assistant':null;
  }});
  A.extractors.aistudio={preferDOM:true,dom:ctx=>A.DOM.read(ctx,config),config,probe:()=>A.DOM.candidates(config).length};
})();
