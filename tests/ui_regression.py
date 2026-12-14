# 合成界面回归。所有 Chrome、剪贴板、打印、下载都由下方 MOCK 明确模拟。
# 真实权限、CSP、网站登录效果不能由此证明。QA 文件输出至临时目录。
from browser_harness import *
import zipfile,io
RESULTS=[]
def record(name,ok,detail=''):
 RESULTS.append({'name':name,'ok':bool(ok),**({'detail':detail} if detail else {})});print(('PASS ' if ok else 'FAIL ')+name+' '+detail,flush=True)
MOCK=r'''()=>{
 globalThis.QA={writes:[],created:[],calls:[],downloads:[],prints:0,permissions:0,local:{},session:{},partial:false,delay:25,storageFail:false};
 const store=k=>({async setAccessLevel(){},async get(key){return {[key]:QA[k][key]};},async set(obj){if(QA.storageFail)throw new Error('fixture');Object.assign(QA[k],obj);},async remove(key){for(const x of Array.isArray(key)?key:[key])delete QA[k][x];}});
 const source={platform:'Claude',title:'中文信息头与角色验证',url:'https://claude.ai/chat/fixture',exportedAt:'2026-09-23T00:00:00Z',messages:[
 {role:'user',blocks:[{type:'text',text:'请说明**安装步骤**，保留下面的内容。\n\n- 解压\n- 放置文件'}]},
 {role:'assistant',model:'claude-opus-4-1-20250805',blocks:[{type:'thinking',text:'编写解压与文件放置的具体步骤。'},{type:'text',text:'正文第一行不能丢。\n\n## 操作步骤\n\n下面保留代码、表格、公式与中文。\n\n```javascript\nconst title = "中文";\n\nconsole.log(title);\n```\n\n| 项目 | 数量 |\n| --- | --- |\n| 用户消息 | 2 |\n| Claude 消息 | 2 |\n\n公式 $x^2$ 与 $$\\frac{1}{2}$$\n\n> 引用内容'}]},
 {role:'user',blocks:[{type:'text',text:'继续'}]},
 {role:'assistant',blocks:[{type:'text',text:'末尾回答，所有消息按原顺序保留。'}]}]};
 const result=()=>{const c=structuredClone(source);if(QA.partial)c.messages=c.messages.filter(m=>m.role==='assistant').concat(c.messages[3]);return {ok:true,conversation:c,completeness:{status:QA.partial?'unknown':'verified',method:QA.partial?'DOM':'接口',count:c.messages.length,userCount:QA.partial?0:2,assistantCount:QA.partial?3:2,needsConfirmation:QA.partial,notice:QA.partial?'只取到 3 条，可能不完整':''},diagnostic:{extensionVersion:'0.4.3',platform:'Claude',method:QA.partial?'DOM':'接口',steps:[],messageCount:c.messages.length,warningCodes:QA.partial?['DOM_PARTIAL']:[]},warnings:QA.partial?['页面历史无法证明完整。']:[]};};
 globalThis.chrome={storage:{local:store('local'),session:store('session')},permissions:{async request(){QA.permissions++;return true;},async contains(){return false;},async remove(){return true;}},runtime:{id:'abcdefghijklmnopabcdefghijklmnop',getURL:p=>'chrome-extension://abcdefghijklmnopabcdefghijklmnop/'+p,async openOptionsPage(){QA.created.push('OPTIONS');},onMessage:{addListener(){}}},tabs:{async get(id){return {id,url:source.url};},async query(){return [{id:7,url:source.url}];},async create(o){QA.created.push(o.url);return {id:8};},async sendMessage(id,m){QA.calls.push(m.type);if(m.type==='PROBE')return {ok:true,version:CleanAI.VERSION,route:CleanAI.route(source.url),title:source.title,domMessageCount:3};if(m.type==='DIAGNOSTIC')return {diagnostic:result().diagnostic};if(m.type==='EXTRACT'){await new Promise(r=>setTimeout(r,QA.delay));return result();}return {ok:true};}}};
 globalThis.ClipboardItem=class{constructor(values){this.values=values;}async getType(type){return await this.values[type];}};
 Object.defineProperty(navigator,'clipboard',{configurable:true,value:{async write(items){for(const it of items)QA.writes.push(await (await it.getType('text/plain')).text());},async writeText(text){QA.writes.push(text);}}});
 window.close=()=>{QA.closed=true;};window.print=()=>{QA.prints++;};
}'''
HOOKS=r'''()=>{CleanAI.UI.download=(content,name,mime)=>{QA.downloads.push({name,mime,blob:new Blob([content],{type:mime})});};}'''
def ui_module(name):
 # Synthetic execution changes only entrypoint URL parameters in memory.
 text=(ROOT/name).read_text().replace('new URLSearchParams(location.search)',"new URLSearchParams('?tab=7&platform=claude&conversation=fixture')")
 def sub(m):return m.group(1)+module_url(((ROOT/name).parent/m.group(2)).relative_to(ROOT).as_posix())+m.group(3)
 text=re.sub(r'((?:from\s*|import\(\s*)[\'\"])(\.[^\'\"]+)([\'\"])',sub,text)
 return 'data:text/javascript;base64,'+base64.b64encode(text.encode()).decode()
