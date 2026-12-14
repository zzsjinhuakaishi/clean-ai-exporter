# 净导出 · AI 对话 v0.5.0

[English](README.md) · [图解上手](GUIDE.md) · [下载 ZIP](https://github.com/dgkhoi6272-crypto/clean-ai-exporter/archive/refs/heads/main.zip) · [安装步骤](#1-首次安装和另装新版) · [反馈问题](https://github.com/dgkhoi6272-crypto/clean-ai-exporter/issues)

**把 ChatGPT、Claude、Gemini、DeepSeek 等 17 个 AI 平台的网页对话，免费导出为 PDF、Word 或 Markdown。插件无需注册、无需会员，所有导出格式都开放。**

一段对话里，值得保存的可能只有最后两条回答和中间那张表。打开导出预览，勾选想留的消息，按原顺序存成一份文件。遇到历史记录无法核全的情况，净导出会提示已取得的条数，你可以取消重读，也可以只保存这些消息。

<p align="center">
  <img src="docs/screens/popup.png" width="44%" alt="选择导出格式">
  <img src="docs/screens/partial.png" width="44%" alt="未能核对全部历史时的确认框">
</p>

截图使用模拟对话。各 AI 网站仍按原有登录和访问条件提供内容，插件只读取当前账号可访问的对话。首次体验可点 **更多 → 离线演示**，用内置样例试导出。

Chrome 完整扩展，解压即可加载。已安装用户按 `00_先看这里.txt` 原目录升级即可保留原实例。支持的 17 个平台和权限范围沿用 v0.4.4。

**交互手册**　点「更多 → 使用手册」，也可以直接打开解压目录里的 `manual/index.html`。每节可以逐步点按、播放、慢放和放大。想让另一个 AI 接手，直接看「交给 AI」。

## 每天怎么用

- **导出整段对话**　点工具栏图标，选 Markdown、PDF、Word 或复制全文。不必先打开预览。PDF 使用系统打印框，选择“另存为 PDF”。
- **挑选部分消息**　打开预览，可只选提问、只选回答、按住 Shift 连选一段。按 / 查找，Enter 和 Shift+Enter 跳到下一处或上一处。搜索只定位，点击“仅选匹配”才替换选区。勾选“只看已选”时只在已选范围中查找。
- **改错了**　点撤销或按 Ctrl+Z，可撤销最近 20 次选择。重读取消或失败时保留上一次内容和勾选。成功重读会按新对话重新全选。清空本页数据会清空搜索、撤销和对话。
- **调整排版**　预览和打印中的调整仅用于本页，预览可主动设为默认。齿轮打开的设置页可查看效果，普通偏好自动保存，保存失败时可重试，恢复默认后可撤销。设置页只使用本地示例。Notion 同步单独开启并授权。
- **核对消息**　用户与 AI 都有角色标签，模型名按逐条可用信息显示。PDF 阅读版保留正文、代码、公式、表格、图片及独立作品，去掉思考和工具记录。若不能核对全部历史，导出前提示“只取到 N 条，可能不完整”。此时可取消或仅导出取得的内容。

![净导出预览，按角色筛出 4 条回答](docs/screens/preview.png)

## 长对话

普通 Claude 对话仍优先读接口。Cowork 使用页面读取。已加载整列、身份和全局编号明确、总数一致时，核对五轮后可免滚动。只渲染局部时，利用已读且连续的相邻消息减少重复滚动。页面、身份或内容不稳定时恢复普通步幅或复核。普通对话的页面兜底同样可识别已加载的完整列表。Gemini 预览和一键导出均会尝试补读历史。

100 条本地合成样例中，虚拟列表用时从 15.610 秒降到 10.392 秒，整列已加载的样例从 16.387 秒降到 3.551 秒。实站取决于页面结构与加载速度。读取时请保持原对话页不变，未加载的折叠内容、图片及文件可能无法取得。

见 [测试报告](docs/TEST_REPORT.md) 和 [更新记录](docs/CHANGELOG.md)。未登录 17 个实际网站逐个验证。旧版本说明和历史测试数据分别保存在 docs 和 tests/results/previous-deliveries。

## 1. 首次安装和另装新版

1. 解压完整 ZIP，保留整个 `clean-ai-exporter-v0.5.0` 文件夹。
2. Chrome 地址栏打开 `chrome://extensions`，打开右上角“开发者模式”。
3. 点击“加载未打包的扩展程序”，选择**直接包含 manifest.json 的文件夹**。
4. 若用新目录另装，先禁用旧版，避免两个同名按钮混淆；旧文件夹可以留作回退。新目录加载会成为另一安装实例，旧设置不会自动迁移。
5. 安装/更新前已打开的 AI 网页刷新一次。此后，在已加载脚本的支持站点从首页点击进入对话、或切换另一条对话，不再需要为扩展刷新。
6. 在对话页直接选择格式即可。“更多”中的演示和自检均为可选。

另一种升级方式是自行备份旧文件夹，用本包内容替换旧目录，然后在扩展管理页点重新加载；这样通常保留原安装实例。安装不需要 Node/Python；tests 里的开发者测试命令是可选项。

最低声明 Chrome 120。测试环境 Chromium 的版本见测试报告；没有把声明的最低版本当作已实测版本。

### 页面匹配范围

Claude、ChatGPT、Gemini、Grok 和所列第二档、其他第三档 AI 域名均使用 `https://确切域名/*`。静态内容脚本加载时仅建立函数、常量和扩展内部消息监听，**不读取正文、Cookie、localStorage，不联网，不设轮询或观察器**。被弹窗/预览页调用时才根据当时地址判断是不是对话。

只有 Google 搜索和 GitHub 保持收窄：Google 的 `matches` 为 `/search?*`，再用 `include_globs` 区分 `udm=50` 的参数边界；运行时再次检查路径和参数。GitHub 为 `/copilot*`，运行时再次检查 `/copilot` 路径边界。普通 Google 搜索、GitHub 仓库页面不读取。因此从**不匹配的** Google/GitHub 页面无刷新进入目标功能，仍可能需要刷新；这是保留收窄规则的代价。Google 仅列出 google.com 和 www.google.com，不泛化到所有国家域名。

Chrome 官方依据：[内容脚本](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts)、[匹配规则](https://developer.chrome.com/docs/extensions/develop/concepts/match-patterns)。`include_globs` 中 `?` 的含义与 match-pattern 不同，组合限制不能只留其中一层。

## 2. 日常使用与导出格式

对话页点工具栏按钮后，可直接“导出 Markdown”“导出 PDF”“导出 Word”“复制全文”，按默认设置导出全部已取得的消息。不确定完整性时必须额外确认，这是为了阻止无提示残缺输出。

MD/Word/复制直接在弹窗执行，不打开预览。读取和生成期间保持弹窗打开；点击到弹窗外 Chrome 会关闭它，本版发出取消，不增加后台程序冒称任务继续。[Chrome 官方弹窗生命周期说明](https://developer.chrome.com/docs/extensions/develop/ui/add-popup)。复制在点击时提交一个待取得正文的 ClipboardItem Promise，**确认之前不提供正文**；自动复制被浏览器拒绝时提供手动复制框，不增加 clipboardWrite 权限。[ClipboardItem 参数](https://developer.mozilla.org/en-US/docs/Web/API/ClipboardItem/ClipboardItem)。

PDF 直接进入本地 `print.html` 执行页，自动读取、渲染并请求系统打印，不经过消息选择预览。你仍需在系统打印中选择“另存为 PDF”和保存位置；浏览器未弹出时可点“再次打开打印”。没有静默保存 PDF 或绕过浏览器打印限制。

要挑选消息或临时换主题时再点“打开导出预览”。设置页的普通导出区域可修改默认思考/工具开关、角色标注、主题、字号；保存普通导出设置不申请 Notion 权限、不联网。

角色默认开启：用户显示“用户”，AI 显示平台名；取得该条消息的模型名时附在后面，例如“Claude（Opus 4.1）”。不把对话当前的模型设置硬套到每一条历史消息。设置页可自定义两个标签，AI 标签留空自动使用平台名，也可关闭角色标注；已经打开的预览要重新打开才读取新默认值。

可读文档的信息头包含对话标题、平台、实际导出本地时间（带 UTC 时区偏移）和消息条数。JSON 的 exportedAt 仍为 ISO 时间，保留机器可读统一格式；角色字段始终是 user / assistant。

预览内所有格式共用消息选择；PDF 阅读版独立关闭思考/工具，其他格式和 PDF 自定义版使用原有“思考 / 角色 / 工具”选项。取消全选后不能导出；重读会清空旧结果并重新全选，不与上一条对话拼接。思考只导出网站实际返回/显示的内容，不能恢复网站隐藏的推理。

| 格式 | 实现与保留内容 | 边界 |
|---|---|---|
| Markdown / 复制 | 原始 API Markdown 尽量原样；DOM 转 Markdown；保留 LaTeX、代码语言、列表、表格、引用、链接 | 原创 Markdown 子集，不宣称完整 CommonMark/GFM；HTML 原文不会在本扩展里执行 |
| TXT | UTF-8 BOM；正文层次、代码原文、表格制表符 | 图片为标注/链接，不把 base64 塞进文本 |
| JSON | 直接保存筛选后的统一格式 | role 始终保留；不是全部接口响应备份 |
| PDF | 浏览器自带 `window.print()`，A4、浅色/深色、字号 | 手动选“另存为 PDF”；深色勾“背景图形”，建议关页眉页脚。短代码/表格尽量不拆，超一页的内容允许分页 |
| Word `.docx` | 原生生成 OOXML + ZIP，标题、列表、粗体、引用、链接、代码、表格、可读图片 | 真正的 docx，不是改后缀的 HTML；公式保留 LaTeX；Word 固定浅色便于编辑打印，不跟随深色主题 |
| PNG 长图 | 对**扩展预览中的所选内容**本地排版、绘制，不截源网站 UI | 普通长度单 PNG；超长连续分段 PNG 并打成 ZIP。超过总容量明确报错，不静默删内容 |
| Notion | 可选、默认关闭；明确确认后新建存档页面 | 文字格式尽量转换；图片只保留标注和可用原链接，不上传二进制图片；不做后台双向同步 |

文件名为“平台_对话标题_日期”，清理 Windows 非法字符，保留中文和完整 Unicode。TXT 带 BOM，MD/JSON 为 UTF-8。代码/Artifact 只展示源码，不执行。

### 图片、长对话和输出容量

内容脚本优先利用已可读的图片像素、data URL、本站 blob 或完全同源图片链接。外域 CDN 不主动请求；安全读取失败保留 `[图片]` 和可用原链接。预览、Word、PNG 不为补图联网。Word 可直接内嵌 PNG/JPEG，其他允许的栅格图在本地尽量转为 PNG；动画只取静态帧。

正文上限 10,000 条；单次 API JSON 32 MiB；传到预览的数据 48 MiB；单图 4 MiB、图片总预算约 12 MiB、最多 80 个不同图片项。达到限制明确报错或图片回退，不把被截断的正文当成完整。

PNG 逻辑宽度约 1040 像素、默认 1.5 倍，单段按画布像素预算限制高度；总逻辑高度上限 250,000、最多 50 段、最多 100,000 个 DOM 节点、图像总字节约 220 MiB。分段说明记录连续高度范围。分段处可能穿过一行文字，但前后像素连续，不删中间内容。极长会占用内存，可取消或改用 PDF。通用本地 ZIP 输出另限 256 MiB。

“清空本页数据”清除内存引用、预览、复制框和临时下载地址，不删除已保存文件、Notion 页面或系统剪贴板，也不声称安全擦除浏览器内存/磁盘。

## 3. 平台覆盖和实际采用的方法

Claude 包含普通聊天和 Cowork 两种入口。其余平台都有独立文件和 DOM 回退/读取；以下“支持”指已实现相应路径和候选结构，**不是实际网站验收结果**。

| 平台 / 文件 | 识别入口 | 实际读取 |
|---|---|---|
| Claude 普通聊天 `claude.js` | `/chat/<id>`（不含 Cowork v8 标记） | Cookie lastActiveOrg → conversation 接口 → 当前叶回溯；失败自动 DOM 历史补读 |
| Claude Cowork `claude-cowork.js` | `/cowork/cse_…`，源码中的别名/任务标记 | 直接 DOM 自动逐屏补读；不调用普通聊天 API。完整性未知须确认 |
| ChatGPT `chatgpt.js` | `/c/<id>`、`/g/…/c/<id>` | session accessToken → mapping/current_node 回溯；失败 DOM |
| Gemini `gemini.js` | `/app/<id>` | user-query / model-response / model-thoughts DOM；可点击补读历史 |
| Grok `grok.js` | grok.com `/c/<id>`、`/chat/<id>` | 节点树确认分支 → 分批 load-responses；失败 DOM。不含 x.com |
| DeepSeek `deepseek.js` | `/chat/…`、`/a/chat/s/<id>` | userToken.value → history_messages；树/片段解析，失败 DOM |
| Kimi `kimi.js` | 所列五域名 `/chat/<id>` | DOM；不截取或伪造网站鉴权，不调用需要未知头的 ListMessages |
| 通义/Qwen `qwen.js` | 国际版 `/c/<id>`、`/chat/<id>`；国内相关入口/查询参数 | 国际版 token → /api/v2/chats/<id>，当前分支；失败 DOM。国内版仅 DOM |
| 豆包 `doubao.js` | `/chat/<id>` | DOM；不构造 /im/chain/single 签名 |
| 元宝 `yuanbao.js` | `/chat/<id>`、`/chat/<agent>/<id>` | 尝试 detail，解析 convs/speeches 或消息数组；失败 DOM |
| Perplexity `perplexity.js` | `/search/<slug>` | 尝试 /rest/thread/<slug>；没有伪造观察不到的查询参数；失败 DOM |
| Copilot `copilot.js` | `/chats/<id>`、`/conversations/<id>` 或相关查询参数 | 有明确 ID 时尝试 history；失败 DOM。无固定 ID 的主聊天页只读当前 DOM |
| Poe `poe.js` | `/chat/<id>` | DOM |
| AI Studio `aistudio.js` | `/prompts/<id>`、`/prompts/new` | DOM；new 是当前临时页面快照 |
| NotebookLM `notebooklm.js` | `/notebook/<id>` | 只读可识别聊天 DOM，不把笔记本内容当对话；提示笔记本 ID 不等于线程 ID |
| Google AI `googleai.js` | `/search` 且 udm=50 | DOM；不读取普通搜索结果 |
| GitHub Copilot `github.js` | `/copilot` 及对应子路由 | DOM；不访问仓库接口 |
| Microsoft 365 Copilot `m365.js` | `/chat…`、`/copilot…` | DOM；不访问租户管理接口 |

Qwen 国内、部分 Copilot、新建 AI Studio、NotebookLM 等没有稳定线程 ID 的页面，只在找到明确消息节点后允许导出，并给出临时快照提示。同一地址内的线程变化不能总靠 URL 发现；不要在读取期间换线程。API 树缺父节点、循环或多分支无法确认时拒绝猜测。没有树信息的第二档响应会提示无法证明分支/历史完整性。

### 第一档的关键保留

Claude 普通聊天从 current_leaf_message_uuid 沿 parent_message_uuid/parent_uuid 回溯，同时识别两个精确的占位根 UUID。text、thinking、tool_use、tool_result 分开保留。Artifact input.content/code 保存源码；更新输入不假装重建最终完整文件。

ChatGPT 从 current_node 沿 mapping.parent 回溯，过滤 system/developer/明确隐藏消息。analysis/thoughts 等实际返回内容归为 thinking；工具详情与可识别图片引用单列。不设置 oai-device-id、Origin、Referer 或 Cookie 伪装头，拒绝时退 DOM。

Grok 先确认当前分支，responseIds 必须来自该分支，再按最多 100 个一批读取；按树重排，不用“最新一条”猜当前叶。Gemini 不调用 batchexecute、不读取 WIZ_global_data、不注入主环境；补读最多 60 轮、循环约 70 秒，能取消，结束后尽量恢复位置。只在稳定消息 ID 足以支持时合并虚拟列表，不按正文去重。触顶不等于证明读全，仍显示完整性提醒。

## 4. 权限逐条说明

| manifest 项目 | 用途 | 不做什么 |
|---|---|---|
| `permissions: storage` | 显示偏好、自定义角色标签及独立 PDF 模式；Notion 开关/目标 ID；会话令牌或用户选择的本地令牌 | 不存对话正文、AI Cookie/token、诊断；不使用 storage.sync |
| `permissions: activeTab` | 点击图标后识别活动标签，向该页内容脚本发送读取请求 | 不取得所有网站权限，不做屏幕捕获或动态注入 |
| `optional_host_permissions: https://api.notion.com/*` | 设置页点击开启时通过 permissions.request 单独申请；只用于 Notion 官方 API | 默认不授予，不开就不请求；关闭时撤权 |
| `content_scripts.matches` | 在列明 AI 站点注册闲置读取器，支持站内无刷新跳转 | 不是 `<all_urls>`；Google/GitHub 保持路径收窄 |

没有 cookies、tabs、scripting、downloads、clipboardWrite、webRequest、declarativeNetRequest、全部网站访问权限。没有 background、main world、externally_connectable、web_accessible_resources 或远程更新配置。

`chrome.tabs.query/get/create/sendMessage` 的命名空间不等于申请 `tabs` 权限；当前页敏感信息由 activeTab 支持。下载用本地 Blob + `<a download>`；复制使用点击后的 Clipboard API，拒绝就提供手动复制框，不扩权。[Tabs 文档](https://developer.chrome.com/docs/extensions/reference/api/tabs)、[可选权限](https://developer.chrome.com/docs/extensions/reference/api/permissions)。

**指定站点的全站匹配也是访问能力。** Chrome 可能提示可以读取和更改这些网站；本代码只读取、转换、按需滚动 Claude / Gemini，没有修改网站的对话或请求。这不是“零权限”。

完整域名清单以 manifest 为准：claude.ai、chatgpt.com、gemini.google.com、grok.com、chat.deepseek.com、kimi.com、www.kimi.com、kimi.ai、www.kimi.ai、kimi.moonshot.cn、chat.qwen.ai、www.qianwen.com、tongyi.aliyun.com、www.doubao.com、yuanbao.tencent.com、www.perplexity.ai、copilot.microsoft.com、poe.com、aistudio.google.com、notebooklm.google.com、m365.cloud.microsoft；另加收窄后的 google.com、www.google.com、github.com。

## 5. Notion 设置和发送

先在 Notion 官方创建自己的 internal integration/内部连接，给它所需的读取、插入内容能力，并把**目标页面或数据库**授予它访问。官方步骤：[内部连接](https://developers.notion.com/guides/get-started/internal-connections)。本扩展不代建账号，也不索要你的 Notion 登录 Cookie。

点弹窗或预览页右上角的齿轮，展开“Notion 同步”。填写 token、目标类型和 ID；也接受可识别的 Notion 页面链接。点击“开启并保存”，由 Chrome 弹出对 api.notion.com 的可选授权。**保存设置本身没有调用 Notion API。**

令牌默认只在 chrome.storage.session；浏览器重启/重新加载扩展后可能要重填。勾“长期保存在本机”才写 storage.local，**不加密**，不要当作密码保险箱。两种存储都限制为 TRUSTED_CONTEXTS，不向网页内容脚本开放。关闭按钮先关开关，再清理两处令牌和撤销网站权限；清理失败会报错，不说成已完成。

可先点“检查目标（只读）”：打开独立页，再确认后才读取目标；不会创建页面，也不能证明真实写入能力。正常上传是预览点“发送到 Notion” → 独立页显示选中消息数及目标 → 点击“确认上传”。点击预览按钮本身不发网络。

正文只用预览页内存的一次性随机票据传给本扩展同步页，不写 URL/storage。请让预览页保持打开直到同步页取得数据；票据领取有效期 5 分钟，最多保留一个待领取快照。关闭预览清空票据。同步页一次操作创建一个新页面，不修改或覆盖已有内容，不做后台重试或双向同步。

数据库按官方数据源模型处理，固定使用 `Notion-Version: 2025-09-03`（明确固定的兼容版本，不称最新）。填写数据库 ID 时会读取其 data_sources；只有一个时自动使用，有多个必须填写目标数据源 ID，不随便取第一个。读取实际标题属性 ID，不硬编码中文列名或 Name。[官方迁移说明](https://developers.notion.com/guides/get-started/upgrade-guide-2025-09-03)。

富文本分片、代码/长段拆分、表格分组、批次限制；单次追加最多 100 个顶层块，并检查嵌套数量和字节预算。列表嵌套尽量以缩进表达，超长公式回退 LaTeX 文字；不承诺 Notion 与 Word 完全同版式。图片保留标注和可用原链接，不传 base64，不调用文件上传接口。

429/529 限流按 Retry-After 加有限退避，最多 4 次；等待过长则停止。非幂等创建/追加遇到超时、传输断开或其他结果不确定的服务端失败，不自动重复写入，保留已创建页面链接和确认进度。**取消/关闭只能停止后续请求，不能撤回服务器已接受的内容。** 结果不确定先查看目标再决定是否重新导出，不自动删掉部分页面。[请求限制与重试规则](https://developers.notion.com/reference/request-limits)。

## 6. 网络请求清单

### 两处真实 fetch

原创运行代码中只有下面两处，没有 XMLHttpRequest、WebSocket、EventSource、sendBeacon。行号对应 v0.5.0（两个网络文件与v0.4.3逐字节相同）；更可靠的定位是 NETWORK 注释。

- `lib/network.js` 第 61 行，`NETWORK-1`：AI 本站读取及同源图片。
- `sync/notion-api.mjs` 第 50 行，`NETWORK-NOTION-1`：仅启用并明确确认后的官方 Notion API。

KaTeX 中同名的 Parser.fetch() 只是取下一个 TeX token，不是浏览器 fetch；tests 中的模拟 fetch 不进入内容脚本，测试不联网。

### AI 本站出口

下面的请求均由固定分发表构造，不接受网页传来的任意请求。每次请求前后核对当前源对话；HTTPS、完全同源、`mode:'same-origin'`、`redirect:'error'`、`cache:'no-store'`。接口超时 22 秒；图片 12 秒。默认 credentials include，本站 blob 用 omit。失败不跟重定向、不加代理绕过。

| 调用文件 / kind | 方法、地址 | 用途 |
|---|---|---|
| extractors/claude.js / claudeConversation | GET `https://claude.ai/api/organizations/{orgId}/chat_conversations/{convId}?tree=True&rendering_mode=messages&render_all_tools=true` | 只读当前 Claude 普通聊天；orgId 来自本站可读 lastActiveOrg；Cowork 禁止调用 |
| extractors/chatgpt.js / chatgptSession | GET `https://chatgpt.com/api/auth/session` | 当前读取所需 accessToken，仅局部使用 |
| extractors/chatgpt.js / chatgptConversation | GET `https://chatgpt.com/backend-api/conversation/{id}` | 当前对话，Bearer 本站 token |
| extractors/grok.js / grokNodes | GET `https://grok.com/rest/app-chat/conversations/{id}/response-node` | 当前对话节点树 |
| extractors/grok.js / grokResponses | POST `https://grok.com/rest/app-chat/conversations/{id}/load-responses` | JSON responseIds 来自已确认分支 |
| extractors/deepseek.js / deepseekHistory | GET `https://chat.deepseek.com/api/v0/chat/history_messages?chat_session_id={id}&cache_version=0` | Bearer 来自本站 localStorage userToken.value |
| extractors/qwen.js / qwenChat | GET `https://chat.qwen.ai/api/v2/chats/{id}` | Bearer 来自本站 localStorage token；国内版不调用 |
| extractors/yuanbao.js / yuanbaoDetail | POST `https://yuanbao.tencent.com/api/user/agent/conversation/v1/detail` | JSON conversationId 为当前 ID |
| extractors/perplexity.js / perplexityThread | GET `https://www.perplexity.ai/rest/thread/{slug}` | 尝试读取当前线程，不构造未知参数 |
| extractors/copilot.js / copilotHistory | GET `https://copilot.microsoft.com/c/api/conversations/{id}/history?api-version=2` | 仅存在明确对话 ID 时尝试 |
| lib/images.js / image | GET 当前消息实际出现的完全同源 HTTPS 图片地址，或本站 blob 地址 | 只接受栅格 MIME 和预算范围；外域不请求 |

Authorization/Content-Type 是本次扩展自己发出请求的正常鉴权/格式字段，不是拦截修改网站请求。没有伪造 Origin、Referer、Cookie、其他扩展 ID 或 oai-device-id。

图片 MIME 在收到响应后才能检查，所以异常图片链接可能产生一次同源 GET；本版不保证任何网站的所有 GET 都没有副作用。不会执行返回 HTML。

Cowork 没有新增接口请求项。`extractors/claude-cowork.js` 本身不联网、不读 Cookie/localStorage/IndexedDB；只通过既有图片处理器尝试内嵌当前消息已出现的图片，同源条件和容量不变。滚动可能触发 Claude 网页自身的懒加载请求，本扩展不拦截、不修改它们。

### Notion 出口

只有独立同步页 `ui/notion.mjs` 在开关、可选权限、令牌、用户确认都满足后动态导入联网模块。每次请求都重新检查这些条件；关闭/撤权/修改配置会停止后续请求。

| sync/notion-api.mjs 中 kind | 方法、地址 | 用途 |
|---|---|---|
| page | GET `https://api.notion.com/v1/pages/{配置的页面ID}` | 确认目标页面存在、类型正确且可读 |
| database | GET `https://api.notion.com/v1/databases/{配置的数据库ID}` | 获取该库的 data_sources 清单 |
| source | GET `https://api.notion.com/v1/data_sources/{已确认的数据源ID}` | 读取实际标题字段 |
| create | POST `https://api.notion.com/v1/pages` | 只在明确目标下创建新存档，不更新已有页 |
| append | PATCH `https://api.notion.com/v1/blocks/{本次新建页面ID}/children` | 分批追加已选消息 |

固定 https://api.notion.com；credentials omit、redirect error、cache no-store、referrerPolicy no-referrer；只带 Authorization、Notion-Version、Content-Type。没有 Cookie、第三方服务、文件上传、搜索整个工作区或自动删除页面。响应最多 8 MiB，单次超时 25 秒。失败诊断不保存响应体或令牌。

### 零主动外连的部分

MD/TXT/JSON/复制/PDF/Word/PNG/公式渲染全部本地。预览、PDF 执行、弹窗、设置、自检页面的独立 meta CSP 均为 `connect-src 'none'`；扩展级 CSP 只为独立同步页预留 Notion 来源，不给预览联网。图片只允许本地/data/blob，字体不下载，脚本只允许扩展自身。

Claude / Gemini 滚动可能触发**网站自己原来的**懒加载和网站网络活动，不是扩展代理或请求改写。扩展不控制网站本身的遥测/CDN。用户主动点击“原对话”等外部链接属于正常导航，不是自动同步。

## 7. 第三方库、许可证与已知问题

唯一第三方运行库：**KaTeX 0.16.27，MIT**。没有新增 Word、ZIP、Markdown 或截图库；那些功能为本项目原生代码，没有 npm 安装过程。

本地文件 `vendor/katex.mjs`，许可证 `vendor/KaTeX-LICENSE.txt`。沿用第一批副本，来自制作环境 Gradio 6.5.1 的 `templates/frontend/assets/katex-XbL3y5x-.js` 独立模块；没有修改其内容，运行时自报版本 0.16.27。没有取得上游发布文件的逐字节相同性证据。

来源：[KaTeX 对应版本](https://github.com/KaTeX/KaTeX/tree/v0.16.27)、[许可证](https://github.com/KaTeX/KaTeX/blob/v0.16.27/LICENSE)、[Gradio 6.5.1](https://pypi.org/project/gradio/6.5.1/)。SHA-256：`35826b0d4b7ae160c1b76c6ba508ec698f255e314ea0e35e711c0cd291522c0d`。

**已知安全公告仍需披露：**[GHSA-238p-pmpm-9mq7](https://github.com/KaTeX/KaTeX/security/advisories/GHSA-238p-pmpm-9mq7) 涉及宿主已经发生原型污染时，旧版 KaTeX 的信任限制可能被绕过；0.18.2 为上游修复版。之前版本尝试取得官方 v0.18.2 发布资产但未成功；v0.5.0 沿用原库，**没有升级库，也没有把未取得的文件或版本写入清单**。

本版继续使用隔离离线预览、异常 Object.prototype 检查、无原型固定配置、trust:false、宏/尺寸限制和 MathML 结果白名单。检测到异常/公式错误就显示 LaTeX 原文；单个公式不使整页失败。这些是应用层缓解，**不是上游升级**，不等于第三方库已经没有漏洞，也不是第三方机构审计。公式模块只在本地预览 / PDF 执行环境，不在 AI 页面或 Notion 同步页执行。

使用 `output:'mathml'`，由浏览器与已有系统字体显示；没有附送任何字体文件，没有远程字体/CSS。[KaTeX 选项](https://katex.org/docs/options.html)。许可证保留原始法律文本，使用说明均中文。

## 8. 目录与最短审计路线

先看 `manifest.json → lib/network.js → sync/notion-api.mjs → sync/config.mjs → content.js → ui/preview.mjs → ui/render.mjs`，再看常用平台文件。

```text
manifest.json / content.js     权限、静态注册、按需读取、取消和回退
popup.html / ui/popup.js        识别、一键 MD/Word/复制、打开 PDF/预览、诊断
print.html / ui/print.mjs       PDF 自动读取/确认/渲染/系统打印
preview.html / ui/preview.mjs   选择和过滤、导出、内存票据
ui/selection.mjs               关键词查找、选区和撤销
ui/sample.mjs                  内置演示数据
ui/icons / ui/settings.css      图标、插画和设置页样式
options.html / ui/options.mjs   默认导出/角色设置；Notion 显式启用、令牌与撤权
notion.html / ui/notion.mjs     独立目标确认、上传进度、取消
lib/core.js                    URL/统一结构/分支/完整性评估/角色/本地时间/脱敏诊断
lib/history.js                 Claude 历史窗口合并（无请求、无常驻监听）
lib/network.js                 AI 本站唯一请求出口
lib/images.js / dom.js         图片读取、DOM 转 Markdown
lib/extractor-utils.js         第二档 API 共用纯解析辅助
extractors/*.js                每个平台独立；Claude 增加 Cowork 子模块
lib/markdown.js                原创 Markdown 子集解析
lib/document-nodes.js          统一块转文档结构
lib/zip.js                     原创 ZIP STORE/CRC32 写入
exporters/serialize.js         MD/TXT/JSON
exporters/pdf.mjs              PDF 独立内容模式与筛选统计
ui/pdf-document.mjs            PDF 正文与信息头共用排版
exporters/docx.js              原生 OOXML Word
exporters/png.mjs              本地长图及分段
sync/config.mjs                本地配置与可选权限，无网络
sync/blocks.mjs                统一文档转 Notion 块，无网络
sync/notion-api.mjs            唯一 Notion 请求出口
ui/render.mjs / style.css      安全渲染、明暗主题、打印
vendor/                       唯一本地库及许可证
tests/                       自检、原创模拟样例、测试结果
docs/                        数据格式、手测、测试报告、审查、变更
SHA256SUMS.txt                  全包文件哈希（除清单自身）
```

平台字段/DOM 改动通常只需改它自己的 extractor。接口地址变化还需改网络白名单及 README 清单；这是刻意保留的审计边界，不让平台模块随意联网。导出器不关心具体平台。没有剩余的“下一批”功能占位。

本版保留 `ui/source.js`：弹窗/预览/PDF 共用的本地来源核对。建议与 `ui/popup.js`、`content.js` 一起审计；没有 fetch。

## 9. 诊断、测试和真实边界

弹窗/预览均有“复制诊断信息”；Notion 设置/同步也有诊断按钮。内容只含扩展版本、平台、固定步骤、API/DOM/本地方式、成功失败、HTTP 状态、条数、白名单结构统计、白名单化堆栈；没有对话正文、标题、网址、对话 ID、Cookie、令牌或响应体。堆栈仅保留可识别扩展文件/行列号，不把原始异常字符串泄漏进去。

复制诊断仍会透露使用平台、时间、条数等基础元数据；由你决定是否发给别人，本扩展不自动发送。接口失败但 DOM 成功，仍显示可能缺失，不等于历史已补齐。先试一条短对话，再核对复杂/长对话。详见 `docs/MANUAL_TESTS.md`。

可选开发者命令，不是安装依赖：

```text
python tests/audit.py
node tests/node-tests.cjs
node tests/activation-tests.cjs
node tests/claude-api-tests.cjs
node tests/source-integration.cjs
node tests/notion-tests.mjs
```

浏览器“离线自检”运行 tests/offline.html，使用原创虚构样例。修改源码后旧哈希不一致是正常提醒；不要不看代码就重建清单冒充原包。SHA256SUMS 验证一致性，不单独证明作者身份或没有漏洞。


### 当前最短复核路线

先核对 `manifest.json` 没有新增必需权限，再读 `ui/source.js`、`ui/popup.js` 和 `content.js` 的实时核对；历史与完整性部分读 `extractors/claude.js` 的 ROOTS/parse/dom、`lib/history.js`、`lib/core.js` 的 captureAssessment，最后读 `ui/common.js` 的 confirmPartial 和三个导出入口。网络出口仍然只有原来的两个 fetch，地址未为这次修复增设其他站点。

点弹窗“更多”中的“离线自检”可跑 **175 项**。`tests/claude-api-tests.cjs` 另有 6 项贯通模拟；`tests/cowork_ui_regression.py` 验证真实内容脚本与合成 Cowork DOM、消息通道、MD/Word/PDF 共17项。可选的 `tests/browser_harness.py` / `tests/ui_regression.py` 在已经具有 Python Playwright 和 Chromium 的开发环境复跑合成 UI，用到的是模拟权限/剪贴板/打印，不是 Chrome 扩展真实来源验收。它们不是安装依赖，不要求普通用户安装这些工具。
