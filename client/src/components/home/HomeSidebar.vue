<template>
  <!-- 手机端抽屉遮罩 -->
  <div v-if="drawerOpen" class="fixed inset-0 bg-black/50 z-[105] sm:hidden" @click="$emit('close-drawer')"></div>

  <aside
    class="site-sidebar"
    :class="[
      drawerOpen ? 'translate-x-0 is-open' : '-translate-x-full',
      'sm:translate-x-0'
    ]"
  >
    <div class="sidebar-header">
      <!-- 点左上角 Logo / 站点名：整页刷新 -->
      <a href="/" class="flex items-center gap-2.5 min-w-0" title="刷新页面">
        <div v-if="settings.logo && settings.logo.trim()" class="w-8 h-8 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-700 flex-shrink-0">
          <img :src="iconUrl(getImageUrl(settings.logo.trim()), 96)" :alt="settings.siteName || 'Logo'" width="32" height="32" decoding="async" class="w-full h-full object-contain" />
        </div>
        <div v-else class="w-8 h-8 bg-gradient-to-br from-blue-500 to-blue-700 rounded-lg flex items-center justify-center flex-shrink-0">
          <span class="text-white text-sm font-semibold">享</span>
        </div>
        <span class="font-semibold text-slate-800 dark:text-slate-100 text-base tracking-tight truncate">{{ settings.siteName || 'TabHub 导航' }}</span>
      </a>
      <button
        @click="$emit('close-drawer')"
        class="sm:hidden p-2 -mr-2 rounded-xl hover:bg-slate-100/80 dark:hover:bg-slate-700/60 transition-colors"
        aria-label="关闭导航菜单"
      >
        <svg class="w-5 h-5 text-slate-600 dark:text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>

    <nav class="sidebar-nav p-3 space-y-1">
      <button
        @click="onSelectCategory(null)"
        :class="['category-nav-btn', { active: !activeTab && !activeCategoryId }]"
      >
        全部网站
        <span class="nav-count">{{ totalSitesCount }}</span>
      </button>
      <button
        v-for="category in categories"
        :key="category.id"
        @click="onSelectCategory(category)"
        :class="['category-nav-btn', { active: activeCategoryId === category.id }]"
      >
        {{ category.name }}
        <span class="nav-count">{{ categoryCounts[category.id] || 0 }}</span>
      </button>
    </nav>

    <!-- 手机端入口：专业软件下载 + 新闻 + 相册（桌面端用页眉上的胶囊按钮） -->
    <div class="sidebar-albums sm:hidden space-y-2">
      <router-link to="/software" class="sidebar-albums-btn sidebar-software-btn" @click="$emit('close-drawer')">
        <svg class="w-[18px] h-[18px]" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 4v12m0 0l-4-4m4 4l4-4M4 20h16" />
        </svg>
        <span>专业软件下载</span>
        <svg class="w-4 h-4 ml-auto opacity-45" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
        </svg>
      </router-link>
      <router-link to="/blog" class="sidebar-albums-btn sidebar-news-btn" @click="$emit('close-drawer')">
        <svg class="w-[18px] h-[18px]" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
        </svg>
        <span>新闻</span>
        <svg class="w-4 h-4 ml-auto opacity-45" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
        </svg>
      </router-link>
      <router-link to="/albums" class="sidebar-albums-btn" @click="$emit('close-drawer')">
        <svg class="w-[18px] h-[18px]" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M4 7h3l2-2h6l2 2h3a2 2 0 012 2v10a2 2 0 01-2 2H4a2 2 0 01-2-2V9a2 2 0 012-2zm8 12a5 5 0 100-10 5 5 0 000 10zm0-2.5a2.5 2.5 0 110-5 2.5 2.5 0 010 5z" />
        </svg>
        <span>相册</span>
        <svg class="w-4 h-4 ml-auto opacity-45" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
        </svg>
      </router-link>
    </div>
  </aside>
</template>

<script setup>
import { getImageUrl } from '../../composables/useSettings'
import { iconUrl } from '../../utils/image'

defineProps({
  drawerOpen: {
    type: Boolean,
    required: true
  },
  settings: {
    type: Object,
    required: true
  },
  categories: {
    type: Array,
    required: true
  },
  totalSitesCount: {
    type: Number,
    required: true
  },
  activeTab: {
    type: Object,
    default: null
  },
  activeCategoryId: {
    type: Number,
    default: null
  },
  categoryCounts: {
    type: Object,
    required: true
  }
})

const emit = defineEmits(['close-drawer', 'select-category'])

function onSelectCategory(category) {
  emit('select-category', category)
  emit('close-drawer')
}
</script>

