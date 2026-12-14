/* 统一消息块 → 与平台无关的文档节点。供 Word / Notion 共用。 */
(() => {
  'use strict';const A=globalThis.CleanAI;
  function messageNodes(m){const out=[];
    for(let i=0;i<m.blocks.length;i++){const b=m.blocks[i];
      if(i&&m.blocks[i-1].type==='thinking'&&['text','code','image'].includes(b.type))out.push({type:'heading',level:3,children:[{type:'text',text:'正文'}]});
      if(b.type==='text')out.push(...A.Markdown.parse(b.text));
      else if(b.type==='thinking'){out.push({type:'heading',level:3,children:[{type:'text',text:'思考过程'}]},...A.Markdown.parse(b.text));}
      else if(b.type==='image')out.push({type:'paragraph',children:[{type:'image',href:b.dataUrl||b.url||'',text:b.alt||'图片'}]});
      else if(['code','artifact','tool'].includes(b.type)){
        if(b.type!=='code')out.push({type:'heading',level:3,children:[{type:'text',text:b.type==='artifact'?b.title||'Artifact':'工具：'+(b.name||'工具详情')}]});
        out.push({type:'codeblock',text:b.text,language:b.language||''});
      }
    }if(!out.length)out.push({type:'paragraph',children:[{type:'text',text:'此消息的内容已被当前导出选项隐藏。'}]});return out;
  }
  A.documentNodes=messageNodes;
})();
