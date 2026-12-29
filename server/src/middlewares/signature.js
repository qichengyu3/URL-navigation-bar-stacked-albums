import crypto from 'crypto';
import { getApiSignSecret, signRequest, encryptPayload } from '../utils/apiCrypto.js';
import { verifyActiveToken } from './auth.js';

const MAX_SKEW_MS = 5 * 60 * 1000; // 时间戳允许 5 分钟误差（防重放）

/**
 * 判断请求是否为「已登录且未吊销」状态（复用 auth.js 的 HS256 + tokenVersion 核对）。
 * - 已登录的合法管理后台与 Electron 桌面端（tab-desktop 链接速存等）放行，保持向下兼容；
 * - 过期、篡改或改密后已吊销的旧 Token 均返回 false，严禁绕过签名校验或加密保护。
 */
async function isAuthenticated(req) {
  if (req._activeAuthChecked) return Boolean(req._activeAuthUser);
  const user = await verifyActiveToken(req);
  req._activeAuthChecked = true;
  req._activeAuthUser = user;
  return Boolean(user);
}

/**
 * 请求签名校验中间件。
 * 只对 GET 匿名请求生效：写操作走 authMiddleware，合法未吊销的登录态（含桌面端）放行。
 * 所有经过的 GET 响应统一追加 Vary: Authorization，避免共享/浏览器缓存混用登录态与匿名态响应。
 */
export async function requireSignature(req, res, next) {
  if (req.method !== 'GET') return next();
  res.vary('Authorization');
  if (await isAuthenticated(req)) return next();

  const secret = getApiSignSecret();
  const ts = req.headers['x-timestamp'];
  const sign = req.headers['x-sign'];

  if (!ts || !sign) {
    return res.status(403).json({ error: 'Missing signature' });
  }

  const tsNum = Number(ts);
  if (!Number.isFinite(tsNum) || Math.abs(Date.now() - tsNum) > MAX_SKEW_MS) {
    return res.status(403).json({ error: 'Signature expired' });
  }

  const path = req.originalUrl.split('?')[0];
  const expected = signRequest(secret, ts, req.method, path);

  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(String(sign), 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(403).json({ error: 'Invalid signature' });
  }

  next();
}

/**
 * 响应加密中间件（按环境变量 API_ENCRYPT_RESPONSE === '1' 开关控制，默认关闭）：
 * - 默认关闭：直接返回标准 JSON，使 Express ETag 与 HTTP 304 Not Modified 缓存恢复生效，节省 33% 体积与 CPU；
 * - 开启时（API_ENCRYPT_RESPONSE=1）：仅对 GET 匿名请求包装为 { e: 'enc:...' }，合法未吊销登录请求不加密。
 * 无论开关是否开启，均设置 Vary: Authorization 防止跨态缓存污染。
 */
export async function encryptResponse(req, res, next) {
  if (req.method !== 'GET') return next();
  res.vary('Authorization');
  if (process.env.API_ENCRYPT_RESPONSE !== '1') return next();
  if (await isAuthenticated(req)) return next();

  const secret = getApiSignSecret();
  const originalJson = res.json.bind(res);
  res.json = function (body) {
    const encrypted = encryptPayload(secret, JSON.stringify(body));
    return originalJson({ e: encrypted });
  };
  next();
}
