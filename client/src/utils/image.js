/**
 * 本地上传图片按需缩放地址。
 * 后端 /uploads 中间件会把 ?w=宽度&f=webp 的原图用 sharp 转码并缓存；
 * 非 /uploads 外链（COS、B 站封面等）原样返回，不做处理。
 */
export function imgUrl(url, width, format = 'webp') {
  if (!url || typeof url !== 'string') return url || ''
  if (!url.startsWith('/uploads/')) return url
  if (url.includes('?')) return url
  if (!/\.(jpe?g|png|webp)$/i.test(url)) return url
  return `${url}?w=${width}&f=${format}`
}
