<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import { softwareApi } from '../api/software'
import { useSettings, getImageUrl } from '../composables/useSettings'
import { useTheme } from '../composables/useTheme'
import { setSeo } from '../utils/seo'
import { readCache, writeCache } from '../utils/swr'

/**
 * 专业软件下载页（参考软仓分类逻辑）：
 * - 分类分组展示，每组内为正方形方块按钮；点击方块弹出「版本链接」弹窗
 *   （弹窗内可一键复制链接，也可按钮直达夸克网盘），不再直接跳转详情页
 * - 数据来自独立接口 /api/software（与网址导航 Site/Category 完全分开）
 */
const CACHE_KEY = 'software:list'
const CACHE_TTL = 10 * 60 * 1000

const { settings } = useSettings()
const { isDark, toggleTheme, applySavedTheme } = useTheme()

const categories = ref([])
const items = ref([])
const loading = ref(true)
const error = ref('')
const keyword = ref('')
const activeCategoryId = ref(null)
const failedIcons = ref(new Set())

const AVATAR_COLORS = [
  '#3B82F6', '#6366F1', '#8B5CF6', '#A855F7', '#EC4899', '#EF4444',
  '#F97316', '#F59E0B', '#10B981', '#14B8A6', '#06B6D4', '#0EA5E9'
]

function initial(item) {
  const t = (item.name || '').trim()
  return t ? Array.from(t)[0].toUpperCase() : '?'
}

function avatarGradient(item) {
  const t = item.name || ''
  let h = 0
  for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0
  const c1 = AVATAR_COLORS[h % AVATAR_COLORS.length]
  const c2 = AVATAR_COLORS[(h + 4) % AVATAR_COLORS.length]
  return `linear-gradient(135deg, ${c1}, ${c2})`
}

function iconUrl(icon) {
  if (!icon) return ''
  if (/^(https?:|data:image\/)/i.test(icon)) return icon
  return getImageUrl(icon)
}

function onIconError(id) {
  failedIcons.value.add(id)
}

/** 搜索过滤后的条目（名称 + 说明） */
const matchedItems = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  if (!kw) return items.value
  return items.value.filter((it) =>
    `${it.name || ''} ${it.description || ''}`.toLowerCase().includes(kw)
  )
})

/** 当前选中分类对象 */
function categoryById(id) {
  return categories.value.find((c) => c.id === id) || null
}

const totalMatched = computed(() => matchedItems.value.length)

/* ---------- 二级分组（软仓式：按软件家族归组，如 CAD 下的 AutoCAD / CAD建筑版 / CAD机械版） ---------- */
const activeFamily = ref(null)

/** 去掉名称末尾的版本号得到“家族”名：CAD2026 / CAD2025 → CAD；AutoCAD Map 3D 2026 → AutoCAD Map 3D */
function familyKey(name) {
  const n = String(name || '').trim()
  if (!n) return ''
  return n
    .replace(/\s*(20\d{2}|19\d{2})\s*$/, '')
    .replace(/\s*[vV]\d+(\.\d+)*\s*$/, '')
    .replace(/\s*\(64bit\)\s*$/, '')
    .trim()
}

/** 当前分类（或全部）下的软件按家族分组；有多个版本的家族单独成组，单个的保持平铺 */
const familyData = computed(() => {
  const source =
    activeCategoryId.value == null
      ? matchedItems.value
      : matchedItems.value.filter((it) => it.categoryId === activeCategoryId.value)
  const map = new Map()
  const order = []
  for (const it of source) {
    const key = familyKey(it.name) || it.name
    if (!map.has(key)) {
      map.set(key, [])
      order.push(key)
    }
    map.get(key).push(it)
  }
  const multi = []
  const singles = []
  for (const key of order) {
    const g = { name: key, items: map.get(key) }
    if (g.items.length > 1) multi.push(g)
    else singles.push(...g.items)
  }
  return { multi, singles, hasMulti: multi.length > 0 }
})

/** 内容区实际渲染的分组：选中某个家族时只显示该家族 */
const displayBlocks = computed(() => {
  if (activeFamily.value) {
    const g = familyData.value.multi.find((x) => x.name === activeFamily.value)
    return g ? [{ name: g.name, items: g.items }] : []
  }
  return familyData.value.multi
})

function selectFamily(name) {
  activeFamily.value = activeFamily.value === name ? null : name
}

watch(activeCategoryId, () => {
  activeFamily.value = null
})

/** 分类芯片：只显示有可见软件的分类（避免空分类占位） */
const visibleCategories = computed(() => {
  const counts = new Map()
  for (const it of items.value) {
    if (it.categoryId != null) counts.set(it.categoryId, (counts.get(it.categoryId) || 0) + 1)
  }
  return categories.value
    .filter((c) => (counts.get(c.id) || 0) > 0)
    .map((c) => ({ ...c, count: counts.get(c.id) || 0 }))
})

const hasUncategorized = computed(() => {
  const knownIds = new Set(categories.value.map((c) => c.id))
  return items.value.some((it) => it.categoryId == null || !knownIds.has(it.categoryId))
})

