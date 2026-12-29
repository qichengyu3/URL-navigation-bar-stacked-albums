import { api } from './index'

export const blogApi = {
  /* ---------- 前台公开接口 ---------- */
  getPosts(params = {}) {
    return api.get('/blog/posts', { params })
  },

  getPost(slug) {
    return api.get(`/blog/posts/${encodeURIComponent(slug)}`)
  },

  getCategories() {
    return api.get('/blog/categories')
  },

  /* ---------- 后台上传图片（复用现有 /api/upload） ---------- */
  uploadImage(file) {
    const formData = new FormData()
    formData.append('file', file)
    return api.post('/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
  },

  /* ---------- 后台文章管理 ---------- */
  adminListPosts(params = {}) {
    return api.get('/blog/admin/posts', { params })
  },

  adminGetPost(id) {
    return api.get(`/blog/admin/posts/${id}`)
  },

  adminCreatePost(data) {
    return api.post('/blog/admin/posts', data)
  },

  adminUpdatePost(id, data) {
    return api.put(`/blog/admin/posts/${id}`, data)
  },

  adminDeletePost(id) {
    return api.delete(`/blog/admin/posts/${id}`)
  },

  /** 把 sitemap 里全部可收录 URL 推送给百度普通收录 API */
  adminPushBaidu() {
    return api.post('/blog/admin/push-baidu')
  },

  /** 通过后端安全代理抓取 B 站视频标题与封面（替代前端 JSONP 注入） */
  adminFetchBilibiliMeta(bvid) {
    return api.get('/blog/admin/bilibili-meta', { params: { bvid } })
  },

  /* ---------- 后台分类管理 ---------- */
  adminListCategories() {
    return api.get('/blog/admin/categories')
  },

  adminCreateCategory(data) {
    return api.post('/blog/admin/categories', data)
  },

  adminUpdateCategory(id, data) {
    return api.put(`/blog/admin/categories/${id}`, data)
  },

  adminDeleteCategory(id) {
    return api.delete(`/blog/admin/categories/${id}`)
  }
}

/** 分类颜色 → 展示用的样式（后台/前台共用） */
export const BLOG_COLORS = {
  blue: { label: '蓝色', text: '#2563eb', bg: 'rgba(59,130,246,.12)', border: 'rgba(59,130,246,.35)', gradient: 'linear-gradient(135deg, #3b82f6, #6366f1)' },
  cyan: { label: '青色', text: '#0891b2', bg: 'rgba(6,182,212,.12)', border: 'rgba(6,182,212,.35)', gradient: 'linear-gradient(135deg, #06b6d4, #3b82f6)' },
  indigo: { label: '靛蓝', text: '#4f46e5', bg: 'rgba(99,102,241,.12)', border: 'rgba(99,102,241,.35)', gradient: 'linear-gradient(135deg, #6366f1, #8b5cf6)' },
  violet: { label: '紫色', text: '#7c3aed', bg: 'rgba(139,92,246,.12)', border: 'rgba(139,92,246,.35)', gradient: 'linear-gradient(135deg, #8b5cf6, #d946ef)' },
  emerald: { label: '绿色', text: '#059669', bg: 'rgba(16,185,129,.12)', border: 'rgba(16,185,129,.35)', gradient: 'linear-gradient(135deg, #10b981, #14b8a6)' },
  amber: { label: '琥珀', text: '#d97706', bg: 'rgba(245,158,11,.14)', border: 'rgba(245,158,11,.4)', gradient: 'linear-gradient(135deg, #f59e0b, #f97316)' },
  rose: { label: '玫红', text: '#e11d48', bg: 'rgba(244,63,94,.12)', border: 'rgba(244,63,94,.35)', gradient: 'linear-gradient(135deg, #f43f5e, #ec4899)' }
}

export function blogColor(name) {
  return BLOG_COLORS[name] || BLOG_COLORS.blue
}

/** 卡片兜底渐变色：没有封面图时按分类色或文章 id 生成 */
export function coverGradient(categoryColor, seed = 0) {
  if (categoryColor && BLOG_COLORS[categoryColor]) return BLOG_COLORS[categoryColor].gradient
  const list = [
    'linear-gradient(135deg, #6366f1, #22d3ee)',
    'linear-gradient(135deg, #0ea5e9, #8b5cf6)',
    'linear-gradient(135deg, #14b8a6, #3b82f6)',
    'linear-gradient(135deg, #f59e0b, #ec4899)',
    'linear-gradient(135deg, #8b5cf6, #ec4899)'
  ]
  return list[Math.abs(Number(seed) || 0) % list.length]
}
