import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { statsApi } from '../api/stats'
import { startVisit, endVisit } from '../utils/visitTimer'
import { setSeo, SITE_URL } from '../utils/seo'

const routes = [
  {
    path: '/',
    name: 'Home',
    component: () => import('../views/HomePage.vue')
  },
  {
    path: '/albums',
    name: 'Albums',
    component: () => import('../views/AlbumsView.vue')
  },
  {
    path: '/albums/:id',
    name: 'AlbumDetail',
    component: () => import('../views/AlbumDetailView.vue')
  },
  {
    path: '/blog',
    name: 'BlogList',
    component: () => import('../views/BlogListView.vue')
  },
  {
    path: '/software',
    name: 'SoftwareDownload',
    component: () => import('../views/SoftwareDownloadView.vue')
  },
  {
    path: '/software/:id',
    name: 'SoftwareDetail',
    component: () => import('../views/SoftwareDetailView.vue')
  },
  {
    path: '/blog/:slug',
    name: 'BlogDetail',
    component: () => import('../views/BlogDetailView.vue')
  },
  {
    path: '/admin',
    name: 'Admin',
    component: () => import('../views/AdminLayout.vue'),
    meta: { requiresAuth: true },
    children: [
      {
        path: '',
        name: 'AdminDashboard',
        component: () => import('../views/AdminDashboard.vue')
      },
      {
        path: 'analytics',
        name: 'AdminAnalytics',
        component: () => import('../views/AdminAnalytics.vue')
      },
      {
        path: 'logs',
        name: 'AdminVisitLogs',
        component: () => import('../views/AdminVisitLogs.vue')
      },
      {
        path: 'blog',
        name: 'AdminBlog',
        component: () => import('../views/AdminBlog.vue')
      },
      {
        // 新建（无 id）与编辑（带 id）共用一个路由记录，
        // 新建保存后 replace 到 /admin/blog/edit/:id 时组件不会重新挂载，输入状态不丢
        path: 'blog/edit/:id?',
        name: 'AdminBlogEdit',
        component: () => import('../views/AdminBlogEdit.vue')
      },
      {
        path: 'categories',
        name: 'AdminCategories',
        component: () => import('../views/AdminCategories.vue')
      },
      {
        path: 'sites',
        name: 'AdminSites',
        component: () => import('../views/AdminSites.vue')
      },
      {
        path: 'software',
        name: 'AdminSoftware',
        component: () => import('../views/AdminSoftware.vue')
      },
      {
        path: 'settings',
        name: 'AdminSettings',
        component: () => import('../views/AdminSettings.vue')
      },
      {
        path: 'audit-logs',
        name: 'AdminAuditLogs',
        component: () => import('../views/AdminAuditLogs.vue')
      }
    ]
  },
  {
    path: '/login',
    name: 'Login',
    component: () => import('../views/LoginPage.vue')
  },
  {
    // 兜底：未匹配的路径统一走 404 页，而不是白屏
    path: '/:pathMatch(.*)*',
    name: 'NotFound',
    component: () => import('../views/NotFound.vue')
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, savedPosition) {
    // 浏览器前进/后退：恢复原来的滚动位置；锚点跳转给顶栏留出高度；其余回到顶部
    if (savedPosition) return savedPosition
    if (to.hash) return { el: to.hash, top: 82 }
    return { top: 0 }
  }
})

