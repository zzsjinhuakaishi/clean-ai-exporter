import {markdown,formula} from '../ui/render.mjs';
import {demoConversation} from './demo.mjs';
const A=globalThis.CleanAI,results=[],host=document.getElementById('fixtures');
const check=(value,message='断言未通过')=>{if(!value)throw new Error(message);};
const equal=(a,b)=>check(JSON.stringify(a)===JSON.stringify(b),'结果与预期不一致');
const throws=(fn,code)=>{try{fn();}catch(e){check(e.code===code,'错误码不一致');return;}throw new Error('本应拒绝，但没有拒绝');};
async function test(name,fn){try{await fn();results.push({name,ok:true});}catch(e){results.push({name,ok:false,error:e.message});}}
const ctx=()=>({diag:new A.Diagnostic('离线样例')});
const getTexts=c=>c.messages.flatMap(m=>m.blocks.map(b=>b.text||'')).join('\n');
await test('第一档路由正确，拒绝不安全地址',()=>{
 for(const u of ['https://claude.ai/chat/abc','https://chatgpt.com/c/a','https://chatgpt.com/g/g1/c/a','https://gemini.google.com/app/a','https://grok.com/c/a'])check(A.route(u));
 for(const u of ['http://claude.ai/chat/a','https://claude.ai/','https://claude.ai/settings','https://github.com/owner/repo','https://evil.com/chat/a','https://grok.com.evil.com/c/a','https://user@chatgpt.com/c/a','https://chatgpt.com:444/c/a'])check(!A.route(u));
});
await test('当前分支回溯：不夹带兄弟分支',()=>{
 const items=[{id:'a',p:null},{id:'b',p:'a'},{id:'old',p:'b'},{id:'new',p:'b'}];
 equal(A.treeBranch(items,{getId:x=>x.id,getParent:x=>x.p,leaf:'new'}).map(x=>x.id),['a','b','new']);
});
await test('未知分支、循环、缺失父节点均拒绝',()=>{
 throws(()=>A.treeBranch([{id:'a',p:null},{id:'b',p:null}],{getId:x=>x.id,getParent:x=>x.p}),'AMBIGUOUS_BRANCH');
 throws(()=>A.treeBranch([{id:'a',p:'b'},{id:'b',p:'a'}],{getId:x=>x.id,getParent:x=>x.p,leaf:'a'}),'BAD_BRANCH');
 throws(()=>A.treeBranch([{id:'a',p:'missing'}],{getId:x=>x.id,getParent:x=>x.p,leaf:'a'}),'BAD_BRANCH');
});
await test('唯一分支可在无叶节点字段时识别',()=>equal(A.treeBranch([{id:'a',p:null},{id:'b',p:'a'}],{getId:x=>x.id,getParent:x=>x.p}).map(x=>x.id),['a','b']));
await test('Claude 当前分支、思考、工具、Artifact',()=>{
 const p={name:'测试',current_leaf_message_uuid:'new',chat_messages:[
  {uuid:'a',parent_message_uuid:null,sender:'human',content:[{type:'text',text:'问题'}]},
  {uuid:'old',parent_message_uuid:'a',sender:'assistant',content:[{type:'text',text:'旧分支'}]},
  {uuid:'new',parent_message_uuid:'a',sender:'assistant',content:[{type:'thinking',thinking:'可见思考'},{type:'text',text:'新分支'},{type:'tool_use',name:'artifacts',input:{title:'样例',type:'text/html',content:'<h1>你好</h1>'}},{type:'tool_result',content:'工具结果'}]}
 ]};const c=A.extractors.claude.parse(p,ctx());check(!getTexts(c).includes('旧分支'));check(getTexts(c).includes('新分支'));equal(c.messages[1].blocks.map(b=>b.type),['thinking','text','artifact','tool']);
});
await test('ChatGPT 跳过系统与隐藏消息，保留当前分支',()=>{
 const node=(id,parent,role,text,extra={})=>({id,parent,message:{id,author:{role},content:{content_type:'text',parts:[text]},...extra}});
 const p={title:'测试',current_node:'new',mapping:{root:node('root',null,'system','SYSTEM_SECRET'),a:node('a','root','user','问题'),hidden:node('hidden','a','assistant','HIDDEN_SECRET',{metadata:{is_visually_hidden_from_conversation:true}}),old:node('old','hidden','assistant','OLD_SECRET'),new:node('new','hidden','assistant','当前回答')}};
 const c=A.extractors.chatgpt.parse(p,ctx());equal(c.messages.length,2);check(!/SYSTEM_SECRET|HIDDEN_SECRET|OLD_SECRET/.test(getTexts(c)));
});
await test('ChatGPT analysis 与工具结果分类',()=>{
 const thinking=A.extractors.chatgpt.blocksFor({channel:'analysis',content:{content_type:'text',parts:['思考']}},ctx());equal(thinking[0].type,'thinking');
 const tool=A.extractors.chatgpt.blocksFor({author:{role:'tool',name:'python'},content:{content_type:'text',parts:['42']}},ctx());equal(tool[0].type,'tool');
});
await test('Grok 节点分支及乱序 responses 还原',()=>{
 const ids=A.extractors.grok.nodeData({currentResponseId:'b',responseNodes:[{responseId:'a',parentResponseId:null},{responseId:'b',parentResponseId:'a'},{responseId:'old',parentResponseId:'a'}]},ctx());equal(ids,['a','b']);
 const c=A.extractors.grok.parseResponses([{responses:[{responseId:'b',sender:'assistant',message:'答'},{responseId:'a',sender:'human',message:'问'}]}],ids,ctx());equal(c.messages.map(m=>m.role),['user','assistant']);
});
await test('Grok 缺少某条 response 不能冒充完整',()=>throws(()=>A.extractors.grok.parseResponses([{responses:[{responseId:'a',sender:'human',message:'问'}]}],['a','b'],ctx()),'BAD_BRANCH'));
await test('Gemini 合并靠稳定 ID，不按正文去重',()=>{
 const order=[],store=new Map(),record=id=>({id,message:{role:'user',blocks:[{type:'text',text:'相同问题'}]}});
 check(A.extractors.gemini.mergeEarlier(order,store,[record('3'),record('4')]));check(A.extractors.gemini.mergeEarlier(order,store,[record('1'),record('2'),record('3')]));equal(order,['1','2','3','4']);
 check(!A.extractors.gemini.mergeEarlier(order,store,[record(null)]));
});
await test('请求分发表拒绝跨源与未登记图片',()=>{
 const c={route:A.route('https://chatgpt.com/c/abc'),allowedImageURLs:new Set()};
 throws(()=>A.Network.descriptor(c,'image',{url:'https://other.example/image.png'}),'BAD_ORIGIN');
 throws(()=>A.Network.descriptor(c,'image',{url:'https://chatgpt.com/image.png'}),'BAD_ENDPOINT');
 throws(()=>A.Network.descriptor(c,'grokNodes',{}),'BAD_ENDPOINT');
 check(A.Network.descriptor(c,'chatgptConversation',{token:'fixture'}).url==='https://chatgpt.com/backend-api/conversation/abc');
});
await test('Grok POST ID 必须来自已确认分支',()=>{
 const c={route:A.route('https://grok.com/c/abc'),allowedResponseIds:new Set(['a'])};
 throws(()=>A.Network.descriptor(c,'grokResponses',{responseIds:['not-current']}),'BAD_ENDPOINT');
 equal(JSON.parse(A.Network.descriptor(c,'grokResponses',{responseIds:['a']}).body),{responseIds:['a']});
});
await test('诊断不记录正文、令牌、URL 或原始错误文本',()=>{
 const d=new A.Diagnostic('ChatGPT'),error=new Error('PRIVATE_BODY_TOKEN https://secret.example/private');
 d.add('解析','接口','失败','INTERNAL',403,A.safeFrames(error));const json=JSON.stringify(d.snapshot());check(!/PRIVATE_BODY_TOKEN|secret\.example/.test(json));check(json.includes('403'));
});
await test('Windows 文件名和中文 Unicode',()=>{
 const f=A.filename({platform:'Claude',title:'中文😀 / : * ? " < > | \\',exportedAt:'2026-09-23T05:00:00Z'},'md');check(f.includes('中文😀'));check(!/[<>:"/\\|?*]/.test(f));check(f.endsWith('.md'));
});
await test('带内部反引号的代码围栏不会提前结束',()=>{const md=A.fence('```\n中文\n```','md');check(md.startsWith('````md'));equal(A.Markdown.parse(md)[0].text,'```\n中文\n```');});
await test('Markdown 标题、粗体、嵌套列表、引用、表格',()=>{
 const text='# 标题\n\n**粗体**和[链接](https://example.com)\n\n- 一级\n  - 二级\n\n> 引用\n\n| 项 | 值 |\n| --- | --- |\n| 中文 | 42 |';
 const nodes=A.Markdown.parse(text);check(nodes.some(n=>n.type==='heading'));check(nodes.some(n=>n.type==='quote'));check(nodes.some(n=>n.type==='table'));const list=nodes.find(n=>n.type==='list');check(list.items[0].children.some(n=>n.type==='list'));check(A.Markdown.plain(nodes).includes('粗体'));
});
await test('代码内容不被 Markdown 解释',()=>{const code='**不是粗体**\n$不是公式$\n<script>不是脚本</script>';equal(A.Markdown.parse(A.fence(code,'text'))[0].text,code);});
await test('LaTeX 原文完整保留到 MD 与 TXT',()=>{
 const c={platform:'测试',title:'公式',url:'https://chatgpt.com/c/a',exportedAt:'2026-09-23T00:00:00Z',messages:[{role:'assistant',blocks:[{type:'text',text:'公式 $x^2$\n\n$$\n\\frac{1}{2}\n$$'}]}]};
 check(A.Export.markdown(c,{includeRoles:true}).includes('\\frac{1}{2}'));check(A.Export.text(c,{includeRoles:true}).includes('$x^2$'));check(A.Export.text(c,{includeRoles:true}).includes('$$'));
});
await test('本地 KaTeX 生成 MathML，错误公式回退原文',()=>{
 const good=formula('\\frac{1}{2}','$\\frac{1}{2}$',false);check(good.querySelector('math'));check(!good.querySelector('img,script,iframe'));host.append(good);
 const bad=formula('\\notARealCommand{x}','$\\notARealCommand{x}$',false);equal(bad.textContent,'$\\notARealCommand{x}$');
});
await test('恶意 HTML、危险链接与外部图片不生成可执行资源',()=>{
 const wrapper=document.createElement('div');wrapper.append(markdown('<script>window.XSS=1</script>\n\n<img src="https://bad.example/x">\n\n[恶意](javascript:alert(1))\n\n![外图](https://bad.example/track.png)'));
 check(!wrapper.querySelector('script,iframe,object,embed,img'));check(!Array.from(wrapper.querySelectorAll('a')).some(a=>a.href.startsWith('javascript:')));host.append(wrapper);
});
await test('SVG data URL 不允许内嵌，HTTPS 链接仍可保留',()=>{
 check(!A.rasterData('data:image/svg+xml;base64,PHN2Zz4='));check(!A.safeURL('javascript:alert(1)'));check(A.safeURL('https://example.com/a.png'));
});
await test('勾选和开关只影响导出投影，不改原对话',()=>{
 const c=demoConversation(),original=JSON.stringify(c),selected=A.select(c,new Set([1]),{includeThinking:false,includeTools:false});
 equal(selected.messages.length,1);check(!selected.messages[0].blocks.some(b=>['thinking','tool'].includes(b.type)));check(selected.messages[0].blocks.some(b=>b.type==='artifact'));equal(JSON.stringify(c),original);equal(JSON.parse(A.Export.json(selected)).messages[0].role,'assistant');
});
await test('关闭角色标注后 MD 不输出角色标题',()=>{const c=demoConversation();check(!/^## (用户|Claude|ChatGPT|我|AI)/m.test(A.Export.markdown(c,{includeRoles:false})));});
await test('图片替换跳过代码示例，失败链接保留标注',async()=>{
 const source='![图片](https://example.com/x.png)\n\n```md\n![图片](https://example.com/x.png)\n```';let calls=0;
 const result=await A.Markdown.rewriteImages(source,async n=>{calls++;return '[图片：'+n.text+'](<'+n.href+'>)';});equal(calls,1);check(result.includes('```md\n![图片]'));check(result.startsWith('[图片：图片]'));
});
await test('DOM 转换保留代码语言、表格及 TeX，去除按钮文字',()=>{
 const root=document.createElement('div');
 const heading=document.createElement('h2');heading.textContent='中文标题';root.append(heading);
 const pre=document.createElement('pre'),code=document.createElement('code');code.className='language-js';code.textContent='const x = "中文";';pre.append(code);root.append(pre);
 const table=document.createElement('table');for(const row of [['字段','值'],['中文','42']]){const tr=document.createElement('tr');for(const s of row){const td=document.createElement('td');td.textContent=s;tr.append(td);}table.append(tr);}root.append(table);
 const math=document.createElement('span');math.className='katex';const annotation=document.createElement('annotation');annotation.setAttribute('encoding','application/x-tex');annotation.textContent='x^2';math.append(annotation);root.append(math);
 const button=document.createElement('button');button.textContent='不应导出按钮';root.append(button);const md=A.DOM.markdown(root);
 check(md.includes('## 中文标题'));check(md.includes('```js'));check(md.includes('| 中文 | 42 |'));check(md.includes('$x^2$'));check(!md.includes('不应导出按钮'));
});
await test('长对话统一结构：2000 条无静默裁剪',()=>{
 const route=A.route('https://chatgpt.com/c/test'),raw={title:'长对话',messages:Array.from({length:2000},(_,i)=>({role:i%2?'assistant':'user',blocks:[{type:'text',text:'第 '+i+' 条中文消息'}]}))};
 const c=A.normalize(raw,route);equal(c.messages.length,2000);check(A.Export.json(c).includes('第 1999 条'));
});
await test('Grok 不用 lastResponseId 猜当前分支，也不接受缺失父链',()=>{
 throws(()=>A.extractors.grok.nodeData({currentResponseId:'b',responseNodes:[{responseId:'a'},{responseId:'b'}]},ctx()),'BAD_BRANCH');
 throws(()=>A.extractors.grok.nodeData({lastResponseId:'b',responseNodes:[{responseId:'a',parentResponseId:null},{responseId:'b',parentResponseId:'a'},{responseId:'old',parentResponseId:'a'}]},ctx()),'AMBIGUOUS_BRANCH');
 equal(A.extractors.grok.nodeData({currentResponseId:'b',responseNodes:[{responseId:'a',childResponseIds:['b']},{responseId:'b',childResponseIds:[]}]},ctx()),['a','b']);
});
await test('页面只显示非叶节点时，不把历史片段当成完整分支',()=>{
 throws(()=>A.treeBranch([{id:'a',p:null},{id:'b',p:'a'},{id:'c',p:'a'}],{getId:x=>x.id,getParent:x=>x.p,visibleIds:['a']}),'AMBIGUOUS_BRANCH');
 equal(A.treeBranch([{id:'a',p:null},{id:'b',p:'a'}],{getId:x=>x.id,getParent:x=>x.p,visibleIds:['a']}).map(x=>x.id),['a','b']);
});
await test('ChatGPT 发给工具的代码按工具块分类',()=>{
 const b=A.extractors.chatgpt.blocksFor({author:{role:'assistant'},recipient:'python',content:{content_type:'code',language:'python',text:'print(42)'}},ctx());equal(b[0].type,'tool');check(b[0].text.includes('print(42)'));
});
await test('DOM 代码中的多个空行不被压缩',()=>{
 const root=document.createElement('div'),pre=document.createElement('pre'),code=document.createElement('code');const raw='第一行\n\n\n  第四行\n';code.textContent=raw;pre.append(code);root.append(pre);
 const result=A.Markdown.parse(A.DOM.markdown(root));equal(result[0].text,raw);
});
await test('隐藏祖先中的旧分支不进入 DOM 候选',()=>{
 const parent=document.createElement('div'),child=document.createElement('p');parent.hidden=true;child.textContent='旧分支';parent.append(child);host.append(parent);check(!A.DOM.visible(child));parent.remove();
});
await test('图片替换支持引用式图片，并跳过缩进代码和反斜线公式',async()=>{
 const text='![图][ref]\n\n[ref]: https://example.com/img.png\n\n    ![示例](https://example.com/x.png)\n\n\\[ \\text{![例](https://example.com/y.png)} \\]';
 let count=0;const rewritten=await A.Markdown.rewriteImages(text,async n=>{count++;return '[图片](<'+n.href+'>)';});equal(count,1);check(rewritten.includes('    ![示例]'));check(rewritten.includes('![例]'));
});
await test('没有图片地址时不调用网络模块',async()=>{
 const c={route:A.route('https://chatgpt.com/c/a'),diag:new A.Diagnostic('ChatGPT'),check(){}};const images=new A.ImageCollector(c);let called=0;const original=A.Network.request;
 A.Network.request=async()=>{called++;throw new Error('不应执行');};try{equal(await images.read(''),null);equal(called,0);}finally{A.Network.request=original;}
});
await test('诊断仅保留扩展文件行列，不泄漏错误消息与其他脚本路径',()=>{
 const e=new Error('正文与令牌不应输出');e.stack='Error: PRIVATE\n at f (chrome-extension://abcdefghijklmnop/lib/network.js:50:12)\n at https://secret.example/private?token=PRIVATE:1:2';
 equal(A.safeFrames(e),['扩展/lib/network.js:50:12']);
});
await test('KaTeX 不允许公式发起外部图片或 HTML 注入',()=>{
 for(const text of ['\\includegraphics{https://bad.example/x.png}','\\htmlStyle{background:url(https://bad.example/x)}{x}','\\href{javascript:alert(1)}{x}']){
  const node=formula(text,'$'+text+'$',false);check(!node.querySelector('img,script,iframe'));check(!Array.from(node.querySelectorAll('a')).some(a=>a.href.startsWith('javascript:')));
 }
});
await test('原型已有额外字段时不调用 KaTeX，公式保留原文且不触发 getter',()=>{
 const name='processor',before=Object.getOwnPropertyDescriptor(Object.prototype,name);let touched=0;
 try{
  Object.defineProperty(Object.prototype,name,{configurable:true,get(){touched++;return ()=>true;}});
  const rendered=formula('x^2','$x^2$',false);equal(rendered.textContent,'$x^2$');check(!rendered.querySelector('math'));equal(touched,0);
 }finally{if(before)Object.defineProperty(Object.prototype,name,before);else delete Object.prototype[name];}
 const normal=formula('x^2','$x^2$',false);check(normal.querySelector('math'));
});
const {extendedTests}=await import('./extended.mjs');await extendedTests({test,check,equal,throws,host});
const {regressionTests}=await import('./regression-v040.mjs');await regressionTests({test,check,equal,throws,host});
const {sourceRegression}=await import('./regression-v041.mjs');await sourceRegression({test,check,equal,throws,host});
const {pdfRegression}=await import('./regression-v042.mjs');await pdfRegression({test,check,equal,throws,host});
const {coworkRegression}=await import('./regression-v043.mjs');await coworkRegression({test,check,equal,throws,host});
const {speedRegression}=await import('./regression-v044.mjs');await speedRegression({test,check,equal,throws,host});
const passed=results.filter(r=>r.ok).length;
document.getElementById('test-summary').textContent=`${passed} / ${results.length} 项通过。离线测试不是网站登录实测。`;
document.getElementById('test-summary').className=passed===results.length?'test-pass':'test-fail';
document.getElementById('test-results').textContent=results.map(r=>`${r.ok?'通过':'失败'}  ${r.name}${r.error?'：'+r.error:''}`).join('\n');
globalThis.CleanAITestResults={passed,total:results.length,results};
