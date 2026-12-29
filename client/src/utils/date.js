/**
 * 日期键（YYYY-MM-DD，按浏览器本地时区）通用工具。
 * 后台统计 / 日志页原本各自实现了一套 pad、日期加减、星期，统一收口到这里。
 */

export const pad2 = (n) => String(n).padStart(2, '0')

/** Date → 本地日期键 YYYY-MM-DD */
export function toDayKey(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

/** 今天的日期键 */
export function todayKey() {
  return toDayKey(new Date())
}

/** 日期键前后平移 n 天（按本地时区，避免 UTC 偏移导致跨日） */
export function shiftDayKey(key, days) {
  const [y, m, d] = String(key).split('-').map(Number)
  return toDayKey(new Date(y, m - 1, d + days))
}

/** Date 对象前后平移 n 天（返回新 Date，不修改入参） */
export function shiftDate(date, days) {
  const d = new Date(date)
  d.setDate(d.getDate() + days)
  return d
}

/** 两个日期键之间的天数（含首尾）：同一天返回 1 */
export function diffDaysInclusive(a, b) {
  const [y1, m1, d1] = String(a).split('-').map(Number)
  const [y2, m2, d2] = String(b).split('-').map(Number)
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000) + 1
}

/** 所在月的 1 号日期键 */
export function monthStartKey(key) {
  return `${String(key).slice(0, 7)}-01`
}

/** 上一个自然月的起止日期键 */
export function lastMonthRange() {
  const [y, m] = todayKey().split('-').map(Number)
  const start = new Date(y, m - 2, 1)
  const end = new Date(y, m - 1, 0) // 本月 0 号 = 上月最后一天
  return { start: toDayKey(start), end: toDayKey(end) }
}

const WEEK_LABEL = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

/** 日期键 → 周几（如「周一」），无效输入返回空串 */
export function weekdayLabel(dayKey) {
  if (!dayKey) return ''
  const d = new Date(`${dayKey}T00:00:00`)
  return Number.isNaN(d.getTime()) ? '' : WEEK_LABEL[d.getDay()]
}
