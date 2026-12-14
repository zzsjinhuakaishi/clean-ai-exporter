/* 新平台共用的小工具。只解析调用方给出的数据，不扫描、不发请求。 */
(() => {
  'use strict';const A=globalThis.CleanAI;
  function token(key,field=''){
    let value;try{value=localStorage.getItem(key);}catch{throw new A.SafeError('NO_TOKEN');}
    A.assert(typeof value==='string'&&value.length<40000,'NO_TOKEN');
    if(field){try{value=JSON.parse(value)?.[field];}catch{throw new A.SafeError('NO_TOKEN');}}
    else if(value.startsWith('"')){try{value=JSON.parse(value);}catch{throw new A.SafeError('NO_TOKEN');}}
    A.assert(typeof value==='string'&&value.length>0&&value.length<32000&&!/[\r\n]/.test(value),'NO_TOKEN');return value;
  }
  function blocks(content,ctx){
    if(typeof content==='string')return content?[A.textBlock(content)]:[];
    if(!Array.isArray(content))return [];
    const out=[];for(const b of content){
      if(typeof b==='string'){out.push(A.textBlock(b));continue;}if(!b||typeof b!=='object')continue;
      const type=String(b.type||b.content_type||'text').toLowerCase();
      if(['text','markdown','answer'].includes(type)&&typeof (b.text??b.content)==='string')out.push(A.textBlock(b.text??b.content));
      else if(['thinking','reasoning','think'].includes(type))out.push(A.textBlock(b.text??b.content??b.thinking,'thinking'));
      else if(type==='code')out.push({type:'code',text:A.string(b.text??b.code??b.content),language:A.string(b.language)});
      else if(['image','image_url'].includes(type))out.push({type:'image',url:A.string(b.url||b.image_url?.url||b.image_url),dataUrl:A.string(b.dataUrl),alt:A.string(b.alt)||'图片'});
      else if(type==='artifact')out.push({type:'artifact',text:A.string(b.content||b.code||b.text),language:A.string(b.language),title:A.string(b.title)||'Artifact'});
      else {ctx.diag.warn('UNKNOWN_BLOCK');out.push({type:'tool',name:'未识别的内容块',text:A.safeJSON(b)});}
    }return out;
  }
  function message(m,ctx,roleValue){
    const role=A.role(roleValue||m.role||m.author?.role||m.author||m.sender);
    if(m.hidden===true||m.is_hidden===true)return null;
    if(!role){const raw=String(roleValue||m.role||m.author?.role||m.author||m.sender).toLowerCase();
      if(['system','developer'].includes(raw))return null;
      if(['tool','function'].includes(raw))return {role:'assistant',blocks:[{type:'tool',name:A.string(m.name)||'工具结果',text:typeof m.content==='string'?m.content:A.safeJSON(m.content??m.text)}]};
      throw new A.SafeError('BAD_SHAPE');
    }
    const out=[];const thought=m.reasoning_content??m.thinking??m.reasoning;
    if(typeof thought==='string'&&thought)out.push(A.textBlock(thought,'thinking'));
    out.push(...blocks(m.content??m.text??m.message,ctx));
    for(const tool of m.tool_calls||[])out.push({type:'tool',name:A.string(tool.function?.name||tool.name)||'工具',phase:'call',text:A.safeJSON(tool.function?.arguments??tool.arguments??tool)});
    return out.length?{role,model:A.string(m.model),time:m.created_at??m.timestamp??m.time,blocks:out}:null;
  }
  function ordered(items,leaf,ctx,{id=x=>x.id??x.message_id,parent=x=>x.parent_id!==undefined?x.parent_id:x.parent_message_id!==undefined?x.parent_message_id:x.parentId}={}){
    A.assert(Array.isArray(items)&&items.length,'BAD_SHAPE');A.assert(items.length<=A.LIMITS.maxMessages*6,'TOO_LARGE');
    // 有树信息则必须回溯；不能把重新生成的各个候选顺序拼接。
    const hasParents=items.some(x=>Object.hasOwn(x,'parent_id')||Object.hasOwn(x,'parent_message_id')||Object.hasOwn(x,'parentId'));
    if(hasParents){if(!leaf)ctx.diag.warn('BRANCH_INFERRED');return A.treeBranch(items,{getId:x=>String(id(x)),getParent:x=>{const v=parent(x);return v===null||v===undefined?v:String(v);},leaf:leaf==null?null:String(leaf),rootIds:['0','-1'].filter(root=>!items.some(item=>String(id(item))===root))});}
    ctx.diag.warn('API_PARTIAL');return items;
  }
  function done(title,messages,ctx){A.assert(messages.length,'BAD_SHAPE');return {title:A.string(title)||A.pageTitle(ctx.route.platform),messages};}
  A.ExtractorUtils={token,blocks,message,ordered,done};
})();
