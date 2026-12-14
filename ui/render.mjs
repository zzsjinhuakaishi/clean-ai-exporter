import katex from '../vendor/katex.mjs';
const A=globalThis.CleanAI;
const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;};
let mathFailures=0;
// GHSA-238p-pmpm-9mq7 的应用层防护：不让受污染的全局原型参与旧版 KaTeX 渲染。
// 不删除或改写任何全局原型；检测到异常就保留 LaTeX 原文。
const objectPrototypeKeys=new Set(['constructor','__defineGetter__','__defineSetter__','hasOwnProperty',
  '__lookupGetter__','__lookupSetter__','isPrototypeOf','propertyIsEnumerable','toString','valueOf','__proto__','toLocaleString']);
const mathTags=new Set(['math','semantics','annotation','mrow','mi','mn','mo','mtext','mspace','mfrac',
  'msqrt','mroot','msub','msup','msubsup','munder','mover','munderover','mtable','mtr','mtd',
  'mstyle','mpadded','mphantom','menclose','ms','mmultiscripts','mprescripts','none']);
function mathEnvironmentSafe(){
  return Object.getPrototypeOf(Object.prototype)===null&&Reflect.ownKeys(Object.prototype)
    .every(key=>typeof key==='string'&&objectPrototypeKeys.has(key));
}
function validateMathTree(root){
  for(const node of root.querySelectorAll('*')){
    const isMath=node.namespaceURI==='http://www.w3.org/1998/Math/MathML';
    if(!(isMath?mathTags.has(node.localName):node.namespaceURI==='http://www.w3.org/1999/xhtml'&&node.localName==='span'))throw new Error('math-tree');
    for(const attr of node.attributes){
      if(/^on/i.test(attr.name)||/(?:^|:)(?:href|src|srcset|action|formaction)$/i.test(attr.name))throw new Error('math-link');
      if(attr.name==='style'&&/(?:url\s*\(|expression\s*\(|@import|behavior\s*:|-moz-binding)/i.test(attr.value))throw new Error('math-style');
    }
  }
}
function formula(text,raw,display){
  const node=el(display?'div':'span',undefined,display?'math-display':'math-inline');
  try{
    // 使用原生 MathML，不需要远程 CSS 或字体。禁用受信任的 HTML/URL 命令。
    if(text.length>20000)throw new Error('formula-limit');
    if(!mathEnvironmentSafe())throw new Error('math-prototype');
    const settings=Object.assign(Object.create(null),{output:'mathml',displayMode:display,throwOnError:true,trust:false,
      strict:'ignore',maxExpand:500,maxSize:20,macros:{}});
    katex.render(text,node,settings);
    validateMathTree(node);
  }catch{node.textContent=raw;node.classList.add('math-fallback');mathFailures++;}
  return node;
}
function inline(nodes){
  const fragment=document.createDocumentFragment();
  for(const n of nodes){
    if(n.type==='br'){fragment.append(el('br'));continue;}
    if(n.type==='math'){fragment.append(formula(n.text,n.raw,n.display));continue;}
    if(n.type==='image'){
      if(A.rasterData(n.href)&&n.href.length<=A.LIMITS.maxImageBytes*1.4){const image=el('img');image.src=n.href;image.alt=n.text||'图片';image.decoding='sync';fragment.append(image);}
      else {const label=el('span','[图片'+(n.text?'：'+n.text:'')+']','image-placeholder'),url=A.safeURL(n.href);
        if(url){const link=el('a','原图片链接');link.href=url;link.target='_blank';link.rel='noopener noreferrer';label.append(' ',link);}fragment.append(label);}
      continue;
    }
    if(n.type==='link'){
      const url=A.safeURL(n.href);const node=el(url?'a':'span');
      if(url){node.href=url;node.target='_blank';node.rel='noopener noreferrer';}
      node.append(inline(n.children||[{type:'text',text:n.text||n.href||''}]));fragment.append(node);continue;
    }
    const tag={strong:'strong',em:'em',del:'del',code:'code'}[n.type];
    if(tag){const node=el(tag);node.append(n.children?inline(n.children):document.createTextNode(n.text||''));fragment.append(node);}
    else fragment.append(document.createTextNode(n.text||''));
  }
  return fragment;
}
function code(text,language){
  const wrapper=el('div',undefined,'code-wrap');if(language)wrapper.append(el('div',language,'code-language'));
  const pre=el('pre'),node=el('code',text);pre.append(node);wrapper.append(pre);
  // A4 正文一页放不下的代码允许自然分页；短代码尽量整体保留。
  if(text.split('\n').length>38||text.length>7000)wrapper.classList.add('allow-split');
  return wrapper;
}
function blocks(nodes){
  const fragment=document.createDocumentFragment();
  for(const n of nodes){
    if(n.type==='codeblock'){fragment.append(code(n.text,n.language));continue;}
    if(n.type==='mathblock'){fragment.append(formula(n.text,n.raw,true));continue;}
    if(n.type==='hr'){fragment.append(el('hr'));continue;}
    if(n.type==='list'){
      const list=el(n.ordered?'ol':'ul');if(n.ordered&&n.start!==1)list.start=n.start;
      for(const item of n.items){const li=el('li');if(item.checked!==null)li.append(el('span',item.checked?'☑ ':'☐ ','task-marker'));li.append(blocks(item.children));list.append(li);}fragment.append(list);continue;
    }
    if(n.type==='quote'){const quote=el('blockquote');quote.append(blocks(n.children));fragment.append(quote);continue;}
    if(n.type==='table'){
      const wrap=el('div',undefined,'table-wrap'+(n.rows.length>18?' allow-split':'')),table=el('table'),head=el('thead'),body=el('tbody'),hr=el('tr');
      n.header.forEach((cell,i)=>{const th=el('th');th.className='align-'+(n.align[i]||'left');th.append(inline(cell));hr.append(th);});head.append(hr);
      for(const row of n.rows){const tr=el('tr');row.forEach((cell,i)=>{const td=el('td');td.className='align-'+(n.align[i]||'left');td.append(inline(cell));tr.append(td);});body.append(tr);}
      table.append(head,body);wrap.append(table);fragment.append(wrap);continue;
    }
    const node=el(n.type==='heading'?'h'+Math.min(6,n.level):'p');node.append(inline(n.children||[]));fragment.append(node);
  }
  return fragment;
}
export function markdown(text){return blocks(A.Markdown.parse(text));}
export function messageBody(message,options){
  const body=el('div',undefined,'message-body markdown');
  const visible=message.blocks.filter(b=>(options.includeThinking||b.type!=='thinking')&&(options.includeTools||b.type!=='tool'));
  for(const b of visible){
    if(b.type==='text')body.append(markdown(b.text));
    else if(b.type==='thinking'){
      const section=el('section',undefined,'thinking-block');section.append(el('h3','思考过程'),markdown(b.text));body.append(section);
    }else if(b.type==='code')body.append(code(b.text,b.language));
    else if(b.type==='artifact'){
      const section=el('section',undefined,'artifact-block');section.append(el('h3',b.title||(options.readingPDF?'交付内容':'Artifact')));
      if(options.readingPDF&&['markdown','md','text/markdown'].includes((b.language||'').toLowerCase()))section.append(markdown(b.text));
      else section.append(code(b.text,b.language||'text'));
      body.append(section);
    }else if(b.type==='tool'){
      const section=el('section',undefined,'tool-block');section.append(el('h3','工具：'+(b.name||'工具详情')),code(b.text,''));body.append(section);
    }else if(b.type==='image'){
      const node={type:'image',href:b.dataUrl||b.url||'',text:b.alt||'图片'};body.append(inline([node]));
    }
  }
  if(!visible.length)body.append(el('p','此消息的内容已被当前导出选项隐藏。','muted'));
  return body;
}
export function resetMathFailures(){mathFailures=0;}
export function getMathFailures(){return mathFailures;}
export {inline,blocks,formula};
