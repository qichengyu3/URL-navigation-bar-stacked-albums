/**
 * 通用展示格式化工具（纯函数，无 Vue 依赖）。
 * 统一各处重复实现的 fmt / fmtDateTime / fmtDate 等，避免不同页面显示口径不一致。
 */

/** 数字千分位：1234 → 1,234 */
export function fmt(v) {
  return Number(v || 0).toLocaleString('zh-CN')
}

/** 保留 1 位小数；>=100 时取整，避免大数字带无意义小数 */
export function fmt1(v) {
  const n = Number(v || 0)
  return n >= 100 ? String(Math.round(n)) : n.toFixed(1)
}

/** 中文日期：2026 年 12 月 16 日（前台博客展示用；无效值返回空串） */
export function fmtDate(v) {
  if (!v) return ''
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`
}

/** ISO 日期：2026-12-16（后台表格用） */
export function fmtDateISO(v) {
  if (!v) return '—'
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return '—'
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** 完整日期时间：2026-12-16 13:05 */
export function fmtDateTime(v, fallback = '—') {
  if (!v) return fallback
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return fallback
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

/** 月/日 时:分（可选带秒）：12/16 13:05[:30] */
export function fmtShortDateTime(v, { seconds = false, fallback = '-' } = {}) {
  if (!v) return fallback
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return fallback
  const p = (n) => String(n).padStart(2, '0')
  const base = `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`
  return seconds ? `${base}:${p(d.getSeconds())}` : base
}

/** 停留时长（毫秒）→ 「23 秒」「2 分 15 秒」「1 小时 5 分」；空值/0 返回 — */
export function fmtDuration(ms) {
  const s = Math.round((Number(ms) || 0) / 1000)
  if (s <= 0) return '—'
  if (s < 60) return `${s} 秒`
  const m = Math.floor(s / 60)
  const rs = s % 60
  if (m < 60) return rs ? `${m} 分 ${rs} 秒` : `${m} 分钟`
  const h = Math.floor(m / 60)
  const rm = m % 60
  return rm ? `${h} 小时 ${rm} 分` : `${h} 小时`
}
