import { api } from '../api'

/**
 * 页面停留时长统计。
 *
 * 口径：按「页面可见时间」累计，切到别的标签页/最小化期间不计时；
 * 停留超过 6 小时按 6 小时封顶。
 * 时机：
 * - 进入新页面（路由切换）时结算上一页的停留时长，再给新页开始计时
 * - 页面隐藏 / 关闭时用 sendBeacon 立即回传，避免刷新/关闭丢数据
 * - 停留期间每 20 秒静默回传一次（服务端只允许调大，重复回传无害）
 * - 不足 1 秒的停留不回传（误触、预加载）
 */

const MAX_MS = 6 * 60 * 60 * 1000
const FLUSH_INTERVAL = 20000
const MIN_MS = 1000

let current = null // { id, visibleMs, lastTick, sentMs }
let isVisible = typeof document !== 'undefined' ? document.visibilityState === 'visible' : true

function nowMs() {
  return Date.now()
}

/** 把从上一次 tick 到现在的可见时间累加进去 */
function accumulate() {
  if (!current) return
  const t = nowMs()
  if (isVisible && current.lastTick) {
    current.visibleMs += t - current.lastTick
  }
  current.lastTick = t
  if (current.visibleMs > MAX_MS) current.visibleMs = MAX_MS
}

function send({ beacon = false } = {}) {
  if (!current) return
  const ms = Math.round(Math.min(current.visibleMs, MAX_MS))
  if (ms < MIN_MS || ms <= current.sentMs) return
  current.sentMs = ms
  const payload = { id: current.id, ms }
  try {
    if (beacon && typeof navigator !== 'undefined' && navigator.sendBeacon) {
      const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' })
      navigator.sendBeacon('/api/stats/duration', blob)
    } else {
      api.post('/stats/duration', payload).catch(() => {})
    }
  } catch {
    // 统计失败不影响页面使用
  }
}

/** 回传一次当前停留时长（不回传失败也不抛出），beacon=true 用于页面隐藏/关闭 */
export function flushVisit(beacon = false) {
  if (!current) return
  accumulate()
  send({ beacon })
}

/** 开始计数一条新的访问记录（传 track 接口返回的记录 id） */
export function startVisit(id) {
  endVisit()
  if (!id) return
  isVisible = typeof document !== 'undefined' ? document.visibilityState === 'visible' : true
  current = { id, visibleMs: 0, lastTick: nowMs(), sentMs: 0 }
}

/** 结算并结束当前页面的计时 */
export function endVisit() {
  if (!current) return
  accumulate()
  send({ beacon: false })
  current = null
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushVisit(true)
      isVisible = false
    } else {
      isVisible = true
      if (current) current.lastTick = nowMs()
    }
  })

  window.addEventListener('pagehide', () => flushVisit(true))

  setInterval(() => {
    if (document.visibilityState === 'visible') flushVisit(false)
  }, FLUSH_INTERVAL)
}
