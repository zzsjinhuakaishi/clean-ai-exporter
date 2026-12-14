/* 统一格式转 Notion 官方块。只转换数据，没有网络。 */
const A=globalThis.CleanAI,encoder=new TextEncoder();
const size=v=>encoder.encode(JSON.stringify(v)).length;
function splitString(text,limit=1900){const s=String(text??''),out=[];for(let i=0;i<s.length;){let end=Math.min(s.length,i+limit);if(end<s.length&&/[\uD800-\uDBFF]/.test(s[end-1]))end--;out.push(s.slice(i,end));i=end;}return out;}
export function textRich(text,annotations={},url=''){
  const link=A.safeURL(url);return splitString(text).map(s=>({type:'text',text:{content:s,...(link&&link.length<=2000?{link:{url:link}}:{})},...(Object.keys(annotations).length?{annotations}:{})}));
}
function rich(nodes,annotations={}){const out=[];for(const n of nodes){
  if(n.type==='br')out.push(...textRich('\n',annotations));
  else if(n.type==='image')out.push(...textRich('[图片：'+(n.text||'未内嵌')+']'+(A.safeURL(n.href)?' '+n.href:'（图片文件不上传到 Notion）'),annotations));
  else if(n.type==='link')out.push(...textRich(A.Markdown.plainInline(n.children||[]),annotations,n.href));
  else if(n.type==='math'&&n.text.length<=1000)out.push({type:'equation',equation:{expression:n.text},...(Object.keys(annotations).length?{annotations}:{})});
  else if(n.children)out.push(...rich(n.children,{...annotations,...({strong:{bold:true},em:{italic:true},del:{strikethrough:true}}[n.type]||{})}));
  else out.push(...textRich(n.type==='math'?n.raw:n.text||'',n.type==='code'?{...annotations,code:true}:annotations));
}return out;}
function groups(items){const out=[];let current=[],bytes=0;
  for(const item of items){const n=size(item);if(current.length&&(current.length>=80||bytes+n>64000)){out.push(current);current=[];bytes=0;}current.push(item);bytes+=n;}
  if(current.length||!out.length)out.push(current);return out;
}
function simple(type,items,extra={}){return groups(items).map((chunk,i)=>{const t=i&&type.startsWith('heading_')?'paragraph':type;return {object:'block',type:t,[t]:{rich_text:chunk,...extra}};});}
function codeBlock(text,language=''){
  const aliases={js:'javascript',ts:'typescript',py:'python',sh:'bash',md:'markdown',yml:'yaml',csharp:'c#',cpp:'c++',text:'plain text',txt:'plain text'};
  const whitelist=new Set(['plain text','javascript','typescript','python','bash','json','html','css','markdown','yaml','sql','java','c','c++','c#','go','rust','ruby','php','swift','kotlin','xml','latex']);
  const wanted=aliases[language.toLowerCase()]||language.toLowerCase();return simple('code',textRich(text),{language:whitelist.has(wanted)?wanted:'plain text'});
}
function convert(nodes,depth=0){const out=[];for(const n of nodes){
  if(n.type==='hr'){out.push({object:'block',type:'divider',divider:{}});continue;}
  if(n.type==='codeblock'){out.push(...codeBlock(n.text,n.language||''));continue;}
  if(n.type==='mathblock'){out.push(n.text.length<=1000?{object:'block',type:'equation',equation:{expression:n.text}}:simple('paragraph',textRich(n.raw))[0]);if(n.text.length>1000)out.splice(out.length-1,1,...simple('paragraph',textRich(n.raw)));continue;}
  if(n.type==='quote'){out.push(...simple('quote',textRich(A.Markdown.plain(n.children))));continue;}
  if(n.type==='list'){
    for(const item of n.items){const first=item.children[0];
      const items=first?.children&&['paragraph','heading'].includes(first.type)?rich(first.children):textRich(first?A.Markdown.plain([first]):'');
      if(depth)items.unshift(...textRich('　'.repeat(Math.min(depth,8))));
      if(typeof item.checked==='boolean')out.push(...simple('to_do',items,{checked:item.checked}));else out.push(...simple(n.ordered?'numbered_list_item':'bulleted_list_item',items));
      out.push(...convert(item.children.slice(1),depth+1));
    }continue;
  }
  if(n.type==='table'){
    const rows=[n.header,...n.rows],converted=rows.map(row=>row.map(cell=>rich(cell)));
    if(!n.header.length||n.header.length>60||converted.some(row=>row.some(cell=>cell.length>100))){out.push(...codeBlock(A.Markdown.plain([n]),'text'));continue;}
    for(let i=1;i<converted.length||i===1;i+=98){const slice=[converted[0],...converted.slice(i,i+98)];
      out.push({object:'block',type:'table',table:{table_width:n.header.length,has_column_header:true,has_row_header:false,children:slice.map(cells=>({object:'block',type:'table_row',table_row:{cells}}))}});
    }continue;
  }
  out.push(...simple(n.type==='heading'?'heading_'+Math.min(3,n.level):'paragraph',rich(n.children||[])));
}return out;}
export function conversationBlocks(c,options={}){
  const blocks=[...simple('paragraph',textRich(`平台：${c.platform}\n导出时间：${A.localTime(c.exportedAt)}\n消息条数：${c.messages.length}\n${options.captureNotice?options.captureNotice+'\n':''}原对话：${c.url}`))];
  c.messages.forEach((m,i)=>{
    if(i)blocks.push({object:'block',type:'divider',divider:{}});
    if(options.includeRoles!==false)blocks.push(...simple('heading_2',textRich(A.roleLabel(m,c,options))));
    if(options.includeRoles!==false&&m.time)blocks.push(...simple('paragraph',textRich(m.time)));
    blocks.push(...convert(A.documentNodes(m)));
  });return blocks;
}
const descendants=b=>1+(b[b.type]?.children||[]).reduce((sum,x)=>sum+descendants(x),0);
export function batches(blocks){const out=[];let current=[],bytes=0,count=0;
  for(const b of blocks){const n=size(b),d=descendants(b);A.assert(n<380000&&d<=900,'TOO_LARGE');
    if(current.length&&(current.length>=100||bytes+n>380000||count+d>900)){out.push(current);current=[];bytes=0;count=0;}current.push(b);bytes+=n;count+=d;}
  if(current.length)out.push(current);return out;
}
export {rich,convert,splitString};
