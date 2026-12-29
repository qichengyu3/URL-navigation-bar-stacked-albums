<template>
  <div class="home-root min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-slate-50 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900 relative">
    <canvas ref="particleCanvas" class="particle-canvas fixed inset-0 pointer-events-none z-0"></canvas>

    <HomeHeader
      :settings="settings" :is-dark="isDark" :is-authenticated="authStore.isAuthenticated"
      @open-drawer="drawerOpen = true" @toggle-theme="toggleTheme" @login-click="onLoginClick"
    />

    <HomeSidebar
      :drawer-open="drawerOpen" :settings="settings" :categories="categories"
      :total-sites-count="sites.length" :active-tab="activeTab"
      :active-category-id="activeCategoryId" :category-counts="categoryCounts"
      @close-drawer="drawerOpen = false" @select-category="scrollToCategory"
    />

    <main class="w-full px-4 sm:px-6 py-6 sm:pl-[304px]">
      <div class="w-full sm:w-[90%] sm:mx-auto">
        <HomeSkeleton v-if="loading" />

        <div v-else class="home-content-enter">
          <HomeHero
            v-model:search-query="searchQuery"
            :settings="settings" :is-mobile="isMobile"
            :search-history="searchHistory" :hot-searches="hotSearches"
            :soft-count="softCount" :soft-cat-count="softCatCount"
            @search="saveSearchHistory" @pick-keyword="searchQuery = $event"
            @remove-history="removeSearchHistory" @clear-history="clearSearchHistory"
          />

          <HomeBlogStrip :posts="blogPosts" />

          <HomeAnnouncementBar
            :announcements="announcements" :ann-slides="annSlides" :ann-index="annIndex"
            :ann-animating="annAnimating" :current-announcement="currentAnnouncement"
            :get-announcement-href="getAnnouncementHref" :is-external-announcement-url="isExternalAnnouncementUrl"
            @prev="prevAnnouncement" @next="nextAnnouncement"
            @pause="pauseAnnouncement" @resume="resumeAnnouncement" @transition-end="onAnnTransitionEnd"
          />

          <div class="tab-content">
            <!-- 站内搜索结果视图 -->
            <div v-if="searchQuery">
              <div class="flex items-center justify-between gap-3 mb-5">
                <p class="text-sm text-slate-500 dark:text-slate-400 min-w-0 truncate">
                  “<span class="font-medium text-slate-700 dark:text-slate-200">{{ searchQuery }}</span>”
                  的搜索结果 · 共 {{ searchResults.length }} 个
                </p>
                <button @click="scrollToCategory(null)" class="flex-none text-sm text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 transition-colors">清除搜索</button>
              </div>
              <div v-if="isSearchPending" class="text-center py-20"><p class="text-slate-400 text-lg">搜索中…</p></div>
              <div v-else-if="searchResults.length === 0" class="text-center py-16">
                <p class="text-slate-400 text-lg">没有找到名称含“{{ searchQuery.trim() }}”的站点</p>
                <p class="text-slate-400 text-sm mt-1">站内搜索只匹配站点名称</p>
                <div v-if="searchSuggestions.length > 0" class="mt-5">
                  <p class="text-xs text-slate-400 mb-2">你是不是想找：</p>
                  <div class="flex flex-wrap gap-2 justify-center">
                    <button
                      v-for="site in searchSuggestions" :key="site.id" @click="searchQuery = site.title"
                      class="px-3 py-1.5 bg-slate-100 dark:bg-slate-700/60 text-slate-600 dark:text-slate-300 text-sm rounded-full hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                    >{{ site.title }}</button>
                  </div>
                </div>
              </div>
              <div v-else class="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-3">
                <HomeSiteCard
                  v-for="site in searchResults" :key="site.id" :site="site"
                  :failed="failedIcons.has(site.id)" :highlight-query="searchQuery"
                  @open="openSite" @icon-error="handleImageError"
                />
              </div>
            </div>

            <!-- 全部分类视图 -->
            <div v-else-if="!activeTab">
              <HomeHotSection
                :popular-sites="popularSites" :hot-categories="hotCategories"
                :min-categories-shown="POPULAR_MIN_SHOWN" :failed-icons="failedIcons"
                @open-site="openSite" @icon-error="handleImageError"
              />
              <div class="space-y-8">
                <div v-for="category in visibleCategories" :key="category.id" :id="'category-' + category.id" class="category-section">
                  <div class="flex flex-wrap items-center gap-4 mb-4">
                    <h2 class="text-lg font-semibold text-slate-800">
                      {{ category.name }} <span class="text-sm font-normal text-slate-400">({{ categoryCounts[category.id] || 0 }})</span>
                    </h2>
                    <div v-if="category.children?.length > 0" class="flex flex-wrap gap-2">
                      <button
                        @click="toggleSubCategory(category.id, null)"
                        :class="['subcategory-tag', { active: !activeSubCategory || activeSubCategoryParent !== category.id }]"
                      >全部</button>
                      <button
                        v-for="child in category.children" :key="child.id"
                        @click="toggleSubCategory(category.id, child)"
                        :class="['subcategory-tag', { active: activeSubCategory?.id === child.id && activeSubCategoryParent === category.id }]"
                      >{{ child.name }}</button>
                    </div>
                  </div>
                  <div class="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-3">
                    <HomeSiteCard
                      v-for="site in getSitesForCategoryAll(category)" :key="site.id" :site="site"
                      :failed="failedIcons.has(site.id)" @open="openSite" @icon-error="handleImageError"
                    />
                  </div>
                </div>
                <div v-if="hasMoreCategories" ref="categorySentinel" class="h-1" aria-hidden="true"></div>
              </div>
            </div>

            <!-- 单分类 Tab 视图 -->
            <div v-else>
              <div v-if="currentTabSites.length === 0" class="text-center py-20"><p class="text-slate-400 text-lg">这个分类还没有网站呢</p></div>
              <div v-else>
                <div class="flex flex-wrap items-center gap-4 mb-4">
                  <h2 class="text-lg font-semibold text-slate-800">
                    {{ activeTab?.name || '全部网站' }} <span class="text-sm font-normal text-slate-400">({{ currentTabSites.length }})</span>
                  </h2>
                  <div v-if="activeTab?.children?.length > 0" class="flex flex-wrap gap-2">
                    <button @click="activeSubCategory = null" :class="['subcategory-tag', { active: !activeSubCategory }]">全部</button>
                    <button
                      v-for="child in activeTab.children" :key="child.id" @click="activeSubCategory = child"
                      :class="['subcategory-tag', { active: activeSubCategory?.id === child.id }]"
                    >{{ child.name }}</button>
                  </div>
                </div>
                <div class="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-3">
                  <HomeSiteCard
                    v-for="site in currentTabSites" :key="site.id" :site="site"
                    :failed="failedIcons.has(site.id)" variant="large" @open="openSite" @icon-error="handleImageError"
                  />
                </div>
              </div>
            </div>
          </div>

          <footer class="mt-10 pt-5 border-t border-slate-200/70 dark:border-slate-700/60 text-xs text-slate-400 dark:text-slate-600">
            <div class="flex items-center justify-between">
              <span>{{ settings.siteName || 'TabHub 导航' }}</span>
              <router-link to="/admin" class="hover:text-blue-600 dark:hover:text-blue-400 transition-colors">管理后台</router-link>
            </div>
            <p class="mt-2 text-center text-[11px] leading-relaxed text-slate-400/90 dark:text-slate-600">
              {{ settings.footerText || '本站仅为个人自用整理，方便自己日常收藏与访问，没有任何违法意图；所收录链接均来自公开网络，版权归原作者所有，如有侵权请联系删除。' }}
            </p>
            <div v-if="settings.icpNumber || settings.policeRecord" class="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-slate-400 dark:text-slate-500">
              <a
                v-if="settings.icpNumber"
                href="https://beian.miit.gov.cn/"
                target="_blank"
                rel="noopener noreferrer"
                class="hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
              >{{ settings.icpNumber }}</a>
              <span v-if="settings.policeRecord">{{ settings.policeRecord }}</span>
            </div>
          </footer>
        </div>
      </div>
    </main>

    <button
      v-if="showBackToTop" @click="scrollToTop" title="回到顶部"
      class="fixed bottom-6 right-6 z-50 w-10 h-10 flex items-center justify-center bg-white/90 dark:bg-slate-800/90 backdrop-blur-md rounded-xl shadow-md border border-slate-100 dark:border-slate-700 text-slate-500 dark:text-slate-300 hover:text-blue-600 hover:border-blue-200 hover:shadow-lg transition-all duration-300"
    >
      <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 15l7-7 7 7" />
      </svg>
    </button>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, watch, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { siteApi } from '../api/sites'
