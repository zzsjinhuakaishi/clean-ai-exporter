/* PDF 独立排版：一键打印与预览打印共用。不将工具详情通过 CSS 隐藏后留在 PDF 中。 */
import {messageBody} from './render.mjs';
const A = globalThis.CleanAI;
const element = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};

export function renderPDFDocument(target, prepared, {captureNotice = '', prefix = ''} = {}) {
  const {conversation: c, options} = prepared;
  target.classList.toggle('no-roles', !options.includeRoles);
  target.classList.toggle('reading-document', options.pdfMode === 'reading');
  const header = element('header', 'document-header');
  const kicker = element('p', 'document-kicker', '对话存档');
  kicker.id = prefix + 'document-platform';
  const title = element('h1', '', c.title); title.id = prefix + 'document-title';
  const meta = element('p', 'document-meta',
    `平台：${c.platform} · 导出时间：${A.localTime(c.exportedAt)} · 消息条数：${c.messages.length}`);
  meta.id = prefix + 'document-meta';
  const url = A.safeURL(c.url);
  if (url) {
    const link = element('a', '', '原对话');
    link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer';
    meta.append(' · ', link);
  }
  const note = element('p', 'print-note', captureNotice);
  note.id = prefix + 'print-note'; note.hidden = !captureNotice;
  header.append(kicker, title, meta, note);
  const messages = element('div'); messages.id = prefix + 'messages';
  for (const message of c.messages) {
    const card = element('section', 'message');
    if (options.includeRoles) {
      const heading = element('header', 'message-header');
      heading.append(element('span', 'message-role ' + message.role, A.roleLabel(message, c, options)));
      // 阅读版省去每条消息的技术时间戳；导出时间仍保留在信息头。
      if (!options.readingPDF && message.time) heading.append(element('span', 'message-details', A.localTime(message.time)));
      card.append(heading);
    }
    card.append(messageBody(message, options)); messages.append(card);
  }
  target.replaceChildren(header, messages); target.hidden = false;
}

export function renderPrintBlocked(target, reason) {
  const heading = element('h1', '', '尚未准备可打印的对话');
  const text = element('p', '', reason);
  target.replaceChildren(heading, text); target.hidden = false;
}
