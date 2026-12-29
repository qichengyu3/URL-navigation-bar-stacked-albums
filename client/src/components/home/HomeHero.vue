<template>
  <div class="home-hero-row">
    <div class="home-hero-banner">
      <img
        v-if="settings.bannerImage && settings.bannerImage.trim()"
        :src="imgUrl(getImageUrl(settings.bannerImage.trim()), 800)"
        :srcset="imgSrcset(getImageUrl(settings.bannerImage.trim()), [640, 800, 1400, 1600])"
        sizes="(max-width: 639px) calc(100vw - 32px), (max-width: 1023px) calc(100vw - 340px), min(1400px, calc(100vw - 560px))"
        width="1600"
        height="500"
        alt="banner"
        decoding="async"
        fetchpriority="high"
        class="w-full h-[200px] sm:h-[300px] md:h-[400px] lg:h-[500px] object-cover rounded-xl"
      />
      <div
        v-else
        class="w-full h-[200px] sm:h-[300px] md:h-[400px] lg:h-[500px] bg-gradient-to-br from-slate-200 to-slate-300 dark:from-slate-800 dark:to-slate-700 rounded-xl flex flex-col items-center justify-center gap-3"
      >
        <span class="text-slate-400 text-base">暂无 Banner</span>
      </div>

      <div class="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-b from-black/40 via-black/20 to-transparent rounded-xl">
        <div class="flex flex-col items-center gap-1 sm:gap-1.5 mb-4 sm:mb-6 px-4">
          <div
            v-if="settings.bannerTitle || settings.siteName"
            class="text-white text-lg sm:text-xl md:text-2xl font-semibold drop-shadow-lg text-center leading-tight"
          >{{ settings.bannerTitle || settings.siteName }}</div>
          <div
            v-if="settings.siteSubtitle"
            class="text-white/85 text-[11px] sm:text-sm drop-shadow text-center"
          >{{ settings.siteSubtitle }}</div>
        </div>

        <div class="w-full px-4 sm:px-0 relative" ref="searchContainer">
          <div class="relative w-full sm:w-[95%] max-w-2xl mx-auto">
            <div class="absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 flex items-center z-10 pointer-events-none">
              <svg class="w-4 h-4 sm:w-5 sm:h-5 text-white/55" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            <input
              ref="searchInput"
              :value="searchQuery"
              type="text"
              :placeholder="isMobile ? '搜索站点名称' : '输入站点名称，站内搜索'"
              class="search-input-overlay"
              @focus="showSearchDropdown = true"
              @click="showSearchDropdown = true"
              @input="onSearchInput"
              @keydown.enter="onSubmitSearch"
            />
            <button
              v-if="searchQuery"
              @click="onClearInput"
              class="absolute right-12 sm:right-14 top-1/2 -translate-y-1/2 text-white/50 hover:text-white transition-colors"
              aria-label="清空输入"
            >
              <svg class="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
            <button
              @click="onSubmitSearch"
              class="absolute right-1.5 sm:right-2 top-1/2 -translate-y-1/2 w-8 h-8 sm:w-10 sm:h-10 flex items-center justify-center bg-white/10 hover:bg-white/20 rounded-lg transition-colors"
              aria-label="站内搜索"
            >
              <svg class="w-4 h-4 sm:w-5 sm:h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </button>
          </div>

          <transition name="dropdown">
            <div
              v-if="showSearchDropdown && (searchHistory.length > 0 || hotSearches.length > 0)"
              class="search-pop absolute top-full left-2 right-2 sm:left-1/2 sm:-translate-x-1/2 sm:right-auto mt-2 bg-white/95 backdrop-blur-md rounded-xl shadow-lg border border-white/20 z-50 overflow-hidden sm:w-[550px] max-w-[95vw]"
            >
              <div v-if="searchHistory.length > 0" class="p-3">
                <div class="flex items-center justify-between mb-2">
                  <span class="text-xs font-medium text-slate-500 flex items-center gap-1">
                    <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    搜索历史
                  </span>
                  <button @click="$emit('clear-history')" class="text-xs text-slate-400 hover:text-slate-600">清空</button>
                </div>
                <div class="space-y-1">
                  <div
                    v-for="(item, index) in searchHistory"
                    :key="index"
                    class="pop-row flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-slate-50 text-sm text-slate-700 transition-colors"
                  >
                    <button
                      @click="onPickKeyword(item)"
                      class="flex-1 flex items-center gap-2 text-left"
                    >
                      <svg class="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                      </svg>
                      {{ item }}
                    </button>
                    <button
                      @click="$emit('remove-history', index)"
                      class="p-1 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded transition-colors"
                      aria-label="删除此条搜索历史"
                    >
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                </div>
              </div>

              <div v-if="hotSearches.length > 0" class="p-3 border-t border-slate-100 pop-divider">
                <span class="text-xs font-medium text-slate-500 flex items-center gap-1 mb-2">
                  <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                  热门搜索
                </span>
                <div class="flex flex-wrap gap-2">
                  <button
                    v-for="(item, index) in hotSearches"
                    :key="index"
                    @click="onPickKeyword(item)"
                    class="pop-chip px-3 py-1.5 bg-blue-50 text-blue-600 text-sm rounded-full hover:bg-blue-100 transition-colors dark:bg-blue-900/20 dark:text-blue-400 dark:hover:bg-blue-900/30"
                  >
                    {{ item }}
                  </button>
                </div>
              </div>
            </div>
          </transition>
        </div>
      </div>
    </div>

    <!-- Banner 右侧：主推「专业软件下载」高亮大卡 + 新闻/图库紧凑小卡 -->
    <div class="home-hero-side">
      <router-link to="/software" class="hero-side-btn hero-side-software">
        <span class="hero-soft-badge">推荐 · HOT</span>
        <span class="hero-soft-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 3v12m0 0l-4.5-4.5M12 15l4.5-4.5M4 19.5h16" />
          </svg>
        </span>
        <span class="hero-soft-title">专业软件下载</span>
        <span class="hero-soft-desc">{{ softCount ? `${softCount} 款专业软件 · ${softCatCount} 个分类` : '精选专业软件合集' }}</span>
        <span class="hero-soft-cta">
          立即进入
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M5 12h14m-6-6l6 6-6 6" />
          </svg>
        </span>
      </router-link>

      <router-link to="/blog" class="hero-side-btn hero-side-news">
        <span class="hero-mini-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
          </svg>
        </span>
        <span class="hero-mini-text">
          <strong>新闻</strong>
          <small>最新文章与教程</small>
        </span>
        <svg class="hero-mini-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
        </svg>
      </router-link>

      <router-link to="/albums" class="hero-side-btn hero-side-gallery">
        <span class="hero-mini-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
            <path stroke-linecap="round" stroke-linejoin="round" d="M4 7h3l2-2h6l2 2h3a2 2 0 012 2v10a2 2 0 01-2 2H4a2 2 0 01-2-2V9a2 2 0 012-2zm8 12a5 5 0 100-10 5 5 0 000 10zm0-2.5a2.5 2.5 0 110-5 2.5 2.5 0 010 5z" />
          </svg>
        </span>
        <span class="hero-mini-text">
          <strong>图库</strong>
          <small>相册与图片收藏</small>
        </span>
        <svg class="hero-mini-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
        </svg>
      </router-link>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { getImageUrl } from '../../composables/useSettings'
