<template>
  <div class="blog-page min-h-screen">
    <!-- 顶栏 -->
    <header class="blog-topbar">
      <div class="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <router-link to="/" class="blog-nav-btn" title="返回首页">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
            </svg>
            <span>首页</span>
          </router-link>
          <span class="text-slate-300 dark:text-slate-600">/</span>
          <span class="text-sm font-semibold text-slate-800 dark:text-slate-100">博客</span>
        </div>
        <button class="blog-icon-btn theme-toggle" :title="isDark ? '切换到亮色模式' : '切换到暗色模式'" @click="toggleTheme">
          <svg v-if="isDark" class="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
            <path d="M12 3a1 1 0 011 1v1a1 1 0 11-2 0V4a1 1 0 011-1zM12 19a1 1 0 011 1v1a1 1 0 11-2 0v-1a1 1 0 011-1zM21 12a1 1 0 01-1 1h-1a1 1 0 110-2h1a1 1 0 011 1zM5 12a1 1 0 01-1 1H3a1 1 0 110-2h1a1 1 0 011 1zM18.36 5.64a1 1 0 010 1.41l-.7.7a1 1 0 11-1.42-1.42l.7-.7a1 1 0 011.42 0zM7.76 16.24a1 1 0 010 1.42l-.7.7a1 1 0 01-1.42-1.42l.7-.7a1 1 0 011.42 0z" />
            <circle cx="12" cy="12" r="4" />
          </svg>
          <svg v-else class="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
            <path d="M21.752 15.002A9.718 9.718 0 0118 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 003 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 009.002-5.998z" />
          </svg>
        </button>
      </div>
    </header>

    <main class="relative z-10 max-w-6xl mx-auto px-4 pt-8 pb-16">
      <!-- 标题 -->
      <div class="mb-7">
        <h1 class="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-800 dark:text-slate-100">博客</h1>
        <p class="mt-2 text-sm text-slate-500 dark:text-slate-400">
          记录与分享<span v-if="totalAll > 0"> · 共 {{ totalAll }} 篇文章</span>
        </p>
      </div>

      <!-- 分类 + 搜索 -->
      <div class="flex flex-col lg:flex-row lg:items-center gap-3 lg:justify-between mb-6">
        <div class="flex flex-wrap gap-2">
          <button
            class="blog-chip"
            :class="{ 'blog-chip-active': !activeCategory && !activeTag }"
            @click="selectCategory('')"
          >
            全部
            <span v-if="totalAll" class="blog-chip-count">{{ totalAll }}</span>
          </button>
          <button
            v-for="c in categories"
            :key="c.id"
            class="blog-chip"
            :class="{ 'blog-chip-active': activeCategory === c.slug }"
            @click="selectCategory(c.slug)"
          >
            {{ c.name }}
            <span class="blog-chip-count">{{ c.postCount }}</span>
          </button>
          <button v-if="activeTag" class="blog-chip blog-chip-active" @click="clearTag">
            # {{ activeTag }} <span class="ml-1">×</span>
          </button>
        </div>
        <div class="relative w-full lg:w-64 flex-shrink-0">
          <svg class="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            v-model="keyword"
            type="text"
            placeholder="搜索文章标题、摘要、标签…"
            class="blog-search"
            @keydown.enter="applySearch"
          />
          <button
            v-if="keyword"
            class="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            title="清空搜索"
            @click="clearSearch"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      <!-- 错误 -->
      <div v-if="error" class="blog-empty">
        <p class="text-slate-500 dark:text-slate-400">{{ error }}</p>
        <button class="blog-retry" @click="fetchPosts">重新加载</button>
      </div>

      <!-- 骨架屏（扫光占位，与真实卡片同尺寸） -->
      <div v-else-if="loading" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        <div v-for="i in 6" :key="i" class="blog-card blog-skeleton">
          <div class="blog-card-cover sk"></div>
          <div class="p-5 space-y-3">
            <div class="h-5 w-4/5 rounded sk"></div>
            <div class="h-3.5 w-full rounded sk"></div>
            <div class="h-3.5 w-2/3 rounded sk"></div>
          </div>
        </div>
      </div>

      <!-- 文章列表：电脑端默认第一页的前三篇做「精选」大卡片突出展示 -->
      <div v-else-if="posts.length" class="blog-grid blog-list-enter grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        <router-link
          v-for="(p, index) in posts"
          :key="p.id"
          :to="`/blog/${p.slug}`"
          class="blog-card group"
          :class="{ 'is-featured': isFeatured(index) }"
        >
          <div
            class="blog-card-cover"
            :style="{ background: p.cover ? undefined : coverGradient(p.category?.color, p.id) }"
          >
            <img v-if="p.cover" :src="imgUrl(p.cover, 800)" :alt="p.title" loading="lazy" decoding="async" />
            <span v-else class="blog-card-letter">{{ (p.category?.name || '博').slice(0, 1) }}</span>
            <span v-if="p.category" class="blog-card-cat">{{ p.category.name }}</span>
            <span v-if="p.pinned" class="blog-card-pin">置顶</span>
            <span v-if="isFeatured(index)" class="blog-card-rank" :class="'rank-' + (index + 1)">TOP {{ index + 1 }}</span>
          </div>
          <div class="p-4 sm:p-5 flex flex-col flex-1">
            <h2 class="blog-card-title">{{ p.title }}</h2>
            <p v-if="p.summary" class="blog-card-summary">{{ p.summary }}</p>
            <div class="mt-auto pt-3 flex items-center justify-between gap-2 text-xs text-slate-400 dark:text-slate-500">
              <span class="whitespace-nowrap">{{ fmtDate(p.publishedAt) }}</span>
              <span class="flex items-center gap-3 whitespace-nowrap">
                <span>{{ p.readingTime || 1 }} 分钟</span>
                <span>{{ p.viewCount || 0 }} 阅读</span>
              </span>
            </div>
          </div>
        </router-link>
      </div>

      <!-- 空状态 -->
      <div v-else class="blog-empty">
        <div class="w-14 h-14 rounded-2xl bg-blue-50 dark:bg-slate-800 flex items-center justify-center mb-4">
          <svg class="w-7 h-7 text-blue-400" fill="none" stroke="currentColor" stroke-width="1.6" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
          </svg>
        </div>
        <p class="text-base font-medium text-slate-600 dark:text-slate-300">
          {{ searchTerm || activeTag || activeCategory ? '没有找到相关文章' : '还没有发布文章' }}
        </p>
        <p class="text-sm text-slate-400 mt-1.5">
          {{ searchTerm || activeTag || activeCategory ? '换个关键词或分类试试' : '文章发布后会显示在这里' }}
        </p>
        <button
          v-if="searchTerm || activeTag || activeCategory"
          class="blog-retry mt-5"
          @click="resetFilters"
        >清除筛选条件</button>
      </div>

      <!-- 分页 -->
      <div v-if="!loading && totalPages > 1" class="mt-10 flex items-center justify-center gap-1.5 flex-wrap">
        <button class="blog-page-btn" :disabled="page <= 1" @click="goPage(page - 1)">上一页</button>
        <button
          v-for="n in pageNumbers"
          :key="n"
          class="blog-page-btn"
          :class="{ 'is-active': n === page }"
          @click="goPage(n)"
        >{{ n }}</button>
        <button class="blog-page-btn" :disabled="page >= totalPages" @click="goPage(page + 1)">下一页</button>
      </div>
    </main>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { blogApi, coverGradient } from '../api/blog'
