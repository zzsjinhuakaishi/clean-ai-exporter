#!/usr/bin/env python3
"""只读静态核对，不联网、不修复源码。安装扩展不需要 Python。
这不是通用漏洞扫描器，也不能代替登录后的手动测试。
"""
from __future__ import annotations
import fnmatch
import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
results: list[dict] = []
def check(name: str, ok: bool, detail: str = '') -> None:
    results.append({'name': name, 'ok': bool(ok), **({'detail': detail} if detail else {})})
def text(relative: str) -> str:
    return (ROOT / relative).read_text(encoding='utf-8')

m = json.loads(text('manifest.json'))
check('Manifest V3、版本 0.5.0', m.get('manifest_version') == 3 and m.get('version') == '0.5.0')
check('显式权限仅 storage / activeTab', sorted(m.get('permissions', [])) == ['activeTab', 'storage'])
check('Notion 是唯一可选主机权限', m.get('optional_host_permissions') == ['https://api.notion.com/*'])
check('无常驻主机权限、后台、外部消息、公开资源或远程更新配置', all(k not in m for k in ['host_permissions','background','externally_connectable','web_accessible_resources','update_url']))
full_hosts = {'claude.ai','chatgpt.com','gemini.google.com','grok.com','chat.deepseek.com','kimi.com','www.kimi.com','kimi.ai','www.kimi.ai','kimi.moonshot.cn','chat.qwen.ai','www.qianwen.com','tongyi.aliyun.com','www.doubao.com','yuanbao.tencent.com','www.perplexity.ai','copilot.microsoft.com','poe.com','aistudio.google.com','notebooklm.google.com','m365.cloud.microsoft'}
expected = {'https://'+h+'/*' for h in full_hosts} | {'https://github.com/copilot*','https://www.google.com/search?*','https://google.com/search?*'}
actual = {p for e in m['content_scripts'] for p in e['matches']}
check('完整站点只限需求所列 AI 域名；Google/GitHub 另行收窄', actual == expected)
check('内容脚本分成 17 个独立平台组', len(m['content_scripts']) == 17)
check('全部内容脚本仅顶层、隔离环境、document_idle', all(e.get('all_frames') is False and e.get('world') == 'ISOLATED' and e.get('run_at') == 'document_idle' for e in m['content_scripts']))
check('所有内容脚本文件存在且无远程地址', all(not re.match(r'[a-z]+:', p) and (ROOT/p).is_file() for e in m['content_scripts'] for p in e['js']))
check('各组只加载本平台 extractor；Claude 单独增加 Cowork 适配器', all(([p for p in e['js'] if p.startswith('extractors/')] == ['extractors/claude.js','extractors/claude-cowork.js']) if 'extractors/claude.js' in e['js'] else len([p for p in e['js'] if p.startswith('extractors/')]) == 1 for e in m['content_scripts']))
google = next(e for e in m['content_scripts'] if 'extractors/googleai.js' in e['js'])
# Chrome match-pattern 仅 * 为通配符，? 是字面查询符；include_globs 的 ? 则是单字符通配。
def matches(url: str) -> bool:
    return any(re.fullmatch(re.escape(p).replace(r'\*', '.*'), url) for p in google['matches']) and any(fnmatch.fnmatchcase(url, p) for p in google['include_globs'])