import { useAuthStore } from '../stores/auth'
import { useSettings } from '../composables/useSettings'
import { useTheme } from '../composables/useTheme'
import { useHomeData } from '../composables/useHomeData'
import { useHomeSearch } from '../composables/useHomeSearch'
import { useParticles } from '../composables/useParticles'
import { useAnnouncements } from '../composables/useAnnouncements'
import { siteBelongsToCategory, isSafeHttpUrl } from '../utils/siteHelpers'
import { setSeo, SITE_URL } from '../utils/seo'
import HomeHeader from '../components/home/HomeHeader.vue'
import HomeSidebar from '../components/home/HomeSidebar.vue'
import HomeHero from '../components/home/HomeHero.vue'
import HomeBlogStrip from '../components/home/HomeBlogStrip.vue'
import HomeAnnouncementBar from '../components/home/HomeAnnouncementBar.vue'
import HomeHotSection from '../components/home/HomeHotSection.vue'
import HomeSiteCard from '../components/home/HomeSiteCard.vue'
import HomeSkeleton from '../components/home/HomeSkeleton.vue'

const POPULAR_MIN_SHOWN = 3
const INITIAL_RENDERED_CATEGORIES = 3
const CATEGORY_RENDER_STEP = 3
const HOT_PINNED_SLUGS = ['open']
const HOT_EXCLUDED_SLUGS = ['yinshi']

