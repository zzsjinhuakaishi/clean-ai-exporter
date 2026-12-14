/* PDF 内容配置：只处理统一格式，不读取网站、不联网、不改写原始记录。 */
const A = globalThis.CleanAI;

export function pdfOptions(preferences = {}) {
  const reading = preferences.pdfMode !== 'custom';
  return {
    ...preferences,
    pdfMode: reading ? 'reading' : 'custom',
    includeThinking: reading ? false : !!preferences.includeThinking,
    includeTools: reading ? false : !!preferences.includeTools,
    readingPDF: reading
  };
}

export function printableBlock(block,options){
  if((block.type==='thinking'&&!options.includeThinking)||(block.type==='tool'&&!options.includeTools))return false;
  return block.type==='image'||block.type==='artifact'||(typeof block.text==='string'&&!!block.text.trim());
}
export function preparePDF(conversation, selected, preferences = {}) {
  A.assert(conversation && Array.isArray(conversation.messages), 'NO_DOM');
  const options = pdfOptions(preferences);
  const stats = {selectedCount: 0, messageCount: 0, userCount: 0, assistantCount: 0,
    omittedMessages: 0, omittedThinking: 0, omittedTools: 0};
  const messages = [];
  conversation.messages.forEach((message, index) => {
    if (selected && !selected.has(index)) return;
    if (!['user', 'assistant'].includes(message.role)) return;
    stats.selectedCount++;
    const blocks = [];
    for (const block of message.blocks || []) {
      if (block.type === 'thinking' && !options.includeThinking) { stats.omittedThinking++; continue; }
      if (block.type === 'tool' && !options.includeTools) { stats.omittedTools++; continue; }
      // 只按已归类的块筛选，不按“bash”“思考”等关键词删正文或代码。
      // 图片/Artifact 即使只剩占位也保留，不能把用户上传的图片消息当空消息丢掉。
      if (printableBlock(block,options)) blocks.push({...block});
    }
    if (!blocks.length) { stats.omittedMessages++; return; }
    messages.push({...message, blocks});
    if (message.role === 'user') stats.userCount++; else stats.assistantCount++;
  });
  A.assert(messages.length, 'PDF_NO_CONTENT');
  stats.messageCount = messages.length;
  return {conversation: {...conversation, messages}, options, stats};
}

export function pdfSummary(prepared) {
  const {stats, options} = prepared;
  const mode = options.pdfMode === 'reading' ? '阅读版：不含思考与工具记录' : '自定义版：按思考 / 工具选项';
  return `${mode}。选中 ${stats.selectedCount} 条，PDF 保留 ${stats.messageCount} 条` +
    (stats.omittedMessages ? `；${stats.omittedMessages} 条过滤后没有正文，未排入 PDF` : '') + '。';
}
