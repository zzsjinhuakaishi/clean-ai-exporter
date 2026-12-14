/* 从当前消息元素直接遍历 DOM 转 Markdown。不使用网站 HTML 的 innerHTML。
 * 不读取 React 内部状态，不执行页面脚本，不点击“重新生成”等按钮。
 */
(() => {
  'use strict';
  const A=globalThis.CleanAI;
  const UI='script,style,noscript,button,textarea,input,select,nav,svg,[role="button"],[aria-hidden="true"],.sr-only';
  const escape=s=>s.replace(/[\\`*_[\]<>]/g,'\\$&').replace(/^([ \t]*)([#>])/gm,'$1\\$2');
  const visible=el=>{
    if(el.closest('[hidden],[aria-hidden="true"]'))return false;
    for(let n=el;n&&n.nodeType===Node.ELEMENT_NODE;n=n.parentElement){const st=getComputedStyle(n);if(st.display==='none'||st.visibility==='hidden'||st.visibility==='collapse')return false;}
    return true;
  };
  function markdown(root,{images=new Map(),specials=new Map(),allowHidden=false}={}){
    let visited=0;const savedCode=[],codeNonce=A.nonce();
    function walk(node,inList=false){
      if(++visited>500000)throw new A.SafeError('TOO_LARGE');
      if(node.nodeType===Node.TEXT_NODE)return escape(node.nodeValue||'');
      if(node.nodeType!==Node.ELEMENT_NODE)return '';
      if(specials.has(node))return '\n\n'+specials.get(node)+'\n\n';
      const tag=node.tagName.toLowerCase();
      // 先从数学根节点取 TeX，避免读到 KaTeX 的视觉层和辅助层两份文字。
      if(node.matches('.katex-display,.katex,math,mjx-container,[data-latex],[data-tex]')){
        const tex=node.getAttribute('data-latex')||node.getAttribute('data-tex')||node.querySelector('annotation[encoding="application/x-tex"]')?.textContent;
        if(tex){const display=node.matches('.katex-display')||node.getAttribute('display')==='block'||node.getAttribute('display')==='true';return display?'\n\n$$\n'+tex+'\n$$\n\n':'$'+tex+'$';}
      }
      if(node.matches(UI)||(!allowHidden&&node.hasAttribute('hidden')))return '';
      if(tag==='img')return A.imageMarkdown(images.get(node)||{alt:node.getAttribute('alt')||'图片',url:A.safeURL(node.currentSrc||node.getAttribute('src')||'',location.href)});
      if(tag==='pre'){
        const code=node.querySelector('code')||node;
        const lang=code.className?.match?.(/(?:language|lang)-([\w+#.-]+)/)?.[1]||node.getAttribute('data-language')||code.getAttribute('data-language')||'';
        const marker='CLEANAI_CODE_'+codeNonce+'_'+savedCode.length;savedCode.push({marker,text:A.fence(code.textContent||'',lang)});return '\n\n'+marker+'\n\n';
      }
      if(tag==='table'){
        const rows=Array.from(node.querySelectorAll('tr')).filter(tr=>tr.closest('table')===node).map(tr=>Array.from(tr.children).filter(c=>/^(TH|TD)$/.test(c.tagName)).map(c=>Array.from(c.childNodes).map(x=>walk(x)).join('').trim().replace(/\n+/g,'<br>').replace(/(?<!\\)\|/g,'\\|')));
        if(!rows.length)return '';
        const size=Math.max(...rows.map(r=>r.length));rows.forEach(r=>{while(r.length<size)r.push('');});
        if(!node.querySelector('tr')?.querySelector('th'))rows.unshift(Array(size).fill(''));
        const line=r=>'| '+r.join(' | ')+' |';
        return '\n\n'+[line(rows[0]),line(Array(size).fill('---')),...rows.slice(1).map(line)].join('\n')+'\n\n';
      }
      if(tag==='ul'||tag==='ol'){
        let n=Number(node.getAttribute('start'))||1;const lines=[];
        for(const li of node.children){if(li.tagName!=='LI')continue;
          const marker=tag==='ol'?`${n++}. `:'- ',content=Array.from(li.childNodes).map(c=>walk(c,true)).join('').trim();
          lines.push(marker+content.replace(/\n/g,'\n'+' '.repeat(marker.length)));
        }
        return '\n'+lines.join('\n')+'\n';
      }
      const content=Array.from(node.childNodes).map(c=>walk(c,inList)).join('');
      if(tag==='br')return '\n';
      if(tag==='hr')return '\n\n---\n\n';
      if(/^h[1-6]$/.test(tag))return '\n\n'+'#'.repeat(Number(tag[1]))+' '+content.trim()+'\n\n';
      if(tag==='strong'||tag==='b')return content.trim()?'**'+content+'**':'';
      if(tag==='em'||tag==='i')return content.trim()?'*'+content+'*':'';
      if(tag==='del'||tag==='s')return '~~'+content+'~~';
      if(tag==='code'){
        const text=node.textContent||'',run='`'.repeat(Math.max(1,...Array.from(text.matchAll(/`+/g),m=>m[0].length+1)));
        return run+(text.includes('`')?' ':'')+text+(text.includes('`')?' ':'')+run;
      }
      if(tag==='a'){
        const href=A.safeURL(node.getAttribute('href'),location.href);
        return href?'['+(content.trim()||href)+'](<'+href.replace(/[<>]/g,encodeURIComponent)+'>)':content;
      }
      if(tag==='blockquote')return '\n\n'+content.trim().split('\n').map(s=>'> '+s).join('\n')+'\n\n';
      if(['p','div','section','article','details','summary','figure','figcaption'].includes(tag))return '\n'+content+'\n';
      return content;
    }
    let result=walk(root).replace(/\n[ \t]+\n/g,'\n\n').replace(/\n{3,}/g,'\n\n').trim();
    for(const item of savedCode)result=result.replace(item.marker,item.text);return result;
  }
  function candidates(config){
    const root=document.querySelector(config.root||'main,[role="main"]')||document.body,found=[];
    for(const spec of config.candidates){
      for(const el of root.querySelectorAll(spec.selector)){
        if(!visible(el)||el.closest('nav,aside,[role="navigation"]')||config.exclude&&el.closest(config.exclude))continue;
        const role=typeof spec.role==='function'?spec.role(el):spec.role;
        if(!['user','assistant'].includes(role))continue;
        if(found.some(item=>item.el===el))continue;
        found.push({el,role});
      }
    }
    // 同一消息的外框和内部正文只保留外框，不靠正文字符串去重（重复提问也须保留）。
    const result=found.filter(item=>!found.some(other=>other!==item&&other.el.contains(item.el)));
    result.sort((x,y)=>x.el.compareDocumentPosition(y.el)&Node.DOCUMENT_POSITION_FOLLOWING?-1:1);
    return result;
  }
  async function blocks(root,ctx,config={}){
    const specials=new Map(),parts=[];const nonce=A.nonce();
    for(const [selector,type] of [[config.thinking,'thinking'],[config.tools,'tool']]){
      if(!selector)continue;
      for(const node of root.querySelectorAll(selector)){
        if([...specials.keys()].some(parent=>parent.contains(node)))continue;
        const images=await ctx.images.domMap(node);
        const text=markdown(node,{images,allowHidden:true});if(!text)continue;
        const marker=`CLEANAI_SPECIAL_${nonce}_${parts.length}`;
        specials.set(node,marker);parts.push({marker,block:type==='tool'?{type,name:'页面工具详情',text}:{type,text}});
      }
    }
    const images=await ctx.images.domMap(root),body=markdown(root,{images,specials});
    const byMarker=new Map(parts.map(x=>[x.marker,x.block]));
    const result=[];
    if(parts.length){const regex=new RegExp('('+parts.map(x=>x.marker).join('|')+')','g');
      for(const piece of body.split(regex)){if(byMarker.has(piece))result.push(byMarker.get(piece));else if(piece.trim())result.push(A.textBlock(piece.trim()));}
    }else if(body)result.push(A.textBlock(body));
    return result;
  }
  async function read(ctx,config){
    const list=candidates(config);A.assert(list.length,'NO_DOM');const messages=[];
    for(const item of list){ctx.check();
      const root=config.body?.[item.role]?item.el.querySelector(config.body[item.role])||item.el:item.el;
      const data=await blocks(root,ctx,config);
      if(data.length)messages.push({role:item.role,blocks:data});
    }
    A.assert(messages.length,'NO_DOM');ctx.diag.warn('DOM_PARTIAL');ctx.diag.warn('DOM_THINKING');
    return {title:A.pageTitle(ctx.route.platform),messages};
  }
  A.DOM={markdown,blocks,candidates,read,visible};
})();
