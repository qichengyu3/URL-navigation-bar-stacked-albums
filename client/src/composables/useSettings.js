import { reactive, ref, onMounted } from 'vue'
import { settingsApi } from '../api/settings'
import { readCache, writeCache } from '../utils/swr'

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

const globalLoading = ref(false)

// 全局设置缓存：30 秒内重复进入页面直接复用，多个组件同时请求也合并成一次
const CACHE_TTL = 30 * 1000
let loadedAt = 0
let inflight = null

export function applyExternalSettings(data) {
  if (!data || typeof data !== 'object') return
  Object.assign(globalSettings, data)
  loadedAt = Date.now()
  writeCache(SETTINGS_CACHE_KEY, data)
}

async function fetchAndApply() {
  if (inflight) return inflight
  inflight = (async () => {
    try {
      const res = await settingsApi.getAll()
      applyExternalSettings(res.data)
    } catch (err) {
      console.log('No settings found, using defaults')
    } finally {
      inflight = null
    }
  })()
  return inflight
}

export function useSettings({ autoLoad = true } = {}) {
  const loading = ref(false)

  async function loadSettings() {
    loading.value = true
    globalLoading.value = true
    try {
      await fetchAndApply()
    } finally {
      loading.value = false
      globalLoading.value = false
    }
  }

  if (autoLoad) {
    onMounted(async () => {
      // 短时间内已加载过就不重复请求
      if (Date.now() - loadedAt < CACHE_TTL) return
      await loadSettings()
    })
  }

  return {
    settings: globalSettings,
    loading,
    loadSettings
  }
}

export async function refreshSettings() {
  globalLoading.value = true
  try {
    await fetchAndApply()
  } finally {
    globalLoading.value = false
  }
}

export function getImageUrl(path) {
  if (!path) return ''
  return path
}