import { useSettings } from '../composables/useSettings'
import { setSeo, SITE_URL } from '../utils/seo'
import { imgUrl } from '../utils/image'
import { fmtDate } from '../utils/format'
import { useTheme } from '../composables/useTheme'
import { readCache, writeCache } from '../utils/swr'

const route = useRoute()
const router = useRouter()
const { settings } = useSettings()

const posts = ref([])
const categories = ref([])
const totalAll = ref(0)
const total = ref(0)
const page = ref(1)
const pageSize = 9
const loading = ref(true)
const error = ref('')

const activeCategory = ref(typeof route.query.category === 'string' ? route.query.category : '')
const activeTag = ref(typeof route.query.tag === 'string' ? route.query.tag : '')
const keyword = ref(typeof route.query.q === 'string' ? route.query.q : '')
const searchTerm = ref(keyword.value.trim())

const { isDark, toggleTheme, applySavedTheme } = useTheme()

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)))

/** 默认视图（全部文章、第一页、无筛选）下，前三篇作为精选卡片突出展示 */
const showFeatured = computed(
  () => page.value === 1 && !activeCategory.value && !activeTag.value && !searchTerm.value
)
function isFeatured(index) {
  return showFeatured.value && index < 3
}
const pageNumbers = computed(() => {
  const tp = totalPages.value
  const cur = page.value
  if (tp <= 7) return Array.from({ length: tp }, (_, i) => i + 1)
  const start = Math.max(1, Math.min(cur - 2, tp - 4))
  return Array.from({ length: 5 }, (_, i) => start + i)
})

