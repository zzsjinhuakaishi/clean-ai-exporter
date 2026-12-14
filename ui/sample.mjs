// 内置虚构对话。演示与真实读取共用同一套导出器。
export function demoConversation(){
  const user=text=>({role:'user',blocks:[{type:'text',text}]});
  const answer=(text,other=[])=>({role:'assistant',blocks:[{type:'text',text},...other]});
  return {platform:'离线演示',title:'一周阅读计划与笔记整理',url:'',exportedAt:new Date().toISOString(),messages:[
    user('这周有五个晚上可以用来读书。怎么安排，周末才能记得住？'),
    answer('把周五留给回忆，前四天每天读一小节。\n\n- **开始前**，合上书，说说昨天记住了什么。\n- **读完后**，写下一句自己的解释，配一个例子。'),
    user('笔记能不能再简单点？'),
    answer('可以。每天只写三行，周五再把这几天的笔记串起来。\n\n| 写什么 | 怎么写 |\n| --- | --- |\n| 观点 | 一句话概括 |\n| 例子 | 用身边的事来解释 |\n| 疑问 | 明天先查这一条 |'),
    user('我只有半小时，复习和阅读各留多久？'),
    answer('可以按这个顺序试一天。\n\n1. 5 分钟回顾昨天的笔记。\n2. 20 分钟读新内容。\n3. 5 分钟写下三行笔记。\n\n新内容约占每天时间的 $\\frac{2}{3}$。',[
      {type:'thinking',text:'演示用的思考摘要。阅读版 PDF 会略去这一段。'},
      {type:'tool',name:'时间计算示例',text:'5 + 20 + 5 = 30'}]),
    user('给我一份明天能直接用的笔记模板。'),
    answer('把下面这份模板复制到笔记里即可。',[
      {type:'artifact',language:'markdown',title:'三行读书笔记',text:'## 日期和章节\n\n- 我的理解\n- 我想到的例子\n- 明天想弄懂的问题'}])
  ]};
}
