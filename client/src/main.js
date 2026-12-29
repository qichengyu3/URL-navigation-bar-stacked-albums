import { createApp } from 'vue'
import { createPinia } from 'pinia'
// Element Plus 的模板组件由 unplugin-vue-components 按需引入（见 vite.config.js），
// 这里只补上通过 JS 调用的 ElMessage / ElMessageBox 的样式
import 'element-plus/es/components/message/style/css'
import App from './App.vue'
import router, { prefetchViews } from './router'
import { useAuthStore } from './stores/auth'
import './assets/main.css'

const app = createApp(App)

app.use(createPinia())
app.use(router)

useAuthStore().initAuth()
app.mount('#app')

// 首屏启动屏淡出：至少展示 260ms（避免缓存命中时一闪而过），再平滑淡出移除
const bootLoader = document.getElementById('boot-loader')
if (bootLoader) {
  const delay = Math.max(0, 260 - performance.now())
  setTimeout(() => {
    bootLoader.classList.add('is-done')
    setTimeout(() => bootLoader.remove(), 420)
  }, delay)
}

// PWA：生产环境注册 Service Worker（离线应用壳 + 前台静态资源预缓存）
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  })
}

// 首屏渲染完成后的空闲时间预取常用页面分包；
// 已登录管理员再预取后台各页面分包，后台点菜单切换更跟手
const runIdle = (fn) =>
  window.requestIdleCallback ? window.requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(fn, 1500)

runIdle(() => prefetchViews(['BlogList', 'BlogDetail']))
setTimeout(() => runIdle(() => prefetchViews(['Albums', 'AlbumDetail'])), 1500)
if (localStorage.getItem('token')) {
  setTimeout(
    () =>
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
      ),
    800
  )
}