function syncUrl() {
  const query = {}
  if (activeCategory.value) query.category = activeCategory.value
  if (activeTag.value) query.tag = activeTag.value
  if (searchTerm.value) query.q = searchTerm.value
  if (page.value > 1) query.page = String(page.value)
  router.replace({ path: '/blog', query }).catch(() => {})
}

async function fetchPosts() {
  error.value = ''
  const params = { page: page.value, pageSize }
  if (activeCategory.value) params.category = activeCategory.value
  if (activeTag.value) params.tag = activeTag.value
  if (searchTerm.value) params.search = searchTerm.value

  // 先用 3 分钟内的本地缓存秒开（返回列表/切换筛选时不再等接口），后台再刷新
  const cacheKey = 'blog:list:' + new URLSearchParams(params).toString()
  const cached = readCache(cacheKey, 3 * 60 * 1000)
  const hasCache = !!(cached && Array.isArray(cached.items))
  if (hasCache) {
    posts.value = cached.items
    total.value = cached.total || 0
    if (!activeCategory.value && !activeTag.value && !searchTerm.value) totalAll.value = total.value
    loading.value = false
    applyListSeo()
  } else {
    loading.value = true
  }

  try {
    const { data } = await blogApi.getPosts(params)
    const items = data?.items || []
    const totalCount = data?.total || 0
    posts.value = items
    total.value = totalCount
    writeCache(cacheKey, { items, total: totalCount })
    if (!activeCategory.value && !activeTag.value && !searchTerm.value) totalAll.value = totalCount
    // 筛选后当前页超出范围时回到最后一页
    if (page.value > 1 && posts.value.length === 0 && total.value > 0) {
      page.value = Math.max(1, Math.ceil(total.value / pageSize))
      await fetchPosts()
    }
  } catch (e) {
    console.error('加载博客列表失败', e)
    if (!hasCache) {
      error.value = '文章加载失败，请稍后重试'
      posts.value = []
      total.value = 0
    }
  } finally {
    loading.value = false
    applyListSeo()
  }
}

async function fetchCategories() {
  const cached = readCache('blog:categories', 10 * 60 * 1000)
  if (Array.isArray(cached)) {
    categories.value = cached
    applyListSeo()
  }
  try {
    const { data } = await blogApi.getCategories()
    categories.value = Array.isArray(data) ? data : []
    writeCache('blog:categories', categories.value)
  } catch {
    if (!Array.isArray(cached)) categories.value = []
  }
  applyListSeo()
}

function selectCategory(slug) {
  activeCategory.value = slug
  activeTag.value = ''
  page.value = 1
  syncUrl()
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function clearTag() {
  activeTag.value = ''
  page.value = 1
  syncUrl()
}

function applySearch() {
  searchTerm.value = keyword.value.trim()
  page.value = 1
  syncUrl()
}

function clearSearch() {
  keyword.value = ''
  searchTerm.value = ''
  page.value = 1
  syncUrl()
}

function resetFilters() {
  keyword.value = ''
  searchTerm.value = ''
  activeTag.value = ''
  activeCategory.value = ''
  page.value = 1
  syncUrl()
}

function goPage(n) {
  if (n < 1 || n > totalPages.value || n === page.value) return
  page.value = n
  syncUrl()
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

watch([activeCategory, activeTag, searchTerm, page], fetchPosts)

/** 列表页 SEO：筛选/搜索/标签页 noindex，canonical 指回 /blog；纯分页页自指并带页码 */
function applyListSeo() {
  const siteName = settings.siteName || 'TabHub 导航'
  const filtered = !!(activeCategory.value || activeTag.value || searchTerm.value)
  const cat = categories.value.find((c) => c.slug === activeCategory.value)
  const heading = cat
    ? `分类：${cat.name}`
    : activeTag.value
      ? `标签：${activeTag.value}`
      : searchTerm.value
        ? `搜索：${searchTerm.value}`
        : '博客'
  const suffix = !filtered && page.value > 1 ? ` - 第 ${page.value} 页` : ''
  const canonical = filtered
    ? `${SITE_URL}/blog`
    : page.value > 1
      ? `${SITE_URL}/blog?page=${page.value}`
      : `${SITE_URL}/blog`
  const description = filtered
    ? `${siteName} 博客文章筛选结果`
    : `${siteName} 博客频道，共 ${totalAll.value || total.value} 篇原创文章，分享技术笔记、AI 工具与实用攻略。`
  setSeo({
    title: `${heading}${suffix} - ${siteName}`,
    description,
    canonical,
    robots: filtered ? 'noindex,follow' : 'index,follow',
    type: 'website',
    siteName,
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: `${heading}${suffix} - ${siteName}`,
        url: canonical,
        description,
        inLanguage: 'zh-CN'
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: '首页', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: '博客', item: `${SITE_URL}/blog` }
        ]
      }
    ]
  })
}

