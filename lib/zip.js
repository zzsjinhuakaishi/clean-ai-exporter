/* 原创无压缩 ZIP 写入器（STORE）。生成文件，不解压外部文件，不运行代码。 */
(() => {
  'use strict';const A=globalThis.CleanAI,enc=new TextEncoder();
  const table=new Uint32Array(256);for(let i=0;i<256;i++){let c=i;for(let k=0;k<8;k++)c=(c&1)?0xedb88320^(c>>>1):c>>>1;table[i]=c>>>0;}
  function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=table[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
  const bytes=data=>typeof data==='string'?enc.encode(data):data instanceof Uint8Array?data:new Uint8Array(data);
  function pack(entries,mime='application/zip'){
    A.assert(Array.isArray(entries)&&entries.length>0&&entries.length<65535,'TOO_LARGE');
    const local=[],central=[],names=new Set();let offset=0,centralSize=0;
    for(const entry of entries){
      A.assert(typeof entry.name==='string'&&!entry.name.startsWith('/')&&!entry.name.split('/').includes('..')&&!entry.name.includes('\\')&&!names.has(entry.name),'BAD_SHAPE');names.add(entry.name);
      const name=enc.encode(entry.name),data=bytes(entry.data);A.assert(name.length<=65535&&data.length<0xffffffff,'TOO_LARGE');const crc=crc32(data);
      const h=new Uint8Array(30+name.length),v=new DataView(h.buffer);
      v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint16(12,0x21,true);
      v.setUint32(14,crc,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);v.setUint16(26,name.length,true);h.set(name,30);local.push(h,data);
      const ch=new Uint8Array(46+name.length),cv=new DataView(ch.buffer);cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0x800,true);cv.setUint16(14,0x21,true);
      cv.setUint32(16,crc,true);cv.setUint32(20,data.length,true);cv.setUint32(24,data.length,true);cv.setUint16(28,name.length,true);cv.setUint32(42,offset,true);ch.set(name,46);central.push(ch);
      offset+=h.length+data.length;centralSize+=ch.length;A.assert(offset+centralSize<256*1024*1024,'TOO_LARGE');
    }
    const end=new Uint8Array(22),ev=new DataView(end.buffer);ev.setUint32(0,0x06054b50,true);ev.setUint16(8,entries.length,true);ev.setUint16(10,entries.length,true);ev.setUint32(12,centralSize,true);ev.setUint32(16,offset,true);
    return new Blob([...local,...central,end],{type:mime});
  }
  A.Zip={pack,crc32};
})();
