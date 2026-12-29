<template>
  <div class="admin-shell admin-tech">
    <!-- 左侧菜单（Arco Pro 风格：白底 + 分组 + 蓝色选中） -->
    <aside class="admin-sider" :class="{ 'is-open': sidebarOpen }">
      <div class="sider-logo" title="回到前台首页" @click="goHome">
        <div class="logo-badge">
          <span class="text-white text-sm font-bold">T</span>
        </div>
        <span class="logo-text">{{ settings.siteName || 'TabHub 导航' }}</span>
      </div>

      <nav class="sider-menu">
        <div v-for="group in menuGroups" :key="group.title" class="menu-group">
          <p class="menu-group-title">{{ group.title }}</p>
          <router-link
            v-for="item in group.items"
            :key="item.path"
            :to="item.path"
            class="menu-item"
            :class="{ 'is-active': isActive(item) }"
          >
            <span class="menu-icon">
              <svg fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24">
                <path v-for="(d, i) in item.paths" :key="i" :d="d" />
              </svg>
            </span>
            <span class="menu-label">{{ item.title }}</span>
          </router-link>
        </div>
      </nav>
    </aside>

    <div v-if="sidebarOpen" class="sider-mask" @click="sidebarOpen = false"></div>

    <!-- 右侧：顶栏 + 内容 -->
    <div class="admin-main">
      <header class="admin-header">
        <div class="header-left">
          <button class="header-icon-btn" title="打开菜单" @click="sidebarOpen = !sidebarOpen">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <div class="breadcrumb">
            <span class="crumb">首页</span>
            <template v-if="currentGroup">
              <span class="crumb-sep">/</span>
              <span class="crumb">{{ currentGroup }}</span>
            </template>
            <span class="crumb-sep">/</span>
            <span class="crumb-current">{{ routeTitle }}</span>
          </div>
        </div>

        <div class="header-right">
          <button class="header-text-btn" title="查看前台首页" @click="goHome">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
            </svg>
            <span class="btn-text-label">前台首页</span>
          </button>
          <div class="header-user">
            <span class="user-avatar">{{ userInitial }}</span>
            <span class="user-name">{{ authStore.user?.username }}</span>
          </div>
          <button class="header-logout" @click="handleLogout">退出</button>
        </div>
      </header>

      <main class="admin-content">
        <router-view />
      </main>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { prefetchViews } from '../router'
import { useAuthStore } from '../stores/auth'
import { useSettings } from '../composables/useSettings'
import '../assets/admin-tech.css'
import 'element-plus/es/components/message-box/style/css'

const { settings } = useSettings()
const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()
const sidebarOpen = ref(false)

const ICONS = {
  home: ['M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6'],
  chart: ['M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z'],
  doc: ['M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z'],
  book: ['M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253'],
  grid: ['M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z'],
  link: ['M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1'],
  download: ['M12 4v12m0 0l-4-4m4 4l4-4M4 20h16'],
  gear: [
    'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z',
    'M15 12a3 3 0 11-6 0 3 3 0 016 0z'
  ],
  shield: [
    'M12 3l7 4v5c0 4.5-3 8.2-7 9-4-0.8-7-4.5-7-9V7l7-4z',
    'M9.5 12.2l1.8 1.8 3.6-3.8'
  ]
}

const menuGroups = [
  {
    title: '概览',
    items: [{ path: '/admin', title: '概览', icon: 'home', exact: true }]
  },
  {
    title: '数据',
    items: [
      { path: '/admin/analytics', title: '访问统计', icon: 'chart' },
      { path: '/admin/logs', title: '访问日志', icon: 'doc' }
    ]
  },
  {
    title: '内容',
    items: [
      { path: '/admin/blog', title: '博客管理', icon: 'book' },
      { path: '/admin/categories', title: '分类管理', icon: 'grid' },
      { path: '/admin/sites', title: '网站管理', icon: 'link' },
      { path: '/admin/software', title: '软件下载', icon: 'download' }
    ]
  },
  {
    title: '系统',
    items: [
      { path: '/admin/settings', title: '系统设置', icon: 'gear' },
      { path: '/admin/audit-logs', title: '操作审计', icon: 'shield' }
    ]
  }
].map((g) => ({
  ...g,
  items: g.items.map((it) => ({ ...it, paths: ICONS[it.icon] || ICONS.home }))
}))

const TITLES = {
  '/admin': '概览',
  '/admin/analytics': '访问统计',
  '/admin/logs': '访问日志',
  '/admin/blog': '博客管理',
  '/admin/categories': '分类管理',
  '/admin/sites': '网站管理',
  '/admin/software': '软件下载',
  '/admin/settings': '系统设置',
  '/admin/audit-logs': '操作审计'
}

function isActive(item) {
  if (item.exact) return route.path === item.path
  return route.path === item.path || route.path.startsWith(item.path + '/')
}

const activeGroup = computed(() => menuGroups.find((g) => g.items.some((it) => isActive(it))))

const routeTitle = computed(() => {
  if (route.path.startsWith('/admin/blog/edit')) return route.params.id ? '编辑文章' : '写文章'
  return TITLES[route.path] || '管理后台'
})

const currentGroup = computed(() => {
  const g = activeGroup.value
  if (!g || g.title === '概览') return ''
  return g.title === '内容' ? '内容管理' : g.title === '数据' ? '数据统计' : g.title
})

const userInitial = computed(() => {
  const name = authStore.user?.username || 'A'
  return String(name).slice(0, 1).toUpperCase()
})