function selectCategory(id) {
  activeCategoryId.value = activeCategoryId.value === id ? null : id
}
function trackClick() {
  if (!activeItem.value) return
  softwareApi.click(activeItem.value.id).catch(() => {})
}

/* ---------- 版本链接弹窗 ---------- */
const activeItem = ref(null)
const modalEl = ref(null)
const closeBtnEl = ref(null)
const copiedKey = ref('')
let copyTimer = null
let lastFocus = null

/** 弹窗内的有效下载链接（仅 http/https） */
const activeLinks = computed(() => {
  const list = Array.isArray(activeItem.value?.links) ? activeItem.value.links : []
  return list.filter((l) => {
    try {
      const u = new URL(l.url)
      return u.protocol === 'http:' || u.protocol === 'https:'
    } catch {
      return false
    }
  })
})

function categoryName(item) {
  const cat = categories.value.find((c) => c.id === item?.categoryId)
  return cat ? cat.name : ''
}

function openModal(item) {
  lastFocus = typeof document !== 'undefined' ? document.activeElement : null
  copiedKey.value = ''
  activeItem.value = item
  nextTick(() => closeBtnEl.value?.focus?.())
}

function closeModal() {
  activeItem.value = null
  copiedKey.value = ''
  if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus()
  lastFocus = null
}

watch(activeItem, (v) => {
  if (typeof document === 'undefined') return
  document.body.style.overflow = v ? 'hidden' : ''
})

function onKeydown(e) {
  if (!activeItem.value) return
  if (e.key === 'Escape') {
    e.preventDefault()
    closeModal()
  }
}

/** 焦点锁定在弹窗内（Tab 循环） */
function trapFocus(e) {
  const root = modalEl.value
  if (!root) return
  const focusables = Array.from(
    root.querySelectorAll('a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])')
  ).filter((el) => el.offsetParent !== null)
  if (!focusables.length) return
  const first = focusables[0]
  const last = focusables[focusables.length - 1]
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault()
    first.focus()
  }
}

/** 复制链接：优先 Clipboard API，非安全上下文降级 execCommand */
async function writeClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text)
    return
  }
  const ta = document.createElement('textarea')
  ta.value = text
  ta.setAttribute('readonly', '')
  ta.style.position = 'fixed'
  ta.style.top = '-1000px'
  ta.style.opacity = '0'
  document.body.appendChild(ta)
  ta.select()
  let ok = false
  try {
    ok = document.execCommand('copy')
  } finally {
    document.body.removeChild(ta)
  }
  if (!ok) throw new Error('copy failed')
}

function linkKey(link, index) {
  return link.id || `idx-${index}`
}

function copyState(link, index) {
  const key = linkKey(link, index)
  if (copiedKey.value === key) return 'done'
  if (copiedKey.value === `fail-${key}`) return 'fail'
  return ''
}

async function copyLink(link, index) {
  const key = linkKey(link, index)
  try {
    await writeClipboard(link.url)
    copiedKey.value = key
  } catch (err) {
    console.warn('Copy link failed:', err)
    copiedKey.value = `fail-${key}`
  }
  clearTimeout(copyTimer)
  copyTimer = setTimeout(() => {
    copiedKey.value = ''
  }, 1600)
}

onMounted(() => {
  document.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = ''
  clearTimeout(copyTimer)
})

function applySeo() {
  const siteName = settings.siteName || 'TabHub 导航'
  setSeo({
    title: `专业软件下载 - ${siteName}`,
    description: '精选专业软件合集，按分类浏览，点击方块即可查看各版本夸克网盘下载链接，支持一键复制或直达。',
    canonical: '/software',
    robots: 'index,follow'
  })
}

watch(() => settings.siteName, applySeo)

function applyData(data) {
  if (!data || typeof data !== 'object') return false
  categories.value = Array.isArray(data.categories) ? data.categories : []
  items.value = Array.isArray(data.items) ? data.items : []
  return true
}

async function load() {
  error.value = ''
  try {
    const res = await softwareApi.getList()
    const data = res.data || {}
    categories.value = Array.isArray(data.categories) ? data.categories : []
    items.value = Array.isArray(data.items) ? data.items : []
    writeCache(CACHE_KEY, data)
  } catch (err) {
    console.error('Failed to load software list:', err)
    if (!items.value.length) error.value = '加载失败，请稍后重试'
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  applySavedTheme()
  applySeo()

  const cached = readCache(CACHE_KEY, CACHE_TTL)
  if (applyData(cached)) loading.value = false
  await load()
})
</script>

