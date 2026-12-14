"""v0.5.0 离线回归。真实 Chromium 布局，合成会话，逐步推进虚拟时钟。
运行时可用 CLEAN_AI_CHROMIUM 指定 Chromium。实际用时另见 cowork_benchmark.py。
"""
import asyncio
import json
import os
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[1]
CASE = r"""async mode=>{
  const A=CleanAI,chat=mode==='chat',virtual=['virtual','fallback','edit','pending','gap','lazy','noTotal'].includes(mode);
  const count=mode==='short'?2:virtual?100:40,height=80;
  const main=document.createElement('main'),scroll=document.createElement('div'),space=document.createElement('section');
  scroll.style.cssText='height:400px;overflow-y:auto;width:530px';space.style.cssText='height:'+count*height+'px;position:relative';
  scroll.append(space);main.append(scroll);document.body.replaceChildren(main);
  QA.location.href=chat?'https://claude.ai/chat/test':'https://claude.ai/cowork/cse_offlineFast';
  const route=A.route(QA.location.href),diag=new A.Diagnostic('Claude'),controller=new AbortController();
  const ctx={route,diag,signal:controller.signal,check(){
    if(controller.signal.aborted)throw new A.SafeError('CANCELLED');
    if(!A.sameRoute(route,A.route(QA.location.href)))throw new A.SafeError('NAVIGATED');
  },images:{async domMap(){return new Map();}}};
  let attempts=0,waits=0,failedOnce=false,observed=false;
  function render(start=0,transient=false){
    space.replaceChildren();
    for(let i=start;i<Math.min(count,virtual?start+12:count);i++){
      const el=document.createElement('article');
      el.style.cssText='position:absolute;top:'+i*height+'px;height:'+(mode==='gap'?height-12:height)+'px;width:90%';
      el.dataset.role=i%2?'assistant':'user';el.dataset.messageId='SECRET_ID_'+i;
      if(!['short','noTotal'].includes(mode)){
        el.setAttribute('aria-posinset',String(i+1));el.setAttribute('aria-setsize',String(count));
      }
      el.textContent=transient?'EDITED':i%2?'SECRET-ANSWER-'+i:'继续';
      if(mode==='pending')el.setAttribute('aria-busy','true');
      if(mode==='lazy'){const img=document.createElement('img');img.alt='图片';el.append(img);}
      space.append(el);
    }
  }
  scroll.scrollTop=virtual?count*height-400:mode==='short'?0:473;
  const original=scroll.scrollTop,move=scroll.scrollTo.bind(scroll);
  const start=()=>Math.max(0,Math.floor(scroll.scrollTop/height)-3);
  render(virtual?start():0);
  scroll.scrollTo=target=>{
    attempts++;const distance=Math.abs(scroll.scrollTop-target.top);
    move(target);
    if(!virtual)return;
    if(!failedOnce&&distance>270&&['fallback','edit'].includes(mode)){
      failedOnce=true;
      // A missing overlap or a late content edit forces ordinary revalidation.
      render(mode==='fallback'?0:start(),mode==='edit');
    }else render(start());
  };
  const saveWait=A.wait;
  A.wait=async()=>{
    waits++;if(diag.snapshot().steps.some(s=>s.status==='进行中'&&s.count>0))observed=true;
    if(waits===2){
      if(mode==='cancel')controller.abort();
      if(mode==='switch')QA.location.href+='Changed';
      if(mode==='changed')space.lastElementChild.textContent='UPDATED';
      if(mode==='stream'){const btn=document.createElement('button');btn.dataset.testid='stop-button';scroll.append(btn);}
    }
  };
  try{
    const out=await A.getExtractor(route).dom(ctx),info=diag.snapshot();
    const coverage=A.captureAssessment(out,A.normalize(out,route),'DOM',info.warningCodes);
    const expect=(ok,why)=>{if(!ok)throw Error(mode+' '+why);};
    const steps=info.steps.map(s=>s.step),full=steps.includes('已核对全部编号和消息内容，无需滚动');
    const reused=steps.includes('复用已读取的相邻区域');
    expect(out.messages.length===count,'missing messages');
    expect(out.messages.every((m,i)=>m.role===(i%2?'assistant':'user')),'role order');
    expect(out.messages.filter(m=>m.role==='user').every(m=>m.blocks[0].text.startsWith('继续')),'repeated user text');
    expect(out.messages.at(-1).blocks[0].text.startsWith(mode==='changed'?'UPDATED':'SECRET-ANSWER-'+(count-1)),'wrong last answer');
    expect(scroll.scrollTop===original,'scroll not restored');
    expect(observed&&!/SECRET|cse_offlineFast/.test(JSON.stringify(info)),'progress or privacy');
    if(mode==='whole'||chat)expect(full&&!attempts&&waits===5&&!coverage.needsConfirmation,'whole list');
    if(mode==='short')expect(!full&&steps.includes('同一屏已同时核对开头和结尾')&&waits===5,'same viewport');
    if(['short','noTotal','edit','changed','stream','pending'].includes(mode))
      expect(coverage.notice==='只取到 '+count+' 条，可能不完整','missing warning');
    if(['virtual','noTotal'].includes(mode))expect(reused&&attempts<36,'no bounded wider steps');
    if(mode==='virtual')expect(!coverage.needsConfirmation,'unexpected warning');
    if(['gap','lazy','pending'].includes(mode))expect(!reused,'unsafe wider steps');
    if(['fallback','edit'].includes(mode))expect(failedOnce&&!reused&&steps.includes('相邻区域需逐屏重新核对'),'fallback');
    if(mode==='cancel'||mode==='switch')throw Error('interruption swallowed');
    return {mode,count,attempts,waits,needsConfirmation:coverage.needsConfirmation};
  }catch(e){
    if((mode==='cancel'&&e.code==='CANCELLED')||(mode==='switch'&&e.code==='NAVIGATED'))
      return {mode,code:e.code};
    throw e;
  }finally{A.wait=saveWait;}
}"""


async def run():
    async with async_playwright() as p:
        browser = await p.chromium.launch(
            executable_path=os.getenv("CLEAN_AI_CHROMIUM", "/usr/bin/chromium"),
            headless=True, args=["--no-sandbox"])
        page = await browser.new_page()
        errors, requests = [], []
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.on("request", lambda req: requests.append(req.url))
        await page.set_content("<!doctype html><title>离线样例</title><body></body>")
        await page.evaluate("globalThis.QA={location:{href:''}}")
        for src in json.loads((ROOT/"manifest.json").read_text())["content_scripts"][0]["js"]:
            if src != "content.js":
                await page.add_script_tag(content="(function(location){\n"+(ROOT/src).read_text()+"\n})(QA.location);")
        results = []
        for mode in ("whole", "chat", "short", "changed", "stream", "cancel", "switch",
                     "virtual", "noTotal", "fallback", "edit", "gap", "pending", "lazy"):
            results.append(await page.evaluate(CASE, mode))
        await browser.close()
        assert not errors and not requests, (errors, requests)
        print(json.dumps({"passed":len(results), "results":results}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    asyncio.run(run())