import { imgUrl, imgSrcset } from '../../utils/image'

const props = defineProps({
  settings: {
    type: Object,
    required: true
  },
  searchQuery: {
    type: String,
    required: true
  },
  isMobile: {
    type: Boolean,
    required: true
  },
  searchHistory: {
    type: Array,
    required: true
  },
  hotSearches: {
    type: Array,
    required: true
  },
  softCount: {
    type: Number,
    default: 0
  },
  softCatCount: {
    type: Number,
    default: 0
  }
})

const emit = defineEmits([
  'update:searchQuery',
  'search',
  'pick-keyword',
  'remove-history',
  'clear-history'
])

const showSearchDropdown = ref(false)
const searchContainer = ref(null)
const searchInput = ref(null)

function onSearchInput(e) {
  showSearchDropdown.value = false
  emit('update:searchQuery', e.target.value)
}

function onClearInput() {
  emit('update:searchQuery', '')
}

function onSubmitSearch() {
  const keyword = props.searchQuery.trim()
  if (!keyword) return
  showSearchDropdown.value = false
  searchInput.value?.blur()
  emit('search', keyword)
}

function onPickKeyword(item) {
  showSearchDropdown.value = false
  emit('pick-keyword', item)
}

function handleClickOutside(event) {
  if (searchContainer.value && !searchContainer.value.contains(event.target)) {
    showSearchDropdown.value = false
  }
}

