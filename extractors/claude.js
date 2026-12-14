/* Claude 独立读取模块。接口来自用户给出的待验证路径，不是官方稳定 API。 */
(() => {
  'use strict';
  const A=globalThis.CleanAI;
  // 角色以属性/消息组件为准，不按消息交替或文字内容猜测。
  const config={candidates:[
    {selector:'[data-message-author-role="user"],[data-message-author-role="human"],[data-testid="user-message"],[data-testid="human-message"],[data-testid="user-message-container"],[data-test-id="user-message"],[data-role="user"],[data-role="human"],[data-message-role="user"],[data-author="human"],[data-sender="human"],.font-user-message,.user-message,[data-testid^="user-message-"]',role:'user'},
    {selector:'[data-message-author-role="assistant"],[data-testid="assistant-message"],[data-testid="assistant-message-container"],[data-test-id="assistant-message"],[data-role="assistant"],[data-message-role="assistant"],[data-author="assistant"],[data-sender="assistant"],.font-claude-response,.font-claude-message,[data-testid^="assistant-message-"]',role:'assistant'}
  ],thinking:'[data-testid*="thinking"],[data-testid*="reasoning"],[data-test-id*="thinking"],[data-type="thinking"],[data-type="reasoning"],[data-is-thinking="true"],[data-thinking-block],.thinking-block,.thinking-content',
    tools:'[data-testid="tool-result"],[data-type="tool_result"],[data-testid="tool-use"]'};
  const ROOTS=['00000000-0000-4000-8000-000000000000','00000000-0000-0000-0000-000000000000'];
  const idOf=m=>m.uuid||m.id;
  const parentOf=m=>m.parent_message_uuid!==undefined?m.parent_message_uuid:m.parent_uuid!==undefined?m.parent_uuid:m.parent_message?.uuid;
  const language=value=>({ 'text/html':'html','text/markdown':'markdown','image/svg+xml':'svg','application/vnd.ant.react':'jsx','application/vnd.ant.code':'text' }[value]||A.string(value));
  function contentBlocks(content,ctx){
    const result=[];
    if(typeof content==='string')return content?[A.textBlock(content)]:[];
    for(const b of Array.isArray(content)?content:[]){
      if(typeof b==='string'){result.push(A.textBlock(b));continue;}
      if(!b||typeof b!=='object')continue;
      const type=b.type;
      if(type==='text')result.push(A.textBlock(b.text));
      else if(['thinking','thinking_summary','reasoning_summary'].includes(type)){
        const text=A.string(b.thinking)||A.string(b.text)||A.string(b.summary)||((Array.isArray(b.summaries)?b.summaries:[]).map(x=>A.string(x?.summary)||A.string(x?.text)).filter(Boolean).join('\n'));
        if(text)result.push(A.textBlock(text,'thinking'));
      }
      else if(type==='redacted_thinking')result.push(A.textBlock('[平台未提供这段思考原文]','thinking'));
      else if(type==='image'){
        const s=b.source||{},data=s.type==='base64'&&typeof s.data==='string'?`data:${s.media_type};base64,${s.data}`:'';
        result.push({type:'image',alt:b.alt||b.name||'图片',dataUrl:data,url:s.url||b.url||'',sourceRef:A.string(b.file_uuid)});
      }else if(type==='tool_use'||type==='server_tool_use'){
        const input=b.input||{},name=A.string(b.name)||'工具调用';
        const artifact=/artifact/i.test(name)||b.type==='artifact';
        if(artifact){
          const original=typeof input.content==='string'?input.content:typeof input.code==='string'?input.code:A.safeJSON(input);
          result.push({type:'artifact',title:A.string(input.title)||A.string(input.id)||'Artifact',
            language:language(input.language||input.type)||'text',text:original});
        }else result.push({type:'tool',name,phase:'call',text:A.safeJSON(input)});
      }else if(type==='tool_result'||type?.endsWith('_tool_result')){
        result.push({type:'tool',name:A.string(b.name)||'工具结果',phase:'result',text:typeof b.content==='string'?b.content:A.safeJSON(b.content??b)});
      }else if(type==='code')result.push({type:'code',language:A.string(b.language),text:A.string(b.text||b.code)});
      else if(type==='artifact')result.push({type:'artifact',title:A.string(b.title)||'Artifact',language:language(b.language||b.mime_type),text:A.string(b.content||b.text||b.code)});
      else {ctx?.diag?.warn('UNKNOWN_BLOCK');result.push({type:'tool',name:'未识别的 Claude 内容块',text:A.safeJSON(b)});}
    }
    return result;
  }
  function parse(payload,ctx){
    const p=payload?.chat_messages?payload:payload?.data;
    A.assert(p&&Array.isArray(p.chat_messages),'BAD_SHAPE');
    const leaf=p.current_leaf_message_uuid||p.current_leaf_message?.uuid;
    if(!leaf)ctx?.diag?.warn('BRANCH_INFERRED');
    const visible=typeof document==='undefined'?[]:Array.from(document.querySelectorAll('[data-message-uuid],[data-message-id]')).filter(A.DOM.visible).map(el=>el.getAttribute('data-message-uuid')||el.getAttribute('data-message-id'));
    const nodes=p.chat_messages,ids=new Set(nodes.map(idOf)),roots=new Set(['',null,undefined,...ROOTS]);
    const metrics={apiNodes:nodes.length,hasLeaf:!!leaf,leafExists:!!leaf&&ids.has(leaf),
      missingParents:nodes.filter(m=>!roots.has(parentOf(m))&&!ids.has(parentOf(m))).length,
      missingParentFields:nodes.filter(m=>parentOf(m)===undefined).length,
      duplicateIds:nodes.length-ids.size,rootV4:nodes.some(m=>parentOf(m)===ROOTS[0]),
      rootZero:nodes.some(m=>parentOf(m)===ROOTS[1]),rootNull:nodes.some(m=>parentOf(m)===null),
      truncatedMessages:nodes.filter(m=>m.truncated===true||m.is_truncated===true).length,
      hasMore:p.has_more===true||p.has_more_messages===true||p.pagination?.has_more===true};
    ctx?.diag?.measure?.('检查 Claude 树结构（不含节点 ID）','接口',metrics);
    if(metrics.duplicateIds)throw new A.SafeError('CLAUDE_DUPLICATE');
    // Give precise, non-sensitive errors for the selected chain, rather than conflating
    // a root sentinel, a missing field, an absent parent and a cycle into BAD_BRANCH.
    if(leaf&&ids.has(leaf)){
      const map=new Map(nodes.map(m=>[idOf(m),m])),seen=new Set();let at=leaf;
      while(!roots.has(at)){
        if(seen.has(at))throw new A.SafeError('CLAUDE_CYCLE');seen.add(at);
        if(!map.has(at))throw new A.SafeError('CLAUDE_MISSING_PARENT');
        const parent=parentOf(map.get(at));
        if(parent===undefined&&nodes.length>1)throw new A.SafeError('CLAUDE_PARENT_FIELD');at=parent;
      }
    }
    const branch=A.treeBranch(nodes,{getId:idOf,getParent:parentOf,leaf,visibleIds:visible,rootIds:ROOTS});
    const messages=[];
    for(const m of branch){
      const role=A.role(m.sender||m.role);if(!role)continue;
      const blocks=contentBlocks(m.content?.length?m.content:m.text||'',ctx);
      const attachments=[...(Array.isArray(m.attachments)?m.attachments:[]),...(Array.isArray(m.files)?m.files:[])],seenFiles=new Set();
      for(const attachment of attachments){
        if(!attachment||typeof attachment!=='object')continue;
        const fileId=attachment.uuid||attachment.id||attachment.file_uuid;
        if(fileId&&seenFiles.has(fileId))continue;if(fileId)seenFiles.add(fileId);
        const mime=A.string(attachment.file_type||attachment.mime_type||attachment.content_type);
        if(mime.startsWith('image/'))blocks.push({type:'image',alt:attachment.file_name||attachment.name||'附件图片',url:attachment.preview_url||attachment.preview_asset?.url||attachment.image_asset?.url||attachment.thumbnail_url||attachment.url||'',sourceRef:A.string(attachment.uuid||attachment.id||attachment.file_uuid)});
        else blocks.push({type:'artifact',title:attachment.file_name||attachment.name||'附件',language:'text',text:`[附件] ${attachment.file_name||attachment.name||'未命名文件'}\n${A.safeURL(attachment.url)||'接口未提供可直接读取的下载地址。'}`});
      }
      for(let i=blocks.length-1;i>=0;i--)if(['text','thinking','code'].includes(blocks[i].type)&&!blocks[i].text)blocks.splice(i,1);
      if(!blocks.length){ctx?.diag?.warn('EMPTY_MESSAGE');blocks.push(A.textBlock('[这条消息的正文未由接口提供，可能包含未返回的附件或内容]'));}
      // Conversation-level model is the current choice, not reliable historical per-message evidence.
      messages.push({role,...(role==='assistant'?{model:m.model||m.model_name||m.metadata?.model}:{}),time:m.created_at,blocks});
    }
    A.assert(messages.length,'BAD_SHAPE');
    const partial=metrics.hasMore||branch.some(m=>m.truncated===true||m.is_truncated===true)||p.truncated===true||p.is_truncated===true;
    if(partial)ctx?.diag?.warn('API_TRUNCATED');
    ctx?.diag?.measure?.('核对 Claude 当前分支消息数量','接口',{branchNodes:branch.length,userCount:messages.filter(m=>m.role==='user').length,assistantCount:messages.filter(m=>m.role==='assistant').length});
    return {title:p.name||p.title||A.pageTitle('Claude'),messages,completeness:{status:partial?'partial':'verified',expectedCount:messages.length}};
  }
  async function api(ctx){
    const org=await ctx.diag.step('读取本站组织 ID','接口',async()=>{
      let value=A.cookie('lastActiveOrg');
      if(value.startsWith('"')){try{value=JSON.parse(value);}catch{throw new A.SafeError('NO_ORG');}}
      A.assert(A.id(value),'NO_ORG');return value;
    });
    const payload=await ctx.diag.step('读取当前 Claude 对话','接口',()=>A.Network.request(ctx,'claudeConversation',{org}));
    return ctx.diag.step('沿当前叶节点回溯 Claude 分支','接口',async()=>parse(payload,ctx));
  }
  function candidates(){
    const root=document.querySelector('main,[role="main"]')||document.body,found=[];
    for(const spec of config.candidates)for(const el of root.querySelectorAll(spec.selector)){
      if(!A.DOM.visible(el)||el.closest('nav,aside,[role="navigation"],button,[role="button"]'))continue;
      if(found.some(r=>r.el===el))continue;
      const explicit=Array.from(el.attributes).some(a=>/^(data-message-author-role|data-testid|data-test-id|data-role|data-message-role|data-author|data-sender)$/.test(a.name)&&/(user|human|assistant)/i.test(a.value));
      found.push({el,role:spec.role,explicit});
    }
    // A shared .font-claude-message wrapper must never swallow nested USER messages.
    const usable=found.filter(r=>!found.some(x=>x.role!==r.role&&r.el.contains(x.el)));
    const result=usable.filter(r=>!usable.some(x=>x!==r&&x.role===r.role&&x.explicit&&x.el.contains(r.el))&&
      !(!r.explicit&&usable.some(x=>x!==r&&r.el.contains(x.el))));
    result.sort((a,b)=>a.el.compareDocumentPosition(b.el)&Node.DOCUMENT_POSITION_FOLLOWING?-1:1);
    return result;
  }
  function identity(el,role){
    let id=null,position=null,total=null,weak=false;
    for(let node=el,depth=0;node&&depth<7&&node!==document.body;node=node.parentElement,depth++){
      const direct=node.getAttribute('data-message-uuid')||node.getAttribute('data-message-id');
      if(direct){id=role+':'+direct;break;}
      const htmlID=node.id?.match(/^(?:message-|chat-message-)([\w-]+)$/)?.[1];
      if(htmlID){id=role+':'+htmlID;break;}
      const turn=node.getAttribute('data-turn-id')||node.getAttribute('data-conversation-turn-id')||node.getAttribute('data-testid')?.match(/^conversation-turn-([\w-]+)$/)?.[1];
      if(turn){id=role+':turn:'+turn;weak=true;break;}
      if(node.matches('main,[role="main"]'))break;
    }
    const row=el.closest('[aria-posinset],[data-message-index]');
    if(row){
      const n=Number(row.getAttribute('aria-posinset')??row.getAttribute('data-message-index'));
      if(Number.isInteger(n)&&n>=0){position=row.hasAttribute('aria-posinset')?n-1:n;if(!id)id=role+':position:'+position;}
      const declared=Number(row.getAttribute('aria-setsize'));if(Number.isInteger(declared)&&declared>0)total=declared;
    }
    return {id,position,total,weak};
  }
  function messageRoot(item,list){
    if(item.role==='user')return item.el;
    let root=item.el;
    // Bring a sibling collapsed thinking control into scope without bringing another
    // message into scope. Never walk into an entire conversation as one message.
    for(let node=item.el.parentElement,depth=0;node&&depth<3&&node!==document.body;node=node.parentElement,depth++){
      if(node.matches('main,[role="main"]')||list.some(x=>x!==item&&node.contains(x.el)))break;
      if(node.matches('[data-message-id],[data-message-uuid],[data-testid="assistant-message"],[data-testid="assistant-message-container"]')||node.querySelector(config.thinking)||node.querySelector('details,button[aria-expanded]'))root=node;
    }
    return root;
  }
  async function domBlocks(root,ctx,role,overrides={}){
    const spec={...config,...overrides};
    if(role==='user'&&!spec.processUserSpecials)return A.DOM.blocks(root,ctx,{});
    const specials=new Map(),parts=[],nonce=A.nonce();
    // 消息作者标签可用空替换跳过；不克隆图片节点，避免克隆引发图片重载。
    if(spec.ignored)for(const node of root.querySelectorAll(spec.ignored))specials.set(node,'');
    const bodies=Array.from(root.querySelectorAll('[data-testid="assistant-message-content"],[data-testid="message-content"],.standard-markdown,.font-claude-response,.prose'))
      .filter(n=>!n.closest(spec.thinking));
    const firstBody=bodies.find(n=>!bodies.some(other=>other!==n&&n.contains(other)))||bodies[0]||null;
    const add=async(node,type)=>{
      if([...specials.keys()].some(p=>p.contains(node)))return;
      for(const old of [...specials.keys()])if(node.contains(old)){specials.delete(old);const ix=parts.findIndex(p=>p.node===old);if(ix>=0)parts.splice(ix,1);}
      const images=await ctx.images.domMap(node);
      // Button labels/summary text are thinking UI, not normal response paragraphs.
      let text=A.DOM.markdown(node,{images,allowHidden:true});
      const summary=node.matches('button,[role="button"]')?node:node.querySelector('button[aria-expanded],[role="button"][aria-expanded],summary');
      const label=(summary?.textContent||'').trim();
      if(type==='thinking'&&label&&!text.includes(label))text=label+(text?'\n\n'+text:'');
      const marker='CLEANAI_CLAUDE_'+nonce+'_'+parts.length+'_'+A.nonce();
      specials.set(node,marker);parts.push({node,marker,block:type==='tool'?{type,name:'页面工具详情',text}:{type,text}});
    };
    for(const node of [...(root.matches(spec.thinking)?[root]:[]),...root.querySelectorAll(spec.thinking)])await add(node,'thinking');
    for(const node of [...(root.matches(spec.tools)?[root]:[]),...root.querySelectorAll(spec.tools)])await add(node,'tool');
    // Structural fallback: expandable UI before a separately marked response body.
    // The wording of the summary may be arbitrary, so do not try to remove a first line.
    for(const control of root.querySelectorAll('details,button[aria-expanded],[role="button"][aria-expanded]')){
      if(role==='user'||control.closest(spec.tools)||control.closest(spec.thinking)||(spec.thoughtExclusions&&control.closest(spec.thoughtExclusions)))continue;
      if(firstBody&&!firstBody.contains(control)&&!control.contains(firstBody)&&
        (control.compareDocumentPosition(firstBody)&Node.DOCUMENT_POSITION_FOLLOWING)){
        let node=control;
        while(node.parentElement&&node.parentElement!==root&&!node.parentElement.contains(firstBody))node=node.parentElement;
        await add(node,'thinking');
      }
    }
    const images=await ctx.images.domMap(root),text=A.DOM.markdown(root,{images,specials});
    const lookup=new Map(parts.map(p=>[p.marker,p.block]));
    if(!parts.length)return text?[A.textBlock(text)]:[];
    const split=new RegExp('('+parts.map(p=>p.marker).join('|')+')','g'),blocks=[];
    for(const piece of text.split(split)){
      if(lookup.has(piece)){const b=lookup.get(piece);if(b.text)blocks.push(b);}
      else if(piece.trim())blocks.push(A.textBlock(piece.trim()));
    }
    return blocks;
  }
  async function snapshot(ctx,view={}){
    const list=candidates(),records=[];view.elements=list.map(item=>item.el);
    for(const item of list){
      ctx.check();const ident=identity(item.el,item.role),root=messageRoot(item,list);
      const blocks=await domBlocks(root,ctx,item.role);
      const after=identity(item.el,item.role);
      if(ident.id&&after.id&&ident.id!==after.id){ctx.diag.warn('CLAUDE_CHANGED');continue;}
      if(!blocks.length){ctx.diag.warn('EMPTY_MESSAGE');blocks.push(A.textBlock('[已识别这条消息，但页面没有提供可读取的正文]'));}
      const model=item.role==='assistant'?(root.getAttribute('data-model')||root.getAttribute('data-model-name')||item.el.getAttribute('data-model')||''):'';
      const time=root.querySelector('time[datetime]')?.getAttribute('datetime');
      records.push({...ident,message:{role:item.role,...(model?{model}:{}),...(time?{time}:{}),blocks}});
    }
    return records;
  }
  function scroller(list=candidates()){
    const sample=list[0]?.el;
    for(let n=sample?.parentElement;n&&n!==document.body;n=n.parentElement){
      if(list.some(r=>!n.contains(r.el)))continue;
      const s=getComputedStyle(n);if(n.scrollHeight>n.clientHeight+8&&/(auto|scroll|overlay)/.test(s.overflowY))return n;
    }
    const main=document.querySelector('main,[role="main"]');
    if(main)for(const n of [main,...main.querySelectorAll('[data-testid*="scroll"],[class*="overflow-y"]')]){
      if(n.scrollHeight>n.clientHeight+8&&/(auto|scroll|overlay)/.test(getComputedStyle(n).overflowY)&&(!sample||n.contains(sample)))return n;
    }
    return document.scrollingElement||document.documentElement;
  }
  // The site sometimes renders rows above/below the viewport. A wider step is
  // allowed only through a solid strip of messages we already read. Require
  // real, unchanged IDs at the join too. No inferred number or text matching.
  function coveredRange(root,elements,viewport){
    if(!elements?.length||viewport<=0)return null;
    const page=root===document.scrollingElement;
    if(!page&&Math.abs(root.getBoundingClientRect().height-root.offsetHeight)>2)return null;
    const origin=page?0:root.getBoundingClientRect().top+root.clientTop;
    let start=null,end=null;
    for(const el of elements){
      const rect=el.getBoundingClientRect();
      if(!rect.width||!rect.height||/^(fixed|sticky)$/.test(getComputedStyle(el).position))return null;
      const y=rect.top-origin,z=rect.bottom-origin;
      // A gap, overlay, or a row whose height comes from a placeholder can
      // contain messages that have not mounted. Use the regular step there.
      if(start===null)start=y;
      else if(Math.abs(y-end)>2)return null;
      end=z;
    }
    if(start>2||end<viewport-2)return null;
    return {start,end};
  }
  function coveredTarget(root,elements,direction,viewport,max,target){
    const range=coveredRange(root,elements,viewport);if(!range)return target;
    const {start,end}=range;
    // Preserve at least 35% of a viewport of previously read content. Limit
    // additional distance even on a very tall, fully mounted list.
    const extra=Math.min(viewport*2, direction==='up'?-start:end-viewport);
    if(extra<viewport*.20)return target;
    return direction==='up'?Math.max(0,target-extra):Math.min(max,target+extra);
  }
  function sameSeam(a,b){
    const start=a.findIndex(row=>row.id===b[0]?.id);
    if(start<0)return false;
    const overlap=Math.min(a.length-start,b.length);
    return overlap>0&&JSON.stringify(a.slice(start,start+overlap))===JSON.stringify(b.slice(0,overlap));
  }
  async function dom(ctx,adapters={}){
    const readSnapshot=adapters.snapshot||snapshot,pickScroller=adapters.scroller||scroller,view=adapters.view||{};
    const sequence=new A.HistorySequence(),root=pickScroller(),original={top:root.scrollTop,height:root.scrollHeight},started=Date.now();
    // Tests may inject shorter timing directly into their synthetic context. Messages
    // from the website cannot set these values through the extension message API.
    const timing={stepWait:180,edgeWait:650,edgePolls:5,maxSteps:1200,maxMs:240000,...ctx.historyTiming};
    let reachedTop=false,reachedBottom=false,steps=0,lastRecords=[],limit=false;
    let shortcutTried=false,shortcutUsed=false,shortcutFallback=false,upSteps=0,downSteps=0;
    const originalViewport=root.clientHeight||window.innerHeight||800;
    const startedAtBottom=original.top>=Math.max(0,original.height-originalViewport)-3;
    const initialMax=Math.max(0,original.height-originalViewport);
    ctx.diag.warn('DOM_THINKING');ctx.diag.warn('CLAUDE_DOM_SWEEP');
    let anchor=null;
    const rowTop=el=>el.getBoundingClientRect().top-(root===document.scrollingElement?0:root.getBoundingClientRect().top+root.clientTop);
    function rememberAnchor(initial){
      if(startedAtBottom||view.elements?.length!==initial.length)return;
      for(let i=0;i<initial.length;i++){
        const row=initial[i],el=view.elements[i];
        if(!row.id||row.weak||!el.isConnected)continue;
        const top=rowTop(el);
        if(top<originalViewport&&top+el.getBoundingClientRect().height>0){
          anchor={el,top,id:row.id};return;
        }
      }
    }
    function restore(){
      // An appended answer changes total height but not the paragraph the user
      // was reading. Prefer that paragraph when it is still mounted under the
      // same identity. For recycled nodes, retain the original bottom offset.
      let top=original.top+root.scrollHeight-original.height;
      if(anchor?.el.isConnected&&view.elements?.length===lastRecords.length){
        const i=view.elements.indexOf(anchor.el);
        if(i>=0&&lastRecords[i].id===anchor.id)top=root.scrollTop+rowTop(anchor.el)-anchor.top;
      }
      root.scrollTo({top:Math.max(0,top),behavior:'instant'});
    }
    let phase='',lastUpdate=0,lastCount=-1,fullList=false,sharedEdges=false,extraSteps=0,extraFallbacks=0;
    const report=next=>{
      const now=Date.now(),count=sequence.size;
      if(next===phase&&(lastCount===count||now-lastUpdate<350))return;
      phase=next;lastCount=count;lastUpdate=now;
      ctx.diag.add(next,'DOM','进行中','',null,[],count);
    };
    const absorb=(records,direction)=>{
      ctx.check();
      const loading='[aria-busy="true"],[data-loading="true"],[data-testid*="skeleton"]';
      if(document.querySelector('[data-testid="stop-button"],button[aria-label="Stop generating"],button[aria-label="停止生成"],button[aria-label="停止回答"]')||
        view.elements?.some(el=>el.matches(loading)||[...el.querySelectorAll(loading)].some(A.DOM.visible)))ctx.diag.warn('STREAMING');
      sequence.absorb(records,direction);
      A.assert(sequence.size<=A.LIMITS.maxMessages,'TOO_LARGE');lastRecords=records;return records;
    };
    const capture=async direction=>absorb(await readSnapshot(ctx,view),direction);
    const rowSignature=records=>JSON.stringify(records.map(r=>[r.id,r.position,r.total,r.weak,r.message]));
    const settled=records=>root.isConnected!==false&&records.length>0&&records.length===view.elements?.length&&
      records.every(r=>r.id&&!r.weak&&!r.id.includes(':position:'))&&new Set(records.map(r=>r.id)).size===records.length&&
      !sequence.noID&&!sequence.changed&&!sequence.unmerged&&adapters.shortcutSafe?.()!==false&&
      !ctx.diag.data.warningCodes.some(c=>['STREAMING','CLAUDE_CHANGED','EMPTY_MESSAGE','IMAGE_FALLBACK'].includes(c))&&
      !root.querySelector('[aria-busy="true"],[data-loading="true"],[data-testid*="skeleton"],[data-testid="stop-button"],button[aria-label="Stop generating"],button[aria-label="停止生成"],button[aria-label="停止回答"]')&&
      view.elements.every(el=>el.isConnected&&root.contains(el)&&[...el.querySelectorAll('img')].every(img=>img.complete&&img.naturalWidth>0));
    // All positions and the total must be explicitly available for every row.
    // Reread the complete list over the full boundary-stability window. If it
    // changes, resume normal scrolling and keep all previously observed risks.
    const whole=records=>records.length>1&&records.every((r,i)=>r.position===i&&r.total===records.length)&&
      records.some(r=>r.message.role==='user')&&records.some(r=>r.message.role==='assistant')&&settled(records)&&sequence.connected();
    async function confirmWhole(initial){
      if(!whole(initial))return false;
      const before=rowSignature(initial);report('正在核对全部消息');
      for(let i=0;i<timing.edgePolls;i++){
        if(steps>=timing.maxSteps||Date.now()-started>=timing.maxMs)return false;
        steps++;await A.wait(timing.edgeWait,ctx.signal);ctx.check();
        if(root.isConnected===false||original.top!==root.scrollTop||original.height!==root.scrollHeight)return false;
        const check=await capture('up');
        if(!whole(check)||before!==rowSignature(check))return false;
      }
      return Date.now()-started<timing.maxMs&&original.top===root.scrollTop&&original.height===root.scrollHeight;
    }
    const safeShortcut=()=>adapters.efficientSweep===true&&startedAtBottom&&initialMax>3&&reachedTop&&!limit&&
      sequence.connected()&&!sequence.result().some(r=>r.weak)&&adapters.shortcutSafe?.()!==false&&
      !ctx.diag.snapshot().warningCodes.some(c=>['STREAMING','CLAUDE_CHANGED','EMPTY_MESSAGE'].includes(c));
    async function sweep(direction){
      let stable=0,both=0;
      const moving=direction==='up'?'正在补读前面的消息':'正在补读后面的消息';
      const checking=direction==='up'?'正在核对开头':'正在核对结尾';
      while(steps++<timing.maxSteps&&Date.now()-started<timing.maxMs){
        ctx.check();if(root.isConnected===false){limit=true;break;}
        if(direction==='up')upSteps++;else downSteps++;
        const top=root.scrollTop,height=root.scrollHeight,viewport=root.clientHeight||window.innerHeight||800,max=Math.max(0,height-viewport);
        const atEdge=direction==='up'?top<=2:top>=max-3;
        const target=direction==='up'?Math.max(0,top-viewport*.65):Math.min(max,top+viewport*.65);
        report(atEdge?checking:moving);
        const next=adapters.efficientSweep===true&&!atEdge&&!extraFallbacks&&settled(lastRecords)
          ?coveredTarget(root,view.elements,direction,viewport,max,target):target;
        root.scrollTo({top:next,behavior:'instant'});
        await A.wait(atEdge?timing.edgeWait:timing.stepWait,ctx.signal);ctx.check();
        const before=sequence.size,previous=lastRecords;
        let records=await readSnapshot(ctx,view);ctx.check();
        if(next!==target){
          const joined=settled(records)&&coveredRange(root,view.elements,viewport)&&(direction==='up'?sameSeam(records,previous):sameSeam(previous,records));
          if(joined&&root.scrollHeight===height&&Math.abs(root.scrollTop-next)<=2)extraSteps++;
          else {
            // Unexpected rendering or no exact overlap: go back to the ordinary
            // target BEFORE merging. Disable wider steps for the rest of this run.
            extraFallbacks++;
            // The speculative window is not appended, but an observed edit
            // remains a reason to confirm even if the next capture changes back.
            if(records.some(r=>r.id&&sequence.store.has(r.id)&&
              JSON.stringify(sequence.store.get(r.id).message)!==JSON.stringify(r.message))){
              sequence.changed=true;ctx.diag.warn('CLAUDE_CHANGED');
            }
            if(steps++>=timing.maxSteps||Date.now()-started>=timing.maxMs||root.isConnected===false){limit=true;break;}
            root.scrollTo({top:target,behavior:'instant'});
            await A.wait(timing.stepWait,ctx.signal);ctx.check();records=await readSnapshot(ctx,view);
          }
        }
        absorb(records,direction);report(atEdge?checking:moving);
        const stillEdge=direction==='up'?root.scrollTop<=2:root.scrollTop>=Math.max(0,root.scrollHeight-(root.clientHeight||viewport))-3;
        if(atEdge&&stillEdge&&root.scrollHeight===height&&before===sequence.size&&rowSignature(previous)===rowSignature(records))stable++;else stable=0;
        // With no scroll range every stable sample has checked BOTH ends.
        // If the page grows even once, restart this count and keep scanning.
        both=stable&&max===0&&root.scrollHeight<=root.clientHeight&&settled(records)?both+1:0;
        if(stable>=timing.edgePolls){
          if(direction==='up'){
            reachedTop=true;
            if(both>=timing.edgePolls){reachedBottom=true;sharedEdges=true;}
          }else reachedBottom=true;
          return;
        }
      }
      if(steps>=timing.maxSteps||Date.now()-started>=timing.maxMs||root.isConnected===false)limit=true;
    }
    try{
      const initial=await capture('up'),initialTail=initial.at(-1);
      rememberAnchor(initial);fullList=await confirmWhole(initial);
      if(fullList){reachedTop=true;reachedBottom=true;}
      else await sweep('up');
      if(!limit&&!reachedBottom&&safeShortcut()&&initialTail?.id){
        // Starting at the bottom, the upward pass already collected every adjacent
        // window. Validate the end again before omitting the redundant full return
        // pass. Changed/unknown IDs, weak order, new messages or a changed tail
        // abandon the shortcut and run the original downward sweep instead.
        shortcutTried=true;
        const known=new Map(sequence.result().map(r=>[r.id,rowSignature([r])]));
        root.scrollTo({top:root.scrollHeight,behavior:'instant'});
        await A.wait(timing.stepWait,ctx.signal);ctx.check();
        await capture('down');await sweep('down');
        const tail=lastRecords.at(-1);
        shortcutUsed=!limit&&reachedBottom&&safeShortcut()&&sequence.result().length===known.size&&
          tail?.id===initialTail.id&&lastRecords.length>0&&lastRecords.every(r=>known.get(r.id)===rowSignature([r]));
        if(!shortcutUsed&&!limit){
          shortcutFallback=true;reachedBottom=false;
          // Re-read any changed ending through overlapping windows, not a jump-only
          // result. The earlier sequence and its changed/gap warnings are retained.
          root.scrollTo({top:0,behavior:'instant'});
          await A.wait(timing.stepWait,ctx.signal);ctx.check();await capture('down');
          await sweep('down');
        }
      }else if(!limit&&!reachedBottom)await sweep('down');
    }finally{
      if(!fullList&&A.sameRoute(ctx.route,A.route(location.href))&&root.isConnected!==false)restore();
      if(fullList)ctx.diag.add('已核对全部编号和消息内容，无需滚动','DOM','成功','',null,[],sequence.size);
      if(sharedEdges)ctx.diag.add('同一屏已同时核对开头和结尾','DOM','成功','',null,[],sequence.size);
      if(extraSteps)ctx.diag.add('复用已读取的相邻区域','DOM','成功','',null,[],sequence.size);
      if(extraFallbacks)ctx.diag.add('相邻区域需逐屏重新核对','DOM','信息','',null,[],sequence.size);
      if(adapters.efficientSweep)ctx.diag.measure('Cowork 扫读耗时与覆盖策略（不含正文）','DOM',{
        elapsedMs:Date.now()-started,upSteps,downSteps,shortcutTried,shortcutUsed,shortcutFallback});
    }
    const records=sequence.result();A.assert(records.length,'NO_DOM');
    if(limit)ctx.diag.warn('CLAUDE_HISTORY_LIMIT');if(sequence.noID)ctx.diag.warn('CLAUDE_NO_ID');
    if(sequence.unmerged||!sequence.connected())ctx.diag.warn('CLAUDE_HISTORY_GAP');if(sequence.changed)ctx.diag.warn('CLAUDE_CHANGED');
    const declared=[...new Set(records.map(r=>r.total).filter(n=>Number.isInteger(n)&&n>0))];
    const positions=records.map(r=>r.position),contiguous=positions.every((n,i)=>Number.isInteger(n)&&n===i);
    // A stable top alone is NOT proof. Verification needs explicit item total and all
    // globally numbered positions, both boundaries, connected windows, unchanged content.
    const complete=!limit&&reachedTop&&reachedBottom&&sequence.connected()&&!records.some(r=>r.weak)&&declared.length===1&&declared[0]===records.length&&contiguous;
    if(!complete)ctx.diag.warn('DOM_PARTIAL');
    ctx.diag.measure('Claude DOM 历史覆盖检查','DOM',{snapshots:sequence.snapshots,uniqueMessages:records.length,anonymousMessages:records.filter(r=>!r.id).length,
      unmergedSnapshots:sequence.unmerged,topStable:reachedTop,bottomStable:reachedBottom,connected:sequence.connected(),declaredTotal:declared.length===1?declared[0]:0,
      contiguousPositions:contiguous,userCount:records.filter(r=>r.message.role==='user').length,assistantCount:records.filter(r=>r.message.role==='assistant').length});
    return {title:adapters.title?adapters.title():A.pageTitle('Claude'),messages:records.map(r=>r.message),completeness:{status:complete?'verified':limit||sequence.unmerged?'partial':'unknown',expectedCount:declared.length===1?declared[0]:null}};
  }
  A.extractors.claude={api,dom,parse,contentBlocks,config,candidates,snapshot,identity,domBlocks,scroller,ROOTS,probe:()=>candidates().length};

})();
