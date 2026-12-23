import axios from 'axios'

// 与后端一致的签名/加密密钥。
// 本地开发用默认值（后端 server/src/utils/apiCrypto.js 里同样回退到该值）；
// 生产部署时通过构建环境变量 VITE_API_SIGN_SECRET 注入，与后端 .env 的 API_SIGN_SECRET 保持一致。
// 生产构建禁止回退到开发默认密钥（vite.config.js 在构建时也会强制校验，缺失直接报错）。
const API_SIGN_SECRET = import.meta.env.VITE_API_SIGN_SECRET || (import.meta.env.DEV ? 'local-dev-api-sign-secret-2026' : '')

const enc = new TextEncoder()
const dec = new TextDecoder()

/** HMAC-SHA256 签名，输出 hex（密钥只导入一次，后续请求复用 CryptoKey） */
let hmacKeyPromise = null
function getHmacKey() {
  if (!hmacKeyPromise) {
    hmacKeyPromise = crypto.subtle.importKey(
      'raw', enc.encode(API_SIGN_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
    )
  }
  return hmacKeyPromise
}

async function hmacSign(data) {
  const key = await getHmacKey()
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(data))
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** 由密钥派生 AES 密钥：sha256(secret)，与后端 aesKey 一致（同样只派生一次） */
let aesKeyPromise = null
function getAesKey() {
  if (!aesKeyPromise) {
    aesKeyPromise = (async () => {
      const hash = await crypto.subtle.digest('SHA-256', enc.encode(API_SIGN_SECRET))
      return crypto.subtle.importKey('raw', hash, { name: 'AES-GCM' }, false, ['decrypt'])
    })()
  }
  return aesKeyPromise
}

/** 解密后端 enc: 载荷（iv12 + tag16 + cipher） */
async function decryptPayload(ciphertext) {
  if (!ciphertext || !String(ciphertext).startsWith('enc:')) return null
  try {
    const buf = Uint8Array.from(atob(String(ciphertext).slice(4)), (c) => c.charCodeAt(0))
    const iv = buf.slice(0, 12)
    const tag = buf.slice(12, 28)
    const cipher = buf.slice(28)
    // Web Crypto 要求 ciphertext 与 authTag 拼接在一起传入
    const data = new Uint8Array(cipher.length + tag.length)
    data.set(cipher, 0)
    data.set(tag, cipher.length)
    const key = await getAesKey()
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, tagLength: 128 }, key, data)
    return dec.decode(plain)
  } catch {
    return null
  }
}

export const api = axios.create({
  baseURL: '/api',
  timeout: 10000
})

api.interceptors.request.use(
  async (config) => {
    const token = localStorage.getItem('token')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }

    // 公开读接口反爬：GET 请求带时间戳 + HMAC 签名（与后端 requireSignature 对齐）
    if ((config.method || 'get').toLowerCase() === 'get') {
      const timestamp = Date.now().toString()
      const fullPath = (config.baseURL || '') + (config.url || '')
      const path = fullPath.split('?')[0]
      const sign = await hmacSign(`${timestamp}.GET.${path}`)
      config.headers['X-Timestamp'] = timestamp
      config.headers['X-Sign'] = sign
    }

    return config
  },
  (error) => Promise.reject(error)
)

api.interceptors.response.use(
  async (response) => {
    const data = response.data
    // 响应加密载荷 { e: 'enc:...' } → 解密还原
    if (data && typeof data === 'object' && typeof data.e === 'string' && data.e.startsWith('enc:')) {
      const plain = await decryptPayload(data.e)
      if (plain !== null) {
        try {
          response.data = JSON.parse(plain)
        } catch {
          response.data = plain
        }
      }
    }
    return response
  },
  (error) => {
    if (error.response?.status === 401) {
      // 登录接口自身的 401 是「账号密码错误」，不能当成掉线处理
      const isLoginRequest = String(error.config?.url || '').includes('/auth/login')

      localStorage.removeItem('token')
      localStorage.removeItem('user')

      if (!isLoginRequest && window.location.pathname !== '/login') {
        // 记住当前页面（含查询参数），登录后回到原处，不打断正在做的事
        const redirect = window.location.pathname + window.location.search
        window.location.replace(
          `/login?expired=1&redirect=${encodeURIComponent(redirect)}`
        )
      }
    }
    return Promise.reject(error)
  }
)
