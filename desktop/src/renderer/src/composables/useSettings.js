import { reactive, onMounted } from 'vue'
import { settingsApi } from '../api/settings'
import { readCache, writeCache } from '../utils/swr'
import { getServer } from '../api/server'

const SETTINGS_CACHE_KEY = 'settings'

const globalSettings = reactive({
  siteName: 'TabHub 导航',
  siteSubtitle: '',
  logo: '',
  bannerImage: '',
  bannerTitle: '',
  hotSearches: ''
})

// 先用上次缓存里的站点设置同步填充（标题、Logo、Banner 首屏立即正确），
// 同时仍会在后台请求最新设置并替换
const cachedSettings = readCache(SETTINGS_CACHE_KEY, 24 * 60 * 60 * 1000)
if (cachedSettings && typeof cachedSettings === 'object') {
  Object.assign(globalSettings, cachedSettings)
}


// 全局设置缓存：30 秒内重复进入页面直接复用，多个组件同时请求也合并成一次
const CACHE_TTL = 30 * 1000
let loadedAt = 0
let inflight = null

async function fetchAndApply() {
  if (inflight) return inflight
  inflight = (async () => {
    try {
      const res = await settingsApi.getAll()
      Object.assign(globalSettings, res.data)
      loadedAt = Date.now()
      writeCache(SETTINGS_CACHE_KEY, res.data)
    } catch {
      console.log('No settings found, using defaults')
    } finally {
      inflight = null
    }
  })()
  return inflight
}

export function useSettings() {
  onMounted(() => {
    // 短时间内已加载过就不重复请求
    if (Date.now() - loadedAt < CACHE_TTL) return
    fetchAndApply()
  })

  return { settings: globalSettings }
}

export function getImageUrl(path) {
  if (!path) return ''
  if (/^(https?:|data:|blob:)/i.test(path)) return path
  return getServer() + (path.startsWith('/') ? path : '/' + path)
}
