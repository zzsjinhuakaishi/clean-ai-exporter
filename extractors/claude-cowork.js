/* Claude Cowork：按需读取当前任务的 DOM。没有普通聊天 API、猜测接口或页面主环境注入。
 * 路径依据来自用户提供的 Claude 启动源码；DOM 组件兼容项尚需真实页面验收。
 * 只按角色属性／组件／作者标签确认角色，不按正文、左右位置或轮次交替猜测。
 */
(() => {
  'use strict';
  const A=globalThis.CleanAI,C=A.extractors.claude;
  const exclude='nav,aside,[role="navigation"],[role="dialog"],button,[role="button"],textarea,input,[contenteditable="true"],[data-testid="sidebar"],[data-testid="conversation-sidebar"],[data-testid="artifact-panel"],[data-testid="artifact-preview"],[data-testid="file-preview"],[data-cds="MessageActions"]';
  const rows='[data-message-id],[data-message-uuid],[data-event-id],[data-testid="message"],[data-testid="chat-message"],[data-testid="session-message"],[data-cds="Message"],[data-cds="ChatMessage"],[data-message-index],[aria-posinset]';
  const body='[data-testid="message-content"],[data-testid="assistant-message-content"],.standard-markdown,.prose,.font-claude-response,pre,p,img';
  const artifacts='[data-type="artifact"],[data-block-type="artifact"],[data-testid="artifact-content"],[data-cds="Artifact"]';
  const config={
    thinking:C.config.thinking+',[data-block-type="thinking"],[data-block-type="reasoning"],[data-message-type="thinking"],[data-cds="ThinkingBlock"],[data-cds="Thinking"],[data-testid="thoughts"]',
    tools:C.config.tools+',[data-type="tool_use"],[data-type="tool_result"],[data-block-type="tool_use"],[data-block-type="tool_result"],[data-tool-use-id],[data-tool-call-id],[data-tool-result],[data-testid="tool-call"],[data-testid="tool-card"],[data-cds="ToolCall"],[data-cds="ToolResult"]',
    thoughtExclusions:artifacts,
    processUserSpecials:true
  };
  const roleAttributes=['data-message-author-role','data-message-role','data-message-author','data-role','data-author','data-sender','data-message-type'];
  function roleSelector(roles){return roleAttributes.flatMap(name=>roles.map(role=>`[${name}="${role}"]`)).join(',');}
  const specs=[
    {role:'user',selector:roleSelector(['user','human'])+','+C.config.candidates[0].selector+',[data-testid="cowork-user-message"],[data-testid="session-user-message"],[data-testid="human-turn"],[data-cds="UserMessage"],.human-message'},
    {role:'assistant',selector:roleSelector(['assistant','ai','claude'])+','+C.config.candidates[1].selector+',[data-testid="cowork-assistant-message"],[data-testid="session-assistant-message"],[data-testid="assistant-turn"],[data-cds="AssistantMessage"],.assistant-message'}
  ];
  const special=config.thinking+','+config.tools;
  function scope(){return [...document.querySelectorAll('main,[role="main"]')].find(A.DOM.visible)||document.body;}
  function eligible(el){return A.DOM.visible(el)&&!el.closest(exclude);}
  function authorRole(el){
    for(const attr of roleAttributes){const value=el.getAttribute(attr);if(value){const role=A.role(value)||(value.toLowerCase()==='claude'?'assistant':null);if(role)return role;}}
    return null;
  }
  function labelRole(row){
    const label=row.querySelector('[data-testid="message-author"],[data-testid="message-role-label"],[data-cds="MessageAuthor"]');
    const name=(label?.textContent||'').trim();
    if(/^(?:用户|我|You|User|Human)$/i.test(name))return 'user';
    if(/^Claude(?:\s*[（(][^()（）]{1,80}[）)])?$/i.test(name))return 'assistant';
    const aria=(row.getAttribute('aria-label')||'').trim();
    if(/^(?:用户消息|你的消息|Your message|User message|Human message)$/i.test(aria))return 'user';
    if(/^(?:Claude 的回复|Claude回复|Claude response|Claude message|Assistant message)$/i.test(aria))return 'assistant';
    return null;
  }
  function scan(){
    const root=scope(),found=[];let roleByLabel=0;
    if(!root)return {items:[],metrics:{semanticRows:0,unclassifiedRows:0,recognizedUsers:0,recognizedAssistants:0,roleByLabel:0}};
    for(const spec of specs)for(const el of root.querySelectorAll(spec.selector)){
      if(!eligible(el)||found.some(r=>r.el===el))continue;
      // A Markdown fragment inside a tool/thinking card is not a new assistant reply.
      const block=el.parentElement?.closest(special);if(block)continue;
      const real=authorRole(el);if(real&&real!==spec.role)continue;
      const explicit=!!real||el.hasAttribute('data-testid')||el.hasAttribute('data-test-id')||el.hasAttribute('data-cds');
      found.push({el,role:real||spec.role,explicit});
    }
    const semantic=[...root.querySelectorAll(rows)].filter(eligible);
    for(const el of semantic){
      if(found.some(r=>el===r.el||el.contains(r.el)||r.el.contains(el))||el.closest(special))continue;
      const role=authorRole(el)||labelRole(el);
      if(role&&el.querySelector(body)){found.push({el,role,explicit:true,label:true});roleByLabel++;}
    }
    // Discard conversation-wide style wrappers, then retain the actual message
    // component rather than each nested Markdown block.
    const usable=found.filter(r=>!found.some(x=>x.role!==r.role&&r.el.contains(x.el)));
    const items=usable.filter(r=>!usable.some(x=>x!==r&&x.role===r.role&&x.explicit&&x.el.contains(r.el))&&
      !(!r.explicit&&usable.some(x=>x!==r&&r.el.contains(x.el))));
    items.sort((a,b)=>a.el.compareDocumentPosition(b.el)&Node.DOCUMENT_POSITION_FOLLOWING?-1:1);
    const unclassified=semantic.filter(el=>!el.closest(special+','+artifacts)&&
      !items.some(x=>el===x.el||el.contains(x.el)||x.el.contains(el))&&el.querySelector(body));
    // Count only outermost unknown rows, not the same nested row several times.
    const unclassifiedRows=unclassified.filter(el=>!unclassified.some(other=>el!==other&&other.contains(el))).length;
    return {items,metrics:{semanticRows:semantic.length,unclassifiedRows,
      recognizedUsers:items.filter(x=>x.role==='user').length,recognizedAssistants:items.filter(x=>x.role==='assistant').length,roleByLabel}};
  }
  function messageRoot(item,list){
    let root=item.el;
    for(let node=item.el.parentElement,depth=0;node&&depth<5&&node!==document.body;node=node.parentElement,depth++){
      if(node.matches('main,[role="main"]')||list.some(x=>x!==item&&node.contains(x.el))||!eligible(node))break;
      if(node.matches(rows)||node.querySelector(special)||node.querySelector('details,button[aria-expanded]'))root=node;
    }
    return root;
  }
  function identity(el,role,list){
    let id=null,position=null,total=null,weak=false;
    for(let node=el,depth=0;node&&depth<7&&node!==document.body;node=node.parentElement,depth++){
      if(node.matches('main,[role="main"]')||list.some(x=>x.el!==el&&node.contains(x.el)&&!el.contains(x.el)))break;
      if(id===null){
        const direct=node.getAttribute('data-message-uuid')||node.getAttribute('data-message-id')||node.getAttribute('data-event-id')||node.id?.match(/^(?:message-|message_|chat-message-)([\w-]+)$/)?.[1];
        if(A.id(direct))id=role+':message:'+direct;
        else {const turn=node.getAttribute('data-turn-id')||node.getAttribute('data-conversation-turn-id');if(A.id(turn)){id=role+':turn:'+turn;weak=true;}}
      }
      if(position===null){
        const value=node.getAttribute('aria-posinset')??node.getAttribute('data-message-index');
        if(value!==null){const n=Number(value);if(Number.isInteger(n)&&n>=0){position=node.hasAttribute('aria-posinset')?n-1:n;const size=Number(node.getAttribute('aria-setsize'));if(Number.isInteger(size)&&size>0)total=size;}}
      }
    }
    if(id===null&&position!==null)id=role+':position:'+position;
    return {id,position,total,weak};
  }
  function title(){
    const el=scope()?.querySelector('[data-testid="cowork-title"],[data-testid="session-title"],[data-testid="conversation-title"]');
    return (el&&A.DOM.visible(el)?(el.textContent||'').trim():'')||A.pageTitle('Claude');
  }
  // Only this extraction owns the memo. Exact markup + image state are compared,
  // not a hash or message text deduplication. No persisted transcript, observer,
  // timer, remote cache or reuse across tasks/exports. Eviction affects speed only.
  function createMemo(ctx,{maxBytes=8*1024*1024,maxEntries=512}={}){
    const entries=new Map();let bytes=0;
    const metrics={parsedMessages:0,memoHits:0,memoEvictions:0,memoPeakBytes:0};
    function stamp(root,role,ignored){
      const imageState=Array.from(root.querySelectorAll('img'),img=>[
        img.currentSrc,img.complete,img.naturalWidth,img.naturalHeight]);
      // A same-subtree node may be moved under another thinking/tool wrapper.
      const ancestors=[];
      for(let n=root.parentElement;n;n=n.parentElement){
        ancestors.push([n.matches(config.thinking),n.matches(config.tools)]);
      }
      return JSON.stringify([role,ignored||'',root.outerHTML,imageState,ancestors]);
    }
    function drop(key){const old=entries.get(key);if(old){bytes-=old.size;entries.delete(key);}}
    return {metrics,clear(){entries.clear();bytes=0;},get size(){return entries.size;},get bytes(){return bytes;},
      async read(root,role,ignored,key,parse){
        ctx.check();const before=stamp(root,role,ignored),hit=entries.get(key);
        if(hit&&hit.stamp===before){entries.delete(key);entries.set(key,hit);metrics.memoHits++;return hit.blocks.map(b=>({...b}));}
        drop(key);metrics.parsedMessages++;
        const blocks=await parse();ctx.check();const after=stamp(root,role,ignored);
        if(before===after){
          const size=2*(before.length+JSON.stringify(blocks).length);
          // Huge single messages remain readable but are not memoized.
          if(size<=maxBytes&&maxEntries>0){
            while(entries.size&&(bytes+size>maxBytes||entries.size>=maxEntries)){drop(entries.keys().next().value);metrics.memoEvictions++;}
            entries.set(key,{stamp:before,blocks:blocks.map(b=>({...b})),size});bytes+=size;
            metrics.memoPeakBytes=Math.max(metrics.memoPeakBytes,bytes);
          }
        }else ctx.diag.warn('CLAUDE_CHANGED');
        return blocks;
      }
    };
  }
  async function snapshot(ctx,state={}){
    const {items,metrics}=scan(),records=[];state.elements=items.map(item=>item.el);
    state.unclassified=Math.max(state.unclassified||0,metrics.unclassifiedRows);
    if(metrics.unclassifiedRows)ctx.diag.warn('COWORK_UNCLASSIFIED');
    for(const item of items){
      ctx.check();const ident=identity(item.el,item.role,items),root=messageRoot(item,items);
      // Skip an explicit author label via the Markdown walker's local map, not
      // by cloning DOM/images (which could reload a remote image) or editing the site.
      const overrides=item.label?{...config,ignored:'[data-testid="message-author"],[data-testid="message-role-label"],[data-cds="MessageAuthor"]'}:config;
      const parse=()=>C.domBlocks(root,ctx,item.role,overrides);
      const blocks=state.memo?await state.memo.read(root,item.role,overrides.ignored,ident.id||root,parse):await parse();
      const after=identity(item.el,item.role,items);
      if(ident.id!==after.id){ctx.diag.warn('CLAUDE_CHANGED');continue;}
      if(!blocks.length){ctx.diag.warn('EMPTY_MESSAGE');blocks.push(A.textBlock('[已识别这条消息，但页面没有提供可读取的正文]'));}
      const model=item.role==='assistant'?(root.getAttribute('data-model')||root.getAttribute('data-model-name')||item.el.getAttribute('data-model')||''):'';
      const time=root.querySelector('time[datetime]')?.getAttribute('datetime');
      records.push({...ident,message:{role:item.role,...(model?{model}:{}),...(time?{time}:{}),blocks}});
    }
    const counts=new Map();for(const row of records)if(row.id)counts.set(row.id,(counts.get(row.id)||0)+1);
    const collisions=records.filter(row=>row.id&&counts.get(row.id)>1);
    if(collisions.length){
      state.collisions=Math.max(state.collisions||0,collisions.length);ctx.diag.warn('COWORK_ID_COLLISION');
      for(const row of collisions){row.id=null;row.weak=true;}
    }
    const signature=JSON.stringify({...metrics,idCollisions:collisions.length});
    if(signature!==state.signature){ctx.diag.measure('检查 Cowork 消息结构（不含正文）','DOM',{...metrics,idCollisions:collisions.length});state.signature=signature;}
    return records;
  }
  async function dom(ctx){
    A.assert(ctx.route?.key==='claude'&&ctx.route.surface==='cowork','BAD_ENDPOINT');
    ctx.diag.warn('COWORK_DOM');const state={memo:ctx.historyTiming?.disableMemo?null:createMemo(ctx)};
    let out;
    try{out=await C.dom(ctx,{snapshot:()=>snapshot(ctx,state),view:state,scroller:()=>C.scroller(scan().items),title,
      efficientSweep:ctx.historyTiming?.disableShortcut!==true,
      shortcutSafe:()=>!state.unclassified&&!state.collisions});}
    catch(raw){if(raw?.code==='NO_DOM')throw new A.SafeError('COWORK_NO_DOM',null,raw);throw raw;}
    finally{if(state.memo){ctx.diag.measure('Cowork 本次读取的解析复用（不含正文）','DOM',state.memo.metrics);state.memo.clear();}}
    if(state.unclassified||state.collisions){out.completeness.status='unknown';ctx.diag.warn('DOM_PARTIAL');}
    return out;
  }
  A.extractors.claudeCowork={preferDOM:true,dom,title,config,scan,snapshot,identity,
    createMemo,probe:()=>scan().items.length,inspect:()=>scan().metrics};
})();
