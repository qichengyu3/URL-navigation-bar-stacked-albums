import { ref } from 'vue'

/**
 * 全站主题状态（暗色/亮色）唯一来源。
 * - 挂在 <html> 的 .dark 类上：Tailwind 的 dark: 变体、Element Plus 弹层都能命中
 * - 默认跟随系统 prefers-color-scheme；用户手动切换后写入 localStorage.theme 记住选择
 * - 模块级 ref 让前台各页面切换后状态保持一致
 */
export const isDark = ref(false)

const mql =
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null

function readSavedTheme() {
  try {
    const saved = localStorage.getItem('theme')
    return saved === 'dark' || saved === 'light' ? saved : ''
  } catch {
    return ''
  }
}

function systemPrefersDark() {
  return !!(mql && mql.matches)
}

function setDarkClass(dark) {
  if (typeof document === 'undefined') return
  document.documentElement.classList.toggle('dark', !!dark)
}

/** 按「用户已保存的选择 > 系统主题」计算并应用当前主题 */
export function applySavedTheme() {
  const saved = readSavedTheme()
  const dark = saved ? saved === 'dark' : systemPrefersDark()
  isDark.value = dark
  setDarkClass(dark)
}

/** 手动切换主题并持久化（之后以用户选择为准） */
export function toggleTheme() {
  isDark.value = !isDark.value
  setDarkClass(isDark.value)
  try {
    localStorage.setItem('theme', isDark.value ? 'dark' : 'light')
  } catch {}
}

// 系统主题变化时：用户没有手动设置过，就自动跟随
if (mql) {
  const onSystemChange = (e) => {
    if (readSavedTheme()) return
    isDark.value = !!e.matches
    setDarkClass(!!e.matches)
  }
  if (typeof mql.addEventListener === 'function') mql.addEventListener('change', onSystemChange)
  else if (typeof mql.addListener === 'function') mql.addListener(onSystemChange)
}

// 模块加载即同步一次（避免首帧与 index.html 内联脚本结论不一致）
if (typeof document !== 'undefined') applySavedTheme()

export function useTheme() {
  return { isDark, toggleTheme, applySavedTheme }
}
