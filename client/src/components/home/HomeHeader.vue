<template>
  <!-- 顶部导航：纯 CSS 毛玻璃效果（移除高 GPU 开销的实时 SVG 位移滤镜） -->
  <header class="site-header">
    <div class="header-glass">
      <div class="header-inner">
        <!-- 左侧：汉堡菜单（仅移动端）；Logo 只保留侧边栏顶部那一个 -->
        <div class="flex items-center gap-3">
          <button
            @click="$emit('open-drawer')"
            class="sm:hidden p-2 -ml-2 rounded-xl hover:bg-slate-100/80 dark:hover:bg-slate-700/60 transition-colors"
            aria-label="打开导航菜单"
          >
            <svg class="w-5 h-5 text-slate-600 dark:text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
        </div>

        <!-- 中间：Logo（仅手机端显示，桌面端由侧边栏承担）；点击整页刷新 -->
        <a href="/" class="header-center-logo" title="刷新页面">
          <div v-if="settings.logo && settings.logo.trim()" class="w-7 h-7 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-700 flex-shrink-0">
            <img :src="iconUrl(getImageUrl(settings.logo.trim()), 96)" :alt="settings.siteName || 'Logo'" width="28" height="28" decoding="async" class="w-full h-full object-contain" />
          </div>
          <div v-else class="w-7 h-7 bg-gradient-to-br from-blue-500 to-blue-700 rounded-lg flex items-center justify-center flex-shrink-0">
            <span class="text-white text-sm font-semibold">T</span>
          </div>
          <span class="font-semibold text-slate-800 dark:text-slate-100 text-sm tracking-tight">{{ settings.siteName || 'TabHub 导航' }}</span>
        </a>

        <!-- 右侧：专业软件下载 + 相册 + 主题切换 + 登录 -->
        <div class="flex items-center gap-2">
          <router-link to="/software" class="software-nav-btn" title="专业软件下载">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 4v12m0 0l-4-4m4 4l4-4M4 20h16" />
            </svg>
            <span>专业软件下载</span>
          </router-link>
          <router-link to="/albums" class="albums-nav-btn" title="相册">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M4 7h3l2-2h6l2 2h3a2 2 0 012 2v10a2 2 0 01-2 2H4a2 2 0 01-2-2V9a2 2 0 012-2zm8 12a5 5 0 100-10 5 5 0 000 10zm0-2.5a2.5 2.5 0 110-5 2.5 2.5 0 010 5z" />
            </svg>
            <span>相册</span>
          </router-link>
          <button
            @click="$emit('toggle-theme')"
            class="theme-btn theme-toggle"
            :title="isDark ? '切换到亮色模式' : '切换到暗色模式'"
          >
            <svg v-if="isDark" class="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 3a1 1 0 011 1v1a1 1 0 11-2 0V4a1 1 0 011-1zM12 19a1 1 0 011 1v1a1 1 0 11-2 0v-1a1 1 0 011-1zM21 12a1 1 0 01-1 1h-1a1 1 0 110-2h1a1 1 0 011 1zM5 12a1 1 0 01-1 1H3a1 1 0 110-2h1a1 1 0 011 1zM18.36 5.64a1 1 0 010 1.41l-.7.7a1 1 0 11-1.42-1.42l.7-.7a1 1 0 011.42 0zM7.76 16.24a1 1 0 010 1.42l-.7.7a1 1 0 01-1.42-1.42l.7-.7a1 1 0 011.42 0z" />
              <circle cx="12" cy="12" r="4" />
            </svg>
            <svg v-else class="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
              <path d="M21.752 15.002A9.718 9.718 0 0118 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 003 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 009.002-5.998z" />
            </svg>
          </button>
          <button
            @click="$emit('login-click')"
            class="theme-btn"
            :class="{ 'is-auth': isAuthenticated }"
            :title="isAuthenticated ? '进入管理后台' : '登录'"
          >
            <svg v-if="isAuthenticated" class="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zm0 2c-4.42 0-8 2.69-8 6v1h16v-1c0-3.31-3.58-6-8-6z" />
            </svg>
            <svg v-else class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM12 14c-4.42 0-8 2.69-8 6h16c0-3.31-3.58-6-8-6z" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  </header>
</template>

<script setup>
import { getImageUrl } from '../../composables/useSettings'
import { iconUrl } from '../../utils/image'

defineProps({
  settings: {
    type: Object,
    required: true
  },
  isDark: {
    type: Boolean,
    required: true
  },
  isAuthenticated: {
    type: Boolean,
    default: false
  }
})

defineEmits(['open-drawer', 'toggle-theme', 'login-click'])
</script>

<style scoped>
.site-header {
  position: sticky;
  top: 0;
  z-index: 100;
  height: 64px;
  background: transparent;
  pointer-events: none;
}

@media (min-width: 640px) {
  .site-header {
    padding-left: 280px;
  }
}

