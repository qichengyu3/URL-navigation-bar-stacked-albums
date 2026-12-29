/**
 * 博客内容相关的纯函数：Markdown 去标记、字数/阅读时间、摘要、标签解析。
 * 之前 routes/blog.js 与 routes/seo.js 各自实现了一份，口径已经开始漂移，这里统一为唯一来源。
 */

/** Markdown → 纯文本（用于字数统计、自动摘要） */
export function stripMarkdown(md) {
  let text = String(md || '');
  text = text.replace(/```[\s\S]*?```/g, ' ');
  text = text.replace(/`[^`]*`/g, ' ');
  text = text.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ');
  text = text.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
  text = text.replace(/<[^>]+>/g, ' ');
  text = text.replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '');
  text = text.replace(/[*_~|]+/g, ' ');
  return text.replace(/\s+/g, ' ').trim();
}

/** 中文字符按 1 字，英文/数字按 1 词统计 */
export function countWords(text) {
  const cjk = (text.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g) || []).length;
  const rest = text.replace(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g, ' ');
  const latin = (rest.match(/[A-Za-z0-9]+/g) || []).length;
  return cjk + latin;
}

/** 预计阅读时间（分钟），至少 1 分钟 */
export function calcReadingTime(wordCount) {
  return Math.max(1, Math.ceil(wordCount / 300));
}

/** Markdown 正文 → 截断摘要（最多 max 字，超出补省略号） */
export function markdownSummary(md, max = 140) {
  const text = stripMarkdown(md);
  if (text.length <= max) return text;
  return `${text.slice(0, max).trim()}…`;
}

/** 文章摘要：优先手写摘要，留空时由正文自动截取 */
export function postSummary(post) {
  const summary = String(post?.summary || '').trim();
  return summary || markdownSummary(post?.content || '');
}

/** 标签字符串（逗号分隔）→ 数组 */
export function readTags(raw) {
  return String(raw || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
}

/** 标签统一为「逗号分隔的去重字符串」，最多 12 个，每个最多 20 字 */
export function normalizeTags(raw) {
  if (raw === undefined || raw === null) return undefined;
  let list = [];
  if (Array.isArray(raw)) list = raw;
  else if (typeof raw === 'string') list = raw.split(/[,，\n]/);
  else return { error: '标签格式不正确' };

  const seen = new Set();
  const out = [];
  for (const item of list) {
    if (typeof item !== 'string') continue;
    const tag = item.trim().replace(/^#+/, '').replace(/\s+/g, ' ').trim().slice(0, 20);
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
    if (out.length >= 12) break;
  }
  return { value: out.join(',') };
}
