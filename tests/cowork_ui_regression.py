# Cowork 实际读取源码集成：用真实浏览器 DOM，模拟 location / Chrome transport。
# about:blank 测试容器；不访问用户账户、不安装扩展、不真实打印或下载。
from browser_harness import *
from ui_regression import MOCK,HOOKS
RESULTS=[]
TASK='https://claude.ai/cowork/cse_01FixtureOnlyNotRealChat'
CHAT='https://claude.ai/chat/11111111-2222-4333-8444-555555555555'
MARKUP='''<main><h1 data-testid="session-title">Cowork 任务导出验证</h1>
<div data-cds="UserMessage" data-event-id="u1"><p>请整理下面的计划，保留表格和公式。</p></div>
<div data-cds="AssistantMessage" data-event-id="a1" data-model="claude-opus-4-1-20250805">
<div data-cds="ThinkingBlock"><p>THOUGHT_PRIVATE 测试思考摘要</p></div>
<div data-cds="ToolCall"><pre>TOOL_CALL_PRIVATE { "command": "example" }</pre></div>
<div data-cds="ToolResult"><pre>TOOL_RESULT_PRIVATE 测试工具日志</pre></div>
<div class="standard-markdown"><h2>行动计划</h2><p><strong>正文第一行必须保留。</strong></p><ul><li>先核对目标。</li><li>再执行当前任务。</li></ul>
<table><tr><th>步骤</th><th>结果</th></tr><tr><td>读取</td><td>用户与 AI 正文</td></tr><tr><td>导出</td><td>本地文件</td></tr></table>
<pre data-language="javascript"><code>const message = "中文";\n\nconsole.log(message);</code></pre>
<p>计算公式 <span data-latex="x^2 + y^2 = z^2"></span> 保留。</p><blockquote>引用也应当保留。</blockquote></div></div>
<div data-cds="UserMessage" data-event-id="u2"><p>继续，给我最终结论。</p></div>
<div data-cds="AssistantMessage" data-event-id="a2"><p>最后一条回复。TASK_FINAL_REPLY_END</p></div></main>'''
def record(name,ok,detail=''):
 RESULTS.append({'name':name,'ok':bool(ok),**({'detail':detail} if detail else {})})
 print(('PASS ' if ok else 'FAIL ')+name+' '+detail,flush=True)
def entry_module(name):
 text=(ROOT/name).read_text().replace('new URLSearchParams(location.search)',"new URLSearchParams('?tab=7&platform=claude&conversation=cse_01FixtureOnlyNotRealChat&origin=https%3A%2F%2Fclaude.ai')")
 def sub(m):return m.group(1)+module_url(((ROOT/name).parent/m.group(2)).relative_to(ROOT).as_posix())+m.group(3)
 text=re.sub(r'((?:from\s*|import\(\s*)[\'\"])(\.[^\'\"]+)([\'\"])',sub,text)
 return 'data:text/javascript;base64,'+base64.b64encode(text.encode()).decode()
