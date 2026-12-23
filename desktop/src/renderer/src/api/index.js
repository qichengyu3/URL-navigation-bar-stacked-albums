import axios from 'axios'
import { getServer } from './server'

// 与网站后端一致的请求签名 / 响应解密密钥（与网站前端构建产物中的公开密钥相同）。
// 已登录请求带 JWT，后端会跳过签名校验；未登录时（如登录页读取站点 Logo/名称）走签名通道。
const API_SIGN_SECRET =
  import.meta.env.VITE_API_SIGN_SECRET || 'b129be4a2b2e117579ed8369d2716431ef0fdba5e2851e58545edef3ca3deb8c'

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

/** 由密钥派生 AES 密钥：sha256(secret)，与后端一致 */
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
  timeout: 20000
})

api.interceptors.request.use(
  async (config) => {
    // 服务器地址以桌面端「登录页 / 桌面设置」里配置的为准
    config.baseURL = getServer() + '/api'

    const token = localStorage.getItem('token')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }

    // 公开读接口反爬：GET 请求带时间戳 + HMAC 签名（与网站后端 requireSignature 对齐）
    if ((config.method || 'get').toLowerCase() === 'get') {
      const timestamp = Date.now().toString()
      const path = ('/api' + (config.url || '')).split('?')[0]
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

      if (!isLoginRequest) {
        localStorage.removeItem('token')
        localStorage.removeItem('user')
        localStorage.removeItem('ls_token')

        // 桌面端使用哈希路由：记下当前页面，登录后回到原处
        const cur = window.location.hash.replace(/^#/, '') || '/admin'
        const redirect = cur.startsWith('/login') ? '' : cur
        window.location.hash = `#/login?expired=1${redirect ? `&redirect=${encodeURIComponent(redirect)}` : ''}`
        // 重新载入让 Pinia 登录态一起复位
        window.location.reload()
      }
    }
    return Promise.reject(error)
  }
)
