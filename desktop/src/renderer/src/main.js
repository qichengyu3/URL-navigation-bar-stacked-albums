import { createApp } from 'vue'
import { createPinia } from 'pinia'
// Element Plus 模板组件由 unplugin-vue-components 按需引入；这里补上 JS 调用的 ElMessage 样式
import 'element-plus/es/components/message/style/css'
import App from './App.vue'
import router from './router'
import { migrateLegacyAuth } from './api/server'
import { useAuthStore } from './stores/auth'
import './assets/main.css'
import './style.css'
import './assets/admin-tech.css'

// 旧版桌面端登录态（ls_token）迁移到网站后台同款 token 键
migrateLegacyAuth()

const app = createApp(App)
const pinia = createPinia()
app.use(pinia)
useAuthStore(pinia).initAuth()
app.use(router)
app.mount('#app')
