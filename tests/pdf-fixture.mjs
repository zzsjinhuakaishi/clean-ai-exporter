/* 原创虚构样例，不含用户的对话、ID、账号或日志。 */
export function pdfFixture(){
  return {platform:'Claude',title:'PDF 阅读版 · 正文与过程分离',url:'https://claude.ai/chat/pdf-fixture',exportedAt:'2026-10-07T08:09:10Z',messages:[
    {role:'user',time:'2026-10-06T00:00:00Z',blocks:[{type:'text',text:'请保留我们的对话正文，去掉后台运行日志。\n\n也请保留代码、表格、公式和交付文档。'}]},
    {role:'assistant',blocks:[{type:'thinking',text:'THOUGHT_ONLY_MARKER 我在估算文件大小。'},{type:'tool',name:'bash_tool',phase:'call',text:'TOOL_CALL_MARKER ls -la /fixture/'},{type:'tool',name:'bash_tool',phase:'result',text:'TOOL_OUTPUT_MARKER stdout returncode=0'}]},
    {role:'assistant',model:'claude-opus-4-1-20250805',time:'2026-10-06T00:01:00Z',blocks:[
      {type:'thinking',text:'THOUGHT_MIXED_MARKER 正在组织答案。'},
      {type:'text',text:'## 正式答复\n\n**结论：PDF 默认适合直接阅读。** 保存正文，不重新概括或改写你的话。\n\n- 保留双方的完整表达。\n- 省去工具输入、输出与思考记录。\n\n### 正文中的代码不能误删\n\n```bash\n# bash_tool 是这里讨论的名称，不是运行记录\nprintf "正文代码\\n"\n```\n\n| 保留项 | 处理方式 |\n| --- | --- |\n| 用户与 AI 正文 | 原样保留 |\n| 正文代码与表格 | 保留结构 |\n| 思考、工具记录 | 默认不排入 PDF |\n\n行内公式 $a^2+b^2=c^2$，独立公式：\n\n$$\\frac{1}{2}+\\frac{1}{3}=\\frac{5}{6}$$\n\n> 这是正文中的引用，应继续保留。\n\n正文里的“思考过程”和“bash_tool”只是文字，不能据此删除。 [资料来源](https://example.org/reference)'},
      {type:'artifact',title:'交付文档：阅读说明',language:'markdown',text:'### 使用说明\n\n这是 AI 交付给你的文档，不是后台日志。\n\n1. 点击导出 PDF。\n2. 选择另存为 PDF。\n\n**交付正文保留标记 ARTIFACT_KEEP。**'},
      {type:'tool',name:'result',phase:'result',text:'TOOL_MIXED_MARKER huge backend detail'}]},
    {role:'user',blocks:[{type:'image',alt:'用户上传的图片（未内嵌也不能丢掉整条消息）',url:'https://example.org/image.png'}]},
    {role:'assistant',blocks:[{type:'tool',name:'stdout',text:'TOOL_LAST_MARKER private process'},{type:'text',text:' \n  '}]},
    {role:'assistant',blocks:[{type:'text',text:'最后的回复：上述正文、交付内容和图片消息均已保留。FINAL_REPLY_MARKER'}]}
  ]};
}