onMounted(() => {
  applySavedTheme()
  fetchCategories()
  fetchPosts()
})
</script>

<style scoped>
.blog-page {
  position: relative;
  background:
    radial-gradient(900px 420px at 85% -5%, rgba(59, 130, 246, 0.08), transparent 60%),
    radial-gradient(700px 360px at -5% 30%, rgba(139, 92, 246, 0.06), transparent 60%),
    #f8fafc;
}
.blog-topbar {
  position: sticky;
  top: 0;
  z-index: 20;
  background: rgba(255, 255, 255, 0.82);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border-bottom: 1px solid rgba(226, 232, 240, 0.8);
}
.blog-nav-btn,
.blog-icon-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 10px;
  font-size: 13px;
  color: #475569;
  transition: background 0.2s, color 0.2s;
}
.blog-icon-btn { padding: 8px; }
.blog-nav-btn:hover,
.blog-icon-btn:hover { background: rgba(59, 130, 246, 0.08); color: #2563eb; }

.blog-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 13px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 500;
  color: #475569;
  background: rgba(255, 255, 255, 0.8);
  border: 1px solid rgba(226, 232, 240, 0.9);
  transition: all 0.2s;
}
.blog-chip:hover { border-color: rgba(96, 165, 250, 0.6); color: #2563eb; }
.blog-chip-active {
  color: #fff;
  background: linear-gradient(135deg, #3b82f6, #6366f1);
  border-color: transparent;
  box-shadow: 0 4px 14px rgba(59, 130, 246, 0.28);
}
.blog-chip-count {
  font-size: 11px;
  opacity: 0.75;
  font-variant-numeric: tabular-nums;
}

.blog-search {
  width: 100%;
  height: 38px;
  padding: 0 34px 0 36px;
  border-radius: 999px;
  font-size: 13px;
  color: #1e293b;
  background: rgba(255, 255, 255, 0.9);
  border: 1px solid rgba(226, 232, 240, 0.9);
  outline: none;
  transition: border-color 0.2s, box-shadow 0.2s;
}
.blog-search:focus {
  border-color: rgba(96, 165, 250, 0.75);
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.12);
}
.blog-search::placeholder { color: #94a3b8; }

.blog-card {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.9);
  border: 1px solid rgba(226, 232, 240, 0.85);
  box-shadow: 0 2px 12px rgba(15, 23, 42, 0.05);
  transition: transform 0.25s ease, box-shadow 0.25s ease, border-color 0.25s ease;
}
.blog-card:hover {
  transform: translateY(-4px);
  border-color: rgba(96, 165, 250, 0.55);
  box-shadow: 0 16px 34px rgba(37, 99, 235, 0.13);
}
.blog-skeleton { pointer-events: none; }
.blog-card-cover {
  position: relative;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}
.blog-card-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.55s ease;
}
.blog-card:hover .blog-card-cover img { transform: scale(1.05); }
.blog-card-letter {
  font-size: 44px;
  font-weight: 800;
  color: rgba(255, 255, 255, 0.92);
  text-shadow: 0 3px 16px rgba(0, 0, 0, 0.25);
}
.blog-card-cat {
  position: absolute;
  left: 12px;
  top: 12px;
  max-width: calc(100% - 80px);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
  color: #fff;
  background: rgba(15, 23, 42, 0.46);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}
