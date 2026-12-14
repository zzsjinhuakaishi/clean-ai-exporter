/* 图片只从已有像素、data URL、本站 blob 或同源图片地址读取。 */
(() => {
  'use strict';
  const A=globalThis.CleanAI;
  const label=s=>A.string(s).replace(/[\\\[\]\n\r]/g,' ').trim()||'图片';
  const destination=s=>s.replace(/[<>\r\n]/g,c=>encodeURIComponent(c));
  A.imageMarkdown=b=>{
    const alt=label(b.alt),url=A.safeURL(b.url);
    if(A.rasterData(b.dataUrl))return `![${alt}](${b.dataUrl})`;
    return url?`[图片：${alt}](<${destination(url)}>)`:`[图片：${alt}，未取得可读取的链接]`;
  };
  const blobData=blob=>new Promise((resolve,reject)=>{
    const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));
    reader.onerror=()=>reject(new A.SafeError('IMAGE_READ'));reader.readAsDataURL(blob);
  });
  A.ImageCollector=class ImageCollector{
    constructor(ctx){this.ctx=ctx;this.cache=new Map();this.bytes=0;this.count=0;ctx.allowedImageURLs=new Set();}
    accept(data){
      A.assert(A.rasterData(data),'IMAGE_TYPE');const size=Math.ceil(data.length*0.75);
      A.assert(size<=A.LIMITS.maxImageBytes&&this.bytes+size<=A.LIMITS.imageBudget,'IMAGE_LIMIT');
      this.bytes+=size;return data;
    }
    async read(source,element=null){
      const src=A.string(source);const key=src||element;
      if(this.cache.has(key))return this.cache.get(key);
      const promise=this.readOne(src,element);this.cache.set(key,promise);return promise;
    }
    async readOne(src,element){
      const ctx=this.ctx;ctx.check();
      try{
        if(++this.count>A.LIMITS.maxImages||this.bytes>=A.LIMITS.imageBudget)throw new A.SafeError('IMAGE_LIMIT');
        if(A.rasterData(src))return this.accept(src);
        // 读取浏览器已经解码的像素，不改 crossOrigin，不设置 src，不引发新图片加载。
        if(element?.complete&&element.naturalWidth>0&&element.naturalHeight>0&&element.naturalWidth*element.naturalHeight<=A.LIMITS.maxPixels){
          try{const canvas=document.createElement('canvas');canvas.width=element.naturalWidth;canvas.height=element.naturalHeight;
            canvas.getContext('2d').drawImage(element,0,0);const data=canvas.toDataURL('image/png');canvas.width=canvas.height=0;
            return this.accept(data);
          }catch(error){if(error instanceof A.SafeError&&error.code==='IMAGE_LIMIT')throw error;/* 跨源污染的 canvas 不绕过。 */}
        }
        if(!src.trim())throw new A.SafeError('IMAGE_READ');
        let url;try{url=new URL(src,ctx.route.origin);}catch{throw new A.SafeError('IMAGE_READ');}
        if(url.origin!==ctx.route.origin||!['https:','blob:'].includes(url.protocol))throw new A.SafeError('BAD_ORIGIN');
        ctx.allowedImageURLs.add(url.href);
        const blob=await A.Network.request(ctx,'image',{url:url.href});ctx.check();
        return this.accept(await blobData(blob));
      }catch(raw){
        const e=A.safeError(raw);if(['CANCELLED','NAVIGATED'].includes(e.code))throw e;
        ctx.diag.warn('IMAGE_FALLBACK');ctx.diag.add('图片内嵌',element?'DOM':'接口','跳过',e.code,e.http,e.frames);return null;
      }
    }
    async domMap(root){
      const map=new Map();
      const images=Array.from(root.querySelectorAll('img')).filter(img=>!img.closest('button,nav,[role="button"],[data-testid*="avatar"],.avatar'));
      for(const img of images){this.ctx.check();const src=img.currentSrc||img.getAttribute('src')||'';
        map.set(img,{type:'image',alt:img.getAttribute('alt')||'图片',url:A.safeURL(src,this.ctx.route.url),dataUrl:await this.read(src,img)});
      }
      return map;
    }
    async hydrate(messages){
      for(const message of messages){
        for(const block of message.blocks||[]){
          this.ctx.check();
          if(block.type==='image'){
            const data=await this.read(block.dataUrl||block.url||'',block._element||null);
            if(data)block.dataUrl=data;else delete block.dataUrl;delete block._element;
          }else if(['text','thinking'].includes(block.type)&&typeof block.text==='string'&&block.text.includes('![')){
            block.text=await A.Markdown.rewriteImages(block.text,async link=>{
              const url=A.safeURL(link.href,this.ctx.route.url),data=await this.read(A.rasterData(link.href)?link.href:url);
              return A.imageMarkdown({alt:link.text,url,dataUrl:data});
            });
          }
        }
      }
      return messages;
    }
  };
})();
