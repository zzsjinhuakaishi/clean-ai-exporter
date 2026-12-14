"""离线界面验收。运行前设置 CLEAN_AI_CHROMIUM 及 CLEAN_AI_QA_DIR（可选）。
使用已有合成对话并模拟 Chrome 消息。按真实 CSS 输出 PDF 后通过 pdftotext 逐条检查。
"""
from browser_harness import *
from ui_regression import prepare, idle, download_text, HOOKS, MOCK, ui_module, bytes_out
from pathlib import Path
import re, subprocess, io, zipfile
from xml.etree import ElementTree

async def main():
 checks=[]
 def test(name,passed):
  checks.append(dict(name=name,ok=bool(passed)))
  print('PASS' if passed else 'FAIL',name,flush=True)
 def results():
  d=dict(passed=sum(x['ok'] for x in checks),total=len(checks),results=checks)
  (QA/'ui-v050.json').write_text(json.dumps(d,ensure_ascii=False,indent=2))
  print(d['passed'],d['total']);assert d['passed']==d['total']
 async with async_playwright() as tool:
  browser=await tool.chromium.launch(executable_path=os.environ.get('CLEAN_AI_CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
  errors=[]
  def guard(p):
   p.on('pageerror',lambda e:errors.append(str(e)))
   p.on('request',lambda req: errors.append('external') if req.url.startswith(('https:','http:')) else None)
   p.set_default_timeout(6500)
  async def fixture(name):
   p=await browser.new_page(viewport={'width':1320,'height':900},timezone_id='Asia/Shanghai')
   guard(p)
   await load_html(p,name,mock=MOCK,module=False);await p.evaluate(HOOKS)
   await p.evaluate(r'''()=>{
    const orig=chrome.tabs.sendMessage;
    const title='一周阅读计划与笔记整理';
    chrome.tabs.sendMessage=async(id,m)=>{
      if(m.type==='PROBE'&&QA.slow)await new Promise(resolve=>setTimeout(resolve,260));
      if(m.type==='DIAGNOSTIC')return {diagnostic:{platform:'Claude',steps:[{step:'正在核对开头',method:'DOM',count:86}]}};
      const r=await orig(id,m);
      if(m.type==='PROBE'){r.title=title;return r;}
      if(m.type!=='EXTRACT')return r;
      if(QA.fail)return {ok:false,error:{code:'NO_DOM'}};
      const c=r.conversation;c.title=title;
      c.messages=Array.from({length:100},(_,i)=>({
        role:i%2?'assistant':'user',
        ...(i%2?{model:'claude-opus-4-1-20250805'}:{}),
        blocks:[
         ...(i%2?[{type:'thinking',text:'THOUGHT_RAW'},{type:'tool',text:'TOOL_RAW'}]:[]),
         {type:'text',text:[
          '这周有五个晚上可以用来读书。怎么安排，周末才能记得住？',
          '把周五留给回忆，前四天每天读一小节。\n\n- **开始前**，合上书，说一说昨天记住了什么。\n- **读完后**，写下一句自己的解释，配一个例子。',
          '笔记能不能再简单点？',
          '可以。每天只写三行，周五再把这几天串起来。'
         ][i]||'记录 '+(i+1)+'。'+(i%11===0?'同一关键词':'新的一天。')+' MARK'+String(i+1).padStart(3,'0')+'OK'}]
      }));
      r.completeness={needsConfirmation:false,count:100,userCount:50,assistantCount:50,notice:''};
      return r;
    };
    QA.local.preferences={includeThinking:false,includeTools:false};
   }''')
   if name=='popup.html':
    await idle(p);await p.click('#retry-source');await idle(p)
   else:
    await p.evaluate('(u)=>import(u)',ui_module('ui/'+name.split('.')[0]+'.mjs'))
    await p.wait_for_function("QA.prints===1" if name=='print.html' else "!document.getElementById('export-md').disabled")
   return p
  p=await fixture('popup.html')
  await p.set_viewport_size({'width':390,'height':600})
  await p.mouse.move(0,0)
  await p.locator('.popup-main').screenshot(path=str(QA/'popup-ready.png'))
  test('弹窗一屏有四个按钮和预览入口，打开与刷新均未读取正文',await p.evaluate("""['quick-md','quick-copy','quick-word','quick-pdf','open-preview'].every(id=>{const a=document.getElementById(id);return a.getBoundingClientRect().bottom<600&&a.offsetHeight>0&&!a.disabled})&&!QA.calls.includes('EXTRACT')&&document.body.scrollWidth<=390"""))
  await p.evaluate('QA.slow=true');await p.click('#quick-md');await p.click('#cancel-read');await idle(p)
  test('取消识别中的导出后不再发出正文请求',await p.evaluate("!QA.calls.includes('EXTRACT')&&!QA.downloads.length"))
  await p.evaluate('QA.slow=false;QA.delay=1300');await p.click('#quick-md')
  await p.wait_for_function("document.getElementById('status').textContent.includes('86 条')")
  test('长对话进度显示真实计数，不推测总数', '正在核对开头' in await p.inner_text('#status'))
  await p.click('#cancel-read');await idle(p)
  test('按取消后到达的成功结果不会导出', await p.evaluate('QA.downloads.length===0'))
  await p.evaluate('QA.delay=20');await p.click('#quick-md');await idle(p);md=await download_text(p)
  pat=r'MARK\d{3}OK'
  labels=['MARK%03dOK'%i for i in range(5,101)]
  test('100 条 Markdown 有首条、尾条、逐条标记与本地时间',re.findall(pat,md)==labels and '这周有五个晚上' in md and '消息条数：100' in md and 'UTC+08:00' in md)
  await p.click('#quick-word');await idle(p)
  docx=await bytes_out(p,'QA.downloads.at(-1).blob')
  with zipfile.ZipFile(io.BytesIO(docx)) as z:
   xml=ElementTree.fromstring(z.read('word/document.xml'));doc=''.join(xml.itertext())
   test('100 条 Word 解包顺序与 Markdown 对齐',re.findall(pat,doc)==labels and '这周有五个晚上' in doc and '消息条数：100' in doc)
  await p.evaluate('QA.delay=180');await p.click('#quick-word');await p.click('#cancel-read');await idle(p)
  await p.click('#open-preview');await p.wait_for_function("QA.created.length===1")
  test('取消一键导出后能直接打开预览',await p.evaluate("QA.created[0].includes('preview.html')&&QA.downloads.length===2"))
  await p.close()
  p=await fixture('preview.html')
  await p.screenshot(path=str(QA/'preview-ready.png'))
  async def selected():
   return await p.evaluate("[...document.querySelectorAll('#messages .message-choice input')].flatMap((x,i)=>x.checked?[i+1]:[])")
  await p.click('#select-user');test('只选提问',await selected()==list(range(1,101,2)))
  await p.click('#select-assistant');test('只选回答',await selected()==list(range(2,101,2)))
  await p.click('#undo-selection');test('撤销批量勾选',await selected()==list(range(1,101,2)))
  await p.click('#select-none');boxes=p.locator('.message-choice input')
  await boxes.nth(2).click();await boxes.nth(40).click(modifiers=['Shift'])
  test('Shift 连选 3 至 41 条',await selected()==list(range(3,42)))
  await p.keyboard.press('Control+z');test('键盘撤销范围选择',await selected()==[3])
  await p.fill('#find','同一关键词');await p.wait_for_function("document.getElementById('match-count').textContent==='1 / 9'")
  await p.press('#find','Enter')
  test('找下一条，查找本身不会改动勾选',await selected()==[3] and await p.inner_text('#match-count')=='2 / 9')
  await p.click('#select-matches');await p.check('#selection-only')
  test('仅选匹配及只看已选',await selected()==list(range(12,101,11)) and await p.locator('.message:visible').count()==9)
  await p.click('#export-md');await p.wait_for_function('QA.downloads.length===1')
  out=await download_text(p)
  test('查找导出严格按所选顺序，无界面文字混入',re.findall(pat,out)==labels[7::11] and '消息条数：9' in out and '只看已选' not in out)
  await p.select_option('#theme','dark');await p.select_option('#font-size','20')
  test('预览临时更改不覆盖默认值，保留选区',await selected()==list(range(12,101,11)) and await p.evaluate("!QA.local.preferences.theme&&!QA.local.preferences.fontSize"))
  await p.evaluate("QA.local.preferences.userLabel='新标签'")
  await p.click('#make-default')
  test('显式设为默认仅写排版差异，保留外部新标签',await p.evaluate("QA.local.preferences.userLabel==='新标签'&&QA.local.preferences.fontSize===20&&QA.local.preferences.theme==='dark'"))
  await p.click('#read-tools summary');await p.evaluate("QA.fail=true");await p.click('#reread');await p.wait_for_selector('#retry-read')
  test('重读失败，保留前次勾选和搜索结果',await selected()==list(range(12,101,11)) and await p.input_value('#find')=='同一关键词' and '上次' in await p.inner_text('#status'))
  await p.evaluate("QA.fail=false;QA.slow=true");await p.click('#retry-read');await p.click('#cancel-read');await p.wait_for_selector('#retry-read')
  test('重读预检时取消保留已有内容且不重复提取',await selected()==list(range(12,101,11)) and await p.evaluate("QA.calls.filter(x=>x==='EXTRACT').length===2"))
  await p.evaluate("QA.slow=false");await p.click('#retry-read');await p.wait_for_function("!document.getElementById('export-md').disabled")
  test('重试成功恢复全选，旧搜索不污染新结果',len(await selected())==100 and not await p.input_value('#find') and not await p.is_checked('#selection-only'))
  for w in [1440,1024,760,390,350]:
   await p.set_viewport_size({'width':w,'height':800})
   test('预览无横向溢出 '+str(w),await p.evaluate('document.documentElement.scrollWidth<=innerWidth'))
  await p.fill('#find','隐私搜索');await p.click('#clear-data')
  test('清空预览同时清空搜索、选区和撤销记录',await p.evaluate("!document.querySelector('.message')&&!document.getElementById('find').value&&document.getElementById('undo-selection').disabled&&!JSON.stringify(QA.local).includes('隐私搜索')"))
  await p.close()
  p=await fixture('print.html')
  await p.pdf(path=str(QA/'reading.pdf'),format='A4',print_background=True,prefer_css_page_size=True)
  text=subprocess.check_output(['pdftotext',str(QA/'reading.pdf'),'-']).decode()
  plain=re.sub(r'\s+','',text)
  test('用打印样式生成可检索 PDF，100 条首尾齐、顺序正确、无思考和工具',re.findall(pat,plain)==labels and '消息条数：100' in plain and '这周有五个晚上' in plain and not any(x in text for x in ['THOUGHT_RAW','TOOL_RAW','再次打开打印']))
  await p.select_option('#pdf-mode','custom')
  test('打印页修改不改全局偏好、不重读',await p.evaluate("!QA.local.preferences.pdfMode&&QA.calls.filter(x=>x==='EXTRACT').length===1"))
  await p.close()
  p,err=await prepare(browser,'options.html');guard(p)
  await p.screenshot(path=str(QA/'settings-ready.png'))
  await p.fill('#user-label','我');await p.select_option('#default-theme','dark')
  test('设置页编辑自动保存并实时更新样例',await p.evaluate("QA.local.preferences.userLabel==='我'&&document.getElementById('sample-user').textContent==='我'&&document.getElementById('sample-paper').dataset.theme==='dark'"))
  await p.click('#reset-export');await p.click('#undo-reset')
  test('恢复默认可撤销、未触发 Notion 授权',await p.evaluate("QA.local.preferences.userLabel==='我'&&QA.local.preferences.theme==='dark'&&!QA.permissions&&!document.getElementById('notion').open"))
  for w in [760,390,340]:
   await p.set_viewport_size({'width':w,'height':800})
   test('设置页无横向溢出 '+str(w),await p.evaluate('document.documentElement.scrollWidth<=innerWidth'))
  test('新增界面回归未捕获脚本错误与外连',not errors and not err)
  if errors or err:print(errors,err)
  await browser.close()
 results()
if __name__=='__main__':asyncio.run(main())
