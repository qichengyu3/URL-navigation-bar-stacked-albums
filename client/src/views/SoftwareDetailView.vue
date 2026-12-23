<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { softwareApi } from '../api/software'
import { useSettings, getImageUrl } from '../composables/useSettings'
import { useTheme } from '../composables/useTheme'
import { setSeo } from '../utils/seo'

/**
 * 专业软件详情页：展示软件说明与夸克网盘下载链接（可多个版本，参考软仓）
 */
const route = useRoute()
const router = useRouter()
const { settings } = useSettings()
const { isDark, toggleTheme, applySavedTheme } = useTheme()

const item = ref(null)
const loading = ref(true)
const error = ref('')
const failedIcon = ref(false)

const links = computed(() => {
  const list = Array.isArray(item.value?.links) ? item.value.links : []
  return list.filter((l) => {
    try {
      const u = new URL(l.url)
      return u.protocol === 'http:' || u.protocol === 'https:'
    } catch {
      return false
    }
  })
})

function initial(name) {
  const t = (name || '').trim()
  return t ? Array.from(t)[0].toUpperCase() : '?'
}

function iconUrl(icon) {
  if (!icon) return ''
  if (/^(https?:|data:image\/)/i.test(icon)) return icon
  return getImageUrl(icon)
}

function applySeo() {
  const siteName = settings.siteName || 'TabHub 导航'
  if (!item.value) {
    setSeo({
      title: `专业软件下载 - ${siteName}`,
      description: '精选专业软件合集，按分类浏览，点击方块查看夸克网盘下载链接。',
      canonical: '/software',
      robots: 'index,follow'
    })
    return
  }
  const it = item.value
  const desc = (it.description || `${it.name} 夸克网盘分享链接，点击前往下载。`).replace(/\s+/g, ' ').trim()
  setSeo({
    title: `${it.name} 夸克网盘下载 - ${siteName}`,
    description: desc.slice(0, 130),
    canonical: `/software/${it.id}`,
    robots: 'index,follow'
  })
}

function trackClick() {
  if (!item.value) return
  softwareApi.click(item.value.id).catch(() => {})
}

async function load() {
  loading.value = true
  error.value = ''
  failedIcon.value = false
  try {
    const res = await softwareApi.getById(route.params.id)
    item.value = res.data
    applySeo()
  } catch (err) {
    item.value = null
    const status = err?.response?.status
    error.value = status === 404 ? '软件不存在或已下架' : '加载失败，请稍后重试'
    setSeo({ title: `专业软件下载 - ${settings.siteName || 'TabHub 导航'}`, description: '', canonical: '', robots: 'noindex,follow' })
  } finally {
    loading.value = false
  }
}

watch(
  () => route.params.id,
  (id) => {
    if (id && route.name === 'SoftwareDetail') {
      window.scrollTo({ top: 0 })
      load()
    }
  }
)

watch(() => settings.siteName, applySeo)

onMounted(() => {
  applySavedTheme()
  load()
})
</script>

