/* 原创核心：路由、统一结构、分支解析、脱敏诊断。不发请求。 */
(() => {
  'use strict';
  const A = globalThis.CleanAI = globalThis.CleanAI || {};
  A.VERSION = '0.5.0';
  A.LIMITS = Object.freeze({ maxMessages: 10000, maxJSONBytes: 32 * 1024 * 1024,
    maxTransferBytes: 48 * 1024 * 1024, maxImageBytes: 4 * 1024 * 1024,
    imageBudget: 12 * 1024 * 1024, maxImages: 80, maxPixels: 16000000 });
  A.extractors = A.extractors || {};
  A.nonce = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, '0')).join('');
  const TEXT = Object.freeze({
    UNSUPPORTED: '扩展尚未确认当前页面是可读取的对话。请看页面识别信息；这不表示你一定没有打开对话。',
    SOURCE_VIEW: '当前是“查看网页源代码”页，不是正在运行的对话页。请点击“打开正常对话页”，再在新页导出。',
    PAGE_LOADING: '源标签页正在跳转，暂不读取旧页面。请等页面显示完成后点“重新识别当前页”。',
    PAGE_URL_UNAVAILABLE: '未取得当前标签页的网址，也未连上读取模块。请在正常 AI 对话页点击工具栏按钮重试。',
    PDF_NO_CONTENT: '当前所选消息没有可打印的正文。可能只选中了思考或工具记录；请改选含正文的消息，或在 PDF 内容中选择自定义。',
    VERSION_MISMATCH: '扩展界面与网页中的读取模块版本不一致。请重新加载扩展，并刷新已打开的 AI 网页一次。',
    PROBE_SHAPE: '网页读取模块返回的识别信息无法校验。未猜测地址或开始导出；请复制诊断。',
    DOM_PROBE_FAILED: '页面消息数量的预检失败；不因此阻断已确认对话的接口读取。',
    NO_ID: '没有取得对话 ID。请打开一条已保存的对话。',
    NO_TOKEN: '本站登录令牌不可读；将尝试 DOM。请确认已经登录。',
    NO_ORG: '无法从本站 lastActiveOrg Cookie 取得组织 ID；将尝试 DOM。',
    NO_SCRIPT: '无法连接页面读取模块。安装或更新扩展后，请刷新当前对话页面再试。',
    NO_DOM: '没有识别到已加载的对话消息。请等回答显示完毕，或刷新后再试。',
    COWORK_NO_DOM: '已识别 Claude Cowork 任务页，但尚未读到可确认角色的消息节点。请等待任务正文显示；仍失败时复制诊断。这不是网址不受支持。',
    NETWORK: '本站请求失败，可能是网络、登录、重定向或浏览器限制；未绕过限制。',
    HTTP: '本站接口返回非成功状态；请查看本步骤的 HTTP 状态码。',
    TIMEOUT: '本站读取超时；没有无限重试。',
    CANCELLED: '本次读取已由用户取消。',
    NAVIGATED: '源页面已经切换到另一条对话；为避免串话，已停止读取。',
    BAD_JSON: '本站返回的内容不是可解析的 JSON；没有记录响应正文。',
    BAD_SHAPE: '接口的数据结构与已支持的结构不一致；将尝试 DOM。',
    CLAUDE_PARENT_FIELD: 'Claude 消息缺少可识别的父节点字段；没有按数组顺序猜测分支。',
    CLAUDE_MISSING_PARENT: 'Claude 当前分支指向一个不在响应里的普通父节点；不是已知根标记。',
    CLAUDE_DUPLICATE: 'Claude 响应包含重复消息 ID，不能安全决定应保留哪条。',
    CLAUDE_CYCLE: 'Claude 当前分支存在循环，已停止回溯。',
    DOM_ORDER: '页面历史的身份或顺序无法可靠合并；已标为可能不完整。',
    BAD_BRANCH: '当前分支存在缺失父节点、重复节点或循环；不能安全确认完整分支。',
    AMBIGUOUS_BRANCH: '接口存在多个分支但未给出可确认的当前分支；不会擅自选择最新一条。',
    NO_LEAF: '接口未提供可读取的当前消息节点。',
    TOO_LARGE: '数据超出本版的安全容量限制。未把截断的数据冒充完整结果。',
    BAD_ORIGIN: '已拦截非当前 AI 网站同源的请求。',
    BAD_ENDPOINT: '已拦截不在当前对话读取清单中的接口或参数。',
    IMAGE_TYPE: '图片不是允许内嵌的 PNG／JPEG／GIF／WebP／AVIF 格式。',
    IMAGE_READ: '无法在不增加权限的前提下读取图片，已保留图片链接或占位。',
    IMAGE_LIMIT: '图片达到大小、数量或总容量限制，未内嵌的图片保留链接或占位。',
    BUSY: '当前页面已有一次读取正在进行，请先完成或取消。',
    CLIPBOARD: '浏览器未允许自动写入剪贴板，已显示文本供手动复制。',
    SOURCE_CLOSED: '源标签页已关闭或无法连接，请回到原对话重新打开预览。',
    NOTION_OFF: 'Notion 未启用、授权已撤回或令牌未保存；没有发送请求。',
    NOTION_CONFIG: 'Notion 设置无效，或设置在同步途中改变；请返回设置页核对。',
    NOTION_MULTI: '此数据库包含多个数据源，请在设置中填写要使用的数据源 ID，不能替你随意选择。',
    NOTION_SCHEMA: 'Notion 返回的目标或标题字段无法确认；未创建页面。',
    NOTION_HTTP: 'Notion 官方 API 返回错误；请查看步骤和 HTTP 状态码。',
    NOTION_UNCERTAIN: 'Notion 写入结果无法确认，可能已经保存。请先检查目标页面，不要立即重复上传。',
    PNG_LIMIT: '内容超出本版长图容量限制。没有静默截断；请减少勾选或改用 PDF。',
    PNG_RENDER: '本地长图绘制失败。没有上传到截图服务；请复制诊断，或改用 PDF。',
    DOCX_IMAGE: '部分图片无法写入 Word，已保留图片标注或原链接。',
    INTERNAL: '读取或导出出现未预期错误。请复制脱敏诊断信息用于排查。'
  });
  A.SafeError = class SafeError extends Error {
    constructor(code, http = null, cause = null) {
      super(TEXT[code] || TEXT.INTERNAL); this.name = 'CleanAIError';
      this.code = TEXT[code] ? code : 'INTERNAL'; this.http = Number.isInteger(http) ? http : null;
      this.frames = A.safeFrames(cause || this);
    }
  };
  A.safeFrames = error => String(error?.stack || '').split('\n').slice(1)
    .map(line => line.match(/(?:chrome-extension:\/\/[a-z]+\/|(?:^|[\s(])(?:file:\/\/\/[^\n]*?\/)?)(?:.*?\/)?((?:lib|extractors|exporters|ui|sync|tests)\/[\w.-]+\.m?js|content\.js|popup\.js|preview\.js):(\d+):(\d+)/))
    .filter(Boolean).slice(0, 8).map(m => `扩展/${m[1]}:${m[2]}:${m[3]}`);
  A.safeError = error => error instanceof A.SafeError ? error : new A.SafeError('INTERNAL', null, error);
  A.assert = (condition, code = 'BAD_SHAPE') => { if (!condition) throw new A.SafeError(code); };
  A.string = value => typeof value === 'string' ? value : '';
  A.id = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,160}$/.test(value) ? value : null;
  // 只在调用时解析地址。以下对象是固定数据；脚本载入不扫描页面。
  const siteDefs = {
    'claude.ai':['claude','Claude'], 'chatgpt.com':['chatgpt','ChatGPT'],
    'gemini.google.com':['gemini','Gemini'], 'grok.com':['grok','Grok'],
    'chat.deepseek.com':['deepseek','DeepSeek'],
    'kimi.com':['kimi','Kimi'],'www.kimi.com':['kimi','Kimi'],'kimi.ai':['kimi','Kimi'],
    'www.kimi.ai':['kimi','Kimi'],'kimi.moonshot.cn':['kimi','Kimi'],
    'chat.qwen.ai':['qwen','Qwen'],'www.qianwen.com':['qwen','通义千问'],'tongyi.aliyun.com':['qwen','通义千问'],
    'www.doubao.com':['doubao','豆包'],'yuanbao.tencent.com':['yuanbao','腾讯元宝'],
    'www.perplexity.ai':['perplexity','Perplexity'],'copilot.microsoft.com':['copilot','Microsoft Copilot'],
    'poe.com':['poe','Poe'],'aistudio.google.com':['aistudio','Google AI Studio'],
    'notebooklm.google.com':['notebooklm','NotebookLM'],'www.google.com':['googleai','Google 搜索 AI 模式'],
    'google.com':['googleai','Google 搜索 AI 模式'],'github.com':['github','GitHub Copilot'],
    'm365.cloud.microsoft':['m365','Microsoft 365 Copilot']
  };
  A.platformForURL = input => {try {const u=new URL(input);return u.protocol==='https:'&&!u.port&&!u.username&&!u.password?siteDefs[u.hostname]?.[1]||null:null;}catch{return null;}};
  A.route = input => {
    let u;try{u=new URL(input);}catch{return null;}
    if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
    const def=siteDefs[u.hostname];if(!def)return null;
    const [key,platform]=def;let id=null,domOnly=false,ephemeral=false,surface=null;
    const take=rx=>{const m=u.pathname.match(rx);return m&&A.id(m[1]);};
    const query=names=>{for(const n of names){const v=u.searchParams.get(n);if(A.id(v))return v;}return null;};
    const here=()=>{domOnly=true;ephemeral=true;return 'current';};
    if(key==='claude'){
      id=take(/^\/chat\/([\w-]+)\/?$/);surface='chat';
      // 页面启动源码明确区分这些会话入口。只接受列出的路径与前缀，不泛化为 /cowork/*。
      if(!id){
        id=take(/^\/(?:cowork|local_sessions|cowork_sessions)\/((?:cse_|session_)[A-Za-z0-9_]{1,64})\/?$/);
        if(id)surface='cowork';
      }
      // 同一份启动源码把 /chat/ 下 UUID version 8 的会话标为 cowork_session。
      // 仅选择 DOM 读取，不臆造 cse_ ID、转换规则或服务器接口。
      if(id&&/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))surface='cowork';
      domOnly=surface==='cowork';
    }
    if(key==='chatgpt')id=take(/^(?:\/g\/[^/]+)?\/c\/([\w-]+)\/?$/);
    if(key==='gemini')id=take(/^\/app\/([\w-]+)\/?$/);
    if(key==='grok')id=take(/^\/(?:c|chat)\/([\w-]+)\/?$/);
    if(key==='deepseek')id=take(/^\/(?:a\/)?chat\/(?:s\/)?([\w-]+)\/?$/);
    if(key==='kimi')id=take(/^\/chat\/([\w-]+)\/?$/);
    if(key==='qwen'){
      id=take(/^\/(?:c|chat)\/([\w-]+)\/?$/);
      if(!id&&/^\/(?:qianwen\/?)?$/.test(u.pathname))id=query(['chatId','sessionId','session_id']);
      if(!id&&u.hostname!=='chat.qwen.ai'&&/^\/(?:qianwen\/?)?$/.test(u.pathname))id=here();
      domOnly=u.hostname!=='chat.qwen.ai';
    }
    if(key==='doubao')id=take(/^\/chat\/([\w-]+)\/?$/);
    if(key==='yuanbao')id=take(/^\/chat\/(?:[^/]+\/)?([\w-]+)\/?$/);
    if(key==='perplexity')id=u.pathname.match(/^\/search\/([\w.-]{1,160})\/?$/)?.[1]||null;
    if(key==='copilot'){
      id=take(/^\/(?:chats|conversations)\/([\w-]+)\/?$/);
      if(!id&&/^\/(?:chats\/?)?$/.test(u.pathname))id=query(['conversationId','conversationid','id'])||here();
    }
    if(key==='poe')id=take(/^\/chat\/([\w-]+)\/?$/);
    if(key==='aistudio'){
      id=take(/^\/prompts\/([\w-]+)\/?$/);if(id==='new')id=here();domOnly=true;
    }
    if(key==='notebooklm'){id=take(/^\/notebook\/([\w-]+)\/?$/);domOnly=true;ephemeral=true;}
    if(key==='googleai'){
      if(u.pathname!=='/search'||u.searchParams.get('udm')!=='50')return null;
      // q/线程参数可能不是安全 ID，做本地稳定摘要而非发往任何服务；完整搜索链接仍保留。
      const raw=u.searchParams.get('mstk')||u.searchParams.get('q')||u.search;
      let h=2166136261;for(const ch of raw){h=Math.imul(h^ch.codePointAt(0),16777619)>>>0;}
      id='search-'+h.toString(16);domOnly=true;
    }
    if(key==='github'){
      if(!/^\/copilot(?:\/|$)/.test(u.pathname))return null;
      id=take(/^\/copilot\/c\/([\w-]+)\/?$/)||query(['conversation_id','thread'])||here();domOnly=true;
    }
    if(key==='m365'){
      if(!/^\/(?:chat(?:\/|$)|copilot(?:\/|$))/.test(u.pathname))return null;
      id=take(/^\/(?:chat|copilot)\/([\w-]+)\/?$/)||query(['conversationId','threadId'])||here();domOnly=true;
    }
    if(key==='perplexity'&&['.','..'].includes(id))return null;
    if(!id||!(A.id(id)||(key==='perplexity'&&/^[\w.-]{1,160}$/.test(id))))return null;
    // 只保留识别所需的查询参数，避免把登录/跟踪参数写入导出文件。
    const clean=new URL(u.origin+u.pathname);
    for(const n of (key==='googleai'?['udm','q','mstk']:['chatId','sessionId','session_id','conversationId','conversationid','id','conversation_id','thread','threadId']))
      if(u.searchParams.has(n))clean.searchParams.set(n,u.searchParams.get(n));
    return {key,platform,id,origin:u.origin,url:clean.href,domOnly,ephemeral,...(surface?{surface}:{})};
  };
  // 来源页状态与运行路由分开：绝不把 view-source: 当成可读取的 HTTPS 文档。
  // 仅记录固定路径类别，不把对话 ID、查询参数值或原始 URL 写入诊断。
  A.addressSummary = input => {
    const raw=typeof input==='string'?input.trim():'';
    if(!raw)return {kind:'unavailable',platform:'未识别',routeMatched:false,hasQuery:false,hasHash:false,encodedPath:false};
    const source=/^view-source:/i.test(raw);let u;
    try{u=new URL(source?raw.slice('view-source:'.length):raw);}catch{return {kind:'malformed',platform:'未识别',routeMatched:false,hasQuery:false,hasHash:false,encodedPath:false};}
    const platform=A.platformForURL(u.href)||'未识别';
    let kind=platform==='未识别'?'other-site':'other-path';
    if(u.protocol!=='https:'||u.username||u.password||u.port)kind='restricted';
    else if(platform!=='未识别'){
      if(A.route(u.href))kind=A.route(u.href).surface==='cowork'?'cowork-conversation':'conversation';
      else if(/^\/(?:new\/?)?$/.test(u.pathname))kind='home';
      else if(/^\/(?:settings|login|account)(?:\/|$)/.test(u.pathname))kind='settings-or-login';
    }
    if(source)kind='source-view';
    return {kind,platform,routeMatched:!source&&!!A.route(u.href),hasQuery:!!u.search,hasHash:!!u.hash,encodedPath:u.pathname.includes('%')};
  };
  A.sourceViewTarget = input => {
    const raw=typeof input==='string'?input.trim():'';
    if(!/^view-source:/i.test(raw))return null;
    const route=A.route(raw.slice('view-source:'.length));return route?route.url:null;
  };
  A.probeScope = input => {
    // Google/GitHub 的收窄规则也约束主动探测；其余仅允许确切 AI 域名。
    if(!A.platformForURL(input))return false;
    const u=new URL(input),key=siteDefs[u.hostname][0];
    if(key==='googleai')return !!A.route(input);
    if(key==='github')return /^\/copilot(?:\/|$)/.test(u.pathname);
    return true;
  };
  A.sameRoute = (left, right) => !!left && !!right && left.key === right.key && left.id === right.id && left.origin === right.origin && (left.surface||'') === (right.surface||'') && (!(left.ephemeral||right.ephemeral||left.key==='googleai')||left.url===right.url);
  A.getExtractor = route => route ? (route.key==='claude'&&route.surface==='cowork' ? A.extractors.claudeCowork : A.extractors[route.key]) : null;
  A.safeURL = (value, base) => {
    if (typeof value !== 'string' || /[\u0000-\u001f\u007f]/.test(value)) return '';
    try { const u = new URL(value, base); return ['https:', 'http:'].includes(u.protocol) && !u.username && !u.password ? u.href : ''; }
    catch { return ''; }
  };
  A.rasterData = s => typeof s === 'string' && /^data:image\/(?:png|jpeg|gif|webp|avif);base64,[A-Za-z0-9+/=\r\n]+$/i.test(s);
  A.cookie = name => {
    // 只读取调用方明确指定的本站非 HttpOnly Cookie；仅取目标字段，不持久化或输出其他 Cookie。
    const item = document.cookie.split(';').find(x => x.trim().startsWith(name + '='));
    if (!item) return '';
    try { return decodeURIComponent(item.trim().slice(name.length + 1)); } catch { return ''; }
  };
  A.pageTitle = platform => {
    const title = A.string(document.title).replace(/\s*[-–—|·]\s*(Claude|ChatGPT|Gemini|Grok)\s*$/i, '').trim();
    return title || `${platform} 对话`;
  };
  A.safeJSON = value => { try { return JSON.stringify(value, null, 2); } catch { return '[该内容无法序列化]'; } };
  A.textBlock = (text, type = 'text') => ({ type, text: A.string(text) });
  A.fence = (text, language = '') => {
    let max = 2; for (const match of A.string(text).matchAll(/`+/g)) max = Math.max(max, match[0].length);
    const fence = '`'.repeat(max + 1);
    return `${fence}${A.string(language).replace(/[^\w+#.-]/g, '')}\n${A.string(text)}\n${fence}`;
  };
  A.role = value => ['human', 'user'].includes(String(value).toLowerCase()) ? 'user'
    : ['assistant', 'ai', 'model', 'bot'].includes(String(value).toLowerCase()) ? 'assistant' : null;
  A.treeBranch = (items, { getId, getParent, leaf, rootIds = [], visibleIds = [] }) => {
    A.assert(Array.isArray(items) && items.length > 0, 'NO_LEAF');
    A.assert(items.length <= A.LIMITS.maxMessages * 6, 'TOO_LARGE');
    const map = new Map(), roots = new Set(['', null, undefined, ...rootIds]);
    for (const item of items) {
      const id = getId(item); A.assert(typeof id === 'string' && id && !map.has(id), 'BAD_BRANCH');
      map.set(id, item);
    }
    let current = typeof leaf === 'string' ? leaf : null;
    if (current && !map.has(current)) throw new A.SafeError('NO_LEAF');
    const parents = new Set(items.map(getParent).filter(x => !roots.has(x)));
    const leaves = [...map.keys()].filter(id => !parents.has(id)), leafSet = new Set(leaves);
    if (!current) {
      // 页面里的非叶节点可能只是虚拟列表的一段，不能把它误当完整分支的终点。
      for (const id of [...visibleIds].reverse()) if (leafSet.has(id)) { current = id; break; }
    }
    if (!current) {
      A.assert(leaves.length === 1, 'AMBIGUOUS_BRANCH'); current = leaves[0];
    }
    const seen = new Set(), branch = [];
    while (!roots.has(current)) {
      A.assert(map.has(current) && !seen.has(current), 'BAD_BRANCH');
      seen.add(current); const node = map.get(current); branch.push(node);
      const parent = getParent(node);
      // 多条消息却完全无父节点信息时，不假装能沿树回溯。
      if (parent === undefined && items.length > 1) throw new A.SafeError('BAD_BRANCH');
      current = parent;
    }
    return branch.reverse();
  };
  A.Diagnostic = class Diagnostic {
    constructor(platform) {
      this.data = { extensionVersion: A.VERSION, platform: platform || '未识别', startedAt: new Date().toISOString(),
        method: '未开始', messageCount: 0, steps: [], warningCodes: [] };
    }
    add(step, method, status, code = '', http = null, frames = [], count = null) {
      // step / method 均由本扩展代码常量提供；不接受网站响应文本。
      const entry = { step, method, status, code, http: Number.isInteger(http) ? http : null };
      if (TEXT[code]) entry.description = TEXT[code];
      if (Number.isInteger(count)) entry.count = count;
      if (frames.length) entry.stack = frames;
      this.data.steps.push(entry);
      if (this.data.steps.length > 200) this.data.steps.splice(0, this.data.steps.length - 200);
    }
    address(step, input) { this.addressInfo(step,A.addressSummary(input)); }
    addressInfo(step, summary) {
      // 仅接受固定类别和布尔值；不用模块传来的任意地址/字符串填充诊断。
      const kinds=['unavailable','malformed','other-site','other-path','restricted','conversation','cowork-conversation','home','settings-or-login','source-view'];
      const platforms=['未识别',...Object.values(siteDefs).map(x=>x[1])];
      const address={kind:kinds.includes(summary?.kind)?summary.kind:'unavailable',platform:platforms.includes(summary?.platform)?summary.platform:'未识别'};
      for(const k of ['routeMatched','hasQuery','hasHash','encodedPath'])address[k]=summary?.[k]===true;
      this.data.steps.push({step,method:'页面',status:'信息',code:'',http:null,address});
      if(this.data.steps.length>200)this.data.steps.shift();
    }
    async step(name, method, fn) {
      try { const value = await fn(); this.add(name, method, '成功'); return value; }
      catch (raw) { const e = A.safeError(raw); this.add(name, method, '失败', e.code, e.http, e.frames); throw e; }
    }
    measure(step, method, metrics) {
      // 仅数值和布尔值进入诊断；字段名必须来自固定白名单。
      const allowed = new Set(('apiNodes branchNodes userCount assistantCount missingParents missingParentFields duplicateIds cycles hasLeaf leafExists rootV4 rootZero rootNull truncatedMessages hasMore snapshots uniqueMessages anonymousMessages unmergedSnapshots topStable bottomStable connected declaredTotal contiguousPositions recognizedUsers recognizedAssistants unidentifiedRows bodyOnlyMessages excludedThinking hasExtractor domProbeFailed tabHasURL tabRouteMatched contentRouteMatched metadataMismatch versionMatches pendingNavigation coworkRoute domOnly semanticRows unclassifiedRows idCollisions roleByLabel excludedPanels elapsedMs upSteps downSteps shortcutTried shortcutUsed shortcutFallback parsedMessages memoHits memoEvictions memoPeakBytes').split(' '));
      const safe = {};
      for (const [key, value] of Object.entries(metrics || {})) if (allowed.has(key) && (typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value)))) safe[key] = value;
      this.data.steps.push({step, method, status:'信息', code:'', http:null, metrics:safe});
      if(this.data.steps.length>200)this.data.steps.shift();
    }
    warn(code) { if (!this.data.warningCodes.includes(code)) this.data.warningCodes.push(code); }
    finish(method, count) { this.data.method = method; this.data.messageCount = count; this.data.finishedAt = new Date().toISOString(); return this.snapshot(); }
    snapshot() { return JSON.parse(JSON.stringify(this.data)); }
  };
  A.warningText = Object.freeze({
    COWORK_DOM: '当前为 Claude Cowork 任务会话，使用页面逐屏读取；没有把任务 ID 发送到普通聊天接口。',
    COWORK_UNCLASSIFIED: 'Cowork 存在角色尚不能确认的消息区域；未按上下顺序猜角色，结果可能有遗漏。',
    COWORK_ID_COLLISION: 'Cowork 同一窗口的多个消息共用身份标记；已避免按这个标记误去重，完整性仍需确认。',
    CLAUDE_HISTORY_LIMIT: 'Claude 自动补读达到时长／步数上限，当前结果可能不完整。',
    CLAUDE_NO_ID: '部分消息没有稳定 ID；只在无歧义的相邻重叠窗口中合并，不能证明历史完整。',
    CLAUDE_HISTORY_GAP: 'Claude 虚拟列表出现无法可靠连接的窗口；未把不确定的顺序冒充完整历史。',
    CLAUDE_CHANGED: '读取期间同一消息内容或顺序发生变化，结果可能不完整；建议等回答结束后重读。',
    CLAUDE_DOM_SWEEP: '已逐屏补读并复核首尾；能够确认的已读路段不重复扫读。触顶触底本身不证明历史总量，无法核对时导出仍须确认。',
    API_TRUNCATED: '接口明确标记了正文截断或还有未返回的历史；不能当作完整对话。',
    EMPTY_MESSAGE: '某条消息未提供可读取的正文；已保留角色和缺失占位，没有直接删掉这条消息。',
    ROLE_MISSING: '没有同时识别到用户与 AI 消息；除非本来只有单方消息，否则可能存在遗漏。',
    API_PARTIAL: '接口没有可核对的历史总数；若网站分页或只返回部分消息，不能据此证明已读全。',
    EPHEMERAL: '此页面没有可用的持久对话 ID，仅导出当前 DOM 快照；读取期间请勿切换聊天。',
    API_UNTESTED: '此新增平台的私有接口仅按已知结构实现，尚未登录实测；结构不符会退回 DOM。',
    DOM_PARTIAL: '本次使用 DOM：只读取页面已经加载、且能识别的消息，不能证明历史完整。',
    GEMINI_PARTIAL: 'Gemini 可能只加载最近一段。可以尝试补读历史，或回到源页面滚到顶部后重新读取。',
    GEMINI_SCROLL_LIMIT: 'Gemini 补读达到轮数／时长上限；已保留累积读到的消息，但不能证明完整。',
    GEMINI_STABLE_TOP: '已多轮触顶且消息暂未增加，但网站未提供总数，仍不能保证历史完整。',
    GEMINI_NO_STABLE_ID: '部分 Gemini 消息没有稳定 ID，无法可靠合并虚拟列表；本次只保留最终页面快照。',
    DOM_THINKING: 'DOM 无法读取网站尚未渲染的思考、收起内容或工具详情；请先在源页面展开。',
    IMAGE_FALLBACK: '部分图片无法内嵌，已保留 [图片] 链接或占位；没有去请求其他域名。',
    UNKNOWN_BLOCK: '存在尚未识别的接口内容块，已作为工具详情保留；请核对预览。',
    GROK_HEURISTIC: 'Grok DOM 使用了消息气泡位置判断角色，请核对“我／AI”是否正确。',
    STREAMING: '页面可能仍在生成回答。当前导出是读取时的快照，建议生成结束后再读一次。',
    BRANCH_INFERRED: '接口未给出明确当前叶节点，本次通过唯一分支或页面已显示的消息 ID 确认。'
  });
  A.normalize = (raw, route) => {
    A.assert(raw && Array.isArray(raw.messages), 'BAD_SHAPE');
    A.assert(raw.messages.length <= A.LIMITS.maxMessages, 'TOO_LARGE');
    const messages = [];
    for (const input of raw.messages) {
      if (!['user', 'assistant'].includes(input.role)) continue;
      const blocks = [];
      for (const b of input.blocks || []) {
        if (!b || typeof b !== 'object') continue;
        if (['text', 'thinking', 'code', 'tool', 'artifact'].includes(b.type)) {
          const out = { type: b.type, text: A.string(b.text) };
          for (const field of ['language', 'title', 'name', 'phase']) if (typeof b[field] === 'string') out[field] = b[field];
          if (out.text || ['tool', 'artifact'].includes(out.type)) blocks.push(out);
        } else if (b.type === 'image') {
          const out = { type: 'image', alt: A.string(b.alt) || '图片' };
          const url = A.safeURL(b.url, route.url); if (url) out.url = url;
          if (A.rasterData(b.dataUrl) && b.dataUrl.length <= A.LIMITS.maxImageBytes * 1.4) out.dataUrl = b.dataUrl;
          if (typeof b.sourceRef === 'string') out.sourceRef = b.sourceRef;
          if (!out.dataUrl) out.note = '[图片] 未内嵌';
          blocks.push(out);
        }
      }
      if (!blocks.length) continue;
      const message = { role: input.role };
      if (typeof input.model === 'string' && input.model) message.model = input.model;
      if (typeof input.time === 'string' && input.time) message.time = input.time;
      if (typeof input.time === 'number' && Number.isFinite(input.time)) {
        try { message.time = new Date(input.time < 1e12 ? input.time * 1000 : input.time).toISOString(); } catch { /* 时间非法就不编造。 */ }
      }
      message.blocks = blocks; messages.push(message);
    }
    A.assert(messages.length, 'NO_DOM');
    return { platform: route.platform, title: A.string(raw.title).trim() || `${route.platform} 对话`,
      url: route.url, exportedAt: new Date().toISOString(), messages };
  };
  A.select = (conversation, selected, options) => ({ ...conversation, messages: conversation.messages
    .filter((_, i) => selected.has(i)).map(m => ({ ...m, blocks: m.blocks.filter(b =>
      (options.includeThinking || b.type !== 'thinking') && (options.includeTools || b.type !== 'tool')) })) });
  // 显示标签只用于导出，不改变统一 JSON 的 user/assistant 角色。
  A.cleanLabel = (value, fallback = '') => typeof value === 'string' ? Array.from(value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim()).slice(0, 48).join('') || fallback : fallback;
  A.modelLabel = value => {
    const original=A.string(value).trim(), m=original.match(/^claude-(opus|sonnet|haiku)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?$/i);
    return m ? m[1][0].toUpperCase()+m[1].slice(1).toLowerCase()+' '+m[2]+(m[3]?'.'+m[3]:'') : original;
  };
  A.roleLabel = (message, conversation, options={}) => {
    if(message.role==='user')return A.cleanLabel(options.userLabel,'用户');
    const label=A.cleanLabel(options.assistantLabel,conversation.platform||'AI'),model=A.modelLabel(message.model);
    return label+(model?'（'+model+'）':'');
  };
  A.localTime = value => {
    const d=new Date(value);if(Number.isNaN(d.valueOf()))return '时间未知';
    const pad=n=>String(n).padStart(2,'0'),offset=-d.getTimezoneOffset(),zone='UTC'+(offset>=0?'+':'-')+pad(Math.floor(Math.abs(offset)/60))+':'+pad(Math.abs(offset)%60);
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} (${zone})`;
  };
  A.captureAssessment = (raw, conversation, method, warningCodes=[]) => {
    const n=conversation.messages.length,userCount=conversation.messages.filter(m=>m.role==='user').length;
    const risk=warningCodes.some(c=>['API_PARTIAL','API_TRUNCATED','STREAMING','EMPTY_MESSAGE','ROLE_MISSING','EPHEMERAL','CLAUDE_CHANGED','CLAUDE_HISTORY_GAP','CLAUDE_HISTORY_LIMIT','COWORK_UNCLASSIFIED','COWORK_ID_COLLISION'].includes(c));
    const verified=raw?.completeness?.status==='verified'&&!risk;
    const inferredAPI=method==='接口'&&!risk&&!warningCodes.includes('DOM_PARTIAL');
    const status=verified||(!raw?.completeness&&inferredAPI)?'verified':raw?.completeness?.status==='partial'?'partial':'unknown';
    return {status,method,count:n,userCount,assistantCount:n-userCount,
      expectedCount:Number.isInteger(raw?.completeness?.expectedCount)?raw.completeness.expectedCount:null,
      needsConfirmation:status!=='verified',notice:status==='verified'?'':`只取到 ${n} 条，可能不完整`};
  };
  A.filename = (conversation, extension) => {
    const d = new Date(conversation.exportedAt), date = Number.isNaN(d.valueOf()) ? '日期未知' :
      `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    const clean = value => String(value).normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, '_').replace(/[. ]+$/g, '').trim();
    const stem = clean(`${conversation.platform}_${conversation.title}_${date}`);
    // 控制整个文件名长度，避免切开 Unicode 代理对；日期保留。
    const prefix = Array.from(clean(`${conversation.platform}_${conversation.title}`)).slice(0, 100).join('');
    return (stem ? `${prefix}_${date}` : `AI对话_${date}`) + '.' + extension;
  };
  A.wait = (ms, signal) => new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(new A.SafeError('CANCELLED')); return; }
    const done = () => { signal?.removeEventListener('abort', abort); resolve(); };
    const timer = setTimeout(done, ms);
    const abort = () => { clearTimeout(timer); signal?.removeEventListener('abort', abort); reject(new A.SafeError('CANCELLED')); };
    signal?.addEventListener('abort', abort, { once: true });
  });
})();
