/* 本地预览 → 自包含 SVG/foreignObject → Canvas → PNG。
 * 不使用屏幕捕获权限，不抓源站屏幕，不下载外部图片，不依赖远程截图服务。
 */
const A=globalThis.CleanAI;
const cssProps=['display','box-sizing','width','max-width','min-width','margin-top','margin-right','margin-bottom','margin-left',
  'padding-top','padding-right','padding-bottom','padding-left','border-top','border-right','border-bottom','border-left','border-radius',
  'font-family','font-size','font-weight','font-style','font-variant','line-height','letter-spacing','word-spacing','color','background-color',
  'text-align','text-decoration','text-indent','white-space','word-break','overflow-wrap','vertical-align','list-style-type','list-style-position',
  'border-collapse','border-spacing','table-layout','opacity','flex-direction','align-items','justify-content','gap','flex-wrap','object-fit','tab-size'];
function check(signal){if(signal?.aborted)throw new A.SafeError('CANCELLED');}
function cssCopy(source,target){
  const st=getComputedStyle(source);for(const p of cssProps){const v=st.getPropertyValue(p);if(v&&!/url\s*\(/i.test(v))target.style.setProperty(p,v);}
  // 去掉所有主动资源地址；只准已经内嵌并验证的栅格图片。超链接在图片里本来不能点击。
  target.removeAttribute('id');target.removeAttribute('href');target.removeAttribute('srcset');
  for(const attr of [...target.attributes])if(/^on/i.test(attr.name))target.removeAttribute(attr.name);
  if(target.localName==='img'&&!A.rasterData(target.getAttribute('src')))target.removeAttribute('src');
}
function pngBlob(canvas){return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new A.SafeError('PNG_RENDER')),'image/png'));}
async function svgImage(svg,signal){
  check(signal);const image=new Image();
  // 只有本地数据 URL；不是网络请求。避免 blob SVG 在部分 Chrome 中污染画布。
  const uri='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
  await new Promise((resolve,reject)=>{
    const clear=()=>{clearTimeout(timer);signal?.removeEventListener('abort',abort);image.onload=image.onerror=null;};
    const abort=()=>{clear();image.src='';reject(new A.SafeError('CANCELLED'));};
    const timer=setTimeout(()=>{clear();reject(new A.SafeError('PNG_RENDER'));},30000);
    image.onload=()=>{clear();resolve();};image.onerror=()=>{clear();reject(new A.SafeError('PNG_RENDER'));};
    signal?.addEventListener('abort',abort,{once:true});image.src=uri;
  });return image;
}
export async function generatePNG(source,conversation,{signal,onProgress=()=>{},scale=1.5}={}){
  A.assert(source&&conversation,'NO_DOM');check(signal);
  const host=document.createElement('div');host.className='png-host';host.setAttribute('aria-hidden','true');
  const root=source.cloneNode(true);root.classList.add('png-document');root.querySelectorAll('.no-print,.is-unselected,script,style,iframe,input,button').forEach(n=>n.remove());
  root.removeAttribute('id');host.append(root);document.body.append(host);
  try{
    await document.fonts.ready;check(signal);
    for(const img of root.querySelectorAll('img')){
      if(!A.rasterData(img.getAttribute('src'))){const label=document.createElement('span');label.textContent='[图片] 未内嵌';img.replaceWith(label);continue;}
      try{await img.decode();}catch{const label=document.createElement('span');label.textContent='[图片] 本地解码失败';img.replaceWith(label);}
    }
    const width=Math.ceil(root.getBoundingClientRect().width),height=Math.ceil(Math.max(root.scrollHeight,root.getBoundingClientRect().height));
    A.assert(width>0&&width<=2000&&height>0&&height<=250000,'PNG_LIMIT');
    scale=[1,1.5,2].includes(scale)?scale:1.5;
    const tileHeight=Math.min(12000,Math.floor(24000000/(width*scale*scale))),count=Math.ceil(height/tileHeight);
    A.assert(count<=50,'PNG_LIMIT');
    const clone=root.cloneNode(true),originalNodes=[root,...root.querySelectorAll('*')],cloneNodes=[clone,...clone.querySelectorAll('*')];
    A.assert(originalNodes.length<=100000,'PNG_LIMIT');
    for(let i=0;i<originalNodes.length;i++){cssCopy(originalNodes[i],cloneNodes[i]);if(i%1200===0){check(signal);await A.wait(0,signal);}}
    clone.style.margin='0';clone.style.boxShadow='none';clone.style.maxWidth='none';
    const xml=new XMLSerializer().serializeToString(clone);A.assert(new TextEncoder().encode(xml).length<=50*1024*1024,'PNG_LIMIT');const background=getComputedStyle(root).backgroundColor;
    const files=[],ranges=[];let totalBytes=0;
    for(let i=0;i<count;i++){
      check(signal);onProgress(i+1,count);const top=i*tileHeight,h=Math.min(tileHeight,height-top);
      const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${h}" viewBox="0 0 ${width} ${h}"><foreignObject x="0" y="${-top}" width="${width}" height="${height}">${xml}</foreignObject></svg>`;
      const image=await svgImage(svg,signal),canvas=document.createElement('canvas');
      canvas.width=Math.round(width*scale);canvas.height=Math.round(h*scale);
      const context=canvas.getContext('2d');A.assert(context,'PNG_RENDER');
      context.fillStyle=background;context.fillRect(0,0,canvas.width,canvas.height);context.scale(scale,scale);context.drawImage(image,0,0,width,h);
      let blob;try{blob=await pngBlob(canvas);}catch(raw){throw raw instanceof A.SafeError?raw:new A.SafeError('PNG_RENDER',null,raw);}finally{canvas.width=canvas.height=0;image.src='';}
      totalBytes+=blob.size;A.assert(totalBytes<=220*1024*1024,'PNG_LIMIT');
      files.push({name:A.filename(conversation,'png').replace(/\.png$/,count>1?'_分段'+String(i+1).padStart(3,'0')+'.png':'.png'),blob});ranges.push({part:i+1,top,bottom:top+h});
      await A.wait(0,signal);
    }
    if(files.length===1)return {blob:files[0].blob,filename:files[0].name,parts:1,width,height};
    const entries=[];for(const f of files)entries.push({name:f.name,data:new Uint8Array(await f.blob.arrayBuffer())});
    entries.push({name:'00_长图分段说明.txt',data:`完整所选对话已按高度连续分为 ${count} 段，不丢弃段与段之间的内容。\n从 001 起按序查看。\n这是预览页的本地排版，不是 AI 源网站原屏截图。\n逻辑宽高：${width} × ${height}；像素倍率：${scale}\n\n`+ranges.map(r=>`${r.part}: [${r.top}, ${r.bottom})`).join('\n')});
    return {blob:A.Zip.pack(entries),filename:A.filename(conversation,'zip').replace(/\.zip$/,'_长图分段.zip'),parts:count,width,height};
  }finally{host.remove();}
}
