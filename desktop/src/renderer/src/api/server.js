// 桌面端服务器地址 / 旧登录态迁移 / 外链工具
// 兼容旧版「链接速存」的 localStorage 键：ls_server、ls_token

const TOKEN_KEY = 'token'
const LEGACY_TOKEN_KEY = 'ls_token'
const SERVER_KEY = 'ls_server'
const DEFAULT_SERVER = 'https://nav.example.com'

export function getServer() {
  return (localStorage.getItem(SERVER_KEY) || DEFAULT_SERVER).replace(/\/+$/, '')
}

export function setServer(url) {
  const clean = (url || '').trim().replace(/\/+$/, '')
  if (clean) localStorage.setItem(SERVER_KEY, clean)
  else localStorage.removeItem(SERVER_KEY)
}

/** 旧版登录态迁移到网站后台同款键名（token），只需启动时调用一次 */
export function migrateLegacyAuth() {
  try {
    const legacy = localStorage.getItem(LEGACY_TOKEN_KEY)
    if (legacy && !localStorage.getItem(TOKEN_KEY)) {
      localStorage.setItem(TOKEN_KEY, legacy)
    }
    localStorage.removeItem(LEGACY_TOKEN_KEY)
  } catch {
    /* ignore */
  }
}


/** 用系统默认浏览器打开外部链接（主进程拦截 window.open 负责真正打开） */
export function openExternal(url) {
  if (!url) return
  if (window.desktop && window.desktop.openExternal) {
    window.desktop.openExternal(url)
  } else {
    window.open(url, '_blank', 'noopener')
  }
}
