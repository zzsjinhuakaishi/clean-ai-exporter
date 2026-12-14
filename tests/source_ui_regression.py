# 本轮 UI 回归；Chrome/下载/剪贴板均模拟，使用真正的弹窗 HTML 与业务源码。
from browser_harness import *
from ui_regression import MOCK,HOOKS
RESULTS=[]
def record(name,ok):
 RESULTS.append({'name':name,'ok':bool(ok)});print(('PASS ' if ok else 'FAIL ')+name,flush=True)
VERSION=json.loads((ROOT/'manifest.json').read_text())['version']
BASE=MOCK.replace("globalThis.QA={", "globalThis.QA={tabURL:'https://claude.ai/chat/fixture',liveURL:'https://claude.ai/chat/fixture',scriptVersion:'"+VERSION+"',noScript:false,pendingURL:'',")
BASE=BASE.replace('return {id,url:source.url};', 'return {id,url:QA.tabURL,pendingUrl:QA.pendingURL};').replace('return [{id:7,url:source.url}];','return [{id:7,url:QA.tabURL,pendingUrl:QA.pendingURL}];')
BASE=BASE.replace("if(m.type==='PROBE')return", "if(m.type==='PROBE'&&QA.noScript)throw Error('fixture');if(m.type==='PROBE'&&!CleanAI.route(QA.liveURL))return {ok:false,version:QA.scriptVersion,error:{code:'UNSUPPORTED'}};if(m.type==='PROBE')return")
BASE=BASE.replace('version:CleanAI.VERSION,route:CleanAI.route(source.url)', 'version:QA.scriptVersion,route:CleanAI.route(QA.liveURL)')
BASE=BASE.replace("if(m.type==='EXTRACT'){", "if(m.type==='EXTRACT'){QA.expected=m.expected;QA.clientVersion=m.clientVersion;")
def mock(changes):
 return BASE.replace(' globalThis.ClipboardItem=class', ' Object.assign(QA,'+json.dumps(changes)+');\n globalThis.ClipboardItem=class')
async def prepare(browser,changes):
 page=await browser.new_page(viewport={'width':390,'height':700});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 await load_html(page,'popup.html',mock=mock(changes));await page.evaluate(HOOKS)
 await page.wait_for_function("!document.getElementById('retry-source').disabled")
 return page,errors
async def run():
 async with async_playwright() as p:
  browser=await p.chromium.launch(executable_path=os.environ.get('CLEAN_AI_CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
  page,err=await prepare(browser,{'tabURL':'https://claude.ai/new'})
  record('旧/new标签元数据不再禁用四个一键按钮',await page.evaluate("!document.getElementById('quick-md').disabled&&document.getElementById('info').textContent.includes('重新识别')"))
  await page.click('#quick-md');await page.wait_for_function('QA.downloads.length===1')
  record('快照不一致时仍能直接生成完整MD且不经过预览',await page.evaluate("QA.created.length===0&&QA.expected.id==='fixture'&&QA.clientVersion===CleanAI.VERSION"))
  await page.screenshot(path=str(QA/'fixed-popup.png'),full_page=True);record('正常弹窗无未处理脚本错误',not err);await page.close()
  page,err=await prepare(browser,{'tabURL':'view-source:https://claude.ai/chat/fixture?token=SECRET'})
  record('源码页显示专用提示和打开正常对话按钮且不发送PROBE',await page.evaluate("QA.calls.length===0&&!document.getElementById('open-normal').hidden&&document.getElementById('status').textContent.includes('源代码')&&document.getElementById('quick-md').disabled"))
  await page.screenshot(path=str(QA/'source-view-popup.png'),full_page=True);await page.click('#open-normal');await page.wait_for_function('QA.created.length===1')
  record('点击恢复只新开当前支持的HTTPS会话，不携带token查询值',await page.evaluate("QA.created[0]==='https://claude.ai/chat/fixture'&&QA.calls.length===0"));record('源码页恢复无未处理脚本错误',not err);await page.close()
  page,err=await prepare(browser,{'scriptVersion':'0.4.0'})
  await page.click('#copy-diagnostic');await page.wait_for_function('QA.writes.length===1')
  record('旧模块明确报版本不一致，诊断保留两个版本且无正文',await page.evaluate("document.getElementById('status').textContent==='已复制。'&&QA.writes[0].includes('VERSION_MISMATCH')&&QA.writes[0].includes('0.4.0')&&QA.writes[0].includes(CleanAI.VERSION)&&!QA.writes[0].includes('正文第一行')&&document.getElementById('quick-md').disabled"));await page.close()
  page,err=await prepare(browser,{'tabURL':'https://claude.ai/new','liveURL':'https://claude.ai/new'})
  record('真实首页仍不能导出',await page.evaluate("document.getElementById('quick-md').disabled&&!QA.calls.includes('EXTRACT')"))
  await page.evaluate("QA.liveURL='https://claude.ai/chat/newfixture'");await page.click('#retry-source');await page.wait_for_function("!document.getElementById('quick-md').disabled")
  await page.click('#quick-md');await page.wait_for_function('QA.downloads.length===1')
  record('首页进对话后重新识别无需刷新，提取绑定新ID',await page.evaluate("QA.expected.id==='newfixture'&&QA.created.length===0"));await page.close()
  page,err=await prepare(browser,{})
  await page.evaluate("QA.liveURL='https://claude.ai/chat/changed'");await page.click('#quick-md');await page.wait_for_function('QA.downloads.length===1')
  record('每次导出前重核网页地址，不使用弹窗旧ID',await page.evaluate("QA.expected.id==='changed'"));await page.close()
  page,err=await prepare(browser,{'pendingURL':'https://claude.ai/chat/pending'})
  record('正在导航只提示等待，不提取旧页面',await page.evaluate("QA.calls.length===0&&document.getElementById('status').textContent.includes('正在跳转')"));await page.close()
  page,err=await prepare(browser,{'noScript':True})
  await page.click('#copy-diagnostic');await page.wait_for_function('QA.writes.length===1')
  record('没有脚本是NO_SCRIPT而非不支持地址，三次尝试后停止',await page.evaluate("QA.calls.filter(x=>x==='PROBE').length===3&&QA.writes[0].includes('NO_SCRIPT')&&!QA.calls.includes('EXTRACT')"));await page.close()
  for u in ['https://github.com/org/repo','https://www.google.com/search?q=test']:
   page,err=await prepare(browser,{'tabURL':u});record('非匹配Google/GitHub页面零探测：'+u.split('/')[2],await page.evaluate('QA.calls.length===0'));await page.close()
  await browser.close()
 report={'passed':sum(r['ok'] for r in RESULTS),'total':len(RESULTS),'results':RESULTS,'method':'合成页面；没有真实扩展安装或登录网站'}
 (QA/'source-ui.json').write_text(json.dumps(report,ensure_ascii=False,indent=2));print(report['passed'],report['total'])
 if report['passed']!=report['total']:raise SystemExit(1)
if __name__=='__main__':asyncio.run(run())
