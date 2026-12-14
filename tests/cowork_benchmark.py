"""可选性能对照：两个本地完整目录、同一原创虚拟列表、相同正式等待参数。
需要已有 Python Playwright + Chromium；不联网，不安装扩展，不使用用户对话。
用法：先加 --source /本地/v0.4.3目录 --out /临时/旧.json 运行一次；
再省略 --source，加 --compare-to /临时/旧.json --out /临时/新.json 运行。每次是一个浏览器。
"""
from pathlib import Path
import os,argparse,asyncio,json,hashlib
from playwright.async_api import async_playwright
ROOT=Path(__file__).resolve().parents[1]
FIXTURE=r'''({count})=>{
 document.body.innerHTML='<main><div id="scroll" style="height:500px;overflow-y:auto"><div id="space" style="position:relative"></div></div></main>';
 const scroll=document.getElementById('scroll'),space=document.getElementById('space'),height=160;
 space.style.height=(count*height)+'px';let scrollCalls=0,parseCalls=0;
 const originalScroll=scroll.scrollTo.bind(scroll);scroll.scrollTo=(o)=>{scrollCalls++;return originalScroll(o);};
 const C=CleanAI.extractors.claude,parse=C.domBlocks;
 C.domBlocks=async(...args)=>{parseCalls++;return parse(...args);};
 const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
 function populate(){
  const start=Math.max(0,Math.floor(scroll.scrollTop/height)-2),end=Math.min(count,start+10);space.replaceChildren();
  for(let i=start;i<end;i++){
   const el=document.createElement('article');el.setAttribute('data-cds',i%2?'AssistantMessage':'UserMessage');el.setAttribute('data-event-id','m'+i);
   el.setAttribute('aria-posinset',i+1);el.setAttribute('aria-setsize',count);
   el.style.cssText=`position:absolute;top:${i*height}px;height:${height}px;width:95%;overflow:hidden`;
   if(i%2)el.innerHTML=`<div data-cds="ThinkingBlock">第${i}条思考摘要</div><div data-cds="ToolResult"><pre>第${i}条工具结果</pre></div><div class="standard-markdown"><h2>第${i}条回答</h2><p><strong>中文加粗</strong>和正文，不应删除。</p><pre data-language="javascript"><code>const answer = ${i};\n\nconsole.log(answer);</code></pre><table><tr><th>项目</th><th>数量</th></tr><tr><td>回答</td><td>${i}</td></tr></table><span data-latex="x^2"></span>${i%10===1?'<img alt="本地图片" src="'+image+'">':''}<p>回复末尾${i}</p></div>`;
   else el.textContent='继续';space.append(el);
  }
 }
 scroll.addEventListener('scroll',populate);scroll.scrollTop=count*height-500;populate();
 const controller=new AbortController(),ctx={route:CleanAI.route(QA.location.href),diag:new CleanAI.Diagnostic('Claude'),signal:controller.signal,check(){if(controller.signal.aborted)throw new CleanAI.SafeError('CANCELLED');}};
 ctx.images=new CleanAI.ImageCollector(ctx);QA.context=ctx;QA.scroll=scroll;QA.originalTop=scroll.scrollTop;
 QA.counters=()=>({scrollCalls,parseCalls});
}'''
async def measure(browser,root,count):
 page=await browser.new_page(viewport={'width':1100,'height':900});errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 await page.set_content('<!doctype html><html><head><title>虚构性能样例</title></head><body></body></html>')
 await page.evaluate('''()=>{globalThis.QA={location:{href:'https://claude.ai/cowork/cse_01BenchmarkFixture'},network:0};globalThis.fetch=()=>{QA.network++;throw Error('测试不应联网');};}''')
 manifest=json.loads((root/'manifest.json').read_text())
 for rel in manifest['content_scripts'][0]['js']:
  if rel=='content.js':continue
  await page.add_script_tag(content='(function(location){\n'+(root/rel).read_text()+'\n})(QA.location);')
 await page.bring_to_front()
 assert await page.evaluate('document.visibilityState')=='visible'
 await page.evaluate(FIXTURE,{'count':count})
 raw=await page.evaluate('''async()=>{const start=performance.now(),out=await CleanAI.extractors.claudeCowork.dom(QA.context);return {out,elapsedMs:Math.round(performance.now()-start),...QA.counters(),network:QA.network,restored:Math.abs(QA.scroll.scrollTop-QA.originalTop)<3,diagnostic:QA.context.diag.snapshot()};}''')
 await page.close()
 messages=raw['out']['messages'];text=json.dumps(messages,ensure_ascii=False,separators=(',',':')).encode()
 report={'version':manifest['version'],'elapsedMs':raw['elapsedMs'],'scrollCalls':raw['scrollCalls'],'parseCalls':raw['parseCalls'],
         'messages':len(messages),'userCount':sum(m['role']=='user' for m in messages),'assistantCount':sum(m['role']=='assistant' for m in messages),
         'messageSHA256':hashlib.sha256(text).hexdigest(),'completeness':raw['out']['completeness'],'networkCalls':raw['network'],
         'scrollRestored':raw['restored'],'pageErrors':errors,'metrics':[x['metrics'] for x in raw['diagnostic']['steps'] if 'metrics' in x]}
 print(json.dumps(report,ensure_ascii=False,indent=2),flush=True)
 return report
async def run(args):
 async with async_playwright() as p:
  browser=await p.chromium.launch(executable_path=os.environ.get('CLEAN_AI_CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
  current=await measure(browser,Path(args.source).resolve() if args.source else ROOT,args.count)
  await browser.close()
 report={'fixtureMessages':args.count,'timing':'正式默认值：步间180ms，边界每轮650ms，稳定5轮；没有加速计时器','measurement':current}
 assert current['messages']==args.count and current['networkCalls']==0 and not current['pageErrors'] and current['scrollRestored']
 if args.compare_to:
  baseline=json.loads(Path(args.compare_to).read_text())
  assert baseline['fixtureMessages']==args.count
  old=baseline['measurement'];report.update({'baseline':old,'sameMessages':old['messageSHA256']==current['messageSHA256'],
      'savedPercent':round((1-current['elapsedMs']/old['elapsedMs'])*100,1)})
  assert report['sameMessages']
 Path(args.out).parent.mkdir(parents=True,exist_ok=True);Path(args.out).write_text(json.dumps(report,ensure_ascii=False,indent=2))
if __name__=='__main__':
 parser=argparse.ArgumentParser();parser.add_argument('--source');parser.add_argument('--compare-to');parser.add_argument('--count',type=int,default=100);parser.add_argument('--out',required=True)
 asyncio.run(run(parser.parse_args()))