<template>
  <div class="soft-page min-h-screen">
    <header class="soft-topbar">
      <div class="max-w-4xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <router-link to="/" class="soft-nav-btn" title="返回首页">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
            </svg>
            <span>首页</span>
          </router-link>
          <span class="text-slate-300 dark:text-slate-600">/</span>
          <router-link to="/software" class="soft-nav-btn soft-nav-plain" title="返回专业软件下载">
            <span>专业软件下载</span>
          </router-link>
          <template v-if="item">
            <span class="text-slate-300 dark:text-slate-600">/</span>
            <span class="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">{{ item.name }}</span>
          </template>
        </div>
        <button class="soft-icon-btn theme-toggle flex-none" :title="isDark ? '切换到亮色模式' : '切换到暗色模式'" @click="toggleTheme">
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

    <main class="relative z-10 max-w-4xl mx-auto px-4 pt-8 pb-16">
      <!-- 加载骨架 -->
      <div v-if="loading" class="soft-card">
        <div class="flex items-center gap-4">
          <div class="w-16 h-16 rounded-2xl soft-sk"></div>
          <div class="flex-1 space-y-3">
            <div class="h-6 w-48 rounded-lg soft-sk"></div>
            <div class="h-4 w-72 max-w-full rounded-lg soft-sk"></div>
          </div>
        </div>
        <div class="mt-6 space-y-3">
          <div class="h-16 rounded-2xl soft-sk"></div>
          <div class="h-16 rounded-2xl soft-sk"></div>
        </div>
      </div>

      <!-- 错误 / 不存在 -->
      <div v-else-if="error" class="soft-empty">
        <div class="w-14 h-14 rounded-2xl bg-blue-50 dark:bg-slate-800 flex items-center justify-center mb-4">
          <svg class="w-7 h-7 text-blue-400" fill="none" stroke="currentColor" stroke-width="1.6" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <p class="text-slate-500 dark:text-slate-400">{{ error }}</p>
        <div class="flex items-center gap-3">
          <button v-if="error === '加载失败，请稍后重试'" class="soft-retry" @click="load">重新加载</button>
          <button class="soft-retry" @click="router.push('/software')">返回专业软件下载</button>
        </div>
      </div>

      <template v-else-if="item">
        <div class="soft-card">
          <div class="flex items-start sm:items-center gap-4">
            <div class="soft-head-icon">
              <img
                v-if="item.icon && !failedIcon"
                :src="iconUrl(item.icon)"
                :alt="item.name"
                @error="failedIcon = true"
              />
              <span v-else class="soft-head-letter">{{ initial(item.name) }}</span>
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <h1 class="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-800 dark:text-slate-100 break-words">{{ item.name }}</h1>
                <span v-if="item.category" class="soft-cat-tag">{{ item.category.name }}</span>
              </div>
              <p v-if="item.description" class="mt-2 text-sm text-slate-500 dark:text-slate-400 leading-relaxed whitespace-pre-line break-words">{{ item.description }}</p>
            </div>
          </div>

          <!-- 提示 -->
          <div class="soft-notice">
            <svg class="w-4 h-4 flex-none mt-0.5" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>以下均为夸克网盘分享链接，点击后将跳转到夸克网盘页面，保存到自己的网盘后即可下载。</span>
          </div>

          <!-- 下载链接列表 -->
          <div v-if="links.length" class="mt-6 space-y-3">
            <a
              v-for="(link, index) in links"
              :key="link.id || index"
              :href="link.url"
              target="_blank"
              rel="noopener noreferrer"
              class="dl-row group"
              @click="trackClick"
            >
              <span class="dl-row-info">
                <span class="dl-row-title">{{ link.version || item.name }}</span>
                <span class="dl-row-sub">夸克网盘 · 点击前往保存/下载</span>
              </span>
              <span class="dl-row-btn">
                夸克网盘下载
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M7 17L17 7M17 7H9m8 0v8" />
                </svg>
              </span>
            </a>
          </div>

          <div v-else class="mt-6 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 px-4 py-8 text-center text-sm text-slate-400">
            暂无下载链接，稍后再来看看
          </div>

          <div class="mt-7 pt-5 border-t border-slate-100 dark:border-slate-700/60">
            <router-link to="/software" class="text-sm text-blue-600 dark:text-blue-400 hover:underline">← 返回专业软件下载</router-link>
          </div>
        </div>
      </template>
    </main>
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
.soft-nav-btn.soft-nav-plain { padding: 6px 6px; }
.soft-icon-btn { padding: 8px; }
.soft-nav-btn:hover,
.soft-icon-btn:hover { background: rgba(59, 130, 246, 0.08); color: #2563eb; }
.dark .soft-nav-btn,
.dark .soft-icon-btn { color: #94a3b8; }
.dark .soft-nav-btn:hover,
.dark .soft-icon-btn:hover { background: rgba(59, 130, 246, 0.14); color: #60a5fa; }

.soft-card {
  background: rgba(255, 255, 255, 0.88);
  border: 1px solid rgba(226, 232, 240, 0.9);
  border-radius: 22px;
  padding: 24px;
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.04);
}
.dark .soft-card {
  background: rgba(30, 41, 59, 0.72);
  border-color: rgba(51, 65, 85, 0.85);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
}

.soft-head-icon {
  width: 64px;
  height: 64px;
  flex: none;
  border-radius: 18px;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(241, 245, 249, 0.9);
}
.dark .soft-head-icon { background: rgba(15, 23, 42, 0.55); }
.soft-head-icon img { width: 44px; height: 44px; object-fit: contain; }
.soft-head-letter {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 26px;
  font-weight: 700;
  background: linear-gradient(135deg, #3b82f6, #6366f1);
}

.soft-cat-tag {
  font-size: 12px;
  padding: 2px 10px;
  border-radius: 999px;
  color: #2563eb;
  background: rgba(59, 130, 246, 0.12);
}
.dark .soft-cat-tag { color: #93c5fd; background: rgba(59, 130, 246, 0.2); }

.soft-notice {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-top: 18px;
  padding: 12px 14px;
  border-radius: 14px;
  font-size: 13px;
  line-height: 1.6;
  color: #b45309;
  background: rgba(254, 243, 199, 0.7);
  border: 1px solid rgba(251, 191, 36, 0.4);
}
.dark .soft-notice {
  color: #fcd34d;
  background: rgba(120, 53, 15, 0.25);
  border-color: rgba(217, 119, 6, 0.35);
}

.dl-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px;
  border-radius: 16px;
  background: rgba(248, 250, 252, 0.9);
  border: 1px solid rgba(226, 232, 240, 0.9);
  transition: all 0.2s ease;
}
.dl-row:hover {
  border-color: rgba(96, 165, 250, 0.75);
  background: #fff;
  box-shadow: 0 10px 24px -12px rgba(59, 130, 246, 0.35);
  transform: translateY(-2px);
}
.dark .dl-row {
  background: rgba(15, 23, 42, 0.4);
  border-color: rgba(51, 65, 85, 0.8);
}
.dark .dl-row:hover {
  background: rgba(15, 23, 42, 0.7);
  border-color: rgba(96, 165, 250, 0.55);
}
.dl-row-info { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.dl-row-title {
  font-size: 14px;
  font-weight: 600;
  color: #1e293b;
  word-break: break-word;
}
.dark .dl-row-title { color: #e2e8f0; }
.dl-row-sub { font-size: 12px; color: #94a3b8; }
.dark .dl-row-sub { color: #64748b; }
.dl-row-btn {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 8px 14px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 600;
  color: #fff;
  background: linear-gradient(135deg, #3b82f6, #6366f1);
  box-shadow: 0 4px 12px rgba(59, 130, 246, 0.3);
  transition: transform 0.2s ease, box-shadow 0.2s ease;
  white-space: nowrap;
}
.dl-row:hover .dl-row-btn { transform: scale(1.03); box-shadow: 0 6px 16px rgba(59, 130, 246, 0.4); }

@media (max-width: 639px) {
  .soft-card { padding: 16px; border-radius: 18px; }
  .soft-head-icon { width: 52px; height: 52px; border-radius: 14px; }
  .soft-head-icon img { width: 36px; height: 36px; }
  .soft-head-letter { font-size: 21px; }
  .dl-row { flex-direction: column; align-items: stretch; gap: 10px; padding: 12px; }
  .dl-row-btn { justify-content: center; }
}

.soft-sk {
  background: linear-gradient(90deg, rgba(226, 232, 240, 0.55) 25%, rgba(241, 245, 249, 0.9) 37%, rgba(226, 232, 240, 0.55) 63%);
  background-size: 400% 100%;
  animation: soft-shimmer 1.4s ease infinite;
}
.dark .soft-sk {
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
</style>
