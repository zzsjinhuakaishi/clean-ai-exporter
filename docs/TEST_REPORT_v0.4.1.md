# v0.4.1 测试报告

执行日期：2026-10-07。结果文件位于 `tests/results/`。以下为实际源码的离线/模拟检查，**不是用户账号或真实扩展安装的验收**。

## 本次实跑结果

| 检查 | 结果 | 覆盖 |
|---|---:|---|
| 浏览器离线自检 | 114 / 114 | 前版96项全部复跑；新增18项地址/源码页/实时来源/版本/导航/隐私/范围限制测试 |
| 新来源到 Claude 完整链 | 9 / 9 | 实际 Source、Content、Claude 网络与解析模块分上下文执行；HTTP和Chrome消息传输模拟；100条用户/AI各50；预检失败不阻断API；会话/版本绑定；残缺确认状态 |
| 本轮弹窗来源合成 UI | 14 / 14 | 首页路径快照误判修复；一键MD；源码页专用提示与正常页按钮；零探测边界；版本错配；重新识别；每次操作重核当前会话；有限重试 |
| 原一键/预览/设置/PDF合成 UI | 28 / 28 | MD、Word、复制、打印执行页；全部残缺确认出口；默认/自定义角色；本地时间与条数；关闭取消；PNG本地生成 |
| 原 Claude 完整读取链 | 6 / 6 | 合法占位根与100条、缺父节点退DOM、truncated和空消息、PDF sender、导航变化 |
| 原请求/权限/回退 | 12 / 12 | 同源请求、大小限制、HTTP错误脱敏、外部sender拒绝、统一结构 |
| 闲置注册与站内改址 | 17 / 17 | 按manifest17组加载；初始化无DOM/凭据/网络/定时器副作用；调用时探测。数量探测为桩 |
| Notion请求与状态 | 18 / 18 | 默认关闭、授权、令牌、固定目标、分批、限流、不确定写入停止等模拟回归 |
| 静态权限/资源/出口/哈希 | 87 / 87 | 保留原检查，加来源校验、版本、有限重试、没有打包用户HTML等检查 |
| JavaScript/Python语法 | 56 / 56 | JS/MJS/CJS执行node --check；Python使用compile做语法检查 |

分组存在交叉覆盖，不相加宣传为独立安全认证分数。测试脚本和样例均在包内，不需安装npm，不是正常安装扩展的依赖。

## 来自本轮真实材料的核对

v0.4.0 ZIP 的 CRC 与全部哈希核对通过。实际执行原路由函数，用户给出的正常 HTTPS /chat/UUID 地址返回有效路由；view-source 不是普通执行页。

用户给出的初始HTML里 #root、#portal-root 都为空，未包含已渲染消息；网站自身启动代码识别标准 /chat/UUID。没有执行该HTML、下载它引用的资源或读取用户登录会话。没有把HTML放入扩展。

确认的旧代码缺陷：popup先以tabs.query中的路径作结论，未匹配就不询问页面模块；因此“标签信息仍是/new、网页实际已在/chat”的受控情景在旧流程被拒绝。新流程用真实网页模块PROBE再确认，完整链模拟最终获得100条。**该情景用于验证修复，不构成用户截图当时的浏览器状态实证。** 完整证据边界见 SOURCE_FINDINGS.md。

`tests/results/root-comparison.json` 是之前v0.3.0与v0.4.0的占位根对比历史记录，本轮未把它改称v0.4.1新发现。此轮重新跑了对应解析和完整链回归。

## 文件与界面检查

弹窗实际源码生成的Markdown、Word Blob已核对；Word样例渲染2页并逐页查看，保留标题、双方角色、思考/正文边界、表格、代码空行、中文与LaTeX。没有修改导出器以凑测试结果。

查看正常弹窗与源码页状态在390像素宽度下的完整截图；识别/恢复按钮、禁用状态、中文报错可见，无重叠。原合成UI也重新生成深色所选PNG并核对内容；本次没有修改长图分段算法，未把历史长分段验证冒充新增测试。

## 环境和未完成的验证

Chromium 144.0.7559.96，Debian 13。已读取到本环境的管理员策略：禁止安装扩展、外部导航、系统打印、下载等；未修改或绕过。浏览器测试在about:blank合成页面运行真正HTML/CSS/JS，Chrome API/剪贴板/下载/系统打印使用明确模拟；ES模块相对地址仅在测试内改为内存data URL。合成页没有实际扩展来源与生产CSP，生产CSP由静态核对检查。

因此未完成：用户真实Chrome中的新版安装、真正跨标签消息/权限/保存/打印、用户长Claude线程的读取复测、其他网站登录读取、真实Notion写入、Microsoft Word/WPS桌面客户端。不会把模拟成功写成这些已验收。

KaTeX仍为原0.16.27副本和既有应用层缓解；此轮没有升级或新增下载尝试。已披露限制保留在README及安全说明。

## 复跑

普通用户：弹窗“离线自检”，当前应显示114 / 114。

开发者（均不访问真实账号）：

```text
node tests/source-integration.cjs
node tests/claude-api-tests.cjs
node tests/node-tests.cjs
node tests/activation-tests.cjs
node tests/notion-tests.mjs
python -B tests/audit.py
```

已有Python Playwright和Chromium的环境还可执行：

```text
python -B tests/browser_harness.py
python -B tests/source_ui_regression.py
python -B tests/ui_regression.py
```

这些测试文件不注入AI网站，不在正常扩展运行时自动执行。QA产物放临时目录，不打包用户网页源码或字体。