<template>
  <div class="soft-page min-h-screen">
    <header class="soft-topbar">
      <div class="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <router-link to="/" class="soft-nav-btn" title="返回首页">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
            </svg>
            <span>首页</span>
          </router-link>
          <span class="text-slate-300 dark:text-slate-600">/</span>
          <span class="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">专业软件下载</span>
        </div>
        <button class="soft-icon-btn theme-toggle" :title="isDark ? '切换到亮色模式' : '切换到暗色模式'" @click="toggleTheme">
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
      <div class="mb-5">
        <h1 class="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-800 dark:text-slate-100">专业软件下载</h1>
        <p class="mt-2 text-sm text-slate-500 dark:text-slate-400">
          按分类浏览，点击方块弹出各版本夸克网盘链接，可复制也可直达<span v-if="items.length"> · 共 {{ items.length }} 个软件</span>
        </p>
      </div>

      <!-- 搜索 -->
      <div class="relative w-full sm:w-72 mb-4">
        <svg class="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        <input v-model="keyword" type="text" placeholder="搜索软件名称…" class="soft-search" />
        <button
          v-if="keyword"
          class="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          title="清空搜索"
          @click="keyword = ''"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <!-- 软仓式布局：左侧分类侧边栏 + 右侧内容（右侧含二级家族选项） -->
      <div class="soft-layout">
        <!-- 桌面端：左侧分类栏 -->
        <aside class="soft-side">
          <div class="soft-side-head">分类</div>
          <button
            type="button"
            class="soft-side-item"
            :class="{ 'is-active': activeCategoryId == null }"
            @click="activeCategoryId = null"
          >
            <span class="soft-side-name">全部</span>
            <span class="soft-side-count">{{ items.length }}</span>
          </button>
          <button
            v-for="cat in visibleCategories"
            :key="cat.id"
            type="button"
            class="soft-side-item"
            :class="{ 'is-active': activeCategoryId === cat.id }"
            @click="activeCategoryId = cat.id"
          >
            <span class="soft-side-name">{{ cat.name }}</span>
            <span class="soft-side-count">{{ cat.count }}</span>
          </button>
          <button v-if="hasUncategorized" type="button" class="soft-side-item is-static" disabled>未分类</button>
        </aside>

        <!-- 右侧内容 -->
        <section class="soft-main">
          <!-- 手机端：分类横向滑动条 -->
          <div v-if="!loading && visibleCategories.length" class="soft-chips soft-chips-mobile">
            <button class="soft-chip" :class="{ 'is-active': activeCategoryId == null }" @click="activeCategoryId = null">
              全部
              <span class="soft-chip-count">{{ items.length }}</span>
            </button>
            <button
              v-for="cat in visibleCategories"
              :key="cat.id"
              class="soft-chip"
              :class="{ 'is-active': activeCategoryId === cat.id }"
              @click="selectCategory(cat.id)"
            >
              {{ cat.name }}
              <span class="soft-chip-count">{{ cat.count }}</span>
            </button>
            <button v-if="hasUncategorized" class="soft-chip is-static" disabled>未分类</button>
          </div>

          <!-- 当前分类标题 -->
          <div v-if="!loading && activeCategoryId != null && categoryById(activeCategoryId)" class="soft-main-head">
            <h2 class="text-xl font-extrabold text-slate-800 dark:text-slate-100">{{ categoryById(activeCategoryId).name }}</h2>
            <p v-if="categoryById(activeCategoryId).desc" class="mt-1 text-xs text-slate-400 dark:text-slate-500 leading-relaxed">
              {{ categoryById(activeCategoryId).desc }}
            </p>
          </div>

          <!-- 二级选项：软件家族（如 CAD 下的 AutoCAD / CAD建筑版 / CAD机械版） -->
          <div v-if="!loading && familyData.hasMulti" class="soft-subchips">
            <button
              type="button"
              class="soft-chip"
              :class="{ 'is-active': activeFamily == null }"
              @click="selectFamily(null)"
            >
              全部家族
            </button>
            <button
              v-for="g in familyData.multi"
              :key="g.name"
              type="button"
              class="soft-chip"
              :class="{ 'is-active': activeFamily === g.name }"
              @click="selectFamily(g.name)"
            >
              {{ g.name }}
              <span class="soft-chip-count">{{ g.items.length }}</span>
            </button>
          </div>

          <!-- 加载骨架 -->
          <div v-if="loading" class="mt-6 space-y-8">
            <div v-for="s in 2" :key="s">
              <div class="soft-skel-title"></div>
              <div class="soft-grid">
                <div v-for="i in 8" :key="i" class="soft-tile soft-skeleton"></div>
              </div>
            </div>
          </div>

          <!-- 加载失败 -->
          <div v-else-if="error" class="soft-empty">
            <p class="text-slate-500 dark:text-slate-400">{{ error }}</p>
            <button class="soft-retry" @click="load">重新加载</button>
          </div>

          <!-- 方块按钮：家族分组 + 其余平铺 -->
          <div v-else-if="displayBlocks.length || familyData.singles.length" class="mt-4">
            <p v-if="keyword.trim()" class="text-xs text-slate-400 -mt-2">找到 {{ totalMatched }} 个匹配的软件</p>

            <section v-for="block in displayBlocks" :key="block.name" class="soft-section soft-section-space">
              <h3 class="soft-subhead">
                {{ block.name }}
                <span>({{ block.items.length }})</span>
              </h3>
              <div class="soft-grid">
                <button
                  v-for="item in block.items"
                  :key="item.id"
                  type="button"
                  class="soft-tile group"
                  :title="`${item.name} · 点击查看下载链接`"
                  :aria-label="`${item.name}，查看下载链接`"
                  @click="openModal(item)"
                >
                  <span class="soft-dl-badge" aria-hidden="true">
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3" />
                    </svg>
                  </span>
                  <span class="soft-tile-icon">
                    <img
                      v-if="item.icon && !failedIcons.has(item.id)"
                      :src="iconUrl(item.icon)"
                      :alt="item.name"
                      loading="lazy"
                      decoding="async"
                      @error="onIconError(item.id)"
                    />
                    <span v-else class="soft-tile-letter" :style="{ background: avatarGradient(item) }">{{ initial(item) }}</span>
                  </span>
                  <span class="soft-tile-name">{{ item.name }}</span>
                  <span v-if="item.description" class="soft-tile-desc">{{ item.description }}</span>
                </button>
              </div>
            </section>

            <div v-if="familyData.singles.length && !activeFamily" class="soft-grid soft-grid-singles">
              <button
                v-for="item in familyData.singles"
                :key="item.id"
                type="button"
                class="soft-tile group"
                :title="`${item.name} · 点击查看下载链接`"
                :aria-label="`${item.name}，查看下载链接`"
                @click="openModal(item)"
              >
                <span class="soft-dl-badge" aria-hidden="true">
                  <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3" />
                  </svg>
                </span>
                <span class="soft-tile-icon">
                  <img
                    v-if="item.icon && !failedIcons.has(item.id)"
                    :src="iconUrl(item.icon)"
                    :alt="item.name"
                    loading="lazy"
                    decoding="async"
                    @error="onIconError(item.id)"
                  />
                  <span v-else class="soft-tile-letter" :style="{ background: avatarGradient(item) }">{{ initial(item) }}</span>
                </span>
                <span class="soft-tile-name">{{ item.name }}</span>
                <span v-if="item.description" class="soft-tile-desc">{{ item.description }}</span>
              </button>
            </div>
          </div>

          <!-- 空状态 -->
          <div v-else class="soft-empty">
            <div class="w-14 h-14 rounded-2xl bg-blue-50 dark:bg-slate-800 flex items-center justify-center mb-4">
              <svg class="w-7 h-7 text-blue-400" fill="none" stroke="currentColor" stroke-width="1.6" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M4 7a2 2 0 012-2h12a2 2 0 012 2v10a2 2 0 01-2 2H6a2 2 0 01-2-2V7zm8 2v7m0 0l-3-3m3 3l3-3" />
              </svg>
            </div>
            <p class="text-slate-500 dark:text-slate-400">
              {{ keyword.trim() || activeCategoryId != null ? '没有找到相关软件，换个关键词或分类试试' : '还没有添加软件，稍后再来看看' }}
            </p>
            <button v-if="keyword.trim() || activeCategoryId != null" class="soft-retry" @click="keyword = ''; activeCategoryId = null">查看全部</button>
          </div>
        </section>
      </div>
    </main>

    <!-- 版本链接弹窗 -->
    <Teleport to="body">
      <Transition name="soft-pop">
        <div v-if="activeItem" class="soft-modal-mask" @click.self="closeModal">
          <div
            ref="modalEl"
            class="soft-modal"
            role="dialog"
            aria-modal="true"
            :aria-label="`${activeItem.name} 下载链接`"
            @keydown.tab="trapFocus"
          >
            <button ref="closeBtnEl" type="button" class="soft-modal-close" title="关闭（Esc）" aria-label="关闭" @click="closeModal">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>

            <div class="soft-modal-head">
              <div class="soft-modal-icon">
                <img
                  v-if="activeItem.icon && !failedIcons.has(activeItem.id)"
                  :src="iconUrl(activeItem.icon)"
                  :alt="activeItem.name"
                />
                <span v-else class="soft-tile-letter" :style="{ background: avatarGradient(activeItem) }">{{ initial(activeItem) }}</span>
              </div>
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <h2 class="soft-modal-title">{{ activeItem.name }}</h2>
                  <span v-if="categoryName(activeItem)" class="soft-cat-tag">{{ categoryName(activeItem) }}</span>
                </div>
                <p v-if="activeItem.description" class="soft-modal-desc">{{ activeItem.description }}</p>
              </div>
            </div>

            <div class="soft-modal-notice">
              <svg class="w-4 h-4 flex-none mt-0.5" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>以下为夸克网盘分享链接：可复制链接自行打开，或点「直达下载」前往，保存到自己的网盘后即可下载。</span>
            </div>

            <div v-if="activeLinks.length" class="soft-modal-list">
              <div v-for="(link, index) in activeLinks" :key="link.id || index" class="soft-link-row">
                <div class="soft-link-info">
                  <span class="soft-link-title">{{ link.version || '全部版本' }}</span>
                  <span class="soft-link-url" :title="link.url">{{ link.url }}</span>
                </div>
                <div class="soft-link-actions">
                  <button
                    type="button"
                    class="soft-btn-copy"
                    :class="{ 'is-done': copyState(link, index) === 'done', 'is-fail': copyState(link, index) === 'fail' }"
                    @click="copyLink(link, index)"
                  >
                    <svg v-if="copyState(link, index) === 'done'" class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                    <svg v-else class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="1.9" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                    {{ copyState(link, index) === 'fail' ? '复制失败' : copyState(link, index) === 'done' ? '已复制' : '复制链接' }}
                  </button>
                  <a
                    :href="link.url"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="soft-btn-go"
                    @click="trackClick"
                  >
                    直达下载
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M7 17L17 7M17 7H9m8 0v8" />
                    </svg>
                  </a>
                </div>
              </div>
            </div>

            <div v-else class="soft-modal-empty">暂无下载链接，稍后再来看看</div>

            <div class="soft-modal-foot">
              <router-link :to="`/software/${activeItem.id}`" class="soft-modal-detail" @click="closeModal">
                查看软件详情页
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              </router-link>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.soft-page {
  position: relative;
  background:
    radial-gradient(900px 420px at 85% -5%, rgba(59, 130, 246, 0.09), transparent 60%),
    radial-gradient(700px 360px at -5% 30%, rgba(139, 92, 246, 0.07), transparent 60%),
    #f8fafc;
}
.dark .soft-page {
  background:
    radial-gradient(900px 420px at 85% -5%, rgba(59, 130, 246, 0.12), transparent 60%),
    radial-gradient(700px 360px at -5% 30%, rgba(139, 92, 246, 0.1), transparent 60%),
    #0f172a;
}

