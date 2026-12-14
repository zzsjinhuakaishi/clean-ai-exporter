# v0.4.3 测试报告

执行日期：2026-10-08。基于已交付 v0.4.2 完整包制作。修复 Cowork 路径拒绝、增加独立 DOM 读取、保留 PDF 阅读模式，不把路径测试或合成网页测试冒称为用户实际账号验收。

## 实际执行结果

| 检查 | 结果 | 实际覆盖 |
|---|---:|---|
| 浏览器离线自检 | 157 / 157 | 原132项复跑；新增25项 Cowork 路由、角色、过程分离、列表合并、未知结构、空DOM、导航/取消与PDF |
| Cowork 实际源码 + 合成 DOM 集成 | 17 / 17 | 从首页改址，无重新注入；真实内容模块 PROBE/EXTRACT/规范化；MD、Word、PDF入口，缺失确认，零普通聊天API/凭据读取 |
| 来源识别合成界面 | 14 / 14 | 源码页、旧地址快照、版本错配、有限重试、重新识别、错误信息 |
| PDF 专项合成界面 | 27 / 27 | v0.4.2 独立阅读默认、旧偏好、思考/工具筛选、所选消息、打印副本、快捷键与缺失确认 |
| 一键/预览/设置合成界面 | 28 / 28 | MD、Word、复制、PNG、PDF执行页、角色设置、缺失确认和关闭取消 |
| 普通聊天来源到读取链模拟 | 9 / 9 | 真实模块、模拟HTTP/Chrome通道，普通Claude100条及版本/导航/预检边界 |
| Claude 普通聊天 API 回归 | 6 / 6 | 根标记、父链错误、截断、空消息、sender与导航；不是Cowork接口测试 |
| 请求与内容通道回归 | 12 / 12 | 同源/容量/错误脱敏/统一数据/内部消息限制 |
| 17站闲置注册与改址 | 17 / 17 | 新Claude脚本组及其余16组加载时零DOM/凭据/网络活动；probe为测试桩 |
| Notion 网络/状态回归 | 18 / 18 | 默认关闭、可选权限、令牌、目标、分批和失败重试，全部模拟 |
| JS/Python 语法 | 64 / 64 | 实际执行 node --check 和 Python compile，不创建安装依赖 |
| 静态权限、资源、网络出口与哈希 | 106 / 106 | 版本、17平台匹配、Cowork分派/普通接口防混用、无额外API/凭据、原有安全检查与包内哈希 |

结果文件均在 `tests/results/`，测试组之间有交叉，不相加成安全认证或独立问题数量。`root-comparison.json` 是以前版本的根标记比较记录，本轮未重新执行。历史测试报告按版本另存。

## Cowork 具体验证

离线样例涵盖 `cowork`/`local_sessions`/`cowork_sessions` 与两个任务前缀，拒绝错误协议、错误主机、过宽路径、任意任务ID、源码页直接读取。源码里的UUID v8任务标记走DOM，普通chat UUID保留API。网络出口对Cowork误调用普通chat API直接抛BAD_ENDPOINT，不发出请求。

DOM样例覆盖显式角色属性、UserMessage/AssistantMessage组件、作者标签、共享外层容器、工具内部嵌套消息、侧栏/文件预览排除、折叠思考、工具记录、原文中恰好相同的摘要句、同一turn的多条回复和重复ID。没有按文本去重或猜测缺失作者。单独明确标记的Artifact折叠控件不被推断成思考。

100条虚拟列表一次只挂载附近的少量节点，自动向上/下扫后完整保留双方各50条，开头和末尾标记均在；只有样例明确提供全局位置/总数、两端和序列一致时才称已核对完整。没有总数、未知消息行、ID冲突、预算耗尽等情况保留待确认；空正文返回独立COWORK_NO_DOM，不再伪装成不支持路由。

Cowork集成测试在Chromium中加载**manifest列出的完整Claude内容脚本组**，页面DOM为原创样例，location和Chrome消息为明确测试对象。由真正的PROBE/EXTRACT产生4条统一消息（双方各2条）后，再把同一结果交给弹窗与打印页。读取期间Cookie/localStorage读取数为0，普通聊天接口和其他fetch调用数为0（此样例无远程图片）。诊断保留Cowork类别和数字，不含标题、正文或任务/消息ID。切换任务后请求被NAVIGATED阻止。

弹窗实际触发MD与Word生成；打印页在明确批准“只取到4条，可能不完整”后才调用测试打印桩。即使旧偏好同时开启工具/思考，PDF文档DOM也没有工具/思考标记，用户正文、AI正文、角色、表格、代码、LaTeX渲染和末尾回复均保留。

## 输出与视觉检查

生成了Cowork集成样例的真实Markdown与Word Blob并读取字节核对。Word经LibreOffice渲染为2页，逐页查看中文、标签、表格、代码及空行、LaTeX、引用和末尾回复；工具/思考因Word样例选项开启而保留。没有将Word转换PDF当作Chrome打印验收。

查看了Cowork弹窗和打印媒体截图。弹窗版本为0.4.3，明确说明Cowork用DOM补读；打印媒体中没有思考/工具区块，正文与缺失提醒仍在。这里是本地源码的print media截图，不是实际系统打印保存的PDF分页截图。

## 变更和边界

manifest权限、optional_host_permissions、17组匹配、CSP均与v0.4.2相同；只有Claude组增加本地Cowork脚本。全部导出器、PDF筛选/排版、样式、其他16个平台extractor、历史合并算法、图片处理器、Notion模块和vendor都未改。运行代码变更限于版本/路由分派、Cowork DOM适配、Claude DOM读取可复用的参数、诊断/弹窗说明与网络防混用检查。逐文件对照见 `package-scope.json`。

没有包装用户真实网页源码、截图、任务ID、正文或凭据。第三方库仍为已披露的KaTeX0.16.27及原有应用层缓解；本轮没有库升级，未把历史风险写成已修复。

## 环境及未完成项

Chromium 144.0.7559.96，Debian 13；Node22.16.0，Python3.13.5。沿用制作环境的管理员限制和about:blank合成测试方式，未更改策略、未尝试绕过。加载本地HTML/CSS/JS，测试模块相对导入转换为内存data URL；扩展权限、跨标签Chrome通道、打印、剪贴板和下载为模拟对象。生产CSP做源码/配置核对，合成页不假装拥有chrome-extension来源。

**未完成：用户真实Cowork任务DOM/所有折叠组件的兼容验收、真实账号历史完整性、实际扩展安装及权限/跨页端到端行为、Chrome系统打印/下载/剪贴板、Notion真实写入、Microsoft Word/WPS客户端。** 这次解决可复现的路径与读取分派缺口，不能声称已在用户这条任务中导出了全部正文。

## 复跑

用户只需弹窗“离线自检”，应为157 / 157，不碰真实账号。开发者环境可运行（这些不是安装依赖）：

```text
node tests/node-tests.cjs
node tests/claude-api-tests.cjs
node tests/source-integration.cjs
node tests/activation-tests.cjs
node tests/notion-tests.mjs
python -B tests/browser_harness.py
python -B tests/cowork_ui_regression.py
python -B tests/source_ui_regression.py
python -B tests/pdf_ui_regression.py
python -B tests/ui_regression.py
python -B tests/audit.py
```

浏览器测试需要已有Python Playwright与Chromium。可用环境变量 `CLEAN_AI_QA_DIR` 指定测试输出目录；省略则创建临时目录。真实页面的测试清单另见 `MANUAL_TESTS.md`。
