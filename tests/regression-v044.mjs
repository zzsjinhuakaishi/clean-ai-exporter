/* Cowork 提速回归。原创合成样例；默认等待未修改，测试才缩短时间。 */
export async function speedRegression({test,check,equal}){
  const A=globalThis.CleanAI,W=A.extractors.claudeCowork;
  const task='https://claude.ai/cowork/cse_01SpeedFixture';
  const context=()=>({route:A.route(task),diag:new A.Diagnostic('Claude'),signal:new AbortController().signal,
    check(){if(this.signal.aborted)throw new A.SafeError('CANCELLED');},images:{async domMap(){return new Map();}},
    historyTiming:{stepWait:22,edgeWait:40,edgePolls:2,maxMs:18000,maxSteps:800}});
  const strategy=c=>c.diag.snapshot().steps.find(x=>x.step==='Cowork 扫读耗时与覆盖策略（不含正文）')?.metrics||{};
  async function fixture(html,fn){const main=document.createElement('main');main.innerHTML=html;document.body.prepend(main);try{return await fn(main);}finally{main.remove();}}
  async function rejects(fn,code){try{await fn();throw Error('应当拒绝');}catch(e){equal(e.code,code);}}
  async function virtual(options={},fn){
    return fixture('<div id="speed-scroll"><div id="speed-space"></div></div>',async main=>{
      const scroll=main.querySelector('#speed-scroll'),space=main.querySelector('#speed-space');
      // Test pages disallow inline styles in HTML. Set the simulated viewport through CSSOM.
      scroll.style.cssText='height:400px;overflow-y:auto';
      space.style.cssText='position:relative';
      let count=options.count||40,tail='末尾回答',changed=false;
      const height=100;space.style.height=(count*height)+'px';
      function populate(){
        const start=Math.max(0,Math.floor(scroll.scrollTop/height)-2),end=Math.min(count,start+10);
        if(start===0&&!changed&&(options.changeTail||options.append)){
          changed=true;if(options.changeTail)tail='已更新的末尾回答';
          if(options.append){count+=2;space.style.height=(count*height)+'px';}
        }
        space.replaceChildren();
        for(let i=start;i<end;i++){
          const el=document.createElement('div');el.style.cssText=`position:absolute;top:${i*height}px;height:${height}px;width:95%`;
          el.setAttribute('data-cds',i%2?'AssistantMessage':'UserMessage');
          if(!options.anonymous)el.setAttribute('data-event-id','speed'+i);
          if(!options.noTotal&&!options.anonymous){el.setAttribute('aria-posinset',i+1);el.setAttribute('aria-setsize',count);}
          el.textContent=i===count-1?tail:(i%2?'回答'+i:'继续');space.append(el);
        }
        if(options.unknown){const el=document.createElement('div');el.setAttribute('data-event-id','unknown');el.innerHTML='<p>无法确认作者的行</p>';space.append(el);}
      }
      scroll.addEventListener('scroll',populate);scroll.scrollTop=options.middle?1800:Math.max(0,count*height-400);populate();
      const c=context();if(options.streaming)c.diag.warn('STREAMING');
      try{return await fn(c,scroll,space);}finally{scroll.removeEventListener('scroll',populate);}
    });
  }
  await test('Cowork 相同完整DOM只解析一次，不按正文去重',()=>fixture('<div data-role="user" data-event-id="u"><p>继续</p></div><div data-role="user" data-event-id="u2"><p>继续</p></div>',async()=>{
    const c=context(),memo=W.createMemo(c),state={memo};const first=await W.snapshot(c,state),again=await W.snapshot(c,state);
    equal(again,first);equal(again.length,2);equal(memo.metrics.parsedMessages,2);equal(memo.metrics.memoHits,2);memo.clear();equal(memo.size,0);equal(memo.bytes,0);
  }));
  await test('Cowork 正文/思考/工具修改会使解析复用失效',()=>fixture('<div data-role="assistant" data-event-id="a"><div data-cds="ThinkingBlock">旧思考</div><div data-cds="ToolResult">旧工具</div><p>旧正文</p></div>',async main=>{
    const c=context(),memo=W.createMemo(c),state={memo};await W.snapshot(c,state);
    main.querySelector('p').textContent='新正文';main.querySelector('[data-cds="ThinkingBlock"]').textContent='新思考';main.querySelector('[data-cds="ToolResult"]').textContent='新工具';
    const rows=await W.snapshot(c,state);equal(memo.metrics.parsedMessages,2);const text=JSON.stringify(rows);check(text.includes('新正文')&&text.includes('新思考')&&text.includes('新工具'));check(!text.includes('旧正文'));memo.clear();
  }));
  await test('Cowork DOM相同但图片解码状态改变时不复用旧块',()=>fixture('<div data-role="assistant"><img alt="本地测试"></div>',async main=>{
    const c=context(),memo=W.createMemo(c),root=main.firstElementChild,img=root.querySelector('img');let width=0,calls=0;
    Object.defineProperty(img,'naturalWidth',{get:()=>width});const parse=async()=>{calls++;return [A.textBlock('图像状态'+width)];};
    await memo.read(root,'assistant','',root,parse);width=10;const b=await memo.read(root,'assistant','',root,parse);equal(calls,2);equal(b[0].text,'图像状态10');memo.clear();
  }));
  await test('Cowork 作者角色/标签规则不串用解析结果',()=>fixture('<div>正文</div>',async main=>{
    const c=context(),memo=W.createMemo(c),root=main.firstElementChild;let calls=0;const parse=async()=>{calls++;return [A.textBlock('正文')];};
    await memo.read(root,'user','',root,parse);await memo.read(root,'assistant','',root,parse);await memo.read(root,'assistant','label',root,parse);equal(calls,3);memo.clear();
  }));
  await test('Cowork 内存预算到达只逐出复用项，不丢正文',()=>fixture('<div>一</div><div>二</div><div>三</div>',async main=>{
    const c=context(),memo=W.createMemo(c,{maxBytes:1500,maxEntries:1}),parse=el=>async()=>[A.textBlock(el.textContent)];
    for(const el of main.children)equal((await memo.read(el,'user','',el,parse(el)))[0].text,el.textContent);
    equal(memo.size,1);check(memo.metrics.memoEvictions>=2);check(memo.bytes<=1500);
    const root=main.firstElementChild;equal((await memo.read(root,'user','',root,parse(root)))[0].text,'一');memo.clear();equal(memo.bytes,0);
  }));
  await test('Cowork 单条过大不缓存但仍输出全文',()=>fixture('<div>'+('中文内容'.repeat(100))+'</div>',async main=>{
    const c=context(),memo=W.createMemo(c,{maxBytes:100}),root=main.firstElementChild,parse=async()=>[A.textBlock(root.textContent)];
    const b=await memo.read(root,'user','',root,parse);equal(b[0].text,root.textContent);equal(memo.size,0);equal(memo.bytes,0);memo.clear();
  }));
  await test('Cowork 解析等待中DOM改变不缓存不标完整',()=>fixture('<div>旧</div>',async main=>{
    const c=context(),memo=W.createMemo(c),root=main.firstElementChild;
    await memo.read(root,'user','',root,async()=>{root.textContent='新';return [A.textBlock('旧')];});equal(memo.size,0);check(c.diag.snapshot().warningCodes.includes('CLAUDE_CHANGED'));memo.clear();
  }));
  await test('Cowork 缓存命中也先检查取消/换会话',()=>fixture('<div>内容</div>',async main=>{
    for(const code of ['CANCELLED','NAVIGATED']){const c=context(),memo=W.createMemo(c),root=main.firstElementChild,parse=async()=>[A.textBlock('内容')];await memo.read(root,'user','',root,parse);c.check=()=>{throw new A.SafeError(code);};await rejects(()=>memo.read(root,'user','',root,parse),code);memo.clear();}
  }));
  await test('Cowork 各次读取的复用互不共享，不长期保存对话',()=>fixture('<div>内容</div>',async main=>{
    const c=context(),a=W.createMemo(c),b=W.createMemo(c),root=main.firstElementChild,parse=async()=>[A.textBlock('内容')];await a.read(root,'user','',root,parse);await b.read(root,'user','',root,parse);equal(a.metrics.parsedMessages,1);equal(b.metrics.parsedMessages,1);equal(b.metrics.memoHits,0);a.clear();b.clear();
  }));
  await test('Cowork 从底部逐屏读全后略过重复返程，双方100条不丢',()=>virtual({count:100},async c=>{
    const out=await W.dom(c),s=strategy(c);equal(out.messages.length,100);equal(out.messages.filter(m=>m.role==='user').length,50);equal(out.messages.at(-1).blocks[0].text,'末尾回答');equal(out.completeness.status,'verified');check(s.shortcutUsed);check(s.downSteps<s.upSteps/2);
  }));
  await test('Cowork 无总数虽可省重复路段，仍必须不完整确认',()=>virtual({noTotal:true},async c=>{
    const out=await W.dom(c),a=A.captureAssessment(out,A.normalize(out,c.route),'DOM',c.diag.snapshot().warningCodes);equal(out.messages.length,40);check(strategy(c).shortcutUsed);check(a.needsConfirmation);equal(a.notice,'只取到 40 条，可能不完整');
  }));
  await test('Cowork 从中间开始维持原双向覆盖',()=>virtual({middle:true},async c=>{
    const out=await W.dom(c);equal(out.messages.length,40);check(!strategy(c).shortcutTried);equal(out.completeness.status,'verified');
  }));
  await test('Cowork 无稳定身份仍走原双向，不按重复“继续”合并',()=>virtual({anonymous:true},async c=>{
    const out=await W.dom(c);equal(out.messages.length,40);equal(out.messages.filter(m=>m.role==='user').length,20);check(!strategy(c).shortcutTried);check(out.completeness.status!=='verified');
  }));
  await test('Cowork 扫读中末尾正文变化自动回退并保留新回复',()=>virtual({changeTail:true},async c=>{
    const out=await W.dom(c),s=strategy(c);equal(out.messages.length,40);equal(out.messages.at(-1).blocks[0].text,'已更新的末尾回答');check(s.shortcutTried&&s.shortcutFallback&&!s.shortcutUsed);check(out.completeness.status!=='verified');
  }));
  await test('Cowork 扫读中追加两个新回合自动回退，不漏新消息',()=>virtual({append:true},async c=>{
    const out=await W.dom(c),s=strategy(c);equal(out.messages.length,42);check(s.shortcutFallback&&!s.shortcutUsed);equal(out.messages.filter(m=>m.role==='user').length,21);
  }));
  await test('Cowork 页面仍在生成时不略过返程',()=>virtual({streaming:true},async c=>{
    const out=await W.dom(c);equal(out.messages.length,40);check(!strategy(c).shortcutTried);
  }));
  await test('Cowork 存在未知作者行时不略过返程、不标完整',()=>virtual({unknown:true},async c=>{
    const out=await W.dom(c);equal(out.messages.length,40);check(!strategy(c).shortcutTried);check(out.completeness.status!=='verified');
  }));
  await test('Cowork 提速诊断只含耗时/计数/开关，不含签名和正文',()=>virtual({count:20},async c=>{
    await W.dom(c);const d=c.diag.snapshot(),text=JSON.stringify(d);check(text.includes('memoHits')&&text.includes('elapsedMs'));check(!text.includes('末尾回答')&&!text.includes('speed0')&&!text.includes('cse_01SpeedFixture'));check(!text.includes('stamp'));
  }));
}