async def run():
 async with async_playwright() as p:
  browser=await p.chromium.launch(executable_path=os.environ.get('CLEAN_AI_CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
  source=await browser.new_page(viewport={'width':1100,'height':900},timezone_id='Asia/Shanghai');errors=[]
  source.on('pageerror',lambda e:errors.append(str(e)))
  await source.set_content('<!doctype html><html lang="zh-CN"><head><title>Cowork 任务导出验证</title></head><body>'+MARKUP+'</body></html>')
  await source.evaluate('''()=>{
    globalThis.QA={location:{href:'https://claude.ai/new'},network:0,cookies:0,storageReads:0,handlers:[]};
    globalThis.fetch=()=>{QA.network++;throw Error('禁止测试联网');};
    Object.defineProperty(document,'cookie',{configurable:true,get(){QA.cookies++;throw Error('不应读取cookie');}});
    Object.defineProperty(window,'localStorage',{configurable:true,get(){QA.storageReads++;throw Error('不应读取localStorage');}});
    globalThis.chrome={runtime:{id:'abcdefghijklmnopabcdefghijklmnop',getURL:p=>'chrome-extension://abcdefghijklmnopabcdefghijklmnop/'+p,onMessage:{addListener:fn=>QA.handlers.push(fn)}}};
    QA.send=(type,extra={},sender='popup.html')=>new Promise(resolve=>{
      let answered=false;const reply=r=>{answered=true;resolve(r);};
      const kept=QA.handlers[0]({channel:'CLEAN_AI_V1',type,clientVersion:CleanAI.VERSION,...extra},{id:chrome.runtime.id,url:chrome.runtime.getURL(sender)},reply);
      if(kept!==true&&!answered)resolve(null);
    });
  }''')
  m=json.loads((ROOT/'manifest.json').read_text())
  # Only location is a mock parameter; all delivered content modules run unchanged.
  for f in m['content_scripts'][0]['js']:
   await source.add_script_tag(content='(function(location){\n'+(ROOT/f).read_text()+'\n})(QA.location);')
  await source.evaluate('''()=>{CleanAI.UI={send:(id,type,extra)=>QA.send(type,extra)};const wait=CleanAI.wait;CleanAI.wait=(ms,signal)=>wait(Math.min(ms,35),signal);}''')
  await classics(source,['ui/source.js'])
  idle=await source.evaluate('({network:QA.network,cookies:QA.cookies,storageReads:QA.storageReads})')
  record('完整Claude脚本组加载后零网络、零Cookie/站点存储读取',all(v==0 for v in idle.values()))
  r=await source.evaluate('QA.send("PROBE")')
  record('首页不误识别成任务会话',r['ok']==False and r['error']['code']=='UNSUPPORTED')
  info=await source.evaluate('''async task=>{QA.location.href=task;QA.diag=new CleanAI.Diagnostic('Claude');QA.info=await CleanAI.Source.resolve({id:7,url:'https://claude.ai/new'},QA.diag);return QA.info;}''',TASK)
  record('首页无刷新切Cowork：真实PROBE/Source得到任务DOM读取器',info['ok'] and info['route']['surface']=='cowork' and info['domMessageCount']==4 and info['metadataMismatch'])
  reply=await source.evaluate('''async()=>{QA.result=await QA.send('EXTRACT',{jobId:'test-job',expected:QA.info.route,options:{loadHistory:true}});return QA.result;}''')
  counts=await source.evaluate('({network:QA.network,cookies:QA.cookies,storageReads:QA.storageReads})')
  record('PROBE→EXTRACT→真实Cowork DOM→规范化，双方4条顺序保留',reply.get('ok') and [m['role'] for m in reply['conversation']['messages']]==['user','assistant','user','assistant'])
  record('Cowork全文读取不触碰聊天接口、Cookie、localStorage',all(v==0 for v in counts.values()))
  record('未知总数保留明确“只取到4条，可能不完整”',reply['completeness']['needsConfirmation'] and reply['completeness']['notice']=='只取到 4 条，可能不完整')
  diag=json.dumps([info['diagnostic'],reply['diagnostic']],ensure_ascii=False)
  record('实际通道诊断含Cowork分类，但无正文/标题/任务或消息ID',all(x not in diag for x in ['cse_01Fixture','THOUGHT_PRIVATE','TASK_FINAL_REPLY_END','Cowork 任务导出验证']) and 'cowork-conversation' in diag)
  await source.evaluate('QA.location.href+="different"')
  changed=await source.evaluate('QA.send("EXTRACT",{jobId:"test2",expected:QA.info.route})')
  record('读取绑定选定任务，改址后立即NAVIGATED',changed['error']['code']=='NAVIGATED')
  await source.evaluate('QA.location.href='+json.dumps(TASK))
  (QA/'cowork-result.json').write_text(json.dumps(reply,ensure_ascii=False,indent=2))
  # The actual extracted object, not a hand-built replacement, is used by each UI.
  async def page_with_result(name):
   page=await browser.new_page(viewport={'width':1180,'height':900},timezone_id='Asia/Shanghai');page.on('pageerror',lambda e:errors.append(str(e)))
   await load_html(page,name,mock=MOCK,module=False);await page.evaluate(HOOKS)
   await page.evaluate('''({task,result})=>{
    QA.result=result;QA.local.preferences={includeThinking:true,includeTools:true,includeRoles:true};QA.printTexts=[];
    chrome.tabs.query=async()=>[{id:7,url:task}];chrome.tabs.get=async id=>({id,url:task});
    chrome.tabs.sendMessage=async(id,m)=>{QA.calls.push(m.type);if(m.type==='PROBE')return {ok:true,version:CleanAI.VERSION,route:CleanAI.route(task),title:result.conversation.title,domMessageCount:4};if(m.type==='EXTRACT')return structuredClone(result);if(m.type==='DIAGNOSTIC')return {ok:true,diagnostic:result.diagnostic};return {ok:true};};
    window.print=()=>{dispatchEvent(new Event('beforeprint'));QA.prints++;const node=document.getElementById('pdf-document')||document.getElementById('document');QA.printTexts.push(node.textContent);dispatchEvent(new Event('afterprint'));};
   }''',{'task':TASK,'result':reply})
   return page
  popup=await page_with_result('popup.html')
  # popup.js was loaded by load_html before the override; init used old async mocks.
  # Re-probe after installing the deterministic transport above.
  await popup.wait_for_timeout(120);await popup.locator('#retry-source').click();await popup.wait_for_function('!document.getElementById("quick-md").disabled')
  record('弹窗明确显示Cowork/逐屏补读，不误称普通接口优先', 'Cowork' in await popup.locator('.site-line').inner_text() and '自动补读历史' in await popup.locator('#info').inner_text())
  await popup.screenshot(path=str(QA/'cowork-popup.png'),full_page=True)
  await popup.locator('#quick-md').click();await popup.get_by_role('button',name='取消，不导出',exact=True).wait_for()
  record('Cowork一键导出先确认，确认前零下载',await popup.evaluate('QA.downloads.length')==0)
  await popup.get_by_role('button',name='取消，不导出',exact=True).click();await popup.wait_for_timeout(60)
  record('Cowork取消确认后没有文件落出',await popup.evaluate('QA.downloads.length')==0)
  await popup.locator('#quick-md').click();await popup.get_by_role('button',name='仍导出这些消息',exact=True).click();await popup.wait_for_function('QA.downloads.length===1')
  md=await popup.evaluate('QA.downloads[0].blob.text()');(QA/'cowork-output.md').write_text(md)
  plain=await popup.evaluate('(s)=>CleanAI.Markdown.plain(CleanAI.Markdown.parse(s))',md)
  record('Cowork一键MD保留完整正文、角色、思考/工具可配置及缺失标注',all(x in plain for x in ['消息条数：4','只取到 4 条，可能不完整','用户','Claude（Opus 4.1）','TASK_FINAL_REPLY_END','TOOL_CALL_PRIVATE']))
  await popup.locator('#quick-word').click();await popup.get_by_role('button',name='仍导出这些消息',exact=True).click();await popup.wait_for_function('QA.downloads.length===2')
  b=await popup.evaluate('async()=>Array.from(new Uint8Array(await QA.downloads[1].blob.arrayBuffer()))');(QA/'cowork-output.docx').write_bytes(bytes(b))
  record('Cowork同一实际读取结果可生成真正DOCX',bytes(b[:4])==b'PK\x03\x04')
  # Dedicated PDF page uses the actual Cowork route and standard Source.probe checks.
  pdf=await page_with_result('print.html');await pdf.evaluate('(u)=>import(u)',entry_module('ui/print.mjs'))
  await pdf.get_by_role('button',name='仍导出这些消息',exact=True).wait_for();record('Cowork PDF确认前不触发打印',await pdf.evaluate('QA.prints')==0)
  await pdf.get_by_role('button',name='仍导出这些消息',exact=True).click();await pdf.wait_for_function('QA.prints===1')
  text=await pdf.evaluate('QA.printTexts.at(-1)')
  record('Cowork一键PDF保留v0.4.2阅读版，旧开关不能混入思考/日志',all(x not in text for x in ['THOUGHT_PRIVATE','TOOL_CALL_PRIVATE','TOOL_RESULT_PRIVATE']) and 'TASK_FINAL_REPLY_END' in text and '正文第一行' in text)
  record('Cowork PDF信息头与缺失提醒保留',all(x in text for x in ['消息条数：4','只取到 4 条，可能不完整','用户','Claude（Opus 4.1）']))
  await pdf.emulate_media(media='print');await pdf.screenshot(path=str(QA/'cowork-print-layout.png'),full_page=True)
  await pdf.close();await popup.close();await source.close();record('Cowork浏览器集成无未处理JS异常',not errors,str(errors))
  await browser.close()
 report={'passed':sum(x['ok'] for x in RESULTS),'total':len(RESULTS),'results':RESULTS}
 (QA/'cowork-ui.json').write_text(json.dumps(report,ensure_ascii=False,indent=2));print(json.dumps(report,ensure_ascii=False,indent=2))
 if report['passed']!=report['total']:raise SystemExit(1)
if __name__=='__main__':asyncio.run(run())
