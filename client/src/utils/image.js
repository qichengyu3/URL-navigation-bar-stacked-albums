/**
 * 本地上传图片按需缩放地址。
 * 后端 /uploads 中间件会把 ?w=宽度&f=webp 的原图用 sharp 转码并缓存；
 * 非 /uploads 外链（COS、B 站封面等）原样返回，不做处理。
 */
export function imgUrl(url, width, format = 'webp') {
  if (!url || typeof url !== 'string') return ''
  const trimmed = url.trim()
  if (!trimmed) return ''
  if (!trimmed.startsWith('/uploads/')) return trimmed
  if (trimmed.includes('?')) return trimmed
  if (!/\.(jpe?g|png|webp)$/i.test(trimmed)) return trimmed
  return `${trimmed}?w=${width}&f=${format}`
}

/**
 * 为本地可缩放位图生成响应式 srcset（如 [640, 800, 1400, 1600]）；
 * 外链、SVG 或 ICO 返回 undefined，避免浏览器解析无效 srcset。
 */
export function imgSrcset(url, widths = [], format = 'webp') {
  if (!url || typeof url !== 'string') return undefined
  const trimmed = url.trim()
  if (!trimmed.startsWith('/uploads/') || trimmed.includes('?')) return undefined
  if (!/\.(jpe?g|png|webp)$/i.test(trimmed)) return undefined
  const list = widths
    .map((w) => Number(w))
    .filter((w) => Number.isFinite(w) && w > 0)
    .map((w) => `${trimmed}?w=${w}&f=${format} ${w}w`)
  return list.length ? list.join(', ') : undefined
}

/**
 * 图标/Logo 专用地址：批量优化后的 96px WebP 直接原样返回，
 * 不再追加 ?w=96 触发服务端动态转码与 missLimiter（避免首访多图标时被 429 限流）。
 */
export function iconUrl(url, width = 96, format = 'webp') {
  if (!url || typeof url !== 'string') return ''
  const trimmed = url.trim()
  if (!trimmed) return ''
  if (!trimmed.startsWith('/uploads/') || trimmed.includes('?')) return trimmed
  if (/\.webp$/i.test(trimmed)) return trimmed
  return imgUrl(trimmed, width, format)
}
