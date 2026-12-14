/* 原创回归样例：字段来自已知接口形态，正文均为虚构；不连接真实网站。 */
const A=globalThis.CleanAI,ROOT='00000000-0000-4000-8000-000000000000';
export function claudeFixture(count=100){
 const chat_messages=Array.from({length:count},(_,i)=>({uuid:'message-'+i,parent_message_uuid:i?'message-'+(i-1):ROOT,sender:i%2?'assistant':'human',
  model:i%2?'claude-opus-4-1-20250805':undefined,content:i%2?[{type:'thinking',thinking:'编写解压与文件放置的具体步骤。'},{type:'text',text:`回复 ${i} 正文\n\n`+'很长的中文内容。'.repeat(i===count-1?200:2)}]:[{type:'text',text:i%10?'用户问题 '+i:'继续'}],files:i%20===0?[{uuid:'image-'+i,file_type:'image/png',file_name:'测试图片.png',preview_url:'https://claude.ai/fixture-image/'+i}]:[]}));
 chat_messages.push({uuid:'old-edited-branch',parent_message_uuid:'message-0',sender:'assistant',content:[{type:'text',text:'不可导出的旧分支'}]});
 return {name:'中文长对话回归',current_leaf_message_uuid:'message-'+(count-1),chat_messages};
}
export async function regressionTests({test,check,equal,throws}){
 const C=A.extractors.claude,ctx=()=>({diag:new A.Diagnostic('Claude')}),normalize=p=>A.normalize(p,A.route('https://claude.ai/chat/fixture'));
 await test('复现旧根节点规则：真实形态的 V4 占位根触发 BAD_BRANCH',()=>{const p=claudeFixture(4);throws(()=>A.treeBranch(p.chat_messages,{getId:x=>x.uuid,getParent:x=>x.parent_message_uuid,leaf:p.current_leaf_message_uuid,rootIds:['00000000-0000-0000-0000-000000000000']}),'BAD_BRANCH');});
 await test('修复根节点：100 条分支完整，用户50/Claude50，旧分支不混入',()=>{
  const c=normalize(C.parse(claudeFixture(),ctx()));equal(c.messages.length,100);equal(c.messages.filter(x=>x.role==='user').length,50);check(!JSON.stringify(c).includes('不可导出的旧分支'));check(c.messages[99].blocks.some(b=>b.text?.includes('回复 99 正文')));
 });
 await test('根节点兼容：V4 占位、全零、null、空字符串',()=>{for(const root of [ROOT,'00000000-0000-0000-0000-000000000000',null,'']){const p=claudeFixture(4);p.chat_messages[0].parent_message_uuid=root;equal(C.parse(p,ctx()).messages.length,4);}});
 await test('普通缺失父节点仍拒绝，不按时间或数组顺序补齐',()=>{const p=claudeFixture(4);p.chat_messages[0].parent_message_uuid='missing-secret-id';throws(()=>C.parse(p,ctx()),'CLAUDE_MISSING_PARENT');});
 await test('分支父字段缺失给出独立错误',()=>{const p=claudeFixture(4);delete p.chat_messages[1].parent_message_uuid;throws(()=>C.parse(p,ctx()),'CLAUDE_PARENT_FIELD');});
 await test('树重复 ID 和循环分别拒绝',()=>{let p=claudeFixture(4);p.chat_messages.push(p.chat_messages[0]);throws(()=>C.parse(p,ctx()),'CLAUDE_DUPLICATE');p=claudeFixture(4);p.chat_messages[0].parent_message_uuid='message-3';throws(()=>C.parse(p,ctx()),'CLAUDE_CYCLE');});
 await test('has_more / truncated 标记强制视为可能不完整',()=>{for(const key of ['has_more','truncated']){const p=claudeFixture(4);p[key]=true;const t=ctx(),raw=C.parse(p,t);check(A.captureAssessment(raw,normalize(raw),'接口',t.diag.snapshot().warningCodes).needsConfirmation);}});
 await test('空消息不静默丢弃，保留位置和缺失提醒',()=>{const p=claudeFixture(4);p.chat_messages[1].content=[];const t=ctx(),raw=C.parse(p,t),c=normalize(raw);equal(c.messages.length,4);check(t.diag.snapshot().warningCodes.includes('EMPTY_MESSAGE'));check(A.captureAssessment(raw,c,'接口',t.diag.snapshot().warningCodes).needsConfirmation);});
 await test('API 思考摘要单列，关闭思考不删正文',()=>{const c=normalize(C.parse(claudeFixture(4),ctx())),selected=A.select(c,new Set([0,1,2,3]),{includeThinking:false,includeTools:true}),md=A.Export.markdown(selected,{includeRoles:true});check(!md.includes('编写解压'));check(md.includes('回复 1 正文'));});
 await test('附件图片采用返回的实际链接，不虚构下载接口',()=>{const c=C.parse(claudeFixture(4),ctx());equal(c.messages[0].blocks.find(b=>b.type==='image').url,'https://claude.ai/fixture-image/0');});
 await test('不把对话当前模型误当每条历史消息的模型',()=>{const p=claudeFixture(4);p.model='current-choice';delete p.chat_messages[1].model;const c=C.parse(p,ctx());check(!c.messages[1].model);check(!c.messages[0].model);equal(A.roleLabel(c.messages[3],{platform:'Claude'}),'Claude（Opus 4.1）');});
 await test('诊断新增结构数据仅保留白名单数值/布尔，不含正文或ID',()=>{const t=ctx();C.parse(claudeFixture(4),t);t.diag.measure('安全测试','接口',{apiNodes:2,rootV4:true,token:'PRIVATE',title:'PRIVATE',missingParents:'SECRET'});const s=JSON.stringify(t.diag.snapshot());check(s.includes('rootV4'));check(!/PRIVATE|SECRET|message-0|继续|fixture-image/.test(s));});
 await test('默认角色、平台名、模型和自定义标签',()=>{const user={role:'user'},ai={role:'assistant',model:'claude-opus-4-1-20250805'};equal(A.roleLabel(user,{platform:'Claude'}),'用户');equal(A.roleLabel(ai,{platform:'Claude'}),'Claude（Opus 4.1）');equal(A.roleLabel(ai,{platform:'Claude'},{assistantLabel:'助手'}),'助手（Opus 4.1）');equal(A.roleLabel(user,{platform:'Claude'},{userLabel:'我'}),'我');});
 await test('信息头含本地时间/时区/消息数；部分内容标记写入 MD/TXT',()=>{const c=normalize(C.parse(claudeFixture(4),ctx())),o={includeRoles:true,captureNotice:'只取到 4 条，可能不完整'};for(const text of [A.Export.markdown(c,o),A.Export.text(c,o)]){check(text.includes('消息条数：4'));check(text.includes('UTC'));check(text.includes('只取到 4 条，可能不完整'));check(text.includes('用户'));check(text.includes('Claude（Opus 4.1）'));}});
 await test('关闭角色标签及自定义文字不会改变 JSON 角色',()=>{const c=normalize(C.parse(claudeFixture(4),ctx()));const md=A.Export.markdown(c,{includeRoles:false,userLabel:'TESTUSER',assistantLabel:'TESTAI'});check(!md.includes('TESTUSER')&&!md.includes('TESTAI'));equal(JSON.parse(A.Export.json(c)).messages[0].role,'user');});
 const rec=(id,text=id,role='user')=>({id,message:{role,blocks:[{type:'text',text}]}});
 await test('稳定 ID 保留重复问题，不做正文 Set 去重',()=>{const h=new A.HistorySequence();h.absorb([rec('3','继续'),rec('4','继续')],'up');h.absorb([rec('1','继续'),rec('2','继续'),rec('3','继续')],'up');equal(h.result().map(r=>r.id),['1','2','3','4']);check(h.connected());});
 await test('虚拟窗口缺交集时不冒称连通，后续桥接可验证',()=>{const h=new A.HistorySequence();h.absorb([rec('1'),rec('2')]);h.absorb([rec('4'),rec('5')]);check(!h.connected());h.absorb([rec('2'),rec('3'),rec('4')]);equal(h.result().map(r=>r.id),['1','2','3','4','5']);check(h.connected());});
 await test('无 ID 只合并唯一相邻重叠；始终不能证明完整',()=>{const h=new A.HistorySequence();h.absorb([rec(null,'三'),rec(null,'四'),rec(null,'五')],'up');h.absorb([rec(null,'一'),rec(null,'二'),rec(null,'三'),rec(null,'四')],'up');equal(h.result().length,5);check(!h.connected());});
 await test('无 ID 的重复文本歧义拒绝硬拼',()=>{const h=new A.HistorySequence();h.absorb([rec(null,'继续'),rec(null,'继续'),rec(null,'继续')]);h.absorb([rec(null,'继续'),rec(null,'继续')]);check(h.unmerged>0);equal(h.result().length,3);});
 await test('同 ID 内容在读取中变化时触发不完整标志',()=>{const h=new A.HistorySequence();h.absorb([rec('1','生成中')]);h.absorb([rec('1','生成结束')]);check(h.changed&&!h.connected());});
 const domctx=()=>({route:null,diag:new A.Diagnostic('Claude'),signal:new AbortController().signal,check(){},images:{async domMap(){return new Map();}},historyTiming:{stepWait:20,edgeWait:40,edgePolls:2,maxMs:18000,maxSteps:800}});
 async function fixture(markup,fn){const main=document.createElement('main');main.id='claude-regression';main.innerHTML=markup;document.body.prepend(main);try{await fn(main);}finally{main.remove();}}
 await test('DOM 共享样式容器不吞掉用户消息，嵌套正文不重复',()=>fixture('<div class="font-claude-message"><div data-testid="user-message" data-message-id="u"><p>用户问题</p></div><div data-testid="assistant-message" data-message-id="a"><div class="font-claude-response">AI回答</div></div></div>',async()=>{equal(C.candidates().map(r=>r.role),['user','assistant']);equal((await C.snapshot(domctx())).length,2);}));
 await test('DOM 折叠摘要的任意文字不混正文，也不按第一行内容误删',()=>fixture('<section data-message-id="a"><div><button aria-expanded="false">编写解压与文件放置的具体步骤。</button></div><div class="font-claude-response"><p>这是必须保留的正文第一行。</p><p>正文结尾</p></div></section>',async()=>{const s=await C.snapshot(domctx());equal(s.length,1);const m=s[0].message;check(m.blocks.some(b=>b.type==='thinking'&&b.text.includes('编写解压')));check(!m.blocks.filter(b=>b.type==='text').some(b=>b.text.includes('编写解压')));check(m.blocks.filter(b=>b.type==='text').some(b=>b.text.includes('正文第一行')));}));
 await test('DOM thinking 数据块归类，用户相同文字仍是正文',()=>fixture('<div data-testid="user-message"><p>编写解压与文件放置的具体步骤。</p></div><div data-testid="assistant-message"><div data-testid="thinking-block"><p>思考摘要</p></div><div class="standard-markdown"><p>回答正文</p></div></div>',async()=>{const s=await C.snapshot(domctx());check(s[0].message.blocks[0].text.includes('编写解压'));equal(s[1].message.blocks.map(b=>b.type),['thinking','text']);}));
 await test('DOM 工具展开控件不误归为思考摘要',()=>fixture('<div data-testid="assistant-message"><div data-testid="tool-use"><button aria-expanded="false">运行工具</button><p>工具内容</p></div><div class="standard-markdown">正文</div></div>',async()=>{const s=await C.snapshot(domctx());equal(s[0].message.blocks.map(b=>b.type),['tool','text']);}));
 await test('DOM 100 条虚拟列表从底部逐屏补全、重复问句保留',async()=>{
  await fixture('<div id="vscroll"><div id="vspace"></div></div>',async main=>{
   const scroll=main.querySelector('#vscroll'),space=main.querySelector('#vspace');
   // Test pages disallow inline styles in HTML. Set the simulated viewport through CSSOM.
   scroll.style.cssText='height:400px;overflow-y:auto;position:relative';
   space.style.cssText='height:10000px;position:relative';
   function populate(){const start=Math.max(0,Math.floor(scroll.scrollTop/100)-2),end=Math.min(100,start+10);space.replaceChildren();for(let i=start;i<end;i++){const el=document.createElement('div');el.style.cssText=`position:absolute;top:${i*100}px;height:100px;width:95%`;el.setAttribute('data-testid',i%2?'assistant-message':'user-message');el.setAttribute('data-message-id','v'+i);el.setAttribute('aria-posinset',i+1);el.setAttribute('aria-setsize','100');el.textContent=i%2?'回答'+i:(i%10===0?'继续':'提问'+i);space.append(el);}}
   scroll.addEventListener('scroll',populate);scroll.scrollTop=9600;populate();
   const c=domctx(),out=await C.dom(c);equal(out.messages.length,100);equal(out.messages.filter(m=>m.role==='user').length,50);equal(out.messages[0].blocks[0].text,'继续');equal(out.messages.at(-1).blocks[0].text,'回答99');equal(out.completeness.status,'verified');
  });
 });
 await test('DOM 无 ID 的40条虚拟列表按唯一窗口重叠补全，仍标未知',async()=>{
  await fixture('<div id="vscroll"><div id="vspace"></div></div>',async main=>{
   const scroll=main.querySelector('#vscroll'),space=main.querySelector('#vspace');
   // Test pages disallow inline styles in HTML. Set the simulated viewport through CSSOM.
   scroll.style.cssText='height:400px;overflow-y:auto;position:relative';
   space.style.cssText='height:4000px;position:relative';
   function populate(){const start=Math.max(0,Math.floor(scroll.scrollTop/100)-2),end=Math.min(40,start+10);space.replaceChildren();for(let i=start;i<end;i++){const el=document.createElement('div');el.style.cssText=`position:absolute;top:${i*100}px;height:100px;width:95%`;el.setAttribute('data-testid',i%2?'assistant-message':'user-message');el.textContent=i%2?'唯一回答'+i:'继续';space.append(el);}}
   scroll.addEventListener('scroll',populate);scroll.scrollTop=3600;populate();
   const c=domctx(),out=await C.dom(c);equal(out.messages.length,40);equal(out.messages.filter(m=>m.role==='user').length,20);check(out.completeness.status!=='verified');check(c.diag.snapshot().warningCodes.includes('CLAUDE_NO_ID'));
  });
 });
 await test('Markdown / Word文档节点明确分隔思考摘要与其后的正文',()=>{
  const c=normalize(C.parse(claudeFixture(4),ctx()));check(A.Export.markdown(c,{includeRoles:true}).includes('### 正文'));
  check(A.documentNodes(c.messages[1]).some(n=>n.type==='heading'&&n.children?.[0]?.text==='正文'));
 });
 await test('DOM 缓存达到容量限制时明确拒绝，不静默截断',()=>{const h=new A.HistorySequence();h.units=A.LIMITS.maxTransferBytes;throws(()=>h.absorb([rec('big','更多文字')]),'TOO_LARGE');});
 await test('DOM 无总数即使触顶触底也仍需不完整确认',()=>fixture('<div data-testid="user-message" data-message-id="u">问</div><div data-testid="assistant-message" data-message-id="a">答</div>',async()=>{const c=domctx(),out=await C.dom(c);equal(out.messages.length,2);check(out.completeness.status!=='verified');check(A.captureAssessment(out,normalize(out),'DOM',c.diag.snapshot().warningCodes).needsConfirmation);}));
 await test('DOM 自动补读达到上限保留消息并明确警告',()=>fixture('<div data-testid="user-message" data-message-id="u">问</div><div data-testid="assistant-message" data-message-id="a">答</div>',async()=>{const c=domctx();c.historyTiming.maxSteps=1;const out=await C.dom(c);check(c.diag.snapshot().warningCodes.includes('CLAUDE_HISTORY_LIMIT'));equal(out.completeness.status,'partial');}));
 await test('DOM 取消中止，不把取消写成成功读取',()=>fixture('<div data-testid="user-message">问</div>',async()=>{const c=domctx();c.check=()=>{throw new A.SafeError('CANCELLED');};try{await C.dom(c);throw new Error('不应成功');}catch(e){equal(e.code,'CANCELLED');}}));
}
