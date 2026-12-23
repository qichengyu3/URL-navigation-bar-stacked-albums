import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import Components from 'unplugin-vue-components/vite'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'

export default defineConfig(({ command, mode }) => {
  // 生产构建强制校验签名密钥：缺失时直接失败，避免静默回退到开发默认密钥
  // 导致线上匿名访客的公开接口全部 403（2026-12-18 事故根因）。
  if (command === 'build') {
    const env = loadEnv(mode, process.cwd(), '')
    const secret = env.VITE_API_SIGN_SECRET
    if (!secret || secret === 'local-dev-api-sign-secret-2026') {
      throw new Error(
        '[build] 缺少 VITE_API_SIGN_SECRET：请在 client/.env.production 或构建环境变量中配置与后端 .env 一致的 API_SIGN_SECRET，禁止使用开发默认密钥构建生产包'
      )
    }
  }

  return {
    plugins: [
      vue(),
      // Element Plus 组件按需自动引入（含组件对应样式），替代 main.js 里的全量注册，
      // 入口包从 1MB+ 降到几百 KB，首屏/刷新更快
      Components({ resolvers: [ElementPlusResolver()], dts: false })
    ],
    server: {
      port: 5173,
      host: '0.0.0.0',
      proxy: {
        '/api': {
          target: 'http://localhost:3001',
          changeOrigin: true
        },
        '/uploads': {
          target: 'http://localhost:3001',
          changeOrigin: true
        }
      }
    }
  }
})
