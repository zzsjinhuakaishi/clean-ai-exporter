/* 只在明确读取时使用的历史窗口合并。无网络、无计时器、无页面观察器。
 * 稳定 ID 优先；缺 ID 时仅接受无歧义的相邻窗口重叠，绝不按正文 Set 去重。
 */
(() => {
  'use strict';const A=globalThis.CleanAI;
  const equal=(a,b)=>a.role===b.role&&JSON.stringify(a.blocks)===JSON.stringify(b.blocks);
  class HistorySequence {
    constructor(){this.order=[];this.store=new Map();this.edges=new Set();this.anonymous=[];this.best=[];this.unmerged=0;this.changed=false;this.noID=false;this.snapshots=0;this.last=[];this.units=0;this.sizes=new Map();}
    absorb(records,direction='down'){
      this.snapshots++;
      if(records.length>this.best.length)this.best=records;
      if(!records.length)return;
      const valid=records.every(r=>typeof r.id==='string'&&r.id)&&new Set(records.map(r=>r.id)).size===records.length;
      if(!valid){this.noID=true;this.absorbAnonymous(records,direction);this.last=records;return;}
      const ids=records.map(r=>r.id);
      for(const r of records){
        const old=this.store.get(r.id);
        if(old&&old.message.role!==r.message.role){this.changed=true;this.unmerged++;continue;}
        if(old&&!equal(old.message,r.message))this.changed=true;
        const size=JSON.stringify(r.message).length;this.units+=size-(this.sizes.get(r.id)||0);
        A.assert(this.units<=A.LIMITS.maxTransferBytes,'TOO_LARGE');this.sizes.set(r.id,size);this.store.set(r.id,r);
      }
      for(let i=1;i<ids.length;i++)this.edges.add(JSON.stringify([ids[i-1],ids[i]]));
      if(!this.order.length)this.order.push(...ids);
      else {
        // One index per window. Insert each new run immediately before its next
        // anchor, or immediately after its last anchor when it trails the window.
        // Avoid includes/indexOf on the entire conversation for every rendered row.
        const positions=new Map(this.order.map((id,i)=>[id,i]));
        let previous=-1,matched=0;
        for(const id of ids){
          const index=positions.get(id);if(index===undefined)continue;
          if(index<=previous){this.changed=true;this.unmerged++;this.last=records;return;}
          previous=index;matched++;
        }
        if(!matched){if(direction==='up')this.order.unshift(...ids);else this.order.push(...ids);}
        else if(matched!==ids.length){
          const merged=[];let cursor=0,run=0;
          for(let i=0;i<ids.length;i++){
            const index=positions.get(ids[i]);if(index===undefined)continue;
            merged.push(...this.order.slice(cursor,index),...ids.slice(run,i+1));
            cursor=index+1;run=i+1;
          }
          merged.push(...ids.slice(run),...this.order.slice(cursor));this.order=merged;
        }
      }
      this.last=records;
    }
    absorbAnonymous(records,direction){
      if(!this.anonymous.length){this.anonymous=records.slice();return;}
      const old=this.anonymous,hit=[];
      // A candidate window has one offset in the accumulated sequence. Check whole overlap,
      // not a single repeated "继续". Same-size identical windows do not prove progress.
      for(let offset=-records.length+1;offset<old.length;offset++){
        const from=Math.max(0,offset),to=Math.min(old.length,offset+records.length),overlap=to-from;
        if(overlap<Math.min(2,old.length,records.length))continue;
        let ok=true;for(let j=from;j<to;j++)if(!equal(old[j].message,records[j-offset].message)){ok=false;break;}
        if(ok)hit.push(offset);
      }
      if(hit.length!==1){this.unmerged++;return;}
      const offset=hit[0];
      if((direction==='up'&&offset>0&&offset+records.length>old.length)||(direction==='down'&&offset<0)){this.unmerged++;return;}
      const start=Math.min(0,offset),end=Math.max(old.length,offset+records.length),merged=[];
      for(let i=start;i<end;i++)merged.push(i>=offset&&i<offset+records.length?records[i-offset]:old[i]);
      A.assert(JSON.stringify(merged).length<=A.LIMITS.maxTransferBytes,'TOO_LARGE');this.anonymous=merged;
    }
    get size(){return this.noID?Math.max(this.order.length,this.anonymous.length,this.best.length):this.order.length;}
    result(){
      const keyed=this.order.map(id=>this.store.get(id)).filter(Boolean);
      if(this.noID){
        // Mixed keyed/unkeyed windows are not interleaved speculatively. Keep the most
        // extensive defensible sequence, and require an incomplete-export confirmation.
        return [keyed,this.anonymous,this.best].sort((a,b)=>b.length-a.length)[0]||[];
      }
      return keyed;
    }
    connected(){return !this.noID&&!this.unmerged&&!this.changed&&this.order.every((id,i)=>!i||this.edges.has(JSON.stringify([this.order[i-1],id])));}
  }
  A.HistorySequence=HistorySequence;
})();
