# PDF 端到端业务 UI 模拟：真实源码，Chrome 通道/系统打印由显式桩替代。
# 只读原创样例；不登录网站，不修改浏览器策略。PDF 纸面另用 print media 截图查看。
from browser_harness import *
from ui_regression import MOCK, HOOKS, ui_module
RESULTS=[]
def record(name,ok,detail=''):
 RESULTS.append({'name':name,'ok':bool(ok),**({'detail':detail} if detail else {})})
 print(('PASS ' if ok else 'FAIL ')+name+' '+detail,flush=True)
async def prepare(browser,name,*,prefs=None,partial=False,process_only=False):
 page=await browser.new_page(viewport={'width':1180,'height':900},timezone_id='Asia/Shanghai')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 await load_html(page,name,mock=MOCK,module=False);await page.evaluate(HOOKS)
 await page.evaluate('''async ({url,prefs,partial,processOnly})=>{
   const {pdfFixture}=await import(url);QA.fixture=pdfFixture();QA.fixture.url='https://claude.ai/chat/fixture';
   if(processOnly)QA.fixture.messages=QA.fixture.messages.filter((m,i)=>i===1||i===4);
   QA.partial=partial;QA.local.preferences=prefs||{};QA.printDocuments=[];QA.externalRequests=0;
   const original=chrome.tabs.sendMessage;
   chrome.tabs.sendMessage=async (id,m)=>{
     if(m.type!=='EXTRACT')return original(id,m);
     QA.calls.push(m.type);const c=structuredClone(QA.fixture),n=c.messages.length,u=c.messages.filter(m=>m.role==='user').length;
     return {ok:true,conversation:c,completeness:{needsConfirmation:QA.partial,status:QA.partial?'unknown':'verified',count:n,userCount:u,assistantCount:n-u,notice:QA.partial?`只取到 ${n} 条，可能不完整`:''},diagnostic:{extensionVersion:CleanAI.VERSION,platform:'Claude',method:'接口',steps:[],messageCount:n,warningCodes:[]}};
   };
   window.print=()=>{
     dispatchEvent(new Event('beforeprint'));QA.prints++;
     const n=document.getElementById('pdf-document')||document.getElementById('document');
     QA.printDocuments.push({html:n.outerHTML,text:n.textContent,messages:n.querySelectorAll('.message').length});
     dispatchEvent(new Event('afterprint'));
   };
   globalThis.fetch=()=>{QA.externalRequests++;throw Error('TEST_UNEXPECTED_NETWORK');};
 }''',{'url':module_url('tests/pdf-fixture.mjs'),'prefs':prefs,'partial':partial,'processOnly':process_only})
 await page.evaluate('(u)=>import(u)',ui_module('ui/'+{'preview.html':'preview.mjs','print.html':'print.mjs','options.html':'options.mjs'}[name]))
 return page,errors
