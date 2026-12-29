/**
 * 共享的 SVG 内容安全校验工具（upload.js 与 iconService.js 共用）。
 * 只允许静态矢量图形，拒绝任何脚本、实体注入、外部引用、事件属性与 SMIL 动画。
 */

const FORBIDDEN_TOKENS = [
  '<script',
  '</script',
  'javascript:',
  'vbscript:',
  'data:text/html',
  'data:image/svg+xml',
  '<foreignobject',
  '<iframe',
  '<embed',
  '<object',
  '<applet',
  '<link',
  '<meta',
  '<base',
  '<handler',
  '<animate',
  '<set',
  '<!doctype',
  '<!entity',
  '<?xml-stylesheet'
];

// 匹配任意事件处理属性（含单引号/双引号/无引号/换行分隔）
const EVENT_ATTR_RE = /(?:^|[\s/])on[a-z0-9_-]+\s*=/i;
// 拒绝 XML 字符实体（&#x6a;avascript: 等绕过手段）
const NUMERIC_ENTITY_RE = /&#(?:x[0-9a-f]+|\d+);?/i;
// 拒绝危险的 href / xlink:href 外部或可执行协议（单双引号均拦截）
const DANGEROUS_HREF_RE = /(?:xlink:)?href\s*=\s*(?:["']\s*(?:https?:|javascript:|vbscript:|data:|\/\/)|(?:https?:|javascript:|vbscript:|data:|\/\/))/i;
// 拒绝 CSS url(...) 引用外链或 data:
const DANGEROUS_CSS_URL_RE = /url\s*\(\s*['"]?\s*(?:https?:|javascript:|data:|\/\/)/i;

export function validateSvgContent(text) {
  if (typeof text !== 'string' || !text.trim()) {
    return { ok: false, reason: 'SVG 内容为空' };
  }

  // 检查是否包含空字节等控制字符
  if (text.includes('\u0000')) {
    return { ok: false, reason: 'SVG 包含非法控制字符' };
  }

  // 拒绝数字/十六进制 XML 字符实体，防止编码绕过
  if (NUMERIC_ENTITY_RE.test(text)) {
    return { ok: false, reason: 'SVG 不允许包含 XML 字符实体引用' };
  }

  const lower = text.toLowerCase();

  for (const token of FORBIDDEN_TOKENS) {
    if (lower.includes(token)) {
      return { ok: false, reason: `SVG 包含不允许的内容: ${token}` };
    }
  }

  if (EVENT_ATTR_RE.test(text)) {
    return { ok: false, reason: 'SVG 包含事件处理属性' };
  }

  if (DANGEROUS_HREF_RE.test(text)) {
    return { ok: false, reason: 'SVG 包含不允许的外部或可执行链接' };
  }

  if (DANGEROUS_CSS_URL_RE.test(text)) {
    return { ok: false, reason: 'SVG 样式包含不允许的外部或可执行资源引用' };
  }

  return { ok: true };
}
