import { createRouter, createWebHashHistory } from 'vue-router'
import { useAuthStore } from '../stores/auth'

// 桌面端使用哈希路由（loadFile 加载，file:// 下无法使用 history 路由）
const routes = [
  { path: '/', redirect: '/admin/add' },
  {
    path: '/login',
    name: 'Login',
    component: () => import('../views/LoginPage.vue'),
    meta: { title: '登录' }
  },
  {
    path: '/admin',
    component: () => import('../views/AdminLayout.vue'),
    meta: { requiresAuth: true },
    children: [
      { path: '', name: 'AdminDashboard', component: () => import('../views/AdminDashboard.vue'), meta: { title: '概览' } },
      { path: 'analytics', name: 'AdminAnalytics', component: () => import('../views/AdminAnalytics.vue'), meta: { title: '访问统计' } },
      { path: 'logs', name: 'AdminVisitLogs', component: () => import('../views/AdminVisitLogs.vue'), meta: { title: '访问日志' } },
      { path: 'blog', name: 'AdminBlog', component: () => import('../views/AdminBlog.vue'), meta: { title: '博客管理' } },
      { path: 'blog/edit/:id?', name: 'AdminBlogEdit', component: () => import('../views/AdminBlogEdit.vue'), meta: { title: '写文章' } },
      { path: 'categories', name: 'AdminCategories', component: () => import('../views/AdminCategories.vue'), meta: { title: '分类管理' } },
      { path: 'sites', name: 'AdminSites', component: () => import('../views/AdminSites.vue'), meta: { title: '网站管理' } },
      { path: 'software', name: 'AdminSoftware', component: () => import('../views/SoftwareManage.vue'), meta: { title: '软件下载' } },
      { path: 'albums', name: 'AdminAlbums', component: () => import('../views/AlbumManage.vue'), meta: { title: '相册管理' } },
      { path: 'add', name: 'AdminQuickAdd', component: () => import('../views/AddSiteView.vue'), meta: { title: '添加网址' } },
      { path: 'settings', name: 'AdminSettings', component: () => import('../views/AdminSettings.vue'), meta: { title: '系统设置' } },
      { path: 'desktop', name: 'AdminDesktop', component: () => import('../views/AdminDesktop.vue'), meta: { title: '桌面设置' } }
    ]
  },
  { path: '/:pathMatch(.*)*', redirect: '/admin/add' }
]

const router = createRouter({
  history: createWebHashHistory(),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition
    if (to.hash) return { el: to.hash, top: 82 }
    return { top: 0 }
  }
})

router.beforeEach((to) => {
  const authStore = useAuthStore()

  // 需要登录的页面：token 缺失或已过期都返回登录页，并带上原路径与过期标记
  if (to.meta.requiresAuth && !authStore.isAuthenticated) {
    const expired = !!authStore.token
    authStore.logout()
    return {
      path: '/login',
      query: {
        redirect: to.fullPath,
        ...(expired ? { expired: '1' } : {})
      }
    }
  }

  // 已登录再访问登录页，直接回后台
  if (to.path === '/login' && authStore.isAuthenticated) {
    return { path: '/admin/add' }
  }
})

router.afterEach((to) => {
  // 后台与登录页启用 Arco 风格主题（与网站后台一致）
  document.body.classList.toggle('admin-tech', to.path === '/login' || to.path.startsWith('/admin'))
  const pageTitle = to.meta?.title || '管理后台'
  document.title = `${pageTitle} · TabHub`
})

export default router
