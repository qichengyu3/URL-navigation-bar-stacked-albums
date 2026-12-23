// URL 规范化与校验（独立、可复用）

/**
 * 自动补全协议：输入 xxx.com / www.xxx.com 时补成 https://xxx.com
 * 已有 http:// 或 https:// 前缀则原样返回
 */
export function normalizeUrl(input) {
  const s = (input || '').trim()
  if (!s) return ''
  if (/^https?:\/\//i.test(s)) return s
  return 'https://' + s
}

/**
 * 校验（补全后）是否为合法的 http/https 地址
 */
export function isValidHttpUrl(input) {
  try {
    const u = new URL(normalizeUrl(input))
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}
