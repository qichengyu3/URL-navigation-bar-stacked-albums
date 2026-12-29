/**
 * 客户端 SEO 工具：SPA 路由切换时同步 <head> 里的 title / description / canonical / OG / JSON-LD。
 * 服务端（后端 seo.js）会给爬虫直出完整 HTML；这里保证浏览器端标题、分享卡片同样正确，
 * 也让 Google 渲染到的 DOM 与直出版本保持一致。
 */

// 与后端 SITE_URL 保持一致：不要用 window.location.origin，否则 www.nav.example.com 下
// 浏览器端 canonical/OG 会变成 www 域名，与爬虫直出页的 https://nav.example.com 不一致。
export const SITE_URL = (import.meta.env.VITE_SITE_URL || 'https://nav.example.com').replace(/\/+$/, '')

function upsertMeta(attr, key, content) {
  if (content === undefined || content === null) return
  const selector = `meta[${attr}="${key}"]`
  // NodeList 没有 slice，先转成数组再操作
  const existing = Array.from(document.head.querySelectorAll(selector))
  if (content === '') {
    existing.forEach((el) => el.remove())
    return
  }
  let el = existing[0]
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  existing.slice(1).forEach((extra) => extra.remove())
  el.setAttribute('content', content)
}

function upsertCanonical(href) {
  const existing = Array.from(document.head.querySelectorAll('link[rel="canonical"]'))
  if (!href) {
    existing.forEach((el) => el.remove())
    return
  }
  let el = existing[0]
  if (!el) {
    el = document.createElement('link')
    el.setAttribute('rel', 'canonical')
    document.head.appendChild(el)
  }
  existing.slice(1).forEach((extra) => extra.remove())
  el.setAttribute('href', href)
}

function absoluteUrl(path) {
  const s = String(path || '').trim()
  if (!s) return ''
  if (/^https?:\/\//i.test(s)) return s
  if (s.startsWith('//')) return `https:${s}`
  return SITE_URL + (s.startsWith('/') ? s : `/${s}`)
}

/**
 * 设置当前页面的 SEO 信息。
 * 未传的字段不会改动（基础兜底由 router.afterEach 负责）；传 '' 表示移除该标签。
 *
 * @param {object} o
 * @param {string} [o.title]        完整标题
 * @param {string} [o.description]  描述
 * @param {string} [o.canonical]    站内路径或完整 URL
 * @param {string} [o.robots]       默认 index,follow
 * @param {string} [o.image]        分享图（站内路径自动补全域名）
 * @param {'website'|'article'} [o.type]
 * @param {string} [o.siteName]
 * @param {string} [o.publishedTime] ISO 时间
 * @param {string} [o.modifiedTime]  ISO 时间
 * @param {string} [o.section]       文章分类名
 * @param {string[]} [o.tags]
 * @param {object|object[]} [o.jsonLd] 传 null 表示清除
 */
export function setSeo({
  title,
  description,
  canonical,
  robots = 'index,follow',
  image = '',
  type = 'website',
  siteName = 'TabHub 导航',
  publishedTime = '',
  modifiedTime = '',
  section = '',
  tags = [],
  jsonLd = null
} = {}) {
  if (title !== undefined && title !== null) document.title = title

  const desc = description !== undefined ? description : undefined
  upsertMeta('name', 'description', desc)
  upsertMeta('name', 'robots', robots)

  const url = canonical ? absoluteUrl(canonical) : ''
  if (canonical !== undefined) upsertCanonical(url)

  const finalTitle = title || document.title
  upsertMeta('property', 'og:site_name', siteName)
  upsertMeta('property', 'og:locale', 'zh_CN')
  upsertMeta('property', 'og:type', type)
  upsertMeta('property', 'og:title', finalTitle)
  upsertMeta('property', 'og:description', desc)
  upsertMeta('property', 'og:url', url || window.location.href)
  upsertMeta('property', 'og:image', absoluteUrl(image))

  const img = absoluteUrl(image)
  upsertMeta('name', 'twitter:card', img ? 'summary_large_image' : 'summary')
  upsertMeta('name', 'twitter:title', finalTitle)
  upsertMeta('name', 'twitter:description', desc)
  upsertMeta('name', 'twitter:image', img)

  // 文章专属字段：切到非文章页时必须清理，避免残留上一篇的元数据
  if (type === 'article') {
    upsertMeta('property', 'article:published_time', publishedTime || '')
    upsertMeta('property', 'article:modified_time', modifiedTime || '')
    upsertMeta('property', 'article:section', section || '')
    document.head.querySelectorAll('meta[property="article:tag"]').forEach((el) => el.remove())
    for (const t of tags || []) {
      const el = document.createElement('meta')
      el.setAttribute('property', 'article:tag')
      el.setAttribute('content', t)
      document.head.appendChild(el)
    }
  } else {
    upsertMeta('property', 'article:published_time', '')
    upsertMeta('property', 'article:modified_time', '')
    upsertMeta('property', 'article:section', '')
    document.head.querySelectorAll('meta[property="article:tag"]').forEach((el) => el.remove())
  }

  // JSON-LD：每次全量替换（由 data-seo-jsonld 标记归属）
  document.head.querySelectorAll('script[data-seo-jsonld]').forEach((el) => el.remove())
  const list = (Array.isArray(jsonLd) ? jsonLd : [jsonLd]).filter(Boolean)
  for (const item of list) {
    const script = document.createElement('script')
    script.type = 'application/ld+json'
    script.setAttribute('data-seo-jsonld', '1')
    script.textContent = JSON.stringify(item)
    document.head.appendChild(script)
  }
}