const router = useRouter()
const authStore = useAuthStore()
const { settings } = useSettings({ autoLoad: false })
const { isDark, toggleTheme, applySavedTheme } = useTheme()
const { categories, sites, popularSites, blogPosts, softCount, softCatCount, loading, loadHomeData, bumpClickCount } = useHomeData()
const {
  searchQuery, searchHistory, hotSearches, isSearchPending,
  searchResults, searchSuggestions, matchSiteTitle,
  saveSearchHistory, removeSearchHistory, clearSearchHistory
} = useHomeSearch(sites, settings)
const { particleCanvas } = useParticles()
const {
  announcements, annSlides, annIndex, annAnimating, currentAnnouncement,
  prevAnnouncement, nextAnnouncement, pauseAnnouncement, resumeAnnouncement,
  onAnnTransitionEnd, getAnnouncementHref, isExternalAnnouncementUrl
} = useAnnouncements(settings)

const activeTab = ref(null)
const activeCategoryId = ref(null)
const activeSubCategory = ref(null)
const activeSubCategoryParent = ref(null)
const drawerOpen = ref(false)
const failedIcons = ref(new Set())
const showBackToTop = ref(false)
const isMobile = ref(typeof window !== 'undefined' ? window.innerWidth < 640 : false)
const renderedCategoryCount = ref(INITIAL_RENDERED_CATEGORIES)
const categorySentinel = ref(null)
let categoryObserver = null

const visibleCategories = computed(() => categories.value.slice(0, renderedCategoryCount.value))
const hasMoreCategories = computed(() => renderedCategoryCount.value < categories.value.length)

