import { config } from '../config.js';

/**
 * 站内相对路径 → 完整 URL（canonical、OG 图、sitemap、直出页图片用）。
 * - 已是 http(s) 的原样返回；// 开头补 https:
 * - 其余拼上 config.siteUrl；空值返回空串（sitemap 调用方自行传入 '/'）
 */
export function absoluteUrl(value) {
  const s = String(value ?? '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (s.startsWith('//')) return `https:${s}`;
  return config.siteUrl + (s.startsWith('/') ? s : `/${s}`);
}
