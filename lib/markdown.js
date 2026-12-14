/* 原创 Markdown 子集解析器。只生成数据节点，永不执行 HTML。
 * 支持标题、嵌套列表、粗体、链接、代码围栏、表格、引用、LaTeX。
 * 原始 Markdown 导出不经过此解析器，不会被重新排版。
 */
(() => {
  'use strict';
  const A = globalThis.CleanAI;
  const entity = text => text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (full, key) => {
    const named = { amp:'&', lt:'<', gt:'>', quot:'"', apos:"'", nbsp:' ' };
    if (named[key]) return named[key];
    const n = key[1]?.toLowerCase() === 'x' ? parseInt(key.slice(2),16) : parseInt(key.slice(1),10);
    return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : full;
  });
  const unescape = text => entity(text.replace(/\\([\\`*{}\[\]()#+\-.!_>|$])/g, '$1'));
  function closing(source, marker, start) {
    let pos = start;
    while ((pos = source.indexOf(marker, pos)) >= 0) {
      let slashes = 0; for (let j=pos-1; j>=0 && source[j] === '\\'; j--) slashes++;
      if (!(slashes % 2)) return pos;
      pos += marker.length;
    }
    return -1;
  }
  function linkAt(source, start, refs = {}) {
    const image = source.startsWith('![',start), open = start + (image ? 1 : 0);
    if (source[open] !== '[') return null;
    let depth=1, end=open+1;
    for (;end<source.length;end++) {
      if (source[end] === '\\') { end++; continue; }
      if (source[end] === '[') depth++;
      if (source[end] === ']' && --depth === 0) break;
      // 不把普通字符当成闭括号。
      if (source[end] !== ']') depth += 0;
    }
    if (end >= source.length) return null;
    const label = source.slice(open+1,end);
    let finish=end+1, href='', title='';
    if (source[finish] === '(') {
      let p=finish+1, nested=1, inAngle=false;
      for (;p<source.length;p++) {
        if (source[p] === '\\') { p++; continue; }
        if (source[p] === '<') inAngle=true;
        else if (source[p] === '>') inAngle=false;
        else if (!inAngle && source[p] === '(') nested++;
        else if (!inAngle && source[p] === ')' && --nested === 0) break;
      }
      if (p === source.length) return null;
      const value=source.slice(finish+1,p).trim();
      const match=value.match(/^(?:<([^<>]*)>|(\S+?))(?:\s+["']([\s\S]*)["'])?$/);
      if (!match) return null;
      href=unescape(match[1] ?? match[2]); title=match[3] || ''; finish=p+1;
    } else {
      let key=label;
      if (source[finish] === '[') {
        const p=source.indexOf(']',finish+1); if (p<0) return null;
        key=source.slice(finish+1,p)||label; finish=p+1;
      }
      const def=refs[key.trim().toLowerCase()]; if (!def) return null;
      href=def.href; title=def.title;
    }
    return { type:image?'image':'link', text:unescape(label), label, href, title,
      raw:source.slice(start,finish), length:finish-start };
  }
  function inline(source, refs={}, level=0) {
    if (level>20) return [{type:'text',text:source}];
    const out=[]; let text='';
    const flush=()=>{if(text){out.push({type:'text',text:entity(text)});text='';}};
    for(let i=0;i<source.length;) {
      const c=source[i];
      if(source.startsWith('\\(',i)||source.startsWith('\\[',i)||source.startsWith('$$',i)||c==='$') {
        const open=source.startsWith('\\(',i)?'\\(':source.startsWith('\\[',i)?'\\[':source.startsWith('$$',i)?'$$':'$';
        const close=open==='\\('?'\\)':open==='\\['?'\\]':open;
        const p=closing(source,close,i+open.length), body=p<0?'':source.slice(i+open.length,p);
        if(p>=0 && body && (open!=='$'||(!/^\s|\s$/.test(body)&& !/\d/.test(source[p+1]||'') && !body.includes('\n')))) {
          flush();out.push({type:'math',text:body,raw:source.slice(i,p+close.length),display:open==='$$'||open==='\\['});i=p+close.length;continue;
        }
      }
      if(c==='\\' && i+1<source.length && /[\\`*{}\[\]()#+\-.!_>|$]/.test(source[i+1])) {text+=source[i+1];i+=2;continue;}
      if(c==='`') {
        const run=source.slice(i).match(/^`+/)[0], p=source.indexOf(run,i+run.length);
        if(p>=0){flush();let body=source.slice(i+run.length,p).replace(/\n/g,' ');if(/^ .+ $/.test(body)&&/[^ ]/.test(body))body=body.slice(1,-1);out.push({type:'code',text:body});i=p+run.length;continue;}
      }
      if(c==='[' || source.startsWith('![',i)) {
        const link=linkAt(source,i,refs);
        if(link){flush();if(link.type==='link')link.children=inline(link.label,refs,level+1);out.push(link);i+=link.length;continue;}
      }
      if(c==='<' && /^<br\s*\/?\s*>/i.test(source.slice(i))) {
        const raw=source.slice(i).match(/^<br\s*\/?\s*>/i)[0];flush();out.push({type:'br'});i+=raw.length;continue;
      }
      if(c==='<') {
        const match=source.slice(i).match(/^<(https?:\/\/[^<>\s]+)>/i);
        if(match){flush();out.push({type:'link',href:unescape(match[1]),children:[{type:'text',text:unescape(match[1])}],text:unescape(match[1])});i+=match[0].length;continue;}
      }
      let matched=false;
      for(const [marker,type] of [['**','strong'],['__','strong'],['~~','del'],['*','em'],['_','em']]) {
        if(!source.startsWith(marker,i) || (marker.includes('_') && /[\p{L}\p{N}]/u.test(source[i-1]||'')))continue;
        const p=closing(source,marker,i+marker.length);
        if(p>i+marker.length && !/^\s|\s$/.test(source.slice(i+marker.length,p))) {
          flush();out.push({type,children:inline(source.slice(i+marker.length,p),refs,level+1)});i=p+marker.length;matched=true;break;
        }
      }
      if(matched)continue;
      if(c==='\n'){flush();out.push({type:'br'});i++;continue;}
      text+=c;i++;
    }
    flush();return out;
  }
  function cells(line) {
    let s=line.trim(); if(s.startsWith('|'))s=s.slice(1);if(s.endsWith('|')&&!s.endsWith('\\|'))s=s.slice(0,-1);
    const result=[];let cell='',code=0,math=false;
    for(let i=0;i<s.length;i++){
      if(s[i]==='\\'&&i+1<s.length){cell+=s[i]+s[++i];continue;}
      if(s[i]==='`'){
        const run=s.slice(i).match(/^`+/)[0];code=code===run.length?0:code||run.length;cell+=run;i+=run.length-1;continue;
      }
      if(s[i]==='$'&&!code)math=!math;
      if(s[i]==='|'&&!code&&!math){result.push(cell.trim());cell='';}else cell+=s[i];
    }
    result.push(cell.trim());return result;
  }
  const fenceStart=line=>line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
  const listStart=line=>line.match(/^( {0,3})([-+*]|\d+[.)])([ \t]+)(.*)$/);
  const hr=line=>/^ {0,3}(?:(?:\*\s*){3,}|(?:-\s*){3,}|(?:_\s*){3,})$/.test(line);
  const tableRule=line=>{const c=cells(line||'');return c.length>0&&c.every(x=>/^:?-{3,}:?$/.test(x));};
  const starts=line=>!!(fenceStart(line)||/^ {0,3}#{1,6}\s|^ {0,3}>/.test(line)||listStart(line)||hr(line)||/^ {0,3}(?:\$\$|\\\[)/.test(line));
  function parse(source, level=0, inheritedRefs=null) {
    A.assert(typeof source==='string','BAD_SHAPE');
    if(level>24)return [{type:'paragraph',children:[{type:'text',text:source}]}];
    const lines=source.replace(/\r\n?/g,'\n').split('\n'),refs=inheritedRefs||Object.create(null);
    // 只在顶层、代码围栏之外登记引用链接定义。
    if(!inheritedRefs){let fence=null;
      for(let i=0;i<lines.length;i++){
        const f=fenceStart(lines[i]);if(f){if(!fence)fence=f[1];else if(f[1][0]===fence[0]&&f[1].length>=fence.length)fence=null;continue;}
        if(fence)continue;
        const d=lines[i].match(/^ {0,3}\[([^\]]+)\]:\s*(?:<([^<>]+)>|(\S+))(?:\s+["'](.*)["'])?\s*$/);
        if(d){refs[d[1].trim().toLowerCase()]={href:unescape(d[2]||d[3]),title:d[4]||''};lines[i]='';}
      }
    }
    const out=[];
    for(let i=0;i<lines.length;){
      const line=lines[i];if(!line.trim()){i++;continue;}
      const f=fenceStart(line);
      if(f){const body=[];i++;const close=new RegExp('^ {0,3}'+(f[1][0]==='`'?'`':'~')+'{'+f[1].length+',}\\s*$');
        while(i<lines.length&&!close.test(lines[i]))body.push(lines[i++]);if(i<lines.length)i++;
        out.push({type:'codeblock',text:body.join('\n'),language:f[2].trim().split(/\s+/)[0]||''});continue;}
      const mt=line.trim();
      if(mt.startsWith('$$')||mt.startsWith('\\[')){
        const open=mt.startsWith('$$')?'$$':'\\[',close=open==='$$'?'$$':'\\]';let j=i,body=mt.slice(open.length),end=closing(body,close,0);
        while(end<0&&j+1<lines.length){body+='\n'+lines[++j];end=closing(body,close,0);}
        if(end>=0&&!body.slice(end+close.length).trim()){
          out.push({type:'mathblock',text:body.slice(0,end).trim(),raw:lines.slice(i,j+1).join('\n')});i=j+1;continue;}
      }
      const h=line.match(/^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/);
      if(h){out.push({type:'heading',level:h[1].length,children:inline(h[2],refs)});i++;continue;}
      if(i+1<lines.length&&/^ {0,3}(?:=+|-+)\s*$/.test(lines[i+1])&&!listStart(line)){
        out.push({type:'heading',level:lines[i+1].trim()[0]==='='?1:2,children:inline(line.trim(),refs)});i+=2;continue;}
      if(hr(line)){out.push({type:'hr'});i++;continue;}
      if(/^ {0,3}>/.test(line)){
        const body=[];while(i<lines.length&&/^ {0,3}>/.test(lines[i]))body.push(lines[i++].replace(/^ {0,3}> ?/,''));
        out.push({type:'quote',children:parse(body.join('\n'),level+1,refs)});continue;
      }
      if(line.includes('|')&&i+1<lines.length&&tableRule(lines[i+1])){
        const header=cells(line),align=cells(lines[i+1]).map(x=>x.startsWith(':')&&x.endsWith(':')?'center':x.endsWith(':')?'right':'left');i+=2;
        const rows=[];while(i<lines.length&&lines[i].trim()&&lines[i].includes('|'))rows.push(cells(lines[i++]));
        const width=Math.max(header.length,...rows.map(r=>r.length));while(header.length<width)header.push('');
        out.push({type:'table',header:header.map(c=>inline(c,refs)),rows:rows.map(r=>Array.from({length:width},(_,j)=>inline(r[j]||'',refs))),align});continue;
      }
      const li=listStart(line);
      if(li){const ordered=/\d/.test(li[2][0]),base=li[1].length,items=[],start=ordered?parseInt(li[2],10):null;
        while(i<lines.length){const m=listStart(lines[i]);if(!m||m[1].length!==base||/\d/.test(m[2][0])!==ordered)break;
          const indent=m[1].length+m[2].length+m[3].length,body=[m[4]];i++;let blank=false;
          while(i<lines.length){const n=listStart(lines[i]);
            if(n&&n[1].length===base&&/\d/.test(n[2][0])===ordered)break;
            if(!lines[i].trim()){body.push('');i++;blank=true;continue;}
            const leading=lines[i].match(/^ */)[0].length;
            if(leading>=indent){body.push(lines[i].slice(indent));i++;blank=false;continue;}
            if(!blank&&!starts(lines[i])&&leading>=base){body.push(lines[i]);i++;continue;}
            break;
          }
          const task=body[0].match(/^\[([ xX])\]\s+(.*)$/);if(task)body[0]=task[2];
          items.push({checked:task?task[1].toLowerCase()==='x':null,children:parse(body.join('\n'),level+1,refs)});
        }
        out.push({type:'list',ordered,start,items});continue;
      }
      if(/^ {4}\S/.test(line)){
        const body=[];while(i<lines.length&&(/^(?: {4}|\t)/.test(lines[i])||!lines[i].trim()))body.push(lines[i++].replace(/^(?: {4}|\t)/,''));
        out.push({type:'codeblock',text:body.join('\n').replace(/\n+$/,''),language:''});continue;
      }
      const body=[line];i++;
      while(i<lines.length&&lines[i].trim()&&!starts(lines[i])&&!(lines[i].includes('|')&&tableRule(lines[i+1]))){
        if(i+1<lines.length&&/^ {0,3}(?:=+|-+)\s*$/.test(lines[i+1]))break;
        body.push(lines[i++]);
      }
      out.push({type:'paragraph',children:inline(body.join('\n'),refs)});
    }
    return out;
  }
  const plainInline=nodes=>nodes.map(n=>n.type==='br'?'\n':n.type==='image'?`[图片${n.text?'：'+n.text:''}]${A.safeURL(n.href)?' '+n.href:''}`:
    n.type==='math'?n.raw:n.type==='link'?`${plainInline(n.children||[])}${A.safeURL(n.href)?' ('+n.href+')':''}`:
    n.children?plainInline(n.children):n.text||'').join('');
  function plain(nodes,indent=''){
    return nodes.map(n=>{
      if(n.type==='codeblock')return `${n.language?'[代码：'+n.language+']\n':''}${n.text}`;
      if(n.type==='mathblock')return n.raw;
      if(n.type==='hr')return '────────';
      if(n.type==='quote')return plain(n.children).split('\n').map(s=>'> '+s).join('\n');
      if(n.type==='list')return n.items.map((item,i)=>{
        const head=n.ordered?`${n.start+i}. `:'• ',task=item.checked===null?'':item.checked?'[完成] ':'[未完成] ';
        return indent+head+task+plain(item.children,indent+'  ').replace(/\n/g,'\n'+indent+'  ');
      }).join('\n');
      if(n.type==='table')return [n.header,...n.rows].map(r=>r.map(plainInline).join('\t')).join('\n');
      return plainInline(n.children||[]);
    }).join('\n\n');
  }
  async function rewriteImages(source,handler){
    // 跳过代码围栏、行内代码和公式，不改动代码示例中的图片 Markdown。
    let out='',i=0,fence=null,lineStart=true;
    const refs=Object.create(null);let refFence=null;
    for(const line of source.split('\n')){const f=fenceStart(line);if(f){if(!refFence)refFence=f[1];else if(f[1][0]===refFence[0]&&f[1].length>=refFence.length)refFence=null;continue;}if(refFence)continue;
      const d=line.match(/^ {0,3}\[([^\]]+)\]:\s*(?:<([^<>]+)>|(\S+))(?:\s+["'](.*)["'])?\s*$/);if(d)refs[d[1].trim().toLowerCase()]={href:unescape(d[2]||d[3]),title:d[4]||''};}
    while(i<source.length){
      if(lineStart){const end=source.indexOf('\n',i),line=source.slice(i,end<0?source.length:end),f=fenceStart(line);
        if(f){if(!fence)fence=f[1];else if(f[1][0]===fence[0]&&f[1].length>=fence.length)fence=null;
          const piece=source.slice(i,end<0?source.length:end+1);out+=piece;i+=piece.length;lineStart=true;continue;}
        if(fence||/^(?: {4}|\t)/.test(line)){const piece=source.slice(i,end<0?source.length:end+1);out+=piece;i+=piece.length;lineStart=true;continue;}
      }
      if(source.startsWith('\\(',i)||source.startsWith('\\[',i)){const close=source[i+1]==='('? '\\)': '\\]',end=closing(source,close,i+2);
        if(end>=0){out+=source.slice(i,end+2);i=end+2;lineStart=false;continue;}}
      if(source[i]==='\\'){out+=source.slice(i,i+2);i+=2;lineStart=false;continue;}
      if(source[i]==='`'){const run=source.slice(i).match(/^`+/)[0],end=source.indexOf(run,i+run.length);
        if(end>=0){out+=source.slice(i,end+run.length);i=end+run.length;lineStart=false;continue;}}
      if(source[i]==='$'){const run=source.startsWith('$$',i)?'$$':'$',end=closing(source,run,i+run.length);
        if(end>=0){out+=source.slice(i,end+run.length);i=end+run.length;lineStart=false;continue;}}
      const link=source.startsWith('![',i)?linkAt(source,i,refs):null;
      if(link){out+=await handler(link);i+=link.length;lineStart=false;continue;}
      lineStart=source[i]==='\n';out+=source[i++];
    }
    return out;
  }
  A.Markdown={parse,inline,plain,plainInline,cells,linkAt,rewriteImages,unescape};
})();