.soft-topbar {
  position: sticky;
  top: 0;
  z-index: 20;
  background: rgba(255, 255, 255, 0.82);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border-bottom: 1px solid rgba(226, 232, 240, 0.8);
}
.dark .soft-topbar {
  background: rgba(15, 23, 42, 0.82);
  border-bottom-color: rgba(51, 65, 85, 0.6);
}

.soft-nav-btn,
.soft-icon-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 10px;
  font-size: 13px;
  color: #475569;
  transition: background 0.2s, color 0.2s;
}
.soft-icon-btn { padding: 8px; }
.soft-nav-btn:hover,
.soft-icon-btn:hover { background: rgba(59, 130, 246, 0.08); color: #2563eb; }
.dark .soft-nav-btn,
.dark .soft-icon-btn { color: #94a3b8; }
.dark .soft-nav-btn:hover,
.dark .soft-icon-btn:hover { background: rgba(59, 130, 246, 0.14); color: #60a5fa; }

.soft-search {
  width: 100%;
  height: 38px;
  padding: 0 36px;
  border-radius: 999px;
  font-size: 13px;
  color: #1e293b;
  background: rgba(255, 255, 255, 0.9);
  border: 1px solid rgba(226, 232, 240, 0.9);
  outline: none;
  transition: border-color 0.2s, box-shadow 0.2s;
}
.soft-search:focus {
  border-color: rgba(96, 165, 250, 0.75);
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.12);
}
.soft-search::placeholder { color: #94a3b8; }
.dark .soft-search {
  color: #e2e8f0;
  background: rgba(30, 41, 59, 0.75);
  border-color: rgba(51, 65, 85, 0.9);
}
.dark .soft-search::placeholder { color: #64748b; }

/* 分类芯片 */
.soft-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.soft-chip {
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
  cursor: pointer;
}
.soft-chip:hover { border-color: rgba(96, 165, 250, 0.6); color: #2563eb; }
.soft-chip.is-active {
  color: #fff;
  background: linear-gradient(135deg, #3b82f6, #6366f1);
  border-color: transparent;
  box-shadow: 0 4px 14px rgba(59, 130, 246, 0.28);
}
.soft-chip.is-static { opacity: 0.6; cursor: default; }
.soft-chip-count {
  font-size: 11px;
  opacity: 0.75;
  font-variant-numeric: tabular-nums;
}
.dark .soft-chip {
  color: #cbd5e1;
  background: rgba(30, 41, 59, 0.7);
  border-color: rgba(51, 65, 85, 0.9);
}
.dark .soft-chip:hover { border-color: rgba(96, 165, 250, 0.5); color: #93c5fd; }
.dark .soft-chip.is-active { color: #fff; border-color: transparent; }

/* 分类分组 */
.soft-section { min-width: 0; }

/* 软仓式布局：左侧分类栏 + 右侧内容 */
.soft-layout {
  display: grid;
  grid-template-columns: 232px minmax(0, 1fr);
  gap: 26px;
  align-items: start;
}
.soft-side {
  position: sticky;
  top: 74px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 14px 12px;
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.72);
  border: 1px solid rgba(226, 232, 240, 0.9);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
  max-height: calc(100vh - 98px);
  overflow-y: auto;
}
.soft-side-head {
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: #94a3b8;
  padding: 2px 10px 8px;
}
.soft-side-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 9px 12px;
  border-radius: 12px;
  font-size: 14px;
  color: #475569;
  background: transparent;
  border: none;
  text-align: left;
  cursor: pointer;
  transition: background 0.18s, color 0.18s;
}
.soft-side-item:hover { background: rgba(59, 130, 246, 0.08); color: #2563eb; }
.soft-side-item.is-active {
  color: #fff;
  background: linear-gradient(135deg, #3b82f6, #6366f1);
  box-shadow: 0 6px 16px rgba(59, 130, 246, 0.28);
}
.soft-side-item.is-static { opacity: 0.55; cursor: default; }
.soft-side-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.soft-side-count { flex: none; font-size: 12px; opacity: 0.75; font-variant-numeric: tabular-nums; }
.dark .soft-side {
  background: rgba(30, 41, 59, 0.62);
  border-color: rgba(51, 65, 85, 0.9);
  box-shadow: none;
}
.dark .soft-side-item { color: #cbd5e1; }
.dark .soft-side-item:hover { background: rgba(59, 130, 246, 0.14); color: #93c5fd; }

.soft-main-head h2 { font-size: 21px; line-height: 1.3; }

/* 二级家族选项 */
.soft-subchips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin: 14px 0 4px;
}
.soft-section-space { margin-top: 22px; }
.soft-subhead {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin: 0 0 12px;
  font-size: 15px;
  font-weight: 700;
  color: #334155;
}
.soft-subhead span { font-size: 12px; font-weight: 400; color: #94a3b8; }
.dark .soft-subhead { color: #cbd5e1; }
.dark .soft-subhead span { color: #64748b; }
.soft-grid-singles { margin-top: 22px; }

@media (max-width: 1023px) {
  .soft-layout { grid-template-columns: 1fr; gap: 0; }
  .soft-side { display: none; }
}
@media (min-width: 1024px) {
  .soft-chips-mobile { display: none; }
}

/* 正方形方块按钮网格 */
.soft-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(158px, 1fr));
  gap: 16px;
}
.soft-tile {
  position: relative;
  aspect-ratio: 1 / 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 14px 10px 12px;
  border-radius: 20px;
  overflow: hidden;
  text-align: center;
  background: rgba(255, 255, 255, 0.86);
  border: 1px solid rgba(226, 232, 240, 0.9);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
  transition: transform 0.22s ease, box-shadow 0.22s ease, border-color 0.22s ease, background 0.22s ease;
}
.soft-tile:hover {
  transform: translateY(-4px);
  background: #fff;
  border-color: rgba(96, 165, 250, 0.75);
  box-shadow: 0 14px 30px -12px rgba(59, 130, 246, 0.35), 0 4px 10px rgba(15, 23, 42, 0.05);
}
.dark .soft-tile {
  background: rgba(30, 41, 59, 0.72);
  border-color: rgba(51, 65, 85, 0.85);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
}
.dark .soft-tile:hover {
  background: rgba(30, 41, 59, 0.95);
  border-color: rgba(96, 165, 250, 0.55);
  box-shadow: 0 14px 30px -12px rgba(59, 130, 246, 0.35);
}

.soft-tile-icon {
  width: 52px;
  height: 52px;
  flex: none;
  border-radius: 15px;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(241, 245, 249, 0.9);
  transition: transform 0.22s ease;
}
.dark .soft-tile-icon { background: rgba(15, 23, 42, 0.55); }
.soft-tile:hover .soft-tile-icon { transform: scale(1.06); }
.soft-tile-icon img { width: 40px; height: 40px; object-fit: contain; }
.soft-tile-letter {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 21px;
  font-weight: 700;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.18);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.28);
  user-select: none;
}

.soft-tile-name {
  font-size: 13.5px;
  font-weight: 600;
  line-height: 1.35;
  color: #1e293b;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}
.dark .soft-tile-name { color: #e2e8f0; }
.soft-tile-desc {
  max-width: 100%;
  font-size: 11px;
  color: #94a3b8;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dark .soft-tile-desc { color: #64748b; }

.soft-dl-badge {
  position: absolute;
  top: 10px;
  right: 10px;
  width: 24px;
  height: 24px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #94a3b8;
  background: rgba(241, 245, 249, 0.9);
  opacity: 0.75;
  transition: all 0.22s ease;
}
.dark .soft-dl-badge { color: #64748b; background: rgba(15, 23, 42, 0.6); }
.soft-tile:hover .soft-dl-badge {
  color: #fff;
  background: linear-gradient(135deg, #3b82f6, #6366f1);
  opacity: 1;
}

@media (max-width: 639px) {
  .soft-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
  }
  .soft-tile {
    border-radius: 16px;
    padding: 8px 6px;
    gap: 6px;
  }
  .soft-tile-icon { width: 40px; height: 40px; border-radius: 11px; }
  .soft-tile-icon img { width: 28px; height: 28px; }
  .soft-tile-letter { font-size: 17px; }
  .soft-tile-name { font-size: 12px; }
  .soft-tile-desc { display: none; }
  .soft-dl-badge { width: 20px; height: 20px; top: 6px; right: 6px; }
  .soft-dl-badge svg { width: 11px; height: 11px; }
}

/* 骨架 */
.soft-skel-title {
  width: 140px;
  height: 20px;
  border-radius: 8px;
  margin-bottom: 16px;
  background: linear-gradient(90deg, rgba(226, 232, 240, 0.55) 25%, rgba(241, 245, 249, 0.9) 37%, rgba(226, 232, 240, 0.55) 63%);
  background-size: 400% 100%;
  animation: soft-shimmer 1.4s ease infinite;
}
.soft-skeleton {
  border-color: transparent;
  background: linear-gradient(90deg, rgba(226, 232, 240, 0.55) 25%, rgba(241, 245, 249, 0.9) 37%, rgba(226, 232, 240, 0.55) 63%);
  background-size: 400% 100%;
  animation: soft-shimmer 1.4s ease infinite;
}
.dark .soft-skel-title,
.dark .soft-skeleton {
  background: linear-gradient(90deg, rgba(30, 41, 59, 0.6) 25%, rgba(51, 65, 85, 0.8) 37%, rgba(30, 41, 59, 0.6) 63%);
  background-size: 400% 100%;
}
@keyframes soft-shimmer {
  0% { background-position: 100% 0; }
  100% { background-position: 0 0; }
}

.soft-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 64px 16px;
}
.soft-retry {
  margin-top: 14px;
  padding: 7px 18px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 500;
  color: #2563eb;
  background: rgba(59, 130, 246, 0.1);
  border: 1px solid rgba(59, 130, 246, 0.3);
  transition: all 0.18s;
}
.soft-retry:hover { background: rgba(59, 130, 246, 0.18); }
.dark .soft-retry { color: #93c5fd; background: rgba(59, 130, 246, 0.14); border-color: rgba(59, 130, 246, 0.35); }

/* 方块为 button：重置默认外观 */
button.soft-tile {
  appearance: none;
  cursor: pointer;
  font: inherit;
  color: inherit;
  -webkit-tap-highlight-color: transparent;
}

/* 版本链接弹窗 */
.soft-modal-mask {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(15, 23, 42, 0.5);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
}
.soft-modal {
  position: relative;
  width: 100%;
  max-width: 580px;
  max-height: calc(100vh - 32px);
  overflow-y: auto;
  padding: 24px;
  border-radius: 22px;
  background: #fff;
  border: 1px solid rgba(226, 232, 240, 0.9);
  box-shadow: 0 32px 80px -24px rgba(15, 23, 42, 0.5);
}
.dark .soft-modal {
  background: #1e293b;
  border-color: rgba(51, 65, 85, 0.9);
  box-shadow: 0 32px 80px -24px rgba(0, 0, 0, 0.7);
}
.soft-pop-enter-active,
.soft-pop-leave-active { transition: opacity 0.2s ease; }
.soft-pop-enter-active .soft-modal,
.soft-pop-leave-active .soft-modal { transition: transform 0.24s ease; }
.soft-pop-enter-from,
.soft-pop-leave-to { opacity: 0; }
.soft-pop-enter-from .soft-modal,
.soft-pop-leave-to .soft-modal { transform: translateY(14px) scale(0.98); }

.soft-modal-close {
  position: absolute;
  top: 14px;
  right: 14px;
  width: 34px;
  height: 34px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  color: #64748b;
  background: rgba(241, 245, 249, 0.9);
  cursor: pointer;
  transition: all 0.18s;
}
.soft-modal-close:hover { color: #1e293b; background: #e2e8f0; }
.dark .soft-modal-close { color: #94a3b8; background: rgba(15, 23, 42, 0.6); }
.dark .soft-modal-close:hover { color: #e2e8f0; background: rgba(51, 65, 85, 0.9); }
.soft-modal-close:focus-visible { outline: 2px solid #3b82f6; outline-offset: 2px; }

.soft-modal-head {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  padding-right: 36px;
}
.soft-modal-icon {
  width: 60px;
  height: 60px;
  flex: none;
  border-radius: 16px;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(241, 245, 249, 0.9);
}
.dark .soft-modal-icon { background: rgba(15, 23, 42, 0.55); }
.soft-modal-icon img { width: 42px; height: 42px; object-fit: contain; }
.soft-modal-title {
  font-size: 19px;
  font-weight: 700;
  line-height: 1.3;
  color: #1e293b;
  word-break: break-word;
}
.dark .soft-modal-title { color: #f1f5f9; }
.soft-modal-desc {
  margin-top: 6px;
  font-size: 13px;
  line-height: 1.6;
  color: #64748b;
  white-space: pre-line;
  word-break: break-word;
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.dark .soft-modal-desc { color: #94a3b8; }

.soft-cat-tag {
  flex: none;
  font-size: 12px;
  padding: 2px 10px;
  border-radius: 999px;
  color: #2563eb;
  background: rgba(59, 130, 246, 0.12);
}
.dark .soft-cat-tag { color: #93c5fd; background: rgba(59, 130, 246, 0.2); }

.soft-modal-notice {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-top: 18px;
  padding: 10px 12px;
  border-radius: 12px;
  font-size: 12.5px;
  line-height: 1.6;
  color: #b45309;
  background: rgba(254, 243, 199, 0.7);
  border: 1px solid rgba(251, 191, 36, 0.4);
}
.dark .soft-modal-notice {
  color: #fcd34d;
  background: rgba(120, 53, 15, 0.25);
  border-color: rgba(217, 119, 6, 0.35);
}

.soft-modal-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 14px;
}
.soft-link-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 13px 14px;
  border-radius: 16px;
  background: rgba(248, 250, 252, 0.9);
  border: 1px solid rgba(226, 232, 240, 0.9);
  transition: border-color 0.2s ease, background 0.2s ease;
}
.soft-link-row:hover { border-color: rgba(96, 165, 250, 0.7); background: #fff; }
.dark .soft-link-row { background: rgba(15, 23, 42, 0.45); border-color: rgba(51, 65, 85, 0.8); }
.dark .soft-link-row:hover { border-color: rgba(96, 165, 250, 0.55); background: rgba(15, 23, 42, 0.7); }
.soft-link-info { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 4px; }
.soft-link-title { font-size: 14px; font-weight: 600; color: #1e293b; }
.dark .soft-link-title { color: #e2e8f0; }
.soft-link-url {
  font-size: 12px;
  color: #94a3b8;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dark .soft-link-url { color: #64748b; }
.soft-link-actions { flex: none; display: flex; align-items: center; gap: 8px; }
.soft-btn-copy,
.soft-btn-go {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: all 0.18s ease;
}
.soft-btn-copy {
  color: #2563eb;
  background: rgba(59, 130, 246, 0.1);
  border: 1px solid rgba(59, 130, 246, 0.3);
}
.soft-btn-copy:hover { background: rgba(59, 130, 246, 0.18); }
.soft-btn-copy.is-done {
  color: #059669;
  background: rgba(16, 185, 129, 0.12);
  border-color: rgba(16, 185, 129, 0.4);
}
.soft-btn-copy.is-fail {
  color: #dc2626;
  background: rgba(239, 68, 68, 0.1);
  border-color: rgba(239, 68, 68, 0.4);
}
.dark .soft-btn-copy { color: #93c5fd; background: rgba(59, 130, 246, 0.14); border-color: rgba(59, 130, 246, 0.35); }
.dark .soft-btn-copy.is-done { color: #6ee7b7; background: rgba(16, 185, 129, 0.16); border-color: rgba(16, 185, 129, 0.4); }
.dark .soft-btn-copy.is-fail { color: #fca5a5; background: rgba(239, 68, 68, 0.14); border-color: rgba(239, 68, 68, 0.4); }
.soft-btn-go {
  color: #fff;
  background: linear-gradient(135deg, #3b82f6, #6366f1);
  box-shadow: 0 4px 12px rgba(59, 130, 246, 0.3);
}
.soft-btn-go:hover { transform: translateY(-1px); box-shadow: 0 6px 16px rgba(59, 130, 246, 0.4); }
.soft-btn-copy:focus-visible,
.soft-btn-go:focus-visible,
.soft-modal-detail:focus-visible { outline: 2px solid #3b82f6; outline-offset: 2px; }

.soft-modal-empty {
  margin-top: 14px;
  padding: 28px 16px;
  border-radius: 16px;
  border: 1px dashed rgba(203, 213, 225, 0.9);
  text-align: center;
  font-size: 13px;
  color: #94a3b8;
}
.dark .soft-modal-empty { border-color: rgba(71, 85, 105, 0.8); }

.soft-modal-foot {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid rgba(241, 245, 249, 0.9);
}
.dark .soft-modal-foot { border-top-color: rgba(51, 65, 85, 0.6); }
.soft-modal-detail {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  color: #64748b;
  transition: color 0.18s;
}
.soft-modal-detail:hover { color: #2563eb; }
.dark .soft-modal-detail { color: #94a3b8; }
.dark .soft-modal-detail:hover { color: #93c5fd; }

@media (max-width: 639px) {
  .soft-modal-mask { padding: 0; align-items: flex-end; }
  .soft-modal {
    max-width: 100%;
    max-height: calc(100vh - 40px);
    padding: 18px 16px calc(18px + env(safe-area-inset-bottom));
    border-radius: 20px 20px 0 0;
    border-bottom-left-radius: 0;
    border-bottom-right-radius: 0;
  }
  .soft-pop-enter-from .soft-modal,
  .soft-pop-leave-to .soft-modal { transform: translateY(100%); }
  .soft-modal-icon { width: 50px; height: 50px; border-radius: 13px; }
  .soft-modal-icon img { width: 34px; height: 34px; }
  .soft-modal-title { font-size: 17px; }
  .soft-link-row { flex-direction: column; align-items: stretch; gap: 10px; padding: 12px; }
  .soft-link-actions { display: grid; grid-template-columns: 1fr 1fr; }
  .soft-btn-copy,
  .soft-btn-go { justify-content: center; }
}
</style>
