export function demoConversation(){
  // 自行编写的虚构数据，不来自用户对话或网站账户。
  const pixel='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZ1cAAAAASUVORK5CYII=';
  return {platform:'离线演示',title:'把一次好对话，留成自己的文件',url:'https://chatgpt.com/c/offline-demo',exportedAt:'2026-09-23T05:00:00.000Z',messages:[
    {role:'user',time:'2026-09-23T04:58:00.000Z',blocks:[{type:'text',text:'请用中文演示：**标题、列表、代码、表格和数学公式**。\n\n导出时我只想保留自己勾选的消息。'}]},
    {role:'assistant',model:'演示模型（虚构）',blocks:[
      {type:'thinking',text:'这是一段虚构的思考示例，只用于验证“包含思考过程”开关。实际网站没有返回的思考不会被补写。'},
      {type:'text',text:'## 先把重要的内容留下\n\n完整不等于全部都要带走。先选消息，再选格式。\n\n- **Markdown**：方便归档，也方便继续编辑。\n  - 保留代码语言和 LaTeX 原文。\n  - 中文文件名正常保存。\n- **PDF**：适合阅读、分享和打印。\n\n> 数据先留在自己手里，工具只做必要的事。\n\n### 格式对照\n\n| 格式 | 可以保留什么 | 适合用途 |\n| --- | --- | --- |\n| Markdown | 标题、粗体、表格、代码、公式原文 | 长期整理 |\n| 纯文本 | 内容和基本层次 | 快速检索 |\n| JSON | 统一结构、角色、内容块 | 再处理 |\n| PDF | 本地排版和公式 | 阅读与打印 |\n\n### 一个小公式\n\n行内公式：$E=mc^2$。下面是独立公式：\n\n$$\n\\int_0^1 x^2\\,dx = \\frac{1}{3}\n$$\n\n这条公式故意写错，用来测试回退：$\\notARealCommand{a}$。'},
      {type:'code',language:'javascript',text:'const messages = conversation.messages.filter((_, index) => selected.has(index));\nconsole.log(`已选择 ${messages.length} 条消息`);\n// 中文、反引号和 <script> 都只是文本，不会执行。'},
      {type:'artifact',title:'一个只在导出文件里保留源码的 Artifact',language:'html',text:'<!doctype html>\n<h1>你好，世界</h1>\n<p>这里展示的是源码，不会作为网页执行。</p>'},
      {type:'tool',name:'虚构工具结果',phase:'result',text:'{"ok": true, "说明": "用于测试开关，不是真实工具调用"}'},
      {type:'image',alt:'外部图片占位演示（不会自动请求）',url:'https://example.com/example-image.png'},
      {type:'image',alt:'内嵌像素图片测试',dataUrl:pixel}
    ]},
    {role:'user',blocks:[{type:'text',text:'这条消息也可以单独取消勾选。把“用户 / 平台名”标注关掉，不会修改 JSON 必需的 role 字段。'}]},
    {role:'assistant',blocks:[{type:'text',text:'### 本地预览的安全边界\n\n下面这些内容只会显示，不会执行：\n\n<script>alert("不应执行")</script>\n\n[危险协议测试](javascript:alert(1))\n\n1. 在左侧调整字号。\n2. 选择浅色或深色。\n3. 点击“打印 / 另存为 PDF”。\n\n这份演示不代表真实网站接口已验证通过。'}]}
  ]};
}
