<p align="center"><img src="ui/icons/mark-128.png" width="60" alt=""></p>

<h1 align="center">Clean AI Exporter · 净导出</h1>

<p align="center"><strong>Export chats from 17 AI sites to PDF, Word and Markdown.</strong><br>
Free and open source. No exporter account, subscription or paid formats.<br>
支持 17 个 AI 平台的网页对话导出，插件免费，无需注册或开通会员。</p>

<p align="center">
  <a href="https://github.com/dgkhoi6272-crypto/clean-ai-exporter/archive/refs/heads/main.zip"><strong>Download ZIP · 下载插件</strong></a>　·　
  <a href="GUIDE.md">图解上手</a>　·　
  <a href="README.zh-CN.md">中文详细说明</a>　·　
  <a href="#install-in-chrome">Install</a>　·　
  <a href="https://github.com/dgkhoi6272-crypto/clean-ai-exporter/issues">Report a problem</a>
</p>

Sometimes you only want two answers and a table from the middle of a long chat. Pick them in the preview and export one document in conversation order. For a full thread, choose a format straight from the toolbar.

<p align="center">
  <img src="docs/screens/popup.png" width="44%" alt="Toolbar with shortcuts for Markdown, PDF, Word and copying">
  <img src="docs/screens/partial.png" width="44%" alt="A warning that only three messages were found, with options to cancel or continue">
</p>

**A check before you save.** Some chat pages show only part of the history. When the extension detects that it cannot verify coverage, it shows how many messages it found. Cancel to try again or save the available messages with a warning. This check cannot catch every omission.

## Install in Chrome

1. [Download the ZIP](https://github.com/dgkhoi6272-crypto/clean-ai-exporter/archive/refs/heads/main.zip), unzip it and keep the folder on your computer.
2. Open `chrome://extensions`, turn on **Developer mode** and click **Load unpacked**. Select the folder that directly contains `manifest.json`.
3. Refresh any open chat tabs. Pin **净导出** in Chrome, open a conversation and click the extension.

The interface is in Simplified Chinese. Choose **更多 → 使用手册** (More → User guide) for an offline, step-by-step walkthrough with pause, slow playback and zoom.

**交给另一个 AI 继续做**　点「更多 → 使用手册 → 交给 AI」，选几条消息导出，复制交接指令。也可以在解压目录直接打开 `manual/index.html`。

 To try it without opening a private conversation, choose **更多 → 离线演示** (More → Offline demo). The screenshots use sample messages.

**中文安装**　解压后打开 `chrome://extensions`，开启「开发者模式」，点击「加载已解压的扩展程序」或「加载未打包的扩展程序」，选中直接含有 `manifest.json` 的目录。刷新已打开的对话页，点击工具栏上的「净导出」即可。请保留解压目录。

## Choose what goes into the file

| Goal | What to click |
| --- | --- |
| Save a readable PDF | **导出 PDF** → **Save as PDF** in the print dialog. The reading layout leaves out tool logs and reasoning summaries by default. |
| Edit in Word or keep Markdown | **导出 Word** for a real `.docx` file or **导出 Markdown** for `.md`. Keep the popup open until the download starts. |
| Keep selected replies | **打开导出预览** → **只选回答** for answers only. Use Shift to select a range or search and click **仅选匹配** to keep the matches. |
| Archive, share or reuse | The preview also saves TXT, JSON and long PNG images. Use **复制全文** to copy the thread. |

![Offline preview showing four selected replies and a reading plan with a table](docs/screens/preview.png)

## Supported sites

| | Web interfaces |
| --- | --- |
| AI chat | ChatGPT, Claude (including Cowork), Gemini, Grok, DeepSeek, Kimi, Qwen, Doubao, Tencent Yuanbao |
| Research and search | Perplexity, Google AI Studio, NotebookLM, Google Search AI Mode |
| More assistants | Microsoft Copilot, Microsoft 365 Copilot, GitHub Copilot, Poe |

Version 0.5.0 contains adapters for all 17 sites. Site layouts change and live coverage varies. You still need access to the original chat. See [supported URLs and extraction methods](README.zh-CN.md#3-平台覆盖和实际采用的方法) and the [manual test checklist](docs/MANUAL_TESTS.md).

## Privacy and permissions

- Chrome requests access to supported sites so the extension can read the conversation when you ask. Some adapters request the thread from the same site using your existing session.
- Local exports are built in the browser. The extension runs without an exporter server or analytics. Notion sync is optional, off by default and requires a separate confirmation before upload.
- Review the [manifest](manifest.json), [network requests](README.zh-CN.md#6-网络请求清单) and [bundled KaTeX version and known advisory](README.zh-CN.md#7-第三方库许可证与已知问题).

## Test and contribute

There is no build step. Open **更多 → 离线自检** for the browser checks. Run the following from the repository root for the file audit and fixture tests.

```sh
python3 tests/audit.py
node tests/node-tests.cjs
node tests/claude-api-tests.cjs
node tests/activation-tests.cjs
node tests/notion-tests.mjs
node tests/source-integration.cjs
```

For an additional offline browser check with the page’s content security policy enabled, install Python Playwright and its Chromium browser, then run `python3 tests/check_offline_csp.py`.

Found a missing message? [Open an issue](https://github.com/dgkhoi6272-crypto/clean-ai-exporter/issues/new) with the site, browser version, file format, expected and actual message counts, and steps using a fictional example. Leave out chat links, private messages, cookies and tokens.

[Changes](docs/CHANGELOG.md) · [Test report](docs/TEST_REPORT.md) · [Data format](docs/DATA_FORMAT.md) · [MIT license](LICENSE.txt) · [KaTeX license](vendor/KaTeX-LICENSE.txt)