good = ['https://www.google.com/search?udm=50','https://www.google.com/search?q=a&udm=50','https://www.google.com/search?udm=50&q=a','https://google.com/search?q=a&udm=50&x=1']
bad = ['https://www.google.com/','https://www.google.com/search?q=a','https://www.google.com/search?udm=500','https://www.google.com/search?xudm=50','https://www.google.com/searching?udm=50','https://www.google.com/searchAudm=50']
check('Google 静态组合匹配接受 50、拒绝 500/普通搜索/错误路径（规则模拟）', all(matches(u) for u in good) and not any(matches(u) for u in bad))
check('Google 运行时再次核对 pathname 与 udm', "u.searchParams.get('udm')!=='50'" in text('lib/core.js') and "u.pathname!=='/search'" in text('lib/core.js'))
check('popup 与 options 文件存在', all((ROOT/p).is_file() for p in [m['action']['default_popup'],m['options_page']]))
csp = m['content_security_policy']['extension_pages']
check('扩展级 CSP 仅允许 Notion 连接，不允许远程脚本/eval/inline', "connect-src https://api.notion.com" in csp and "script-src 'self'" in csp and not any(v in csp for v in ['unsafe-eval','unsafe-inline','script-src https:']))
check('CSP 禁止字体、对象、iframe；图像仅本地/data/blob', all(v in csp for v in ["font-src 'none'","object-src 'none'","frame-src 'none'","img-src 'self' data: blob:"]))
for p in sorted(ROOT.rglob('*.html')):
    src=p.read_text();relative=p.relative_to(ROOT).as_posix()
    refs=re.findall(r'<(?:script|link)\b[^>]*(?:src|href)=[\"\']([^\"\']+)[\"\']',src)
    check(relative+'：脚本/样式均为现有本地文件', all(not re.match(r'[a-z]+:',x) and (p.parent/x.split('?')[0]).is_file() for x in refs))
    check(relative+'：无内联脚本或事件处理器', not re.search(r'<script(?![^>]*\bsrc=)[^>]*>\s*\S|\bon\w+\s*=',src))
    needle="connect-src https://api.notion.com" if p.name=='notion.html' else "connect-src 'none'"
    check(relative+'：页面级连接限制正确', needle in src and 'http-equiv="Content-Security-Policy"' in src)
runtime=sorted(p for p in ROOT.rglob('*') if p.suffix in ['.js','.mjs'] and p.relative_to(ROOT).parts[0]!='tests')
original=[p for p in runtime if p.relative_to(ROOT).parts[0]!='vendor']
sources={p.relative_to(ROOT).as_posix():p.read_text() for p in original}
fetch=[]
for name,src in sources.items():
    for match in re.finditer(r'\bfetch\s*\(',src): fetch.append(name+':'+str(src[:match.start()].count('\n')+1))