/* 路由分包预取：首屏空闲后把常用页面的 JS 分包提前拉好，点击切换时不用等分包下载 */
const viewPreloaders = {
  BlogList: () => import('../views/BlogListView.vue'),
  BlogDetail: () => import('../views/BlogDetailView.vue'),
  Albums: () => import('../views/AlbumsView.vue'),
  AlbumDetail: () => import('../views/AlbumDetailView.vue'),
  SoftwareDownload: () => import('../views/SoftwareDownloadView.vue'),
  SoftwareDetail: () => import('../views/SoftwareDetailView.vue'),
  AdminSoftware: () => import('../views/AdminSoftware.vue'),
  Login: () => import('../views/LoginPage.vue'),
  AdminDashboard: () => import('../views/AdminDashboard.vue'),
  AdminAnalytics: () => import('../views/AdminAnalytics.vue'),
  AdminVisitLogs: () => import('../views/AdminVisitLogs.vue'),
  AdminBlog: () => import('../views/AdminBlog.vue'),
  AdminBlogEdit: () => import('../views/AdminBlogEdit.vue'),
  AdminCategories: () => import('../views/AdminCategories.vue'),
  AdminSites: () => import('../views/AdminSites.vue'),
  AdminSettings: () => import('../views/AdminSettings.vue'),
  AdminAuditLogs: () => import('../views/AdminAuditLogs.vue')
}
const preloadedViews = new Set()

/** 预取指定页面的分包；错峰加载，避免和首屏接口抢带宽 */
export function prefetchViews(names, staggerMs = 120) {
  names.forEach((name, i) => {
    const loader = viewPreloaders[name]
    if (!loader || preloadedViews.has(name)) return
    preloadedViews.add(name)
    setTimeout(() => {
      loader().catch(() => preloadedViews.delete(name))
    }, i * staggerMs)
  })
}

/**
 * 访问埋点：每次路由跳转成功后上报一次 PV。
 * - 只统计前台页面，后台与登录页不算访问量
 * - 已登录管理员访问前台时，请求会自动带上 token，后端据此标记为「管理员访问」，统计时默认排除
 * - 上报失败静默忽略，绝不影响页面使用
 */
router.afterEach((to) => {
  // 后台与登录页启用深色科技感主题：类挂在 body 上，弹窗、确认框、提示条等
  // teleport 到 body 的浮层才能继承深色变量，不会再出现白底
  document.body.classList.toggle('admin-tech', to.path === '/login' || to.path.startsWith('/admin'))

  // 基础 SEO 兜底：每次路由切换先重置 canonical / robots / 文章专属元数据，
  // 防止残留上一页的信息；各页面组件加载后再补全自己的 title / description / JSON-LD
  try {
    if (to.path === '/login' || to.path.startsWith('/admin')) {
      setSeo({ title: '管理后台', description: '', canonical: '', robots: 'noindex,nofollow' })
    } else if (to.name === 'NotFound') {
      setSeo({ title: '页面不存在', description: '页面不存在或已被移除', canonical: '', robots: 'noindex,follow' })
    } else {
      const path = to.path === '/' ? '/' : to.path.replace(/\/+$/, '')
      setSeo({
        description: '',
        canonical: path === '/' ? `${SITE_URL}/` : `${SITE_URL}${path}`,
        robots: 'index,follow',
        type: 'website',
        image: ''
      })
    }
  } catch (err) {
    // SEO 元数据异常绝不能影响埋点与页面切换
    console.error('SEO base update failed:', err)
  }

  // 路由切换：先结算上一页的停留时长（去后台/登录页也要结算），再给新页开始计时
  endVisit()

  if (to.path === '/login' || to.path.startsWith('/admin')) return
  let referrerHost = ''
  try {
    referrerHost = document.referrer ? new URL(document.referrer).hostname : ''
  } catch {
    referrerHost = ''
  }
  statsApi.track({ path: to.path, referrerHost, language: navigator.language || '' })
    .then((res) => {
      const id = res?.data?.id
      if (id) startVisit(id)
    })
    .catch(() => {})
})

router.beforeEach((to) => {
  const authStore = useAuthStore()

  const authed = !!authStore.token && !authStore.isTokenExpired()

  // 需要登录的页面：token 缺失或已过期都返回登录页，并带上原路径与过期标记
  if (to.meta.requiresAuth && !authed) {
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
  if (to.path === '/login' && authed) {
    return { path: '/admin' }
  }
})

export default router