function setupCategoryObserver() {
  if (categoryObserver) {
    categoryObserver.disconnect()
    categoryObserver = null
  }
  if (!hasMoreCategories.value || !categorySentinel.value) return
  if (typeof IntersectionObserver === 'undefined') {
    renderedCategoryCount.value = categories.value.length
    return
  }
  categoryObserver = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        renderedCategoryCount.value = Math.min(
          categories.value.length,
          renderedCategoryCount.value + CATEGORY_RENDER_STEP
        )
      }
    },
    { rootMargin: '450px 0px' }
  )
  categoryObserver.observe(categorySentinel.value)
}

watch([categorySentinel, () => categories.value.length, renderedCategoryCount], () => {
  nextTick(setupCategoryObserver)
})

function collectTreeIds(cat) {
  const ids = [cat.id]
  for (const child of cat.children || []) {
    ids.push(child.id)
    for (const grand of child.children || []) ids.push(grand.id)
  }
  return ids
}

const categoryCounts = computed(() => {
  const map = {}
  for (const cat of categories.value) {
    const ids = collectTreeIds(cat)
    map[cat.id] = sites.value.filter((s) => ids.some((id) => siteBelongsToCategory(s, id))).length
  }
  return map
})

const hotCategories = computed(() => {
  const cols = categories.value
    .filter((cat) => !HOT_EXCLUDED_SLUGS.includes(cat.slug))
    .map((category) => {
      const ids = collectTreeIds(category)
      const catSites = sites.value.filter((s) => ids.some((id) => siteBelongsToCategory(s, id)))
      const total = catSites.reduce((sum, s) => sum + (s.clickCount || 0), 0)
      return { category, total, sites: [...catSites].sort((a, b) => (b.clickCount || 0) - (a.clickCount || 0)).slice(0, 5) }
    })
    .filter((col) => col.sites.length > 0)
    .sort((a, b) => b.total - a.total)
  const pinned = cols.filter((col) => HOT_PINNED_SLUGS.includes(col.category.slug))
  const rest = cols.filter((col) => !HOT_PINNED_SLUGS.includes(col.category.slug)).slice(0, Math.max(0, 5 - pinned.length))
  return [...rest, ...pinned].sort((a, b) => b.total - a.total)
})

const currentTabSites = computed(() => {
  let list = sites.value
  if (activeTab.value) {
    const ids = activeSubCategory.value ? collectTreeIds(activeSubCategory.value) : collectTreeIds(activeTab.value)
    list = list.filter((s) => ids.some((id) => siteBelongsToCategory(s, id)))
  }
  const kw = searchQuery.value.trim().toLowerCase()
  if (kw) list = list.filter((s) => matchSiteTitle(s, kw))
  return [...list].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
})

function getSitesForCategoryAll(category) {
  const ids = activeSubCategory.value && activeSubCategoryParent.value === category.id ? collectTreeIds(activeSubCategory.value) : collectTreeIds(category)
  let list = sites.value.filter((s) => ids.some((id) => siteBelongsToCategory(s, id)))
  const kw = searchQuery.value.trim().toLowerCase()
  if (kw) list = list.filter((s) => matchSiteTitle(s, kw))
  return [...list].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
}

function onLoginClick() { router.push(authStore.isAuthenticated ? '/admin' : '/login') }
function handleImageError(siteId) { failedIcons.value.add(siteId) }

function openSite(site) {
  if (!isSafeHttpUrl(site.url)) { ElMessage.warning(`"${site.title}" 的链接不是有效的 http(s) 地址，已阻止打开`); return }
  siteApi.click(site.id).catch((err) => console.error('Click tracking failed:', err))
  bumpClickCount(site.id)
  window.open(site.url, '_blank', 'noopener,noreferrer')
}

