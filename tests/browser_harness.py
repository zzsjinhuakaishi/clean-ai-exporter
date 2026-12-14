# 可选开发者验证；需要现有 Python Playwright 和 Chromium，不是扩展安装依赖。
# 保留环境管理员策略：about:blank 合成页面，不安装扩展、不真实打印/下载/联网。
from pathlib import Path
import base64,re,json,asyncio,tempfile,os
from playwright.async_api import async_playwright
ROOT=Path(__file__).resolve().parents[1];QA=Path(os.environ['CLEAN_AI_QA_DIR']) if os.environ.get('CLEAN_AI_QA_DIR') else Path(tempfile.mkdtemp(prefix='clean-ai-qa-'));QA.mkdir(parents=True,exist_ok=True)
CACHE={}
def module_url(rel):
    f=(ROOT/rel).resolve()
    if f in CACHE:return CACHE[f]
    text=f.read_text()
    def replace(m):
        path=m.group(2)
        return m.group(1)+module_url((f.parent/path).relative_to(ROOT).as_posix())+m.group(3)
    text=re.sub(r'((?:from\s*|import\(\s*)[\'\"])(\.[^\'\"]+)([\'\"])',replace,text)
    uri='data:text/javascript;base64,'+base64.b64encode(text.encode()).decode();CACHE[f]=uri;return uri
async def classics(page,names):
    for name in names: await page.add_script_tag(content=(ROOT/name).read_text())
async def load_html(page,name,*,mock=None,module=True):
    text=(ROOT/name).read_text();scripts=re.findall(r'<script([^>]*)src="([^"]+)"[^>]*></script>',text)
    text=re.sub(r'<script\b[^>]*>[\s\S]*?</script>','',text)
    text=re.sub(r'<meta[^>]+http-equiv="Content-Security-Policy"[^>]*>','',text)
    text=re.sub(r'<link[^>]*>','',text)
    await page.set_content(text);css=(ROOT/'ui/style.css').read_text()
    for svg in (ROOT/'ui/icons').glob('*.svg'):
        css=css.replace('url(icons/'+svg.name+')','url(data:image/svg+xml;base64,'+base64.b64encode(svg.read_bytes()).decode()+')')
    await page.add_style_tag(content=css)
    if name=='options.html':await page.add_style_tag(content=(ROOT/'ui/settings.css').read_text())
    if mock:await page.evaluate(mock)
    for attrs,src in scripts:
        rel=((ROOT/name).parent/src).relative_to(ROOT).as_posix()
        if 'module' in attrs:
            if module: await page.evaluate('(u)=>import(u)',module_url(rel))
        else:await classics(page,[rel])
async def offline():
    async with async_playwright() as p:
        browser=await p.chromium.launch(executable_path=os.environ.get('CLEAN_AI_CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
        page=await browser.new_page(viewport={'width':1200,'height':900},timezone_id='Asia/Tokyo');errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        await load_html(page,'tests/offline.html')
        result=await page.evaluate('CleanAITestResults');result['pageErrors']=errors
        (QA/'offline.json').write_text(json.dumps(result,ensure_ascii=False,indent=2));print(json.dumps(result,ensure_ascii=False,indent=2))
        await browser.close()
if __name__=='__main__':asyncio.run(offline())
