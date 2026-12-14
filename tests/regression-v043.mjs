/* Cowork 回归：全部原创虚构页面，不包含用户对话、ID、源码或令牌。 */
import {preparePDF} from '../exporters/pdf.mjs';
export async function coworkRegression({test,check,equal,throws}){
  const A=globalThis.CleanAI,W=A.extractors.claudeCowork;
  const task='https://claude.ai/cowork/cse_01FixtureOnlyNotRealChat';
  const ctx=()=>({route:A.route(task),diag:new A.Diagnostic('Claude'),signal:new AbortController().signal,check(){},
    images:{async domMap(){return new Map();}},historyTiming:{stepWait:18,edgeWait:30,edgePolls:2,maxMs:18000,maxSteps:800}});
  const normalize=out=>A.normalize(out,A.route(task));
  async function fixture(markup,fn){const main=document.createElement('main');main.innerHTML=markup;document.body.prepend(main);try{return await fn(main);}finally{main.remove();}}
  async function failure(fn,code){try{await fn();throw Error('应失败');}catch(e){equal(e.code,code);}}
  await test('Cowork 三类明确入口及两个 ID 前缀，不泛化所有页面',()=>{
    for(const path of ['cowork','local_sessions','cowork_sessions'])for(const prefix of ['cse_','session_']){
      const r=A.route('https://claude.ai/'+path+'/'+prefix+'01Fixture');equal(r.surface,'cowork');check(r.domOnly);equal(A.getExtractor(r),W);
    }
  });
  await test('Cowork 拒绝首页、缺ID、设置页、额外子路径和异常编码',()=>{
    for(const p of ['/cowork','/cowork/','/cowork/new','/cowork/settings','/cowork/cse_','/cowork/cse_a/other','/cowork/cse_a%2Fb','/cowork/cse_a-b','/cowork/cse_'+('a'.repeat(65))])equal(A.route('https://claude.ai'+p),null);
  });
  await test('Cowork HTTPS/确切域名/无凭据/无自定义端口边界保留',()=>{
    for(const u of [task.replace('https:','http:'),task.replace('claude.ai','claude.ai.evil.example'),task.replace('claude.ai','user:secret@claude.ai'),task.replace('claude.ai','claude.ai:444')])equal(A.route(u),null);
  });
  await test('源码页提供 Cowork 正常入口，但不放行源码页读取',()=>{
    equal(A.route('view-source:'+task),null);equal(A.sourceViewTarget('view-source:'+task),task);equal(A.addressSummary('view-source:'+task).kind,'source-view');equal(A.sourceViewTarget('view-source:view-source:'+task),null);
  });
  await test('普通chat与源码标记的UUID-v8分别选取正确读取器',()=>{
    const a=A.route('https://claude.ai/chat/11111111-2222-4333-8444-555555555555'),b=A.route('https://claude.ai/chat/11111111-2222-8333-8444-555555555555');
    equal(a.surface,'chat');check(!a.domOnly);equal(A.getExtractor(a),A.extractors.claude);equal(b.surface,'cowork');equal(A.getExtractor(b),W);check(b.domOnly);
  });
  await test('Cowork 不能误调用普通聊天接口，即使人为清掉domOnly',()=>{
    const r=A.route(task);throws(()=>A.Network.descriptor({route:r},'claudeConversation',{org:'fixture'}),'BAD_ENDPOINT');
    throws(()=>A.Network.descriptor({route:{...r,surface:'chat',domOnly:false}},'claudeConversation',{org:'fixture'}),'BAD_ENDPOINT');check(!W.api);
  });
  await test('不同任务/同ID不同会话类型都不视为同一来源',()=>{
    const r=A.route(task);check(!A.sameRoute(r,A.route(task+'Other')));check(!A.sameRoute(r,{...r,surface:'chat'}));check(A.sameRoute(r,A.route(task+'?utm_source=ignored')));
  });
  await test('诊断显示cowork-conversation但不含ID、网址、未知字段',()=>{
    const d=new A.Diagnostic('Claude');d.address('类别',task+'?secret=PRIVATE');d.measure('结构','DOM',{coworkRoute:true,semanticRows:6,unclassifiedRows:1,token:'PRIVATE',title:'PRIVATE'});
    const s=JSON.stringify(d.snapshot());check(s.includes('cowork-conversation'));check(!/01Fixture|https:|PRIVATE/.test(s));
  });
  await test('Cowork 两种组件角色/多个正文块只算一条消息',()=>fixture('<div data-cds="UserMessage" data-event-id="u"><p>用户问题</p></div><div data-cds="AssistantMessage" data-event-id="a"><div class="font-claude-response">回答第一段</div><div class="font-claude-response">回答第二段</div></div>',async()=>{
    const r=await W.snapshot(ctx());equal(r.length,2);equal(r.map(x=>x.message.role),['user','assistant']);check(r[1].message.blocks.map(b=>b.text).join('').includes('回答第二段'));
  }));
  await test('Cowork 共享Claude样式外层不会吞掉用户消息',()=>fixture('<div class="font-claude-message"><div data-testid="cowork-user-message"><p>用户</p></div><div data-testid="cowork-assistant-message"><p>助手</p></div></div>',async()=>equal((await W.snapshot(ctx())).map(x=>x.message.role),['user','assistant'])));
  await test('Cowork 作者标签可认角色但不会重复混入正文',()=>fixture('<article data-message-id="u"><span data-cds="MessageAuthor">用户</span><div class="standard-markdown"><p>问题第一行</p></div></article><article data-message-id="a"><span data-testid="message-author">Claude</span><p>回答</p></article>',async()=>{
    const r=await W.snapshot(ctx());equal(r.map(x=>x.message.role),['user','assistant']);equal(r[0].message.blocks[0].text,'问题第一行');equal(r[1].message.blocks[0].text,'回答');equal(W.inspect().roleByLabel,2);
  }));
  await test('Cowork aria作者标签有效，不按正文中的“用户/Claude”猜角色',()=>fixture('<article data-event-id="u" aria-label="Your message"><p>问</p></article><article data-event-id="a" aria-label="Claude response"><p>答</p></article><article data-event-id="unknown"><p>Claude 说过这句话，用户也说过。</p></article>',async()=>{
    const c=ctx(),r=await W.snapshot(c);equal(r.length,2);check(c.diag.snapshot().warningCodes.includes('COWORK_UNCLASSIFIED'));
  }));
  await test('Cowork 侧栏、文件预览、隐藏模板和工具内Markdown不混作消息',()=>fixture('<aside><div data-role="user">侧栏秘密</div></aside><div data-testid="file-preview"><div data-role="assistant">文件预览</div></div><div hidden data-role="user">隐藏模板</div><div data-role="assistant"><div data-block-type="tool_result"><div class="font-claude-response">工具日志</div></div><div class="standard-markdown">真正正文</div></div>',async()=>{
    const r=await W.snapshot(ctx());equal(r.length,1);equal(r[0].message.blocks.map(b=>b.type),['tool','text']);check(!JSON.stringify(r).includes('侧栏秘密'));
  }));
  await test('Cowork 摘要、工具调用、返回结果分类；用户相同句子保留',()=>fixture('<div data-role="user"><p>编写具体步骤。</p></div><div data-role="assistant"><div data-cds="ThinkingBlock"><p>编写具体步骤。</p></div><div data-cds="ToolCall"><pre>CALL_SECRET</pre></div><div data-cds="ToolResult"><pre>RESULT_SECRET</pre></div><div class="standard-markdown"><h2>正文标题</h2><p>正文第一句</p></div></div>',async()=>{
    const rows=await W.snapshot(ctx()),c=normalize({messages:rows.map(x=>x.message)});equal(c.messages[1].blocks.map(b=>b.type),['thinking','tool','tool','text']);
    const pdf=preparePDF(c,null,{includeThinking:true,includeTools:true}),s=JSON.stringify(pdf.conversation);check(!s.includes('CALL_SECRET')&&!s.includes('RESULT_SECRET'));check(s.includes('正文第一句'));check(s.includes('编写具体步骤。'));equal(pdf.stats.messageCount,2);
  }));
  await test('Cowork 独立工具消息在PDF阅读版无空角色/日志残留',()=>fixture('<div data-role="user">问</div><div data-role="assistant" data-block-type="tool_use"><pre>TOOL_ONLY</pre></div><div data-role="assistant"><p>最终答复</p></div>',async()=>{
    const r=await W.snapshot(ctx());equal(r.length,3);equal(r[1].message.blocks[0].type,'tool');const pdf=preparePDF(normalize({messages:r.map(x=>x.message)}),null,{});equal(pdf.stats.messageCount,2);check(!JSON.stringify(pdf.conversation).includes('TOOL_ONLY'));
  }));
  await test('Cowork 独立Artifact展开控件不误当思考删去',()=>fixture('<div data-role="assistant"><section data-type="artifact"><details open><summary>交付文档</summary><pre><code class="language-markdown"># 文档正文</code></pre></details></section><div class="standard-markdown">后续解释</div></div>',async()=>{
    const r=await W.snapshot(ctx());check(!r[0].message.blocks.some(b=>b.type==='thinking'));check(JSON.stringify(preparePDF(normalize({messages:r.map(x=>x.message)}),null,{}).conversation).includes('文档正文'));
  }));
  await test('Cowork 代码/表格/公式/中文顺序保留，代码不执行',()=>fixture('<div data-role="user"><p>保留格式</p></div><div data-role="assistant"><h2>标题</h2><ul><li><strong>中文</strong>项目</li></ul><pre data-language="javascript"><code>const x = "中文";\n\nconsole.log(x);</code></pre><table><tr><th>项</th><th>数</th></tr><tr><td>一</td><td>2</td></tr></table><span data-latex="x^2"></span><blockquote>引用</blockquote></div>',async()=>{
    const r=await W.snapshot(ctx()),md=A.Export.markdown(normalize({messages:r.map(x=>x.message)}),{includeRoles:true});for(const text of ['## 标题','**中文**','```javascript','$x^2$','| 项 | 数 |','> 引用','用户'])check(md.includes(text),text);
  }));
  await test('Cowork ID共用时不按错误身份去重，保留两条相同提问',()=>fixture('<div data-role="user" data-turn-id="shared">继续</div><div data-role="user" data-turn-id="shared">继续</div>',async()=>{
    const c=ctx(),r=await W.snapshot(c);equal(r.length,2);check(r.every(x=>x.id===null));check(c.diag.snapshot().warningCodes.includes('COWORK_ID_COLLISION'));
  }));
  await test('Cowork 100条虚拟列表补齐双方与末尾，event ID不按正文去重',async()=>{
    await fixture('<div id="scroll"><div id="space"></div></div>',async main=>{
      const scroll=main.querySelector('#scroll'),space=main.querySelector('#space');
      // Test pages disallow inline styles in HTML. Set the simulated viewport through CSSOM.
      scroll.style.cssText='height:400px;overflow-y:auto';
      space.style.cssText='height:10000px;position:relative';
      const populate=()=>{const start=Math.max(0,Math.floor(scroll.scrollTop/100)-2),end=Math.min(100,start+10);space.replaceChildren();for(let i=start;i<end;i++){const el=document.createElement('div');el.style.cssText=`position:absolute;top:${i*100}px;height:100px`;el.setAttribute('data-cds',i%2?'AssistantMessage':'UserMessage');el.setAttribute('data-event-id','e'+i);el.setAttribute('aria-posinset',i+1);el.setAttribute('aria-setsize','100');el.textContent=i%2?'回答'+i:'继续';space.append(el);}};
      scroll.addEventListener('scroll',populate);scroll.scrollTop=9600;populate();const c=ctx(),out=await W.dom(c);equal(out.messages.length,100);equal(out.messages.filter(x=>x.role==='user').length,50);equal(out.messages[0].blocks[0].text,'继续');equal(out.messages.at(-1).blocks[0].text,'回答99');equal(out.completeness.status,'verified');
    });
  });
  await test('Cowork 未给总数时触顶触底仍要求不完整确认',()=>fixture('<div data-cds="UserMessage" data-event-id="u">问</div><div data-cds="AssistantMessage" data-event-id="a">答</div>',async()=>{
    const c=ctx(),out=await W.dom(c),a=A.captureAssessment(out,normalize(out),'DOM',c.diag.snapshot().warningCodes);check(a.needsConfirmation);equal(a.notice,'只取到 2 条，可能不完整');equal(a.userCount,1);
  }));
  await test('Cowork 未归类正文区域明确告警，不冒充完整',()=>fixture('<div data-role="user">问</div><div data-event-id="unknown"><p>不能确认角色的正文</p></div><div data-role="assistant">答</div>',async()=>{
    const c=ctx(),out=await W.dom(c);check(c.diag.snapshot().warningCodes.includes('COWORK_UNCLASSIFIED'));check(out.completeness.status!=='verified');equal(out.messages.length,2);
  }));
  await test('Cowork 预算耗尽保留已读并报告partial，不静默截断',()=>fixture('<div data-role="user">问</div><div data-role="assistant">答</div>',async()=>{
    const c=ctx();c.historyTiming.maxSteps=1;const out=await W.dom(c);equal(out.completeness.status,'partial');check(c.diag.snapshot().warningCodes.includes('CLAUDE_HISTORY_LIMIT'));
  }));
  await test('Cowork 无消息报专门COWORK_NO_DOM，不再误报UNSUPPORTED',()=>fixture('<p>页面壳，不是消息组件</p>',async()=>{
    const c=ctx();c.historyTiming.maxSteps=2;await failure(()=>W.dom(c),'COWORK_NO_DOM');
  }));
  await test('Cowork 取消/源任务改变立即停止，普通chat不得误调此模块',()=>fixture('<div data-role="user">问</div>',async()=>{
    for(const code of ['CANCELLED','NAVIGATED']){const c=ctx();c.check=()=>{throw new A.SafeError(code);};await failure(()=>W.dom(c),code);}
    const c=ctx();c.route=A.route('https://claude.ai/chat/fixture');await failure(()=>W.dom(c),'BAD_ENDPOINT');
  }));
  await test('Cowork 快照的结构诊断不会包含正文、标题和消息ID',()=>fixture('<div data-testid="session-title">SECRET_TITLE</div><div data-role="user" data-event-id="secretmsg">SECRET_BODY</div><div data-role="assistant">SECRET_REPLY</div>',async()=>{
    const c=ctx();await W.snapshot(c);equal(W.title(),'SECRET_TITLE');const d=JSON.stringify(c.diag.snapshot());check(!/SECRET|secretmsg|01Fixture/.test(d));check(d.includes('recognizedUsers'));
  }));
}