check('原创运行代码正好两个 fetch 出口', len(fetch)==2 and {x.split(':')[0] for x in fetch}=={'lib/network.js','sync/notion-api.mjs'},', '.join(fetch))
combined='\n'.join(p.read_text() for p in runtime)
for name,pattern in {
 '无 XHR、WebSocket、EventSource':r'\bnew\s+(?:XMLHttpRequest|WebSocket|EventSource)\b',
 '无 sendBeacon':r'\.sendBeacon\s*\(',
 '无 eval 或 Function 动态编译':r'\beval\s*\(|\bnew\s+Function\s*\(',
 '无 cookies API、请求拦截或 scripting API':r'chrome\.(?:cookies|webRequest|declarativeNetRequest|scripting)\b',
 '无主环境 postMessage 桥':r'\.postMessage\s*\(',
 '无远程代码导入':r'(?:from\s*|import\s*\(?\s*)[\'\"]https?://',
}.items():check(name,not re.search(pattern,combined))
orig='\n'.join(sources.values())
check('原创运行代码不写 innerHTML / outerHTML',not re.search(r'\.(?:innerHTML|outerHTML)\s*=',orig))
check('没有 chrome.storage.sync',not re.search(r'chrome\.storage\.sync\b',orig))
check('AI 页 token 只通过统一工具读取 userToken/value 和 token',"U.token('userToken','value')" in orig and "U.token('token')" in orig and len(re.findall(r'localStorage\.getItem\(',orig))==1)
check('Cookie 调用只指定 lastActiveOrg',re.findall(r"A\.cookie\('([^']+)'\)",orig)==['lastActiveOrg'])
check('AI 出口显式同源、拒绝跳转、无缓存',all(v in sources['lib/network.js'] for v in ["mode:'same-origin'","redirect:'error'","cache:'no-store'","url.origin===r.origin"]))
check('图片 URL 必须来自本次收集白名单', 'ctx.allowedImageURLs?.has(u.href)' in sources['lib/network.js'])
check('Grok 响应 ID 必须来自确认分支白名单', 'ctx.allowedResponseIds?.has(x)' in sources['lib/network.js'])
check('Notion 出口在每次请求前重读授权设置', 'let token=await gate()' in sources['sync/notion-api.mjs'] and 'now.enabled&&await hasPermission()' in sources['sync/notion-api.mjs'])
check('Notion 网络模块仅在独立页确认处理器中动态导入', [name for name,s in sources.items() if re.search(r"import\(.*notion-api\.mjs",s)]==['ui/notion.mjs'])
check('可选权限 request 仅在设置页点击处理器', [name for name,s in sources.items() if 'chrome.permissions.request(' in s]==['ui/options.mjs'] and "$('save').addEventListener('click'" in sources['ui/options.mjs'])
check('Notion 默认关闭且默认会话令牌',"enabled:false" in sources['sync/config.mjs'] and "rememberToken:false" in sources['sync/config.mjs'] and "chrome.storage.session" in sources['sync/config.mjs'])
check('令牌存储设为 TRUSTED_CONTEXTS',sources['sync/config.mjs'].count("setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'})")==2)
check('关闭 Notion 先关设置，再清除令牌和撤销权限',"await chrome.storage.local.set({notionConfig:{...defaults}})" in sources['sync/config.mjs'] and "chrome.permissions.remove(" in sources['sync/config.mjs'])
check('Notion 写入不确定有独立处理且不无限重试', 'state.uncertain=true' in sources['sync/notion-api.mjs'] and 'attempt<4' in sources['sync/notion-api.mjs'])
check('正文跨页只用内存票据，不放 URL 或 storage', 'const transfers=new Map()' in sources['ui/preview.mjs'] and 'CLEAN_AI_NOTION_TRANSFER_V1' in sources['ui/preview.mjs'])
check('Word 生成真正 OOXML ZIP，有文档、样式、编号部件',all(x in sources['exporters/docx.js'] for x in ['word/document.xml','word/styles.xml','word/numbering.xml','A.Zip.pack']))
check('PNG 使用本地 canvas 和 ZIP 分段，不调用截图服务',all(x in sources['exporters/png.mjs'] for x in ['toBlob','A.Zip.pack','foreignObject']) and 'fetch(' not in sources['exporters/png.mjs'])
check('没有打包任何字体',not any(p.suffix.lower() in ['.woff','.woff2','.ttf','.otf','.eot'] for p in ROOT.rglob('*')))
vendor=text('vendor/katex.mjs');safe_vendor=vendor.replace('fetch(){return this.nextToken','parserTokenGetter(){return this.nextToken')
check('KaTeX 同名 fetch 是解析器而非裸网络调用',not re.search(r'(?<![\w.$])fetch\s*\(|(?:window|self|globalThis)\.fetch\s*\(',safe_vendor))
check('KaTeX 沿用第一批已披露副本，哈希一致',hashlib.sha256((ROOT/'vendor/katex.mjs').read_bytes()).hexdigest()=='35826b0d4b7ae160c1b76c6ba508ec698f255e314ea0e35e711c0cd291522c0d')
check('KaTeX 许可证存在', (ROOT/'vendor/KaTeX-LICENSE.txt').is_file())
check('README 披露旧 KaTeX 及应用层缓解边界',all(x in text('README.zh-CN.md') for x in ['0.16.27','0.18.2','GHSA-238p-pmpm-9mq7','不是上游升级']))
check('README 列出两个真实 fetch 文件及网络清单',all(x in text('README.zh-CN.md') for x in ['网络请求清单','lib/network.js','sync/notion-api.mjs','/v1/data_sources/','/api/v0/chat/history_messages']))
# v0.4 定向设计检查；动态行为另由回归用例验证。
check('Claude 同时识别两个精确占位根',all(x in sources['extractors/claude.js'] for x in ['00000000-0000-4000-8000-000000000000','00000000-0000-0000-0000-000000000000','CLAUDE_MISSING_PARENT','CLAUDE_CYCLE']))
check('历史合并仅加入 Claude 内容脚本组',all(('lib/history.js' in e['js'])==('extractors/claude.js' in e['js']) for e in m['content_scripts']))
check('DOM 补读包含上/下扫描、预算与取消检查',all(x in sources['extractors/claude.js'] for x in ["await sweep('up')","await sweep('down')",'maxSteps:1200','maxMs:240000','ctx.check()','root.scrollTo']))
check('历史合并不按正文 Set 去重，并检查窗口连通',all(x in sources['lib/history.js'] for x in ['absorbAnonymous','hit.length!==1','connected()','this.edges','maxTransferBytes']))
check('完整性确认包含明确条数和取消/继续',all(x in sources['ui/common.js'] for x in ['confirmPartial','可能不完整','取消，不导出','仍导出这些消息','modal.showModal()']))
check('三个导出入口都先做完整性确认',all('A.UI.confirmPartial' in sources[x] for x in ['ui/popup.js','ui/preview.mjs','ui/print.mjs']))
check('默认角色启用、标签可配置、统一 JSON role 不改',all(x in sources['ui/common.js'] for x in ["includeRoles:true","userLabel:'用户'","assistantLabel:''"]) and 'A.roleLabel' in sources['lib/core.js'])
check('文本/Word/Notion 均使用本地时间与导出条数',all('A.localTime(c.exportedAt)' in sources[x] and 'c.messages.length' in sources[x] for x in ['exporters/serialize.js','exporters/docx.js','sync/blocks.mjs']))
check('弹窗四个一键按钮齐全，PDF 使用专用执行页',all(x in text('popup.html') for x in ['quick-md','quick-pdf','quick-word','quick-copy']) and "openTask('print.html')" in sources['ui/popup.js'])
check('PDF 专用执行页受精确 sender 路径约束',"'/print.html'" in sources['content.js'] and "window.print()" in sources['ui/print.mjs'])
check('普通角色设置保存不复用 Notion 授权按钮',"$('save-export').addEventListener" in sources['ui/options.mjs'] and "$('save').addEventListener" in sources['ui/options.mjs'])
check('结构诊断限制字段类型且不保存整棵树', 'measure(step, method, metrics)' in sources['lib/core.js'] and "typeof value === 'boolean'" in sources['lib/core.js'] and 'allowed.has(key)' in sources['lib/core.js'])
# 保留的 v0.4.1 入口核验；仍不能代替真实浏览器安装测试。
check('路由协议仍只允许 HTTPS，view-source 独立处理', "u.protocol!=='https:'" in sources['lib/core.js'] and 'A.sourceViewTarget' in sources['lib/core.js'] and "new A.SafeError('SOURCE_VIEW')" in sources['ui/source.js'])
check('弹窗先请求实时 PROBE，不再按标签页路径直接提前否决', 'A.Source.resolve(tab,local)' in sources['ui/popup.js'] and "if(!route){" not in sources['ui/popup.js'])
check('只有当前选定标签页，未扫描其他标签页', "chrome.tabs.query({active:true,currentWindow:true})" in sources['ui/popup.js'] and 'chrome.tabs.get(tab.id)' in sources['ui/popup.js'])
check('每次一键导出前重新识别当前源页面', 'await identify();A.assert(!leaving' in sources['ui/popup.js'])
check('源码页恢复只在用户点击后新开精确支持的对话', "$('open-normal').addEventListener('click'" in sources['ui/popup.js'] and 'A.sourceViewTarget(current.url)' in sources['ui/popup.js'])
check('PROBE 等待有时间和次数上限', 'attempt<3' in sources['ui/source.js'] and ',2500)' in sources['ui/source.js'])
check('新旧模块通过显式版本字段校验', 'clientVersion:A.VERSION' in sources['ui/common.js'] and "const MODULE_VERSION='0.5.0'" in sources['content.js'] and "'VERSION_MISMATCH'" in sources['ui/source.js'])
check('DOM 预检失败不阻断正常对话的接口', 'domProbeFailed=true' in sources['content.js'] and 'DOM_PROBE_FAILED' in sources['content.js'])
check('地址诊断只记录固定类别，无对话ID或参数值', 'addressInfo(step, summary)' in sources['lib/core.js'] and "summary?.[k]===true" in sources['lib/core.js'])
check('预览和打印仍绑定被选定的对话，不随来源切换串话', all('A.Source.probe' in sources[x] for x in ['ui/preview.mjs','ui/print.mjs']) and "'NAVIGATED'" in sources['ui/source.js'])
check('没有把用户上传的网页源码打包进扩展', not any('貼上的文字' in p.name for p in ROOT.rglob('*')))
# v0.4.2 PDF 独立阅读模式；动态效果由 offline/pdf_ui_regression 验证。
check('PDF 默认独立 reading，旧工具/思考偏好不能覆盖', "pdfMode:'reading'" in sources['ui/common.js'] and "preferences.pdfMode !== 'custom'" in sources['exporters/pdf.mjs'])
check('两个 PDF 入口共用纯筛选器与共用排版器', all('preparePDF' in sources[x] and 'renderPDFDocument' in sources[x] for x in ['ui/print.mjs','ui/preview.mjs']))
check('PDF 分类过滤 thought/tool，不删除 Artifact 或图片', all(x in sources['exporters/pdf.mjs'] for x in ["block.type === 'thinking'", "block.type === 'tool'", "block.type==='artifact'", "block.type==='image'"]))
check('PDF 没有可打印正文时明确报错，不返回空白成功', "A.assert(messages.length, 'PDF_NO_CONTENT')" in sources['exporters/pdf.mjs'])
check('PDF 设置同时出现在设置、预览和执行页', 'default-pdf-mode' in text('options.html') and all('id="pdf-mode"' in text(x) for x in ['preview.html','print.html']))
check('PDF 快捷键不能绕过不完整确认，未确认只生成提示', all('renderPrintBlocked' in sources[x] and "addEventListener('beforeprint'" in sources[x] and 'needsConfirmation' in sources[x] for x in ['ui/print.mjs','ui/preview.mjs']))
check('打印预览副本独立，不移除普通预览数据', 'id="pdf-document"' in text('preview.html') and 'pdf-print-copy' in text('ui/style.css') and 'preparePDF(conversation,selected,options)' in sources['ui/preview.mjs'])
check('PDF 阅读版 Markdown Artifact 仍用安全 Markdown 遍历器', 'options.readingPDF' in sources['ui/render.mjs'] and 'section.append(markdown(b.text))' in sources['ui/render.mjs'])
check('PDF 两个新模块没有网络、存储或凭据读取', not re.search(r'fetch\(|chrome\.|localStorage|document\.cookie|XMLHttpRequest', sources['exporters/pdf.mjs']+sources['ui/pdf-document.mjs']))
# v0.5.0 Cowork 路径、分派和读取安全边界；动态选择器效果另见浏览器测试。
check('运行模块与两个可见版本标签一致', all(m['version'] in text(x) for x in ['popup.html','preview.html']) and "A.VERSION = '0.5.0'" in sources['lib/core.js'])
check('Cowork 路径不是任意全站路径放行', '(?:cowork|local_sessions|cowork_sessions)' in sources['lib/core.js'] and '(?:cse_|session_)' in sources['lib/core.js'])
check('Claude 普通聊天与 Cowork 按 surface 分派', 'A.getExtractor = route' in sources['lib/core.js'] and 'A.extractors.claudeCowork' in sources['lib/core.js'] and 'A.getExtractor(route)' in sources['content.js'])
check('Cowork 普通聊天接口在网络出口再次阻止', "r.surface!=='cowork'&&!r.domOnly" in sources['lib/network.js'])
check('Cowork 模块只有 DOM，无 API、凭据、缓存或联网读取', 'preferDOM:true' in sources['extractors/claude-cowork.js'] and not re.search(r'fetch\(|XMLHttpRequest|document\.cookie|localStorage|indexedDB|Network\.request|api\s*:', sources['extractors/claude-cowork.js']))
check('Cowork 调用现有历史扫读，不用单屏快照冒充完整', 'C.dom(ctx,{snapshot:' in sources['extractors/claude-cowork.js'] and 'C.scroller(scan().items)' in sources['extractors/claude-cowork.js'])
check('Cowork 未识别消息/身份碰撞是完整性风险', all(x in sources['lib/core.js'] for x in ['COWORK_UNCLASSIFIED','COWORK_ID_COLLISION']) and "out.completeness.status='unknown'" in sources['extractors/claude-cowork.js'])
check('Cowork 未识别正文与不支持地址有不同错误', 'COWORK_NO_DOM' in sources['lib/core.js'] and "raw?.code==='NO_DOM'" in sources['extractors/claude-cowork.js'])
check('Cowork 新消息结构诊断仍只走字段白名单', 'ctx.diag.measure' in sources['extractors/claude-cowork.js'] and 'cowork-conversation' in sources['lib/core.js'])
check('Cowork 不克隆远程图片或改写页面请求', not re.search(r'cloneNode\(|\.src\s*=|\.fetch\s*=|\.open\s*=',sources['extractors/claude-cowork.js']))
# v0.5.0：Cowork 性能变化不扩大访问面，不跳过不完整确认。
check('Cowork 缓存只在本次读取创建并在finally清理', 'const state={memo:' in sources['extractors/claude-cowork.js'] and 'finally{if(state.memo)' in sources['extractors/claude-cowork.js'] and 'state.memo.clear()' in sources['extractors/claude-cowork.js'])
check('解析复用比较精确DOM/图片/角色规则，不按正文去重', 'root.outerHTML' in sources['extractors/claude-cowork.js'] and 'imageState,ancestors' in sources['extractors/claude-cowork.js'] and 'hit.stamp===before' in sources['extractors/claude-cowork.js'])
check('缓存有容量和数量上限，大消息不截断', 'maxBytes=8*1024*1024,maxEntries=512' in sources['extractors/claude-cowork.js'] and 'size<=maxBytes' in sources['extractors/claude-cowork.js'] and 'return blocks' in sources['extractors/claude-cowork.js'])
check('缓存命中前也校验取消与会话身份', 'ctx.check();const before=stamp' in sources['extractors/claude-cowork.js'])
check('只在Cowork传参启用省返程，不全局抢改读取策略', 'adapters.efficientSweep===true' in sources['extractors/claude.js'] and 'efficientSweep:ctx.historyTiming' in sources['extractors/claude-cowork.js'])
check('省返程前检查连续身份和首尾，变化回退原向下复核', 'sequence.connected()' in sources['extractors/claude.js'] and 'shortcutFallback=true' in sources['extractors/claude.js'] and 'known.get(r.id)===rowSignature([r])' in sources['extractors/claude.js'])
check('未削减原等待、视口重叠和历史容量边界', 'stepWait:180,edgeWait:650,edgePolls:5,maxSteps:1200,maxMs:240000' in sources['extractors/claude.js'] and 'top-viewport*.65' in sources['extractors/claude.js'] and "if(!complete)ctx.diag.warn('DOM_PARTIAL')" in sources['extractors/claude.js'])
check('提速不引入常驻DOM观察器/网站数据库/存储写入', not re.search(r'MutationObserver|indexedDB|chrome\.storage|setInterval\(',sources['extractors/claude-cowork.js']))
# v0.5.0 新增的界面、读取与资源约束。
check('工具栏四种图标尺寸齐全，文件为本地 PNG',set(m['icons'])=={'16','32','48','128'} and m['action']['default_icon']==m['icons'] and all((ROOT/f).read_bytes().startswith(b'\x89PNG') for f in m['icons'].values()))
check('组件插图无脚本与远程引用',all(not re.search(r'<script|href="(?:https?:|//)|on[a-z]+=',f.read_text(),re.I) for f in (ROOT/'ui/icons').glob('*.svg')))
check('重叠加速核对连续区域、消息和位置，异常后缩回',all(x in sources['extractors/claude.js'] for x in ['coveredRange','sameSeam','confirmWhole','r.position===i','r.total===records.length','extraFallbacks++','root.scrollHeight===height']))
check('三入口共用真实进度和确认流程',all('A.UI.watchProgress' in sources[x] and 'A.UI.confirmPartial' in sources[x] for x in ['ui/popup.js','ui/preview.mjs','ui/print.mjs']))
check('检索和选区仅在预览内存中保存',not re.search(r'chrome\.|localStorage|indexedDB|fetch\(',sources['ui/selection.mjs']) and 'undo.length>20' in sources['ui/selection.mjs'] and 'choices.reset()' in sources['ui/preview.mjs'])
check('临时调整仅主动设为默认时写入，打印页不写入',sources['ui/preview.mjs'].count('A.UI.savePreferences(')==1 and "$('make-default').addEventListener" in sources['ui/preview.mjs'] and 'A.UI.savePreferences' not in sources['ui/print.mjs'])
check('离线演示为内置样例，匿名、不访问外部网址',not re.search(r'https?://|fetch\(|chrome\.',sources['ui/sample.mjs']))
manifest_sum=ROOT/'SHA256SUMS.txt'
if manifest_sum.is_file():
    mismatches=[];seen=set()
    for line in manifest_sum.read_text().splitlines():
        if not line.strip():continue
        expected_hash,relative=line.split('  ',1);seen.add(relative);p=ROOT/relative
        if not p.is_file() or hashlib.sha256(p.read_bytes()).hexdigest()!=expected_hash:mismatches.append(relative)
    all_files={p.relative_to(ROOT).as_posix() for p in ROOT.rglob('*') if p.is_file() and p!=manifest_sum and '__pycache__' not in p.parts and '.git' not in p.relative_to(ROOT).parts}
    check('交付哈希清单全部一致',not mismatches,', '.join(mismatches))
    check('交付哈希清单覆盖全部文件（不含自身）',seen==all_files)
else:check('交付哈希清单存在',False)
report={'passed':sum(r['ok'] for r in results),'total':len(results),'results':results}
print(json.dumps(report,ensure_ascii=False,indent=2))
raise SystemExit(0 if report['passed']==report['total'] else 1)
