/* 所有格式只接收统一结构；没有网站选择器、token 或 fetch。 */
(() => {
  'use strict';
  const A=globalThis.CleanAI;
  const escape=text=>String(text||'').replace(/[\\`*_[\]<>#]/g,'\\$&').replace(/[\r\n]+/g,' ');
  function blockMD(b){
    if(b.type==='text')return b.text;
    if(b.type==='thinking')return '### 思考过程\n\n'+b.text;
    if(b.type==='code')return A.fence(b.text,b.language);
    if(b.type==='image')return A.imageMarkdown(b);
    if(b.type==='artifact')return '### '+escape(b.title||'Artifact')+'\n\n'+A.fence(b.text,b.language||'text');
    if(b.type==='tool')return '### 工具：'+escape(b.name||'工具详情')+(b.phase==='result'?'（结果）':b.phase==='call'?'（调用）':'')+'\n\n'+A.fence(b.text,'text');
    return '';
  }
  function markdown(c,options={}){
    const head=`# ${escape(c.title)}\n\n平台：${escape(c.platform)}  \n导出时间：${escape(A.localTime(c.exportedAt))}  \n消息条数：${c.messages.length}  \n${options.captureNotice?escape(options.captureNotice)+'  \n':''}${c.url?`原对话：<${c.url.replace(/[<>]/g,encodeURIComponent)}>`:''}\n\n---\n\n`;
    return head+c.messages.map(m=>{
      const role=options.includeRoles!==false?`## ${escape(A.roleLabel(m,c,options))}\n\n${m.time?'时间：'+escape(m.time)+'\n\n':''}`:'';
      return role+(m.blocks.map((b,i)=>(i&&m.blocks[i-1].type==='thinking'&&['text','code','image'].includes(b.type)?'### 正文\n\n':'')+blockMD(b)).filter(Boolean).join('\n\n')||'[此消息的内容已被当前导出选项隐藏]');
    }).join('\n\n---\n\n')+'\n';
  }
  function text(c,options={}){
    const head=`${c.title}\n平台：${c.platform}\n导出时间：${A.localTime(c.exportedAt)}\n消息条数：${c.messages.length}\n${options.captureNotice?options.captureNotice+'\n':''}${c.url?'原对话：'+c.url:''}\n\n`;
    return head+c.messages.map(m=>{
      const role=options.includeRoles!==false?`${A.roleLabel(m,c,options)}${m.time?' · '+m.time:''}\n`:'';
      const body=m.blocks.map((b,i)=>{
        if(['text','thinking'].includes(b.type))return (b.type==='thinking'?'[思考过程]\n':'')+A.Markdown.plain(A.Markdown.parse(b.text));
        if(b.type==='image')return `[图片：${b.alt||'图片'}]${b.url?' '+b.url:b.dataUrl?'（图片二进制不写入纯文本；请导出 Markdown 或 JSON）':'（未取得可读取链接）'}`;
        if(b.type==='code')return `[代码${b.language?'：'+b.language:''}]\n${b.text}`;
        if(b.type==='artifact')return `[${b.title||'Artifact'}]\n${b.text}`;
        if(b.type==='tool')return `[工具：${b.name||'工具详情'}]\n${b.text}`;
        return '';
      }).map((text,i)=>(i&&m.blocks[i-1].type==='thinking'&&['text','code','image'].includes(m.blocks[i].type)?'[正文]\n':'')+text).join('\n\n');
      return role+(body||'[此消息的内容已被当前导出选项隐藏]');
    }).join('\n\n────────────────\n\n')+'\n';
  }
  const json=c=>JSON.stringify(c,null,2)+'\n';
  A.Export={markdown,text,json,blockMD};
})();
