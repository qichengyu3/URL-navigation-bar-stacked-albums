import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { api } from '../api'

/**
 * 解出 JWT 的 exp（秒级时间戳）。
 * 解析失败返回 0，调用方按「无效」处理。只读 payload，不校验签名。
 */
function readExpiry(token) {
  try {
    const payload = String(token).split('.')[1]
    if (!payload) return 0
    const b64 = payload.replace(/-/g, '+').replace(/_/g, '/')
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4)
    const json = decodeURIComponent(
      atob(padded)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    )
    return Number(JSON.parse(json).exp) || 0
  } catch {
    return 0
  }
}

/** 判断 token 是否已过期（默认留 30 秒余量，避免临界时刻仍发请求） */
function isTokenExpired(token, skewSeconds = 30) {
  if (!token) return true
  const exp = readExpiry(token)
  if (!exp) return true
  return exp * 1000 - skewSeconds * 1000 <= Date.now()
}

function readStoredUser() {
  try {
    const raw = localStorage.getItem('user')
    return raw ? JSON.parse(raw) : null
  } catch {
    try {
      localStorage.removeItem('user')
    } catch {
      /* ignore */
    }
    return null
  }
}

export const useAuthStore = defineStore('auth', () => {
  const token = ref(localStorage.getItem('token') || '')
  const user = ref(readStoredUser())

  /** token 过期时间（毫秒），用于界面提示与定期检查 */
  const expiresAt = computed(() => readExpiry(token.value) * 1000)

  /**
   * 是否处于有效登录态。
   * 注意：必须同时判断 token 存在且未过期 —— 只看存在会让过期 token 通过路由守卫，
   * 用户能进入后台、填写表单，直到提交时才被 401 打回登录页，内容全部丢失。
   */
  const isAuthenticated = computed(() => !!token.value && !isTokenExpired(token.value))

  async function login(username, password) {
    const response = await api.post('/auth/login', { username, password })
    token.value = response.data.token
    user.value = response.data.user
    localStorage.setItem('token', token.value)
    localStorage.setItem('user', JSON.stringify(user.value))
    api.defaults.headers.common['Authorization'] = `Bearer ${token.value}`
    return true
  }

  function updateSession(newToken, newUser = null) {
    if (newToken) {
      token.value = newToken
      localStorage.setItem('token', newToken)
      api.defaults.headers.common['Authorization'] = `Bearer ${newToken}`
    }
    if (newUser && typeof newUser === 'object') {
      user.value = newUser
      localStorage.setItem('user', JSON.stringify(newUser))
    }
  }

  function logout() {
    token.value = ''
    user.value = null
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    delete api.defaults.headers.common['Authorization']
  }

  function initAuth() {
    if (!token.value) return
    // 启动时本地残留的过期 token 直接清掉，避免「看起来已登录」的假象
    if (isTokenExpired(token.value)) {
      logout()
      return
    }
    api.defaults.headers.common['Authorization'] = `Bearer ${token.value}`
  }

  return {
    token,
    user,
    expiresAt,
    isAuthenticated,
    isTokenExpired: () => isTokenExpired(token.value),
    login,
    updateSession,
    logout,
    initAuth
  }
})
