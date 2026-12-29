/**
 * 公开数据的本地缓存（stale-while-revalidate）。
 * 页面先用上次缓存秒开，再在后台拉最新数据替换；只用于前台公开内容，
 * 后台管理数据不走这里，避免看到过期数据。
 */
const PREFIX = 'qc_swr_v1:'
const MAX_ENTRY_CHARS = 400 * 1024 // 单条缓存上限，避免撑爆 localStorage

export function readCache(key, maxAgeMs) {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    if (!raw) return null
    const entry = JSON.parse(raw)
    if (!entry || typeof entry !== 'object' || typeof entry.t !== 'number') return null
    if (maxAgeMs !== undefined && Date.now() - entry.t > maxAgeMs) return null
    return entry.d
  } catch {
    return null
  }
}

export function writeCache(key, data) {
  try {
    const raw = JSON.stringify({ t: Date.now(), d: data })
    if (raw.length > MAX_ENTRY_CHARS) return
    localStorage.setItem(PREFIX + key, raw)
  } catch {
    // 隐私模式或存储已满：静默忽略，不影响页面功能
  }
}

export function removeCache(key) {
  try {
    localStorage.removeItem(PREFIX + key)
  } catch {}
}
