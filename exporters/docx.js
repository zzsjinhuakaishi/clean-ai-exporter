/* 原创 WordprocessingML + ZIP，生成真正的 .docx（不是 HTML 改后缀）。不发请求。 */
(() => {
  'use strict';const A=globalThis.CleanAI;
  const NS='http://schemas.openxmlformats.org/wordprocessingml/2006/main',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const XML='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const x=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').toWellFormed().replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
  function textRuns(text,props=''){
    // 显式保留代码缩进、制表符和空行，不把不可信文字当作 XML。
    return '<w:r>'+(props?'<w:rPr>'+props+'</w:rPr>':'')+String(text??'').split(/(\n|\t)/).map(s=>s==='\n'?'<w:br/>':s==='\t'?'<w:tab/>':'<w:t xml:space="preserve">'+x(s)+'</w:t>').join('')+'</w:r>';
  }
  // OOXML 属性具有约定顺序；去除嵌套样式重复项，避免 Word 的修复提示。
  const orders={pPr:'pStyle keepNext keepLines pageBreakBefore framePr widowControl numPr suppressLineNumbers pBdr shd tabs suppressAutoHyphens kinsoku wordWrap overflowPunct topLinePunct autoSpaceDE autoSpaceDN bidi adjustRightInd snapToGrid spacing ind contextualSpacing mirrorIndents suppressOverlap jc textDirection textAlignment textboxTightWrap outlineLvl divId cnfStyle rPr sectPr',rPr:'rStyle rFonts b bCs i iCs caps smallCaps strike dstrike outline shadow emboss imprint noProof snapToGrid vanish webHidden color spacing w kern position sz szCs highlight u effect bdr shd fitText vertAlign rtl cs em lang eastAsianLayout specVanish oMath',tblPr:'tblStyle tblpPr tblOverlap bidiVisual tblStyleRowBandSize tblStyleColBandSize tblW jc tblCellSpacing tblInd tblBorders shd tblLayout tblCellMar tblLook tblCaption tblDescription'};
  function properties(xml){return xml.replace(/<w:(pPr|rPr|tblPr)>([\s\S]*?)<\/w:\1>/g,(_,tag,body)=>{const parts=new Map();for(const m of body.matchAll(/<w:(\w+)\b[^>]*?(?:\/>|>[\s\S]*?<\/w:\1>)/g))parts.set(m[1],m[0]);const order=orders[tag].split(' '),keys=[...parts.keys()].sort((a,b)=>(order.indexOf(a)<0?999:order.indexOf(a))-(order.indexOf(b)<0?999:order.indexOf(b)));return '<w:'+tag+'>'+keys.map(k=>parts.get(k)).join('')+'</w:'+tag+'>';});}
  const messageNodes=A.documentNodes;
  async function generate(c,options={}){
    const all=c.messages.map(messageNodes),images=new Map(),media=[],rels=[],numbering=[],numberingRefs=[],warnings=[];let linkId=0,drawingId=0,numId=0;
    function rel(type,target,external=false){const id='rExtra'+(++linkId);rels.push(`<Relationship Id="${id}" Type="${R}/${type}" Target="${x(target)}"${external?' TargetMode="External"':''}/>`);return id;}
    async function collect(nodes){for(const n of nodes){
      if(n.type==='image'&&!images.has(n.href)){
        images.set(n.href,null);
        if(A.rasterData(n.href)&&n.href.length<=A.LIMITS.maxImageBytes*1.4&&typeof Image!=='undefined'){
          try{
            const img=new Image();img.src=n.href;await img.decode();const w=img.naturalWidth,h=img.naturalHeight;
            A.assert(w>0&&h>0&&w*h<=A.LIMITS.maxPixels,'IMAGE_LIMIT');let uri=n.href,mime=n.href.slice(5,n.href.indexOf(';'));
            if(!['image/png','image/jpeg'].includes(mime)){
              const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;canvas.getContext('2d').drawImage(img,0,0);uri=canvas.toDataURL('image/png');canvas.width=canvas.height=0;mime='image/png';
            }
            const bin=atob(uri.split(',')[1]),data=Uint8Array.from(bin,ch=>ch.charCodeAt(0)),ext=mime==='image/jpeg'?'jpg':'png',name='image'+(media.length+1)+'.'+ext;
            media.push({name:'word/media/'+name,data});const rid=rel('image','media/'+name),scale=Math.min(1,600/w,780/h);
            images.set(n.href,{rid,cx:Math.round(w*scale*9525),cy:Math.round(h*scale*9525)});
          }catch{warnings.push('DOCX_IMAGE');}
        }else warnings.push('DOCX_IMAGE');
      }
      if(n.children)await collect(n.children);if(n.items)for(const item of n.items)await collect(item.children);
      if(n.header)for(const cell of n.header)await collect(cell);if(n.rows)for(const row of n.rows)for(const cell of row)await collect(cell);
    }}
    for(const nodes of all)await collect(nodes);
    function inline(nodes,props=''){
      return nodes.map(n=>{
        if(n.type==='br')return '<w:r><w:br/></w:r>';
        if(n.type==='image'){
          const image=images.get(n.href);
          if(image){const id=++drawingId;return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${image.cx}" cy="${image.cy}"/><wp:docPr id="${id}" name="图片 ${id}" descr="${x(n.text||'图片')}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="图片 ${id}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${image.rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${image.cx}" cy="${image.cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;}
          const url=A.safeURL(n.href);return textRuns('[图片：'+(n.text||'未内嵌')+']'+(url?' '+url:''),props);
        }
        if(n.type==='link'){
          const content=inline(n.children||[{type:'text',text:n.text||n.href}],props+'<w:color w:val="176D69"/><w:u w:val="single"/>'),url=A.safeURL(n.href);
          return url?`<w:hyperlink r:id="${rel('hyperlink',url,true)}">${content}</w:hyperlink>`:content;
        }
        const add={strong:'<w:b/><w:bCs/>',em:'<w:i/><w:iCs/>',del:'<w:strike/>',code:'<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New" w:eastAsia="Microsoft YaHei"/><w:shd w:fill="F0F3F5"/>'}[n.type]||'';
        return n.children?inline(n.children,props+add):textRuns(n.type==='math'?n.raw:n.text||'',props+add);
      }).join('');
    }
    const para=(runs,props='')=>'<w:p>'+(props?'<w:pPr>'+props+'</w:pPr>':'')+runs+'</w:p>';
    function listNumber(ordered,start,level){
      const id=++numId;const levels=Array.from({length:9},(_,i)=>`<w:lvl w:ilvl="${i}"><w:start w:val="${ordered?Math.max(1,Number(start)||1):1}"/><w:numFmt w:val="${ordered?'decimal':'bullet'}"/><w:lvlText w:val="${ordered?'%'+(i+1)+'.':'•'}"/><w:lvlJc w:val="left"/><w:pPr><w:tabs><w:tab w:val="num" w:pos="${(i+1)*400}"/></w:tabs><w:ind w:left="${(i+1)*400}" w:hanging="260"/></w:pPr></w:lvl>`).join('');
      numbering.push(`<w:abstractNum w:abstractNumId="${id}"><w:multiLevelType w:val="multilevel"/>${levels}</w:abstractNum>`);numberingRefs.push(`<w:num w:numId="${id}"><w:abstractNumId w:val="${id}"/></w:num>`);return id;
    }
    function blocks(nodes,ctx={}){let out='';
      for(let index=0;index<nodes.length;index++){
        const n=nodes[index],depth=ctx.depth||0,num=index===0?ctx.num:null;
        let pp=depth?`<w:ind w:left="${depth*400}"/>`:'';
        if(ctx.quote)pp+='<w:pBdr><w:left w:val="single" w:sz="14" w:space="10" w:color="8BA3A3"/></w:pBdr>';
        if(num)pp+=`<w:numPr><w:ilvl w:val="${Math.min(8,depth-1)}"/><w:numId w:val="${num}"/></w:numPr>`;
        if(n.type==='list'){
          if(num)out+=para('',pp);
          const id=listNumber(n.ordered,n.start,depth);
          for(const item of n.items){const inner=item.children.length?item.children:[{type:'paragraph',children:[]}];
            const adjusted=item.checked===null?inner:[{...inner[0],children:[{type:'text',text:item.checked?'☑ ':'☐ '},...(inner[0].children||[])]},...inner.slice(1)];
            out+=blocks(adjusted,{...ctx,depth:Math.min(9,depth+1),num:id});}
        }else if(n.type==='quote'){if(num)out+=para('',pp);out+=blocks(n.children,{...ctx,depth:depth+1,quote:true,num:null});}
        else if(n.type==='codeblock'){
          if(n.language)out+=para(textRuns('代码 · '+n.language,'<w:color w:val="51616A"/><w:sz w:val="18"/>'),pp+'<w:keepNext/>');
          out+=para(textRuns(n.text,'<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New" w:eastAsia="Microsoft YaHei"/><w:sz w:val="19"/><w:noProof/>'),pp+'<w:shd w:fill="F0F3F5"/><w:spacing w:before="80" w:after="160" w:line="250" w:lineRule="auto"/>'+(n.text.split('\n').length<30?'<w:keepLines/>':''));
        }else if(n.type==='table'){
          if(num)out+=para('',pp);const width=9600-depth*400,cols=n.header.length,cw=Math.max(100,Math.floor(width/cols));
          out+=`<w:tbl><w:tblPr><w:tblW w:w="${width}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>${['top','left','bottom','right','insideH','insideV'].map(side=>`<w:${side} w:val="single" w:sz="5" w:color="C5CED4"/>`).join('')}</w:tblBorders><w:tblCellMar><w:top w:w="100" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${Array(cols).fill(`<w:gridCol w:w="${cw}"/>`).join('')}</w:tblGrid>`;
          [n.header,...n.rows].forEach((row,ri)=>{out+='<w:tr><w:trPr>'+(ri===0?'<w:tblHeader/>':'')+(A.Markdown.plainInline(row.flat()).length<1500?'<w:cantSplit/>':'')+'</w:trPr>';
            row.forEach((cell,i)=>{out+=`<w:tc><w:tcPr><w:tcW w:w="${cw}" w:type="dxa"/>${ri===0?'<w:shd w:fill="E7EFEE"/>':''}<w:vAlign w:val="top"/></w:tcPr>`+para(inline(cell,ri===0?'<w:b/>':''),`<w:jc w:val="${['left','right','center'].includes(n.align?.[i])?n.align[i]:'left'}"/><w:spacing w:after="40"/>`)+'</w:tc>';});out+='</w:tr>';});out+='</w:tbl>'+para('');
        }else if(n.type==='hr')out+=para('',pp+'<w:pBdr><w:bottom w:val="single" w:sz="5" w:color="CED5D9"/></w:pBdr>');
        else if(n.type==='mathblock')out+=para(textRuns(n.raw,'<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New"/>'),pp);
        else out+=para(inline(n.children||[]),pp+(n.type==='heading'?`<w:pStyle w:val="Heading${Math.min(6,n.level+1)}"/>`:''));
      }return out;
    }
    let body=para(textRuns(c.title),'<w:pStyle w:val="Title"/>')+para(textRuns(`平台：${c.platform}   导出时间：${A.localTime(c.exportedAt)}   消息条数：${c.messages.length}`),'<w:pStyle w:val="Meta"/>')+(c.url?para(inline([{type:'link',href:c.url,children:[{type:'text',text:'原对话'}]}]),'<w:pStyle w:val="Meta"/>'):'');
    if(options.captureNotice)body+=para(textRuns(options.captureNotice),'<w:pStyle w:val="Meta"/>');
    c.messages.forEach((m,i)=>{
      if(options.includeRoles!==false)body+=para(textRuns(A.roleLabel(m,c,options)),'<w:pStyle w:val="Heading1"/>');
      if(options.includeRoles!==false&&m.time)body+=para(textRuns(m.time),'<w:pStyle w:val="Meta"/>');
      body+=blocks(all[i]);if(i<c.messages.length-1)body+=blocks([{type:'hr'}]);
    });
    const size=Math.round((options.fontSize||16)*1.5);
    const styles=XML+`<w:styles xmlns:w="${NS}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Microsoft YaHei"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/><w:lang w:val="en-US" w:eastAsia="zh-CN"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="300" w:lineRule="auto"/><w:widowControl/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:after="260"/></w:pPr><w:rPr><w:b/><w:sz w:val="42"/><w:color w:val="163C40"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Meta"><w:name w:val="Metadata"/><w:basedOn w:val="Normal"/><w:rPr><w:color w:val="627079"/><w:sz w:val="18"/></w:rPr></w:style>${Array.from({length:6},(_,i)=>`<w:style w:type="paragraph" w:styleId="Heading${i+1}"><w:name w:val="heading ${i+1}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:keepLines/><w:outlineLvl w:val="${i}"/><w:spacing w:before="240" w:after="120"/></w:pPr><w:rPr><w:b/><w:sz w:val="${Math.max(size,30-i*2)}"/><w:color w:val="176D69"/></w:rPr></w:style>`).join('')}</w:styles>`;
    const documentXML=XML+`<w:document xmlns:w="${NS}" xmlns:r="${R}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567"/></w:sectPr></w:body></w:document>`;
    const entries=[{name:'[Content_Types].xml',data:XML+`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>`},
      {name:'_rels/.rels',data:XML+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rMain" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>`},
      {name:'word/document.xml',data:documentXML},{name:'word/styles.xml',data:styles},
      {name:'word/numbering.xml',data:XML+`<w:numbering xmlns:w="${NS}">${numbering.join('')}${numberingRefs.join('')}</w:numbering>`},
      {name:'word/_rels/document.xml.rels',data:XML+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rStyles" Type="${R}/styles" Target="styles.xml"/><Relationship Id="rNumbering" Type="${R}/numbering" Target="numbering.xml"/>${rels.join('')}</Relationships>`},...media];
    for(const entry of entries)if(typeof entry.data==='string'&&entry.name.endsWith('.xml'))entry.data=properties(entry.data);
    return {blob:A.Zip.pack(entries,'application/vnd.openxmlformats-officedocument.wordprocessingml.document'),warnings:[...new Set(warnings)]};
  }
  A.Word={generate,messageNodes,xmlEscape:x};
})();
