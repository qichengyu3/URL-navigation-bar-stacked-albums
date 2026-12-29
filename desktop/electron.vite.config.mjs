import { defineConfig } from 'electron-vite'
import vue from '@vitejs/plugin-vue'
import Components from 'unplugin-vue-components/vite'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'
import tailwindcss from 'tailwindcss'
import autoprefixer from 'autoprefixer'

// electron-vite 默认入口约定：
//   main    -> src/main/index.js
//   preload -> src/preload/index.js
//   renderer-> src/renderer/index.html
export default defineConfig({
  main: {},
  preload: {},
  renderer: {
    plugins: [
      vue(),
      // Element Plus 组件按需自动引入（含组件对应样式），与网站后台保持一致的写法
      Components({ resolvers: [ElementPlusResolver()], dts: false })
    ],
    css: {
      postcss: {
        plugins: [tailwindcss({ config: './tailwind.config.js' }), autoprefixer()]
      }
    }
  }
})