async def last(page):return await page.evaluate('QA.printDocuments.at(-1)')
async def run():
 async with async_playwright() as p:
  browser=await p.chromium.launch(executable_path=os.environ.get('CLEAN_AI_CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
  old={'includeThinking':True,'includeTools':True,'includeRoles':True,'theme':'light','fontSize':16}
  page,errors=await prepare(browser,'print.html',prefs=old);await page.wait_for_function('QA.prints===1');d=await last(page)
  record('一键 PDF：升级旧偏好后自动阅读版，无需先改设置',d['messages']==4 and 'TOOL_' not in d['text'] and 'THOUGHT_' not in d['text'])
  record('一键 PDF：用户、模型标签、完整正文、图片占位和 Artifact 均保留',all(x in d['text'] for x in ['用户','Claude（Opus 4.1）','FINAL_REPLY_MARKER','ARTIFACT_KEEP','用户上传的图片','消息条数：4','UTC+08:00']))
  record('一键 PDF：代码、表格、链接、公式为真实排版节点',all(x in d['html'] for x in ['<pre','<table','<math','https://example.org/reference']))
  (QA/'reading-document.html').write_text(d['html']);await page.screenshot(path=str(QA/'pdf-reading-page.png'),full_page=True)
  await page.emulate_media(media='print');await page.screenshot(path=str(QA/'pdf-reading-print-media.png'),full_page=True);await page.emulate_media(media='screen')
  await page.select_option('#pdf-mode','custom');await page.click('#print-again');await page.wait_for_function('QA.prints===2');d=await last(page)
  record('一键页改为自定义后可恢复全部过程，且没有重新读取网站',d['messages']==6 and 'TOOL_OUTPUT_MARKER' in d['text'] and 'THOUGHT_MIXED_MARKER' in d['text'] and await page.evaluate("QA.calls.filter(x=>x==='EXTRACT').length===1"))
  await page.select_option('#pdf-mode','reading');await page.click('#print-again');await page.wait_for_function('QA.prints===3');d=await last(page)
  record('阅读/自定义反复切换不会消耗或永久修改原始数据',d['messages']==4 and 'TOOL_' not in d['text'] and await page.evaluate('QA.fixture.messages.length===6&&QA.local.preferences.includeTools===true&&QA.local.preferences.includeThinking===true'))
  record('一键 PDF 全流程没有意外请求或未处理异常',not errors and await page.evaluate('QA.externalRequests===0'),str(errors));await page.close()
  # Separate print copy in preview; original DOM and other exporters remain intact.
  page,errors=await prepare(browser,'preview.html',prefs=old);await page.wait_for_function("!document.getElementById('export-pdf').disabled")
  before=await page.locator('#messages').inner_text();await page.click('#export-pdf');await page.wait_for_function('QA.prints===1');d=await last(page)
  record('预览 PDF 同样默认阅读版，不依赖通用思考/工具勾选',d['messages']==4 and 'TOOL_' not in d['text'] and 'THOUGHT_' not in d['text'])
  record('打印返回后普通预览未被删改，六条勾选与工具原文仍在',await page.locator('#messages').inner_text()==before and await page.locator('.message-choice input:checked').count()==6)
  await page.click('#export-json');await page.wait_for_function('QA.downloads.length===1');j=await page.evaluate('QA.downloads[0].blob.text()')
  await page.click('#export-md');await page.wait_for_function('QA.downloads.length===2');md=await page.evaluate('QA.downloads[1].blob.text()')
  record('PDF 后再导出 JSON/MD 仍可保存过程；只有 PDF 默认变化','TOOL_OUTPUT_MARKER' in j and 'THOUGHT_ONLY_MARKER' in md)
  await page.click('#select-none');await page.locator('.message-choice input').nth(2).check();await page.locator('.message-choice input').nth(3).check();await page.click('#export-pdf');await page.wait_for_function('QA.prints===2');d=await last(page)
  record('预览 PDF 严格使用所选两条，不恢复全选或打印未选正文',d['messages']==2 and '消息条数：2' in d['text'] and 'FINAL_REPLY_MARKER' not in d['text'] and 'ARTIFACT_KEEP' in d['text'])
  # Ctrl+P from preview still uses reading profile and the current selection.
  await page.evaluate("dispatchEvent(new Event('beforeprint'))");d=await page.locator('#pdf-document').inner_text()
  await page.emulate_media(media='print')
  record('Ctrl+P 准备正文副本；打印媒体隐藏原始详细预览', 'TOOL_' not in d and await page.locator('.workspace').evaluate("e=>getComputedStyle(e).display==='none'") and await page.locator('#pdf-document').evaluate("e=>getComputedStyle(e).display!=='none'"))
  await page.emulate_media(media='screen');await page.evaluate("dispatchEvent(new Event('afterprint'))")
  await page.click('#select-all');await page.select_option('#pdf-mode','custom');await page.uncheck('#include-tools');await page.click('#export-pdf');await page.wait_for_function('QA.prints===3');d=await last(page)
  record('自定义 PDF 精确遵守两个开关：留思考、去工具',d['messages']==5 and 'THOUGHT_ONLY_MARKER' in d['text'] and 'TOOL_OUTPUT_MARKER' not in d['text'])
  await page.select_option('#pdf-mode','reading');await page.uncheck('#include-roles');await page.select_option('#theme','dark');await page.click('#export-pdf');await page.wait_for_function('QA.prints===4');d=await last(page)
  record('阅读 PDF 沿用深色/字号/关闭角色设置，不强制改外观','message-role' not in d['html'] and await page.evaluate("document.documentElement.dataset.theme==='dark'"))
  # Screenshot actual print copy, not a recreated UI.
  await page.evaluate("dispatchEvent(new Event('beforeprint'))");await page.emulate_media(media='print');await page.screenshot(path=str(QA/'pdf-selected-dark-print-media.png'),full_page=True);await page.emulate_media(media='screen');await page.evaluate("dispatchEvent(new Event('afterprint'))")
  record('预览路径无未处理异常及主动外连',not errors and await page.evaluate('QA.externalRequests===0'),str(errors));await page.close()
  # No visible content => no print request.
  page,errors=await prepare(browser,'print.html',prefs=old,process_only=True);await page.wait_for_selector('#status.error')
  record('只有思考/日志时明确报无正文，不静默打印空白文件',await page.evaluate('QA.prints===0') and '没有可打印的正文' in await page.locator('#status').inner_text())
  await page.select_option('#pdf-mode','custom');await page.click('#print-again');await page.wait_for_function('QA.prints===1');record('无正文状态仍可选择自定义并恢复过程导出',(await last(page))['messages']==2);await page.close()
  # Incomplete approval remains mandatory in both entry points; Ctrl+P cannot leak details.
  for name,button in [('print.html','print-again'),('preview.html','export-pdf')]:
   page,errors=await prepare(browser,name,prefs=old,partial=True)
   if name=='preview.html':await page.wait_for_function("!document.getElementById('export-pdf').disabled");await page.click('#export-pdf')
   await page.wait_for_selector('dialog[open]');record(name+' 残缺自动读取不等于批准打印',await page.evaluate('QA.prints===0'))
   await page.get_by_role('button',name='取消，不导出',exact=True).click()
   await page.evaluate("dispatchEvent(new Event('beforeprint'))")
   target='#pdf-document' if name=='preview.html' else '#document';blocked=await page.locator(target).inner_text()
   record(name+' 取消后 Ctrl+P 仅得到确认提示，不绕过残缺拦截','尚未准备' in blocked and 'ARTIFACT_KEEP' not in blocked and 'FINAL_REPLY_MARKER' not in blocked)
   await page.evaluate("dispatchEvent(new Event('afterprint'))");await page.click('#'+button);await page.get_by_role('button',name='仍导出这些消息',exact=True).click();await page.wait_for_function('QA.prints===1');d=await last(page)
   record(name+' 批准后仍保留真实读取6条的警告，正文统计4条',d['messages']==4 and '只取到 6 条，可能不完整' in d['text'] and '消息条数：4' in d['text'])
   record(name+' 残缺确认无未处理异常',not errors,str(errors));await page.close()
  page,errors=await prepare(browser,'options.html',prefs=old)
  record('设置页旧偏好迁移默认为 PDF 阅读版，通用选项仍为开启',await page.input_value('#default-pdf-mode')=='reading' and await page.is_checked('#default-thinking') and await page.is_checked('#default-tools'))
  await page.select_option('#default-pdf-mode','custom');await page.wait_for_function("document.getElementById('export-status').textContent.includes('已保存')")
  record('设置页独立保存 PDF 模式，没有申请 Notion 或发送请求',await page.evaluate("QA.local.preferences.pdfMode==='custom'&&QA.local.preferences.includeTools&&QA.permissions===0&&!QA.externalRequests"))
  await page.click('#reset-export');await page.wait_for_function("document.getElementById('export-status').textContent.includes('已恢复')");record('恢复默认值回到阅读 PDF，保留角色默认开启',await page.evaluate("QA.local.preferences.pdfMode==='reading'&&QA.local.preferences.includeRoles"));await page.close()
  await browser.close()
 report={'passed':sum(x['ok'] for x in RESULTS),'total':len(RESULTS),'results':RESULTS,'method':'实际源码的合成浏览器页面；未执行 Chrome 系统打印或真实网站请求'}
 (QA/'pdf-ui.json').write_text(json.dumps(report,ensure_ascii=False,indent=2));print(report['passed'],report['total'])
 if report['passed']!=report['total']:raise SystemExit(1)
if __name__=='__main__':asyncio.run(run())