watch(() => route.fullPath, () => { sidebarOpen.value = false })

/**
 * 登录态巡检：token 过期时立刻退回登录页，而不是等下一次「保存」才发现。
 */
let expiryTimer = null

function goLoginExpired() {
  const redirect = route.fullPath
  authStore.logout()
  router.replace(`/login?expired=1&redirect=${encodeURIComponent(redirect)}`)
}

onMounted(() => {
  expiryTimer = setInterval(() => {
    if (!authStore.token || authStore.isTokenExpired()) {
      goLoginExpired()
    }
  }, 30 * 1000)

  // 仅在真正进入管理后台后才空闲预取其余后台分包，绝不污染前台首页网络与主线程
  const runIdle = (fn) =>
    window.requestIdleCallback ? window.requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(fn, 1200)
  runIdle(() =>
    prefetchViews([
      'AdminDashboard',
      'AdminSites',
      'AdminCategories',
      'AdminBlog',
      'AdminBlogEdit',
      'AdminAnalytics',
      'AdminVisitLogs',
      'AdminSettings',
      'AdminAuditLogs'
    ])
  )
})

onUnmounted(() => {
  if (expiryTimer) clearInterval(expiryTimer)
  expiryTimer = null
})

function goHome() {
  router.push('/')
}

function handleLogout() {
  authStore.logout()
  router.push('/login')
}
</script>

<style scoped>
.admin-shell {
  min-height: 100vh;
  background: #f2f3f5;
  color: #1d2129;
}

/* ---------------- 侧边栏 ---------------- */
.admin-sider {
  position: fixed;
  left: 0;
  top: 0;
  bottom: 0;
  width: 220px;
  z-index: 50;
  display: flex;
  flex-direction: column;
  background: #ffffff;
  border-right: 1px solid #e5e6eb;
  transition: transform 0.25s ease;
}
.sider-logo {
  height: 60px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 20px;
  border-bottom: 1px solid #f2f3f5;
  cursor: pointer;
}
.logo-badge {
  width: 32px;
  height: 32px;
  border-radius: 6px;
  background: #165dff;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.logo-text {
  font-size: 16px;
  font-weight: 600;
  color: #1d2129;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sider-menu {
  flex: 1;
  overflow-y: auto;
  padding: 6px 0 16px;
}
.menu-group + .menu-group { margin-top: 2px; }
.menu-group-title {
  padding: 12px 20px 6px;
  font-size: 12px;
  color: #86909c;
  letter-spacing: 0.3px;
}
.menu-item {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 40px;
  margin: 2px 8px;
  padding: 0 12px;
  border-radius: 4px;
  font-size: 14px;
  color: #4e5969;
  white-space: nowrap;
  transition: background 0.15s, color 0.15s;
}
.menu-item:hover {
  background: #f2f3f5;
  color: #1d2129;
}
.menu-item.is-active {
  background: #e8f3ff;
  color: #165dff;
  font-weight: 600;
}
.menu-icon {
  display: inline-flex;
  width: 18px;
  height: 18px;
  flex-shrink: 0;
}
.menu-icon svg { width: 18px; height: 18px; }

/* ---------------- 右侧主体 ---------------- */
.admin-main {
  margin-left: 220px;
  min-height: 100vh;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.admin-header {
  position: sticky;
  top: 0;
  z-index: 40;
  height: 60px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 20px;
  background: #ffffff;
  border-bottom: 1px solid #e5e6eb;
}
.header-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.header-icon-btn {
  display: none;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 4px;
  color: #4e5969;
  flex-shrink: 0;
}
.header-icon-btn:hover { background: #f2f3f5; color: #1d2129; }
.breadcrumb {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: #86909c;
  white-space: nowrap;
  overflow: hidden;
}
.crumb-sep { color: #c9cdd4; }
.crumb-current {
  color: #1d2129;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
}
.header-right {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}
.header-text-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 32px;
  padding: 0 10px;
  border-radius: 4px;
  font-size: 13px;
  color: #4e5969;
  transition: all 0.15s;
}
.header-text-btn:hover { background: #f2f3f5; color: #165dff; }
.header-user {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 32px;
  padding: 0 8px 0 12px;
  margin-left: 4px;
  border-left: 1px solid #f2f3f5;
}
.user-avatar {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: #165dff;
  color: #ffffff;
  font-size: 12px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.user-name {
  font-size: 13px;
  color: #1d2129;
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.header-logout {
  height: 30px;
  padding: 0 10px;
  border-radius: 4px;
  font-size: 13px;
  color: #4e5969;
  transition: all 0.15s;
}
.header-logout:hover { background: #ffece8; color: #f53f3f; }

.admin-content {
  flex: 1;
  min-width: 0;
  padding: 20px;
  overflow-x: auto;
}

/* ---------------- 移动端：抽屉式侧边栏 ---------------- */
@media (max-width: 1023px) {
  .admin-sider {
    transform: translateX(-100%);
    box-shadow: 4px 0 24px rgba(29, 33, 41, 0.12);
  }
  .admin-sider.is-open { transform: translateX(0); }
  .admin-main { margin-left: 0; }
  .header-icon-btn { display: inline-flex; }
  .sider-mask {
    position: fixed;
    inset: 0;
    z-index: 45;
    background: rgba(29, 33, 41, 0.45);
  }
  .admin-content { padding: 14px; }
  .header-user { padding-left: 8px; margin-left: 0; }
  .user-name { display: none; }
}
</style>