.header-glass {
  position: relative;
  box-sizing: border-box;
  height: 100%;
  width: 100%;
  max-width: 100%;
  margin: 0 auto;
  padding: 0;
  border-radius: 0;
  background: rgba(255, 255, 255, 0.72);
  backdrop-filter: blur(20px) saturate(180%);
  -webkit-backdrop-filter: blur(20px) saturate(180%);
  border-bottom: 1px solid rgba(226, 232, 240, 0.6);
  pointer-events: auto;
  transition: background 0.3s ease, border-color 0.3s ease;
}

.dark .header-glass {
  background: rgba(15, 23, 42, 0.82);
  border-bottom-color: rgba(51, 65, 85, 0.6);
}

.header-inner {
  position: relative;
  z-index: 1;
  height: 100%;
  padding: 0 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.header-center-logo {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  display: flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
  text-decoration: none;
  cursor: pointer;
}

@media (min-width: 640px) {
  .header-center-logo {
    display: none;
  }
}

.theme-btn {
  flex: none;
  width: 36px;
  height: 36px;
  display: grid;
  place-items: center;
  border: 1px solid rgba(226, 232, 240, 0.8);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.6);
  color: #64748b;
  cursor: pointer;
  transition: all 0.25s ease;
}

.theme-btn:hover {
  color: #2563eb;
  border-color: rgba(59, 130, 246, 0.3);
  background: rgba(59, 130, 246, 0.08);
  transform: scale(1.08);
}

.dark .theme-btn {
  background: rgba(30, 41, 59, 0.6);
  border-color: rgba(51, 65, 85, 0.8);
  color: #94a3b8;
}

.dark .theme-btn:hover {
  color: #60a5fa;
  border-color: rgba(96, 165, 250, 0.3);
  background: rgba(96, 165, 250, 0.1);
}

.dark .theme-btn.theme-toggle {
  color: #fcd34d;
  border-color: rgba(251, 191, 36, 0.55);
  background: rgba(251, 191, 36, 0.16);
  box-shadow: 0 0 12px rgba(251, 191, 36, 0.22);
}

.dark .theme-btn.theme-toggle:hover {
  color: #fde68a;
  border-color: rgba(251, 191, 36, 0.8);
  background: rgba(251, 191, 36, 0.26);
  box-shadow: 0 0 16px rgba(251, 191, 36, 0.35);
}

.theme-btn.is-auth {
  color: #2563eb;
  border-color: rgba(59, 130, 246, 0.4);
  background: rgba(59, 130, 246, 0.12);
}

.dark .theme-btn.is-auth {
  color: #60a5fa;
  border-color: rgba(96, 165, 250, 0.45);
  background: rgba(96, 165, 250, 0.16);
}

.albums-nav-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 13px;
  font-weight: 500;
  padding: 7px 14px;
  border-radius: 999px;
  color: #be5f8f;
  background: rgba(236, 100, 160, 0.1);
  border: 1px solid rgba(236, 100, 160, 0.28);
  transition: all 0.18s;
  white-space: nowrap;
}

.albums-nav-btn:hover {
  color: #ec4899;
  background: rgba(236, 100, 160, 0.16);
  border-color: rgba(236, 100, 160, 0.5);
  box-shadow: 0 4px 14px rgba(236, 72, 153, 0.22);
  transform: translateY(-1px);
}

.dark .albums-nav-btn {
  color: #f0a8ca;
  background: rgba(236, 100, 160, 0.14);
  border-color: rgba(236, 100, 160, 0.32);
}

.dark .albums-nav-btn:hover {
  color: #f9a8d4;
  background: rgba(236, 100, 160, 0.22);
}

@media (max-width: 639px) {
  .albums-nav-btn {
    display: none;
  }
}

.software-nav-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
  padding: 8px 16px;
  border-radius: 999px;
  color: #fff;
  background: linear-gradient(120deg, #2563eb, #4f46e5 60%, #7c3aed);
  border: 1px solid rgba(255, 255, 255, 0.25);
  box-shadow: 0 4px 14px rgba(79, 70, 229, 0.3);
  transition: all 0.18s;
  white-space: nowrap;
}

.software-nav-btn:hover {
  color: #fff;
  background: linear-gradient(120deg, #1d4ed8, #4338ca 60%, #6d28d9);
  border-color: rgba(255, 255, 255, 0.45);
  box-shadow: 0 7px 20px rgba(79, 70, 229, 0.42);
  transform: translateY(-1px);
}

.dark .software-nav-btn {
  color: #fff;
  background: linear-gradient(120deg, #1e40af, #4338ca 60%, #6d28d9);
  border-color: rgba(255, 255, 255, 0.2);
  box-shadow: 0 4px 16px rgba(79, 70, 229, 0.4);
}

.dark .software-nav-btn:hover {
  color: #fff;
  background: linear-gradient(120deg, #2563eb, #4f46e5 60%, #7c3aed);
  box-shadow: 0 7px 22px rgba(99, 102, 241, 0.55);
}

@media (max-width: 639px) {
  .software-nav-btn {
    display: none;
  }
}
</style>