function toggleSubCategory(parentId, subcategory) {
  if (activeSubCategory.value?.id === subcategory?.id && activeSubCategoryParent.value === parentId) {
    activeSubCategory.value = null; activeSubCategoryParent.value = null
  } else {
    activeSubCategory.value = subcategory; activeSubCategoryParent.value = parentId
  }
}

function scrollToCategory(category) {
  searchQuery.value = ''; activeTab.value = null; activeSubCategory.value = null; activeSubCategoryParent.value = null
  if (category) {
    activeCategoryId.value = category.id
    const idx = categories.value.findIndex((c) => c.id === category.id)
    if (idx >= 0 && idx + 1 > renderedCategoryCount.value) {
      renderedCategoryCount.value = Math.min(categories.value.length, idx + 2)
    }
    nextTick(() => document.getElementById('category-' + category.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  } else {
    activeCategoryId.value = null; window.scrollTo({ top: 0, behavior: 'smooth' })
  }
}

const onResize = () => { isMobile.value = window.innerWidth < 640 }
const onScroll = () => { showBackToTop.value = window.scrollY > 400 }
const scrollToTop = () => window.scrollTo({ top: 0, behavior: 'smooth' })

function applyHomeSeo() {
  const siteName = settings.siteName || 'TabHub 导航'
  const description = settings.siteSubtitle || `${siteName} - 精选网址导航与个人博客，收录实用网站、分享原创文章。`
  setSeo({
    title: siteName, description, canonical: `${SITE_URL}/`, robots: 'index,follow', type: 'website', siteName,
    jsonLd: { '@context': 'https://schema.org', '@type': 'WebSite', name: siteName, url: `${SITE_URL}/`, description, inLanguage: 'zh-CN' }
  })
}

watch([() => settings.siteName, () => settings.siteSubtitle], applyHomeSeo)

onMounted(async () => {
  applySavedTheme(); applyHomeSeo()
  window.addEventListener('resize', onResize, { passive: true })
  window.addEventListener('scroll', onScroll, { passive: true })
  await loadHomeData()
  applyHomeSeo()
})

onUnmounted(() => {
  window.removeEventListener('resize', onResize)
  window.removeEventListener('scroll', onScroll)
  if (categoryObserver) {
    categoryObserver.disconnect()
    categoryObserver = null
  }
})
</script>

<style scoped>
.tab-content { border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; background: #fff; }
.dark .tab-content { background: rgba(30, 41, 59, 0.6); border-color: rgba(51, 65, 85, 0.5); backdrop-filter: blur(10px); }
.dark .tab-content h2 { color: #f8fafc; }
.dark .tab-content h2 span { color: #cbd5e1; }
.dark .home-root { background: linear-gradient(135deg, #0f172a 0%, #1e1b4b 50%, #0f172a 100%); }
.dark .particle-canvas { opacity: 0.15; }
.category-section { scroll-margin-top: 80px; content-visibility: auto; contain-intrinsic-size: auto 420px; }
.subcategory-tag { padding: 5px 14px; background: #f1f5f9; border: 1px solid transparent; border-radius: 999px; font-size: 12px; font-weight: 500; color: #64748b; cursor: pointer; transition: all 0.2s; }
.subcategory-tag:hover { background: #e2e8f0; color: #475569; }
.subcategory-tag.active { background: #dbeafe; color: #2563eb; border-color: rgba(59, 130, 246, 0.2); font-weight: 600; }
.dark .subcategory-tag { background: rgba(51, 65, 85, 0.5); color: #94a3b8; }
.dark .subcategory-tag:hover { background: rgba(71, 85, 105, 0.6); color: #e2e8f0; }
.dark .subcategory-tag.active { background: rgba(59, 130, 246, 0.2); color: #60a5fa; border-color: rgba(96, 165, 250, 0.2); }
.home-content-enter { animation: homeContentIn 0.36s cubic-bezier(0.22, 0.61, 0.36, 1) both; }
@keyframes homeContentIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
@media (prefers-reduced-motion: reduce) { .home-content-enter { animation: none; } }
</style>