function handleKeyboardShortcut(event) {
  if ((event.ctrlKey || event.metaKey) && event.key === 'k') {
    event.preventDefault()
    searchInput.value?.focus()
  }
  if (event.key === 'Escape') {
    showSearchDropdown.value = false
    searchInput.value?.blur()
  }
}

onMounted(() => {
  document.addEventListener('click', handleClickOutside)
  document.addEventListener('keydown', handleKeyboardShortcut)
})

onUnmounted(() => {
  document.removeEventListener('click', handleClickOutside)
  document.removeEventListener('keydown', handleKeyboardShortcut)
})
</script>

<style scoped>
.dropdown-enter-active,
.dropdown-leave-active {
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
}

.dropdown-enter-from,
.dropdown-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.96);
}

.search-input-overlay {
  width: 100%;
  padding: 14px 100px 14px 46px;
  background: rgba(0, 0, 0, 0.3);
  backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 255, 255, 0.15);
  border-radius: 24px;
  font-size: 15px;
  color: #fff;
  outline: none;
  transition: all 0.3s;
}

@media (max-width: 639px) {
  .search-input-overlay {
    padding-left: 44px;
    padding-right: 100px;
    font-size: 14px;
    height: 48px;
    border-radius: 20px;
  }
}

.search-input-overlay:focus {
  background: rgba(0, 0, 0, 0.4);
  border-color: rgba(255, 255, 255, 0.3);
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.2);
}

.search-input-overlay::placeholder {
  color: rgba(255, 255, 255, 0.5);
}

.dark .search-pop {
  background: rgba(30, 41, 59, 0.96);
  border-color: rgba(71, 85, 105, 0.7);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
}

.dark .search-pop .pop-row {
  color: #e2e8f0;
}

.dark .search-pop .pop-row:hover {
  background: rgba(51, 65, 85, 0.65);
}

.dark .search-pop .text-slate-400 {
  color: #94a3b8;
}

.dark .search-pop .text-slate-400:hover {
  color: #e2e8f0;
}

.dark .search-pop .pop-row button.text-slate-400:hover {
  color: #f87171;
  background: rgba(239, 68, 68, 0.18);
}

.dark .search-pop .pop-divider {
  border-top-color: rgba(51, 65, 85, 0.8);
}

.dark .search-pop .pop-chip {
  background: rgba(59, 130, 246, 0.2);
  color: #93c5fd;
}

.dark .search-pop .pop-chip:hover {
  background: rgba(59, 130, 246, 0.32);
}

.home-hero-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 232px;
  gap: 16px;
  margin-bottom: 24px;
}

.home-hero-banner {
  position: relative;
  min-width: 0;
}

.home-hero-side {
  display: grid;
  grid-template-rows: 1.75fr 1fr 1fr;
  gap: 12px;
  min-width: 0;
}

