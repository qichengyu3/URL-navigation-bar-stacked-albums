import crypto from 'crypto';
import * as cheerio from 'cheerio';

/**
 * 服务端 HTML 白名单消毒（用于 SEO 直出页渲染 Markdown 后的输出）。
 *
 * 背景：marked 输出的是原始 HTML，若文章正文里出现 <script>、<img onerror> 等，
 * 直出页会原样输出造成存储型 XSS（SEC-12）。前端详情页已有 DOMPurify，
 * 这里用同一套白名单思路做服务端兜底：保留正常排版标签，删除脚本/事件/危险协议。
 */

const ALLOWED_TAGS = new Set([
  'p', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'strong', 'b', 'em', 'i', 'u', 's', 'del', 'ins', 'mark', 'small', 'sub', 'sup',
  'blockquote', 'ul', 'ol', 'li', 'dl', 'dt', 'dd',
  'a', 'img', 'figure', 'figcaption',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
  'code', 'pre', 'kbd', 'span', 'div', 'details', 'summary'
]);

// 这些标签连同内部内容一起删除（脚本、样式、嵌入对象、表单控件等）
const DROP_CONTENT_TAGS = new Set([
  'script', 'style', 'iframe', 'frame', 'frameset', 'object', 'embed', 'applet',
  'svg', 'math', 'template', 'noscript', 'link', 'meta', 'base', 'form', 'input',
  'button', 'textarea', 'select', 'option', 'audio', 'video', 'canvas', 'portal', 'source', 'track'
]);

const ALLOWED_ATTRS = {
  a: ['href', 'title', 'target', 'rel'],
  img: ['src', 'alt', 'title', 'width', 'height', 'loading'],
  th: ['colspan', 'rowspan', 'align'],
  td: ['colspan', 'rowspan', 'align'],
  ol: ['start'],
  li: ['value']
};

/** 只放行 http(s)、mailto（仅链接）、站内相对路径与锚点 */
function safeUrl(value, { allowMailto = false } = {}) {
  const v = String(value ?? '').trim();
  if (!v) return '';
  if (v.startsWith('#')) return v;
  if (v.startsWith('/') && !v.startsWith('//')) return v;
  if (v.startsWith('//')) return '';
  try {
    const u = new URL(v);
    if (u.protocol === 'http:' || u.protocol === 'https:') return v;
    if (allowMailto && u.protocol === 'mailto:') return v;
  } catch {
    // 相对路径（如 images/a.png）也允许
    if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) return v;
  }
  return '';
}

export function sanitizeHtml(html) {
  const raw = String(html ?? '');
  if (!raw) return '';
  // 随机标签名包裹，避免正文里的闭合标签把根节点提前闭合导致逃逸
  const rootTag = `x-san-${crypto.randomBytes(6).toString('hex')}`;
  const $ = cheerio.load(`<${rootTag}>${raw}</${rootTag}>`, null, false);
  const $root = $(rootTag).first();

  $root.find('*').each((_, el) => {
    const tag = el.tagName ? el.tagName.toLowerCase() : '';
    if (DROP_CONTENT_TAGS.has(tag)) {
      $(el).remove();
      return;
    }
    if (!ALLOWED_TAGS.has(tag)) {
      // 不在白名单的普通标签：去壳保留文字内容
      $(el).replaceWith($(el).contents());
      return;
    }

    const attrs = { ...el.attribs };
    for (const name of Object.keys(attrs)) {
      const lower = name.toLowerCase();
      const value = attrs[name];

      if (
        lower.startsWith('on') ||
        ['style', 'srcdoc', 'formaction', 'xlink:href', 'srcset', 'action', 'background', 'poster'].includes(lower)
      ) {
        $(el).removeAttr(name);
        continue;
      }

      if (lower === 'href' || lower === 'src') {
        const safe = safeUrl(value, { allowMailto: lower === 'href' });
        if (safe) $(el).attr(lower, safe);
        else $(el).removeAttr(name);
        continue;
      }

      if (lower === 'class') {
        if (tag === 'code' || tag === 'pre') {
          const kept = String(value)
            .split(/\s+/)
            .filter((c) => /^language-[a-z0-9_+-]+$/i.test(c))
            .slice(0, 2)
            .join(' ');
          if (kept) $(el).attr('class', kept);
          else $(el).removeAttr('class');
        } else {
          $(el).removeAttr(name);
        }
        continue;
      }

      const allowed = ALLOWED_ATTRS[tag] || [];
      if (!allowed.includes(lower)) {
        $(el).removeAttr(name);
        continue;
      }

      if ((lower === 'width' || lower === 'height') && !/^\d{1,4}%?$/.test(String(value).trim())) {
        $(el).removeAttr(name);
      } else if (lower === 'colspan' || lower === 'rowspan' || lower === 'start' || lower === 'value') {
        if (!/^\d{1,4}$/.test(String(value).trim())) $(el).removeAttr(name);
      } else if (lower === 'align' && !['left', 'center', 'right'].includes(String(value).toLowerCase())) {
        $(el).removeAttr(name);
      } else if (lower === 'loading' && !['lazy', 'eager'].includes(String(value).toLowerCase())) {
        $(el).removeAttr(name);
      } else if (lower === 'target' && !['_blank', '_self'].includes(String(value))) {
        $(el).removeAttr(name);
      }
    }

    if (tag === 'a' && $(el).attr('target') === '_blank') {
      $(el).attr('rel', 'noopener noreferrer');
    }
  });

  return $root.html() || '';
}
