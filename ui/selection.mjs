/* 只在预览页内操作勾选。查找不改变导出范围，除非明确点击“仅选匹配”。 */
import {pdfOptions,printableBlock} from '../exporters/pdf.mjs';
const $=id=>document.getElementById(id);
const normalize=text=>text.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
export function selectionTools({current,changed}){
  let cards=[],boxes=[],searchText=[],hits=[],cursor=-1,anchor=null,timer,locked=false;
  const undo=[],actions=['select-all','select-none','select-user','select-assistant'];
  function reset(){
    clearTimeout(timer);undo.length=0;anchor=null;cards=[];boxes=[];searchText=[];hits=[];cursor=-1;
    $('find').value='';$('selection-only').checked=false;
    $('document').classList.remove('only-selected');$('find-tools').hidden=true;
    drawSearch();
  }
  function attach(){
    cards=[...$('messages').children];boxes=cards.map(card=>card.querySelector('.message-choice input'));
    searchText=[];$('find-tools').hidden=false;
    for(const [index,box] of boxes.entries()){
      // Click also fires on activation by keyboard or by the accessible label.
      box.addEventListener('click',event=>{
        if(locked){event.preventDefault();return;}
        const next=new Set(current().selected);
        const from=event.shiftKey&&anchor!==null?anchor:index;
        for(let i=Math.min(index,from);i<=Math.max(index,from);i++){
          if(box.checked)next.add(i);else next.delete(i);
        }
        anchor=index;commit(next);
      });
    }
    search(false);
  }
  function paint(i,checked){
    cards[i].classList.toggle('is-unselected',!checked);boxes[i].checked=checked;
  }
  function commit(next,record=true){
    if(locked)return;
    const prev=current().selected;
    if(next.size===prev.size&&[...prev].every(i=>next.has(i)))return;
    if(record){undo.push(prev);if(undo.length>20)undo.shift();}
    for(const i of prev)if(!next.has(i))paint(i,false);
    for(const i of next)if(!prev.has(i))paint(i,true);
    if(!next.size&&$('selection-only').checked){
      $('selection-only').checked=false;$('document').classList.remove('only-selected');
    }
    changed(next);
    if($('find').value)search(false);
  }
  function update(isLocked,options){
    const fresh=locked!==isLocked;
    locked=isLocked;
    const {conversation:c,selected}=current();
    const off=locked||!c;
    for(const id of [...actions,'find','selection-only'])$(id).disabled=off;
    $('undo-selection').disabled=off||!undo.length;
    if(fresh||boxes[0]?.disabled!==off)for(const b of boxes)b.disabled=off;
    const n=c?.messages.length||0;
    $('selection-count').textContent=c?`已选 ${selected.size} / ${n} 条`:'等待读取';
    const pdfPrefs=pdfOptions(options);let user=0,ai=0,pdf=0;
    if(c)for(let i=0;i<n;i++){
      const m=c.messages[i];if(m.role==='user')user++;else ai++;
      if(selected.has(i)&&m.blocks.some(b=>printableBlock(b,pdfPrefs)))pdf++;
    }
    $('pdf-count').textContent=c&&pdf!==selected.size?`PDF 含 ${pdf} 条`:'';
    for(const [role,count] of [['user',user],['assistant',ai]]){
      const btn=$('select-'+role);btn.disabled=off||!count;
      btn.setAttribute('aria-pressed',String(!!count&&selected.size===count&&[...selected].every(i=>c.messages[i].role===role)));
    }
    $('select-all').setAttribute('aria-pressed',String(!!n&&n===selected.size));
    $('select-none').setAttribute('aria-pressed',String(!!n&&!selected.size));
    drawSearch();
  }
  for(const id of actions)$(id).addEventListener('click',()=>{
    const next=new Set(),which=id.slice(7);
    if(which!=='none')current().conversation.messages.forEach((m,i)=>{if(which==='all'||m.role===which)next.add(i);});
    anchor=null;commit(next);
  });
  function restore(){
    if(locked||!undo.length)return;
    anchor=null;commit(undo.pop(),false);
  }
  $('undo-selection').addEventListener('click',restore);
  document.addEventListener('keydown',event=>{
    if(locked||!current().conversation||event.isComposing||document.querySelector('dialog[open]')||
      event.target.matches('input:not([type="checkbox"]),textarea,select,[contenteditable]'))return;
    if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='z'&&!event.shiftKey){event.preventDefault();restore();}
    if(event.key==='/'&&!event.ctrlKey&&!event.metaKey&&!event.altKey){event.preventDefault();$('find').focus();}
  });
  function drawSearch(){
    const active=!!$('find').value.trim();
    $('match-count').textContent=active?(hits.length?(cursor+1)+' / '+hits.length:'无匹配'):'';
    $('find-tools').classList.toggle('searching',active);
    for(const id of ['prev-match','next-match','select-matches']){
      $(id).hidden=!active;$(id).disabled=locked||!hits.length||(id!=='select-matches'&&hits.length<2);
    }
  }
  function move(step,scroll=true){
    cards[hits[cursor]]?.classList.remove('is-hit');
    if(hits.length){
      cursor=(cursor+step+hits.length)%hits.length;
      const card=cards[hits[cursor]];card.classList.add('is-hit');
      if(scroll)card.scrollIntoView({block:'start',behavior:'instant'});
    }
    drawSearch();
  }
  function search(scroll=true){
    clearTimeout(timer);timer=null;
    const query=normalize($('find').value),old=hits[cursor];
    cards[old]?.classList.remove('is-hit');hits=[];cursor=-1;
    if(query){
      const {selected}=current();
      for(let i=0;i<cards.length;i++){
        if($('selection-only').checked&&!selected.has(i))continue;
        searchText[i]??=normalize([...cards[i].querySelector('.message-body').children].map(n=>n.textContent).join(' '));
        if(searchText[i].includes(query))hits.push(i);
      }
      if(hits.length)cursor=scroll?0:Math.max(0,hits.indexOf(old));
    }
    move(0,scroll);
  }
  function jump(step){if(timer)search();else move(step);}
  $('find').addEventListener('input',()=>{
    clearTimeout(timer);$('select-matches').disabled=true;
    timer=setTimeout(()=>search(),110);
  });
  $('find').addEventListener('keydown',e=>{
    if(e.isComposing)return;
    if(e.key==='Enter'){e.preventDefault();jump(e.shiftKey?-1:1);}
    if(e.key==='Escape'){e.preventDefault();$('find').value='';search(false);}
  });
  $('prev-match').addEventListener('click',()=>jump(-1));
  $('next-match').addEventListener('click',()=>jump(1));
  $('select-matches').addEventListener('click',()=>{
    if(timer)search(false);if(!hits.length)return;
    anchor=null;commit(new Set(hits));
  });
  $('selection-only').addEventListener('change',()=>{
    $('document').classList.toggle('only-selected',$('selection-only').checked);search(false);
  });
  return {reset,attach,update};
}