.hero-side-btn {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  overflow: hidden;
  padding: 14px 16px;
  border-radius: 16px;
  text-decoration: none;
  border: 1px solid rgba(226, 232, 240, 0.9);
  background: rgba(255, 255, 255, 0.94);
  box-shadow: 0 4px 14px rgba(15, 23, 42, 0.06);
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.hero-side-btn:hover {
  transform: translateY(-2px);
  box-shadow: 0 10px 24px rgba(15, 23, 42, 0.13);
  text-decoration: none;
}

.hero-side-software {
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 8px;
  padding: 20px;
  border-color: transparent;
  background: linear-gradient(140deg, #4f46e5 0%, #7c3aed 48%, #db2777 100%);
  animation: heroSoftGlow 3.2s ease-in-out infinite;
}

@keyframes heroSoftGlow {
  0%, 100% { box-shadow: 0 10px 28px rgba(124, 58, 237, 0.38), inset 0 0 0 1px rgba(255, 255, 255, 0.12); }
  50% { box-shadow: 0 14px 38px rgba(219, 39, 119, 0.5), inset 0 0 0 1px rgba(255, 255, 255, 0.24); }
}

.hero-side-software::before {
  content: '';
  position: absolute;
  width: 170px;
  height: 170px;
  right: -60px;
  bottom: -90px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.1);
  pointer-events: none;
}

.hero-soft-badge {
  position: absolute;
  right: 12px;
  top: 12px;
  z-index: 1;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
  color: #7c2d12;
  background: linear-gradient(135deg, #fde68a, #fbbf24);
  box-shadow: 0 3px 10px rgba(251, 191, 36, 0.4);
}

.hero-soft-icon {
  position: relative;
  z-index: 1;
  flex: none;
  width: 52px;
  height: 52px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 15px;
  background: rgba(255, 255, 255, 0.2);
  border: 1px solid rgba(255, 255, 255, 0.3);
}

.hero-soft-icon svg { width: 27px; height: 27px; color: #fff; }

.hero-soft-title {
  position: relative;
  z-index: 1;
  font-size: 20px;
  font-weight: 800;
  line-height: 1.25;
  letter-spacing: -0.01em;
  color: #fff;
}

.hero-soft-desc {
  position: relative;
  z-index: 1;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.86);
}

.hero-soft-cta {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  margin-top: 4px;
  padding: 8px 15px;
  border-radius: 999px;
  font-size: 12.5px;
  font-weight: 700;
  color: #6d28d9;
  background: #fff;
  box-shadow: 0 4px 14px rgba(76, 29, 149, 0.25);
  transition: transform 0.2s ease;
}

.hero-soft-cta svg { width: 14px; height: 14px; }
.hero-side-software:hover .hero-soft-cta { transform: translateX(3px); }

.hero-mini-icon {
  flex: none;
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 11px;
}

.hero-mini-icon svg { width: 20px; height: 20px; }

.hero-mini-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.hero-mini-text strong { font-size: 14.5px; font-weight: 650; color: #1e293b; }

.hero-mini-text small {
  font-size: 11px;
  color: #94a3b8;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.hero-mini-arrow {
  flex: none;
  width: 15px;
  height: 15px;
  color: #cbd5e1;
  transition: transform 0.2s ease;
}

.hero-side-btn:hover .hero-mini-arrow { transform: translateX(3px); }
.hero-side-news .hero-mini-icon { background: rgba(59, 130, 246, 0.1); color: #2563eb; }
.hero-side-gallery .hero-mini-icon { background: rgba(236, 100, 160, 0.12); color: #db2777; }

.dark .hero-side-btn {
  background: rgba(30, 41, 59, 0.9);
  border-color: rgba(71, 85, 105, 0.55);
}

.dark .hero-side-btn:hover { box-shadow: 0 10px 26px rgba(0, 0, 0, 0.4); }
.dark .hero-mini-text strong { color: #e2e8f0; }
.dark .hero-mini-text small { color: #94a3b8; }
.dark .hero-mini-arrow { color: #64748b; }
.dark .hero-side-news .hero-mini-icon { background: rgba(59, 130, 246, 0.2); color: #93c5fd; }
.dark .hero-side-gallery .hero-mini-icon { background: rgba(236, 100, 160, 0.2); color: #f9a8d4; }
.dark .hero-side-software {
  background: linear-gradient(140deg, #4338ca 0%, #7c3aed 48%, #db2777 100%);
  border-color: transparent;
}

@media (max-width: 639px) {
  .home-hero-row { grid-template-columns: 1fr; gap: 12px; margin-bottom: 16px; }
  .home-hero-side { display: none; }
}
</style>
