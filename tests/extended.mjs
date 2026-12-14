/* 原创合成样例；不是真实网站快照，不作已登录实测的证据。 */
import {convert,textRich,batches,conversationBlocks} from '../sync/blocks.mjs';
import {normalizeID} from '../sync/config.mjs';
const A=globalThis.CleanAI;
export async function extendedTests({test,check,equal,throws,host}){
  const ctx=key=>{const context={route:{key,platform:key,origin:'https://example.invalid',url:'https://example.invalid/chat/1'},diag:new A.Diagnostic('合成样例'),check(){},};context.images=new A.ImageCollector(context);return context;};
  await test('第二、三档路由识别与普通 Google/GitHub 拒绝',()=>{
    const paths={deepseek:'chat.deepseek.com/a/chat/s/demo',kimi:'kimi.com/chat/demo',qwen:'chat.qwen.ai/c/demo',doubao:'www.doubao.com/chat/demo',yuanbao:'yuanbao.tencent.com/chat/agent/demo',perplexity:'www.perplexity.ai/search/demo.ab',copilot:'copilot.microsoft.com/chats/demo',poe:'poe.com/chat/demo',aistudio:'aistudio.google.com/prompts/demo',notebooklm:'notebooklm.google.com/notebook/demo',googleai:'www.google.com/search?q=test&udm=50',github:'github.com/copilot/c/demo',m365:'m365.cloud.microsoft/chat/demo'};
    for(const [key,path] of Object.entries(paths))equal(A.route('https://'+path)?.key,key);
    for(const path of ['www.google.com/search?q=test','www.google.com/search?udm=500','www.google.com/searching?udm=50','github.com/owner/repo','github.com/copilots','www.perplexity.ai/search/..'])check(!A.route('https://'+path));
    for(const host of ['kimi.com','www.kimi.com','kimi.ai','www.kimi.ai','kimi.moonshot.cn'])equal(A.route('https://'+host+'/chat/demo')?.key,'kimi');
  });
  await test('完整站点的首页可识别平台但不自动视为对话',()=>{equal(A.platformForURL('https://claude.ai/'),'Claude');check(!A.route('https://claude.ai/'));check(!A.route('https://chatgpt.com/settings'));equal(A.route('https://copilot.microsoft.com/')?.ephemeral,true);});
  await test('DeepSeek 合成片段、当前分支与数字父 ID',()=>{
    const c=A.extractors.deepseek.parse({data:{biz_code:0,biz_data:{current_message_id:3,messages:[{id:1,parent_id:0,role:'USER',fragments:[{type:'REQUEST',content:'问题'}]},{id:2,parent_id:1,role:'ASSISTANT',content:'旧分支'},{id:3,parent_id:1,role:'ASSISTANT',fragments:[{type:'THINK',content:'思考'},{type:'RESPONSE',content:'答案'}]}]}}},ctx('deepseek'));
    equal(c.messages.length,2);equal(c.messages[1].blocks.map(b=>b.type),['thinking','text']);
  });
  await test('Qwen history mapping 不带入重新生成的旧分支',()=>{
    const c=A.extractors.qwen.parse({data:{history:{currentId:'c',messages:{a:{parentId:null,role:'user',content:'问'},b:{parentId:'a',role:'assistant',content:'旧'},c:{parentId:'a',role:'assistant',content:'新'}}}}},ctx('qwen'));equal(c.messages.map(m=>m.blocks[0].text),['问','新']);
  });
  await test('Qwen 数组 parentId=null 根节点不被误判缺失',()=>{const c=A.extractors.qwen.parse({currentId:'b',messages:[{id:'a',parentId:null,role:'user',content:'问'},{id:'b',parentId:'a',role:'assistant',content:'答'}]},ctx('qwen'));equal(c.messages.length,2);});
  await test('Qwen mapping 数字父 ID 与真实零号根消息保留',()=>{const c=A.extractors.qwen.parse({history:{currentId:1,messages:{0:{id:0,parent_id:null,role:'user',content:'零号问题'},1:{id:1,parent_id:0,role:'assistant',content:'回答'}}}},ctx('qwen'));equal(c.messages.map(m=>m.blocks[0].text),['零号问题','回答']);});
  await test('元宝 speeches 合成消息与文本字段',()=>{const c=A.extractors.yuanbao.parse({data:{convs:[{speaker:'user',speeches:[{content:[{type:'text',msg:'问'}]}]},{speaker:'assistant',content:'答'}]}},ctx('yuanbao'));equal(c.messages.map(m=>m.blocks[0].text),['问','答']);});
  await test('Perplexity entries 中字符串答案和 JSON 包裹答案',()=>{const c=A.extractors.perplexity.parse({entries:[{query:'问',answer:'{"answer":"答案"}'}]},ctx('perplexity'));equal(c.messages.map(m=>m.role),['user','assistant']);equal(c.messages[1].blocks[0].text,'答案');});
  await test('Copilot 合成消息和未知角色拒绝',()=>{equal(A.extractors.copilot.parse({messages:[{role:'user',text:'问'},{role:'bot',contents:[{type:'text',text:'答'}]}]},ctx('copilot')).messages.length,2);throws(()=>A.ExtractorUtils.message({role:'unknown',content:'不能猜角色'},ctx('copilot')),'BAD_SHAPE');});
  await test('通用树根 id=0 为真实消息时不遗漏',()=>{equal(A.ExtractorUtils.ordered([{id:0,parent_id:null},{id:1,parent_id:0}],1,ctx('test')).map(m=>m.id),[0,1]);});
  const selectors={deepseek:['.ds-message--user','.ds-message--assistant'],kimi:['.chat-content-item-user','.chat-content-item-assistant'],qwen:['.user-message','.assistant-message'],doubao:['[data-message-author-role="user"]','[data-message-author-role="assistant"]'],yuanbao:['.agent-chat__list__item--human','.agent-chat__list__item--ai'],perplexity:['[data-testid="user-query"]','[data-testid="answer"]'],copilot:['[data-content="user-message"]','[data-content="ai-message"]'],poe:['[data-message-author-role="user"]','[data-message-author-role="assistant"]'],aistudio:['[data-message-author-role="user"]','[data-message-author-role="assistant"]'],notebooklm:['.from-user-container','.to-user-container'],googleai:['[data-message-author-role="user"]','[data-message-author-role="assistant"]'],github:['[data-message-author-role="user"]','[data-message-author-role="assistant"]'],m365:['[data-message-author-role="user"]','[data-message-author-role="assistant"]']};
  for(const [key,pair] of Object.entries(selectors))await test(key+'：合成 DOM 候选、角色、消息顺序',async()=>{
    const root=document.createElement('main');root.className='extended-fixture';
    pair.forEach((s,i)=>{const node=document.createElement('div');if(s.startsWith('.'))node.className=s.slice(1);else{const m=s.match(/^\[([^=]+)="([^"]+)"\]$/);node.setAttribute(m[1],m[2]);}const text=document.createElement('p');text.textContent=i?'回答内容':'提问内容';node.append(text);root.append(node);});
    document.body.append(root);
    try{const c=await A.extractors[key].dom(ctx(key));equal(c.messages.map(m=>m.role),['user','assistant']);check(c.messages[1].blocks.some(b=>b.text?.includes('回答内容')));}finally{root.remove();}
  });
  await test('新增请求分发表仅对匹配平台构造预期地址与方法',()=>{
    const cases=[['deepseek','https://chat.deepseek.com/a/chat/s/a','deepseekHistory','GET'],['qwen','https://chat.qwen.ai/c/a','qwenChat','GET'],['yuanbao','https://yuanbao.tencent.com/chat/a','yuanbaoDetail','POST'],['perplexity','https://www.perplexity.ai/search/a.b','perplexityThread','GET'],['copilot','https://copilot.microsoft.com/chats/a','copilotHistory','GET']];
    for(const [key,url,kind,method] of cases){const route=A.route(url),d=A.Network.descriptor({route},kind,{token:'fixture'});equal(new URL(d.url).origin,route.origin);equal(d.method,method);}
    throws(()=>A.Network.descriptor({route:A.route('https://www.qianwen.com/')},'qwenChat',{token:'fixture'}),'BAD_ENDPOINT');
  });
  await test('ZIP 使用 UTF-8、CRC32 正确且拒绝路径穿越',async()=>{equal(A.Zip.crc32(new TextEncoder().encode('123456789')),0xcbf43926);const bytes=new Uint8Array(await A.Zip.pack([{name:'中文.txt',data:'你好'}]).arrayBuffer());equal([...bytes.slice(0,4)],[80,75,3,4]);throws(()=>A.Zip.pack([{name:'../bad',data:'x'}]),'BAD_SHAPE');});
  await test('Notion 目标 ID 规范化；拒绝任意域名和伪造目标',()=>{equal(normalizeID('https://www.notion.so/Title-11111111222233334444555555555555'),'11111111-2222-3333-4444-555555555555');throws(()=>normalizeID('https://evil.example/11111111222233334444555555555555'),'NOTION_CONFIG');});
  await test('Notion 长文本保留全部字符，单段不过 2000，批次不过 100',()=>{const text='中文😀'.repeat(5000),parts=textRich(text);check(parts.every(x=>x.text.content.length<=2000));equal(parts.map(x=>x.text.content).join(''),text);const bs=convert(A.Markdown.parse(Array(220).fill('一段话').join('\n\n'))),gs=batches(bs);check(gs.length>=3);check(gs.every(g=>g.length<=100));equal(gs.flat().length,bs.length);});
  await test('Notion 保留粗体、列表、表格、代码和公式',()=>{const nodes=A.Markdown.parse('**粗体**\n\n- 项目\n\n```js\nconst a = 1;\n```\n\n|列|值|\n|---|---|\n|甲|乙|\n\n$$x^2$$');const bs=convert(nodes);for(const type of ['paragraph','bulleted_list_item','code','table','equation'])check(bs.some(x=>x.type===type),type);check(bs[0].paragraph.rich_text[0].annotations.bold);});
  await test('Notion 不上传 base64 图片、不可执行危险协议',()=>{const bs=conversationBlocks({platform:'test',title:'图片',url:'https://example.com',exportedAt:'fixture',messages:[{role:'assistant',blocks:[{type:'image',dataUrl:'data:image/png;base64,aGVsbG8=',alt:'图'}]}]});check(!JSON.stringify(bs).includes('aGVsbG8='));check(!JSON.stringify(convert(A.Markdown.parse('[危险](javascript:alert(1))'))).includes('javascript:'));});
}
