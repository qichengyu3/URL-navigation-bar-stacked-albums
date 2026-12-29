import { ref } from 'vue'
import { homeApi } from '../api/home'
import { categoryApi } from '../api/categories'
import { siteApi } from '../api/sites'
import { softwareApi } from '../api/software'
import { blogApi } from '../api/blog'
import { applyExternalSettings, refreshSettings } from './useSettings'
import { readCache, writeCache } from '../utils/swr'

const HOME_BOOTSTRAP_CACHE_KEY = 'home:bootstrap'
const HOME_CACHE_TTL = 10 * 60 * 1000

/**
 * 首页数据聚合 composable：
 * - 优先使用 swr 本地缓存秒开，再静默调用 GET /api/home/bootstrap 一次拉齐全部首页数据
 * - 同步把 settings 回写到全局 useSettings()，消除首页 6~8 个并发瀑布请求
 * - 聚合接口不可用时自动降级到旧的分体接口，保持 100% 向后兼容
 */
export function useHomeData() {
  const categories = ref([])
  const sites = ref([])
  const popularSites = ref([])
  const blogPosts = ref([])
  const softCount = ref(0)
  const softCatCount = ref(0)
  const loading = ref(true)

  function hydrateFromPayload(payload) {
    if (!payload || typeof payload !== 'object') return
    if (payload.settings && typeof payload.settings === 'object') {
      applyExternalSettings(payload.settings)
    }
    if (Array.isArray(payload.categories)) {
      categories.value = payload.categories
    }
    if (Array.isArray(payload.sites)) {
      sites.value = payload.sites
    }
    if (Array.isArray(payload.popularSites)) {
      popularSites.value = payload.popularSites
    }
    if (Array.isArray(payload.blogPosts)) {
      blogPosts.value = payload.blogPosts
    }
    if (payload.softwareMeta && typeof payload.softwareMeta === 'object') {
      if (typeof payload.softwareMeta.count === 'number') {
        softCount.value = payload.softwareMeta.count
      }
      if (typeof payload.softwareMeta.catCount === 'number') {
        softCatCount.value = payload.softwareMeta.catCount
      }
    }
  }

  function hydrateFromLegacyCache() {
    const cachedCategories = readCache('home:categories', HOME_CACHE_TTL)
    const cachedSites = readCache('home:sites', HOME_CACHE_TTL)
    const cachedSoft = readCache('home:software-meta', 30 * 60 * 1000)
    if (cachedSoft && typeof cachedSoft.count === 'number') {
      softCount.value = cachedSoft.count
      softCatCount.value = cachedSoft.catCount || 0
    }
    if (Array.isArray(cachedCategories) && Array.isArray(cachedSites)) {
      categories.value = cachedCategories
      sites.value = cachedSites
      return true
    }
    return false
  }

  async function fallbackLoadAll() {
    const [catRes, siteRes, , popRes, softRes, blogRes] = await Promise.allSettled([
      categoryApi.getTree(),
      siteApi.getAll({ light: 1 }),
      refreshSettings(),
      siteApi.getPopular(10),
      softwareApi.getList(),
      blogApi.getPosts({ pageSize: 8 })
    ])

    if (catRes.status === 'fulfilled' && Array.isArray(catRes.value?.data)) {
      categories.value = catRes.value.data
    }
    if (siteRes.status === 'fulfilled' && Array.isArray(siteRes.value?.data)) {
      sites.value = siteRes.value.data
    }
    if (popRes.status === 'fulfilled' && Array.isArray(popRes.value?.data)) {
      popularSites.value = popRes.value.data
    }
    if (softRes.status === 'fulfilled') {
      const items = Array.isArray(softRes.value?.data?.items) ? softRes.value.data.items : []
      const cats = Array.isArray(softRes.value?.data?.categories) ? softRes.value.data.categories : []
      softCount.value = items.length
      softCatCount.value = cats.length
    }
    if (blogRes.status === 'fulfilled') {
      blogPosts.value = Array.isArray(blogRes.value?.data?.items) ? blogRes.value.data.items : []
    }
  }

  async function loadHomeData() {
    const cached = readCache(HOME_BOOTSTRAP_CACHE_KEY, HOME_CACHE_TTL)
    const hasBootstrapCache = Boolean(
      cached && Array.isArray(cached.categories) && Array.isArray(cached.sites)
    )
    if (hasBootstrapCache) {
      hydrateFromPayload(cached)
      loading.value = false
    } else if (hydrateFromLegacyCache()) {
      loading.value = false
    }

    try {
      const { data } = await homeApi.getBootstrap()
      if (data && Array.isArray(data.categories) && Array.isArray(data.sites)) {
        const normalized = {
          settings: data.settings || {},
          categories: data.categories,
          sites: data.sites,
          popularSites: Array.isArray(data.popularSites) ? data.popularSites : [],
          blogPosts: Array.isArray(data.blogPosts) ? data.blogPosts : [],
          softwareMeta: {
            count: Number(data.softwareMeta?.count) || 0,
            catCount: Number(data.softwareMeta?.catCount) || 0
          }
        }
        hydrateFromPayload(normalized)
        writeCache(HOME_BOOTSTRAP_CACHE_KEY, normalized)
      } else {
        await fallbackLoadAll()
      }
    } catch (err) {
      console.warn('[useHomeData] bootstrap failed, falling back:', err?.message || err)
      await fallbackLoadAll()
    } finally {
      loading.value = false
    }
  }

  /** 乐观更新点击计数：同步更新 sites 与 popularSites 中的同一站点 */
  function bumpClickCount(siteId) {
    for (const site of sites.value) {
      if (site.id === siteId) site.clickCount = (site.clickCount || 0) + 1
    }
    for (const site of popularSites.value) {
      if (site.id === siteId) site.clickCount = (site.clickCount || 0) + 1
    }
  }

  return {
    categories,
    sites,
    popularSites,
    blogPosts,
    softCount,
    softCatCount,
    loading,
    loadHomeData,
    bumpClickCount
  }
}
