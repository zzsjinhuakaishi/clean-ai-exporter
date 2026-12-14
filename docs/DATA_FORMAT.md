# 统一数据格式

平台读取器只交出标题和规范化前的消息；`lib/core.js` 的 normalize 固定出口格式，删除内部 DOM 引用及未允许的字段。导出器只接收下列格式。

```json
{
  "platform": "Claude",
  "title": "一条中文对话",
  "url": "https://claude.ai/chat/example-id",
  "exportedAt": "2026-09-23T05:00:00.000Z",
  "messages": [
    {
      "role": "assistant",
      "model": "接口实际返回的模型名称",
      "time": "2026-09-23T04:59:00.000Z",
      "blocks": [
        { "type": "text", "text": "## 标题\n\n正文 **粗体** 与 $x^2$。" },
        { "type": "thinking", "text": "平台实际提供的思考文字。" },
        { "type": "code", "language": "python", "text": "print('你好')" },
        { "type": "image", "alt": "示例图", "url": "https://claude.ai/example.png", "note": "[图片] 未内嵌" },
        { "type": "tool", "name": "工具名称", "phase": "result", "text": "工具返回的文字或 JSON 字符串" },
        { "type": "artifact", "title": "演示文件", "language": "html", "text": "<h1>你好</h1>" }
      ]
    }
  ]
}
```

示例地址/模型不是实测数据。model/time 没取到就省略，不根据页面印象编造。数字时间仅在接口明确返回数值时按秒/毫秒转换；无法解析的值不编造时间。

`text` 是 Markdown；`thinking` 也可含 Markdown；`code` 与 `artifact` 的 text 为原文，不当 HTML 执行。`tool` 的 text 是只读详情，phase 可为 call/result。图片有 dataUrl 时可内嵌，sourceRef 可保存 file-service 等不透明原始引用，**不会把引用自动当作地址请求**。图片 URL 缺失时保留占位。

勾选先按消息下标筛选，再按 thinking/tool 开关筛选 blocks。选中的消息即使所有块被关闭，仍保留该消息记录和空 blocks；人类阅读格式用提示文字表示，不改变消息数。role 开关只影响 MD/TXT/PDF/Word/PNG/Notion 的角色标签，JSON 始终保留 role，否则就不符合统一格式。

诊断是另一个对象，不混入 JSON 对话格式。未选消息不出现在任何导出内容里。导出 JSON 是筛选后的统一结构，不包含所有原始 API 字段，也不是服务器响应备份。

## v0.3.0 的新增导出

`lib/document-nodes.js` 将统一结构转为文档节点，Word 和 Notion 共用语义解析；PNG 绘制经过选择和过滤的预览。都不重新请求网站。`A.Word.generate` 接收已筛选的统一结构，调用方应先使用 `A.select`。

Notion 的目标 ID、令牌、授权状态不进入对话结构。预览用一次性票据传递内存中的筛选快照；URL 只有随机票据，不包含正文。上传结果/部分进度在独立同步页，不混入导出 JSON。Notion 转换会因官方块长度限制拆分段落，Word/PNG 不套用该限制。

DOM-only 且没有固定线程 ID 的平台仅有当前页面的规范化 URL；exportedAt 是本次读取时刻，不是消息创建时间，不证明整条历史完整。


## v0.4.0 完整性与显示信息（不破坏统一 JSON）

EXTRACT 的运行时返回包新增 `completeness`：status（verified / partial / unknown）、method、count、userCount、assistantCount、expectedCount（可空）、needsConfirmation、notice。它是读取流程的状态，不塞进 conversation 的统一字段；也不保存到 storage。诊断只记录固定白名单的数量/布尔值，不含原始树、ID 或正文。

verified 的含义是本次读取在已实现的检查范围内通过，不是对服务器绝无遗漏的外部证明。Claude API 检查当前叶与精确根路径及截断标记；DOM 需要明确总数、全局位置、两端、连续窗口和未改变内容；没有总数则 unknown。

机器可读 JSON 的 exportedAt 仍为 ISO；人类文档的信息头用本地时间及 UTC 偏移、实际选中消息条数。角色标签是显示选项 userLabel / assistantLabel；不能替换 user / assistant 枚举。若自定义 AI 标签为空，使用平台名。模型仅在该条消息确有可用 model 时附加；Claude 对话级当前 model 不推断为全部历史 model。

批准导出部分内容时，captureNotice 只用于这次序列化/排版，不作为偏好持久化。JSON 原格式没有额外文字信息头，导出前照样必须确认。


## v0.4.2 PDF 阅读模式

统一数据结构不变。`exporters/pdf.mjs` 在本地创建独立副本：阅读版去掉 thinking/tool，保留正文/代码/图片/Artifact；过滤后空回合不排版。`stats` 只在本地用于说明已选条数、PDF 条数及省略数，不写进统一 JSON、不发网络。`preferences.pdfMode` 可为 reading（缺失时默认）或 custom（沿用通用思考/工具偏好）。PDF 的原始输入不被修改。


## v0.4.3 内部路由子类型

仅在内部路由/消息通道中，Claude 增加 `surface: "chat" | "cowork"`。Cowork 的 `domOnly` 为 true，独立选择读取器；扫描期间的身份比较包含 surface，避免页面切换后继续混读。对外 JSON 统一结构、platform（Claude）和 role 字段不变，路径子类型不塞入用户正文。