async def prepare(browser,name,partial=False,prefs=None):
 page=await browser.new_page(viewport={'width':1180,'height':900},timezone_id='Asia/Tokyo');errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 await load_html(page,name,mock=MOCK,module=False)
 await page.evaluate(HOOKS)
 await page.evaluate('(v)=>{QA.partial=v.partial;QA.local.preferences=v.prefs||{};}',{'partial':partial,'prefs':prefs})
 if name!='popup.html':await page.evaluate('(u)=>import(u)',ui_module('ui/'+{'preview.html':'preview.mjs','print.html':'print.mjs','options.html':'options.mjs'}[name]))
 return page,errors
async def idle(page):await page.wait_for_function("!document.getElementById('quick-md')?.disabled",timeout=3000)
async def download_text(page):return await page.evaluate('QA.downloads.at(-1).blob.text()')
async def bytes_out(page,expr):return bytes(await page.evaluate('async()=>Array.from(new Uint8Array(await ('+expr+').arrayBuffer()))'))
async def run():
 async with async_playwright() as p:
  browser=await p.chromium.launch(executable_path=os.environ.get('CLEAN_AI_CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
  # Popup direct MD + default labels/header
  page,err=await prepare(browser,'popup.html');await idle(page);await page.click('#quick-md');await page.wait_for_function('QA.downloads.length===1')
  text=await download_text(page);record('弹窗一键 MD：不打开预览，四条完整，默认双方标签和本地信息头',all(x in text for x in ['## 用户','## Claude（Opus 4.1）','消息条数：4','UTC+09:00','末尾回答']) and await page.evaluate('QA.created.length===0'))
  (QA/'one-click.md').write_text(text)
  await page.screenshot(path=str(QA/'popup.png'),full_page=True)
  await page.click('#quick-copy');await page.wait_for_function('QA.writes.length===1');record('弹窗一键复制：实际提交全文字符串，不写文件',await page.evaluate("QA.writes[0].includes('末尾回答')&&QA.downloads.length===1"))
  await page.click('#quick-word');await page.wait_for_function('QA.downloads.length===2')
  data=await bytes_out(page,'QA.downloads.at(-1).blob');(QA/'regression.docx').write_bytes(data)
  with zipfile.ZipFile(io.BytesIO(data)) as z:
   xml=z.read('word/document.xml').decode();record('弹窗一键 Word：真正 OOXML、双方标签、信息头、表格代码',all(s in xml for s in ['用户','Claude（Opus 4.1）','消息条数：4','<w:tbl>','console.log','UTC+09:00']))
  await page.click('#quick-pdf');record('PDF 按钮直达 print.html 执行页，不经过 preview.html',await page.evaluate("QA.created.length===1&&QA.created[0].includes('/print.html?')&&!QA.created[0].includes('preview')"))
  record('一键导出页面无未处理 JS 异常',not err,str(err));await page.close()
  # Partial modal cancel each direct action, then confirm MD.
  page,err=await prepare(browser,'popup.html',True);await idle(page)
  for button in ['quick-md','quick-word','quick-copy']:
   await page.click('#'+button);await page.wait_for_selector('dialog[open]');notice=await page.locator('dialog[open] h2').inner_text();await page.get_by_role('button',name='取消，不导出',exact=True).click();await idle(page)
   record(button+' 残缺确认取消后零下载/零剪贴板写入',notice=='只取到 3 条，可能不完整' and await page.evaluate('QA.downloads.length===0&&QA.writes.length===0'))
  await page.click('#quick-md');await page.wait_for_selector('dialog[open]');await page.set_viewport_size({'width':390,'height':600});await page.screenshot(path=str(QA/'partial-dialog.png'));await page.get_by_role('button',name='仍导出这些消息',exact=True).click();await page.wait_for_function('QA.downloads.length===1')
  record('残缺批准后 MD 信息头永久保留“只取到3条”提醒','只取到 3 条，可能不完整' in await download_text(page))
  record('残缺确认与拒绝后的 Promise 无未处理异常',not err,str(err));await page.close()
  # Preview gate all export routes, including Notion before any target/perms/network.
  page,err=await prepare(browser,'preview.html',True);await page.wait_for_function("!document.getElementById('export-md').disabled")
  for button in ['export-md','export-txt','export-json','copy-md','export-pdf','export-docx','export-png','export-notion']:
   await page.click('#'+button);await page.wait_for_selector('dialog[open]');await page.get_by_role('button',name='取消，不导出',exact=True).click()
   await page.wait_for_function("!document.getElementById('export-md').disabled")
  record('预览全部八种出口：取消确认均无下载/复制/打印/同步页',await page.evaluate('!QA.downloads.length&&!QA.writes.length&&!QA.prints&&!QA.created.length'))
  await page.click('#export-docx');await page.get_by_role('button',name='仍导出这些消息',exact=True).click();await page.wait_for_function('QA.downloads.length===1')
  partial=await bytes_out(page,'QA.downloads[0].blob')
  with zipfile.ZipFile(io.BytesIO(partial)) as z:record('残缺批准后的 Word 内文保留缺失提醒','只取到 3 条，可能不完整' in z.read('word/document.xml').decode())
  record('预览残缺路径无未处理 JS 异常',not err,str(err));await page.close()
  # Preview new labels + selection/header + custom settings not lost changing theme.
  page,err=await prepare(browser,'preview.html',False,{'userLabel':'提问者','assistantLabel':'研究助手','includeThinking':False,'includeRoles':True});await page.wait_for_function("!document.getElementById('export-md').disabled")
  await page.select_option('#theme','dark');await page.locator('.message-choice input').first.uncheck();await page.click('#export-md');await page.wait_for_function('QA.downloads.length===1');text=await download_text(page)
  record('预览更改主题仍保留自定义标签；所选3条和思考开关一致',all(x in text for x in ['消息条数：3','研究助手（Opus 4.1）','提问者']) and '编写解压' not in text)
  record('预览信息头随选择更新，使用本地时区','消息条数：3' in await page.locator('#document-meta').inner_text())
  await page.screenshot(path=str(QA/'preview-dark.png'),full_page=True)
  await page.click('#export-png');await page.wait_for_function('QA.downloads.length===2',timeout=12000)
  png=await bytes_out(page,'QA.downloads.at(-1).blob');(QA/'selected-dark.png').write_bytes(png)
  record('PNG 正向导出：当前深色所选内容生成真实PNG字节',png.startswith(b'\x89PNG\r\n\x1a\n'))
  record('预览自定义配置无未处理 JS 异常',not err,str(err));await page.close()
  # Settings persist without Notion grant and handle failure honestly.
  page,err=await prepare(browser,'options.html');await page.fill('#user-label','本人');await page.fill('#assistant-label','协作者');await page.uncheck('#default-roles');await page.wait_for_function("document.getElementById('export-status').textContent.includes('已保存')")
  record('设置保存自定义标签和关闭角色，不触发 Notion 授权',await page.evaluate("QA.local.preferences.userLabel==='本人'&&QA.local.preferences.assistantLabel==='协作者'&&!QA.local.preferences.includeRoles&&QA.permissions===0"))
  await page.click('#reset-export');await page.wait_for_function("document.getElementById('export-status').textContent.includes('已恢复')");record('恢复默认值：用户/平台名、角色开启',await page.evaluate("QA.local.preferences.userLabel==='用户'&&QA.local.preferences.assistantLabel===''&&QA.local.preferences.includeRoles"))
  await page.evaluate('QA.storageFail=true');await page.fill('#user-label','试用');await page.wait_for_function("document.getElementById('export-status').textContent.includes('失败')");record('设置写入失败不显示成功',await page.locator('#save-export').is_visible() and await page.evaluate('QA.local.preferences.userLabel!=="试用"'))
  await page.evaluate('QA.storageFail=false');await page.click('#save-export');await page.wait_for_function('QA.local.preferences.userLabel==="试用"')
  record('设置写入失败时可直接重试并保存原输入',await page.locator('#save-export').is_hidden())
  await page.screenshot(path=str(QA/'options.png'),full_page=True);record('设置无未处理 JS 异常',not err,str(err));await page.close()
  # Dedicated print executor.
  page,err=await prepare(browser,'print.html');await page.wait_for_function('QA.prints===1');record('PDF 执行页读取四条后自动请求打印，不需预览选择',await page.evaluate("document.querySelectorAll('#messages .message').length===4&&!document.querySelector('.message-choice')&&document.getElementById('document-meta').textContent.includes('消息条数：4')"))
  await page.screenshot(path=str(QA/'print.png'),full_page=True);record('PDF 执行页无未处理 JS 异常',not err,str(err));await page.close()
  page,err=await prepare(browser,'print.html',True);await page.wait_for_selector('dialog[open]');record('PDF 残缺数据未确认前零打印',await page.evaluate('QA.prints===0'));await page.get_by_role('button',name='取消，不导出',exact=True).click();record('PDF 取消确认后仍零打印',await page.evaluate('QA.prints===0'))
  await page.click('#print-again');await page.get_by_role('button',name='仍导出这些消息',exact=True).click();await page.wait_for_function('QA.prints===1');record('PDF 批准后打印，信息头保留残缺条数',await page.evaluate("document.getElementById('print-note').textContent==='只取到 3 条，可能不完整'"));await page.close()
  # Local exporter failure preserves the source diagnostic and adds a safe export step.
  page,err=await prepare(browser,'popup.html');await idle(page);await page.evaluate("()=>{CleanAI.Word.generate=async()=>{throw new Error('PRIVATE_BODY_NEVER_DIAG')};}")
  await page.click('#quick-word');await page.wait_for_selector('#status.error');await page.click('#copy-diagnostic');await page.wait_for_function('QA.writes.length===1')
  record('本地导出失败诊断保留源阶段并追加脱敏错误，不泄漏原始异常',await page.evaluate("QA.writes[0].includes('一键导出')&&QA.writes[0].includes('接口')&&!QA.writes[0].includes('PRIVATE_BODY_NEVER_DIAG')"));await page.close()
  # Closing popup triggers cancellation while extraction pending.
  page,err=await prepare(browser,'popup.html');await idle(page);await page.evaluate('QA.delay=500');await page.click('#quick-md');await page.evaluate("window.dispatchEvent(new Event('pagehide'))");await page.wait_for_timeout(650);record('关闭弹窗时发取消，后到结果不继续下载',await page.evaluate("QA.calls.includes('CANCEL')&&!QA.downloads.length"));await page.close()
  await browser.close()
 report={'passed':sum(r['ok'] for r in RESULTS),'total':len(RESULTS),'results':RESULTS,'method':'合成页面；Chrome/剪贴板/下载/打印均为明确模拟，文件生成使用实际源码'}
 (QA/'ui-regression.json').write_text(json.dumps(report,ensure_ascii=False,indent=2));print(report['passed'],report['total'])
if __name__=='__main__':asyncio.run(run())