.blog-card-pin {
  position: absolute;
  right: 12px;
  top: 12px;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
  color: #fff;
  background: rgba(239, 68, 68, 0.88);
}
.blog-card-title {
  font-size: 16.5px;
  font-weight: 700;
  line-height: 1.45;
  color: #1e293b;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  transition: color 0.2s;
}
.blog-card:hover .blog-card-title { color: #2563eb; }
.blog-card-summary {
  margin-top: 8px;
  font-size: 13.5px;
  line-height: 1.65;
  color: #64748b;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* ---------------- 前三篇「精选」大卡片（仅电脑端） ---------------- */
.blog-card-rank { display: none; }
@media (min-width: 1024px) {
  .blog-card.is-featured {
    position: relative;
    border-radius: 18px;
    border-color: rgba(96, 165, 250, 0.45);
    background: linear-gradient(180deg, #ffffff 0%, #f4f8ff 100%);
    box-shadow: 0 12px 32px rgba(37, 99, 235, 0.12), 0 2px 6px rgba(15, 23, 42, 0.04);
  }
  .blog-card.is-featured::before {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    top: 0;
    height: 4px;
    z-index: 3;
    background: linear-gradient(90deg, #3b82f6, #6366f1, #a855f7);
  }
  .blog-card.is-featured:hover {
    transform: translateY(-6px);
    border-color: rgba(99, 102, 241, 0.65);
    box-shadow: 0 22px 46px rgba(37, 99, 235, 0.20);
  }
  .blog-card.is-featured .blog-card-cover {
    aspect-ratio: 16 / 10;
  }
  .blog-card.is-featured .blog-card-title {
    font-size: 19px;
    line-height: 1.42;
  }
  .blog-card.is-featured .blog-card-summary {
    font-size: 14px;
    -webkit-line-clamp: 3;
  }
  .blog-card.is-featured > div:last-child {
    padding: 22px 22px 20px;
  }
  .blog-card-rank {
    display: inline-flex;
    align-items: center;
    position: absolute;
    left: 12px;
    bottom: 12px;
    padding: 4px 10px;
    border-radius: 999px;
    font-size: 11.5px;
    font-weight: 800;
    letter-spacing: 0.4px;
    color: #fff;
    box-shadow: 0 4px 12px rgba(15, 23, 42, 0.28);
  }
  .blog-card-rank.rank-1 { background: linear-gradient(135deg, #3b82f6, #1d4ed8); }
  .blog-card-rank.rank-2 { background: linear-gradient(135deg, #60a5fa, #3b82f6); }
  .blog-card-rank.rank-3 { background: linear-gradient(135deg, #93c5fd, #60a5fa); }
}

.blog-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 72px 16px;
  text-align: center;
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.75);
  border: 1px dashed rgba(203, 213, 225, 0.9);
}
.blog-retry {
  margin-top: 16px;
  padding: 8px 18px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 600;
  color: #2563eb;
  background: rgba(59, 130, 246, 0.1);
  border: 1px solid rgba(59, 130, 246, 0.25);
  transition: all 0.2s;
}
.blog-retry:hover { background: rgba(59, 130, 246, 0.18); }

.blog-page-btn {
  min-width: 36px;
  height: 36px;
  padding: 0 12px;
  border-radius: 10px;
  font-size: 13px;
  color: #475569;
  background: rgba(255, 255, 255, 0.85);
  border: 1px solid rgba(226, 232, 240, 0.9);
  transition: all 0.2s;
}
.blog-page-btn:hover:not(:disabled) { border-color: rgba(96, 165, 250, 0.65); color: #2563eb; }
.blog-page-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.blog-page-btn.is-active {
  color: #fff;
  background: linear-gradient(135deg, #3b82f6, #6366f1);
  border-color: transparent;
  font-weight: 700;
}
</style>

<style>
/* 前台暗色主题（html.dark 由主题切换按钮添加）
   注意：Vue scoped 样式里不能写 :global(.dark) .x，编译会丢失后代选择器，所以暗色规则统一放这里 */
.dark .blog-page {
  background:
    radial-gradient(900px 420px at 85% -5%, rgba(34, 211, 238, 0.07), transparent 60%),
    radial-gradient(700px 360px at -5% 30%, rgba(139, 92, 246, 0.08), transparent 60%),
    #0f172a;
}
.dark .blog-topbar {
  background: rgba(15, 23, 42, 0.82);
  border-bottom-color: rgba(51, 65, 85, 0.7);
}
.dark .blog-nav-btn,
.dark .blog-icon-btn { color: #94a3b8; }
.dark .blog-nav-btn:hover,
.dark .blog-icon-btn:hover { background: rgba(148, 163, 184, 0.14); color: #93c5fd; }
.dark .blog-icon-btn.theme-toggle {
  color: #fcd34d;
  background: rgba(251, 191, 36, 0.14);
}
.dark .blog-icon-btn.theme-toggle:hover {
  color: #fde68a;
  background: rgba(251, 191, 36, 0.24);
}
.dark .blog-chip {
  color: #94a3b8;
  background: rgba(30, 41, 59, 0.66);
  border-color: rgba(71, 85, 105, 0.55);
}
.dark .blog-chip:hover { color: #93c5fd; border-color: rgba(96, 165, 250, 0.5); }
.dark .blog-chip-active {
  color: #fff;
  background: linear-gradient(135deg, #3b82f6, #6366f1);
  border-color: transparent;
}
.dark .blog-search {
  color: #e2e8f0;
  background: rgba(30, 41, 59, 0.72);
  border-color: rgba(71, 85, 105, 0.55);
}
.dark .blog-card {
  background: rgba(30, 41, 59, 0.72);
  border-color: rgba(71, 85, 105, 0.5);
  box-shadow: 0 2px 14px rgba(0, 0, 0, 0.28);
}
.dark .blog-card:hover {
  border-color: rgba(96, 165, 250, 0.5);
  box-shadow: 0 16px 34px rgba(0, 0, 0, 0.42);
}
@media (min-width: 1024px) {
  .dark .blog-card.is-featured {
    background: linear-gradient(180deg, rgba(30, 41, 59, 0.92), rgba(30, 41, 59, 0.72));
    border-color: rgba(96, 165, 250, 0.38);
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
  }
  .dark .blog-card.is-featured:hover {
    border-color: rgba(129, 140, 248, 0.65);
    box-shadow: 0 22px 46px rgba(0, 0, 0, 0.5);
  }
}
@media (min-width: 1024px) {
  .dark .blog-card.is-featured {
    background: linear-gradient(180deg, rgba(30, 41, 59, 0.92), rgba(30, 41, 59, 0.72));
    border-color: rgba(96, 165, 250, 0.38);
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
  }
  .dark .blog-card.is-featured:hover {
    border-color: rgba(129, 140, 248, 0.65);
    box-shadow: 0 22px 46px rgba(0, 0, 0, 0.5);
  }
}
.dark .blog-card-title { color: #e2e8f0; }
.dark .blog-card:hover .blog-card-title { color: #93c5fd; }
.dark .blog-card-summary { color: #94a3b8; }
.dark .blog-empty {
  background: rgba(30, 41, 59, 0.5);
  border-color: rgba(71, 85, 105, 0.6);
}
.dark .blog-retry { color: #93c5fd; background: rgba(59, 130, 246, 0.16); }
.dark .blog-page-btn {
  color: #94a3b8;
  background: rgba(30, 41, 59, 0.66);
  border-color: rgba(71, 85, 105, 0.55);
}
.dark .blog-page-btn:hover:not(:disabled) { color: #93c5fd; border-color: rgba(96, 165, 250, 0.55); }
.dark .blog-page-btn.is-active { color: #fff; background: linear-gradient(135deg, #2563eb, #4f46e5); }

/* 骨架扫光与列表淡入 */
.sk {
  background: linear-gradient(90deg, rgba(226, 232, 240, 0.72) 25%, rgba(241, 245, 249, 0.96) 50%, rgba(226, 232, 240, 0.72) 75%);
  background-size: 200% 100%;
  animation: sk-shimmer 1.4s ease-in-out infinite;
}
.dark .sk {
  background: linear-gradient(90deg, rgba(51, 65, 85, 0.5) 25%, rgba(71, 85, 105, 0.7) 50%, rgba(51, 65, 85, 0.5) 75%);
  background-size: 200% 100%;
}
@keyframes sk-shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}
.blog-list-enter {
  animation: blogListIn 0.34s cubic-bezier(0.22, 0.61, 0.36, 1) both;
}
@keyframes blogListIn {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
}
@media (prefers-reduced-motion: reduce) {
  .blog-list-enter, .sk { animation: none; }
}
</style>