<style scoped>
.site-sidebar {
  position: fixed;
  left: 0;
  top: 0;
  height: 100%;
  width: 280px;
  z-index: 90;
  display: flex;
  flex-direction: column;
  background: rgba(255, 255, 255, 0.85);
  backdrop-filter: blur(16px) saturate(160%);
  -webkit-backdrop-filter: blur(16px) saturate(160%);
  border-right: 1px solid rgba(226, 232, 240, 0.6);
  transition: background 0.4s ease, border-color 0.4s ease, transform 0.3s ease;
}

.site-sidebar.is-open {
  z-index: 300;
}

.dark .site-sidebar {
  background: rgba(15, 23, 42, 0.9);
  border-right-color: rgba(51, 65, 85, 0.5);
}

.sidebar-header {
  flex: none;
  height: 64px;
  padding: 0 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid rgba(226, 232, 240, 0.6);
  box-sizing: border-box;
}

.dark .sidebar-header {
  border-bottom-color: rgba(51, 65, 85, 0.5);
}

.sidebar-nav {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.sidebar-nav::-webkit-scrollbar {
  width: 6px;
}

.sidebar-nav::-webkit-scrollbar-track {
  background: transparent;
}

.sidebar-nav::-webkit-scrollbar-thumb {
  background: rgba(148, 163, 184, 0.4);
  border-radius: 999px;
}

.sidebar-nav::-webkit-scrollbar-thumb:hover {
  background: rgba(148, 163, 184, 0.65);
}

.sidebar-albums {
  flex: none;
  padding: 12px 12px 16px;
  border-top: 1px solid rgba(226, 232, 240, 0.6);
}

.sidebar-albums-btn {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 12px;
  font-size: 15px;
  font-weight: 500;
  color: #be5f8f;
  background: rgba(236, 100, 160, 0.1);
  border: 1px solid rgba(236, 100, 160, 0.24);
  transition: background 0.18s, border-color 0.18s, color 0.18s;
}

.sidebar-albums-btn:active {
  background: rgba(236, 100, 160, 0.2);
}

.sidebar-news-btn {
  color: #2563eb;
  background: rgba(59, 130, 246, 0.1);
  border-color: rgba(59, 130, 246, 0.24);
}

.sidebar-news-btn:active {
  background: rgba(59, 130, 246, 0.2);
}

.dark .sidebar-news-btn {
  color: #93c5fd;
  background: rgba(59, 130, 246, 0.14);
  border-color: rgba(59, 130, 246, 0.3);
}

.dark .sidebar-albums {
  border-top-color: rgba(51, 65, 85, 0.5);
}

.dark .sidebar-albums-btn {
  color: #f0a8ca;
  background: rgba(236, 100, 160, 0.14);
  border-color: rgba(236, 100, 160, 0.3);
}

.sidebar-software-btn {
  color: #1d4ed8;
  background: rgba(59, 130, 246, 0.1);
  border-color: rgba(59, 130, 246, 0.24);
}

.sidebar-software-btn:active {
  background: rgba(59, 130, 246, 0.2);
}

.dark .sidebar-software-btn {
  color: #93c5fd;
  background: rgba(59, 130, 246, 0.14);
  border-color: rgba(59, 130, 246, 0.3);
}

.category-nav-btn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 11px 14px;
  text-align: left;
  background: transparent;
  border: none;
  border-radius: 10px;
  font-size: 15px;
  font-weight: 400;
  color: #475569;
  letter-spacing: 0.01em;
  cursor: pointer;
  transition: all 0.2s;
}

.category-nav-btn:hover {
  background: #f1f5f9;
  color: #1e293b;
}

.category-nav-btn.active {
  background: #dbeafe;
  color: #1d4ed8;
  font-weight: 600;
}

.nav-count {
  flex: none;
  font-size: 12px;
  color: #94a3b8;
  background: #f1f5f9;
  padding: 3px 9px;
  border-radius: 999px;
  font-weight: 500;
}

.category-nav-btn.active .nav-count {
  background: #2563eb;
  color: #fff;
}

.dark .category-nav-btn {
  color: #cbd5e1;
}

.dark .category-nav-btn:hover {
  background: rgba(51, 65, 85, 0.5);
  color: #f1f5f9;
}

.dark .category-nav-btn.active {
  background: rgba(59, 130, 246, 0.2);
  color: #60a5fa;
}

.dark .nav-count {
  background: rgba(51, 65, 85, 0.6);
  color: #cbd5e1;
}

.dark .category-nav-btn.active .nav-count {
  background: rgba(96, 165, 250, 0.25);
  color: #60a5fa;
}
</style>
