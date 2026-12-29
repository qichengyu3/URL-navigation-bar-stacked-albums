import { getImageUrl } from '../composables/useSettings'
import { iconUrl } from './image'

const AVATAR_COLORS = [
  '#3B82F6', '#6366F1', '#8B5CF6', '#A855F7', '#EC4899', '#EF4444',
  '#F97316', '#F59E0B', '#10B981', '#14B8A6', '#06B6D4', '#0EA5E9'
]

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}

// WeakMap 缓存站点所属分类 Set，避免渲染/筛选期重复 JSON.parse(site.categoryIds)
const categoryIdSetCache = new WeakMap()

/** 提取并缓存站点归属的全部分类 ID（含主分类 categoryId 与附加分类 categoryIds） */
export function getSiteCategoryIdSet(site) {
  if (!site || typeof site !== 'object') return new Set()
  const cached = categoryIdSetCache.get(site)
  if (cached && cached.rawIds === site.categoryIds && cached.primaryId === site.categoryId) {
    return cached.set
  }

  const set = new Set()
  if (site.categoryId != null) {
    const pid = Number(site.categoryId)
    if (Number.isInteger(pid)) set.add(pid)
  }

  if (Array.isArray(site.categoryIds)) {
    for (const id of site.categoryIds) {
      const n = Number(id)
      if (Number.isInteger(n)) set.add(n)
    }
  } else if (typeof site.categoryIds === 'string' && site.categoryIds) {
    try {
      const parsed = JSON.parse(site.categoryIds)
      if (Array.isArray(parsed)) {
        for (const id of parsed) {
          const n = Number(id)
          if (Number.isInteger(n)) set.add(n)
        }
      }
    } catch {
      // 忽略异常格式
    }
  }

  categoryIdSetCache.set(site, {
    rawIds: site.categoryIds,
    primaryId: site.categoryId,
    set
  })
  return set
}

/** 判断站点是否属于指定分类（认主分类也认附加分类） */
export function siteBelongsToCategory(site, categoryId) {
  if (!site || categoryId == null) return false
  return getSiteCategoryIdSet(site).has(Number(categoryId))
}

/** 没有图标时取站点名称首字作为头像 */
export function siteInitial(site) {
  const t = (site?.title || '').trim()
  return t ? Array.from(t)[0].toUpperCase() : '?'
}

/** 同一个站点名称稳定映射到同一底色 */
export function siteAvatarColor(site) {
  const t = site?.title || ''
  let h = 0
  for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0
  return AVATAR_COLORS[h % AVATAR_COLORS.length]
}

/** 解析站点图标地址（本地上传的位图统一走 96px WebP 缩略图，避免 512px 大图直出） */
export function getSiteIconUrl(icon) {
  if (!icon || typeof icon !== 'string') return ''
  const trimmed = icon.trim()
  if (!trimmed) return ''
  if (trimmed.startsWith('http')) return trimmed
  return iconUrl(getImageUrl(trimmed), 96)
}

/** 只放行 http/https，拦截 javascript:、data: 等伪协议 */
export function isSafeHttpUrl(url) {
  if (!url || typeof url !== 'string') return false
  try {
    const base = typeof window !== 'undefined' ? window.location.origin : 'https://example.com'
    const parsed = new URL(url, base)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

/** HTML 特殊字符转义（v-html 高亮前必须先转义原始文本） */
export function escapeHtml(v) {
  return String(v ?? '').replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch])
}

/** 安全高亮搜索关键词（先转义原文与关键词，再包裹 <mark>） */
export function highlightMatch(text, query) {
  if (!text) return ''
  const escaped = escapeHtml(text)
  const q = String(query ?? '').trim()
  if (!q) return escaped

  const escapedQuery = escapeHtml(q)
  const regex = new RegExp(`(${escapedQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi')
  return escaped.replace(
    regex,
    '<mark class="bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200 px-0.5 rounded">$1</mark>'
  )
}
