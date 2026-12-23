import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { getApiSignSecret, signRequest, encryptPayload } from '../utils/apiCrypto.js';

const MAX_SKEW_MS = 5 * 60 * 1000; // 时间戳允许 5 分钟误差（防重放）

/**
 * 判断请求是否为「已登录」状态（带有效 Bearer token）。
 * 签名/加密只针对匿名公开读（防爬虫）；登录用户（管理后台、桌面端）放行，
 * 避免影响桌面端「链接速存」等已登录调用。
 */
function isAuthenticated(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.split(' ')[1];
  if (!token) return false;
  try {
    jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    return true;
  } catch {
    return false;
  }
}

/**
 * 请求签名校验中间件。
 * 只对 GET 匿名请求生效：写操作走 authMiddleware，登录请求放行。
 */
export function requireSignature(req, res, next) {
  if (req.method !== 'GET') return next();
  if (isAuthenticated(req)) return next();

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
 * 响应加密中间件：包装 res.json，把 JSON 序列化后整体加密，
 * 以 { e: 'enc:...' } 形式返回。仅对 GET 匿名请求加密，登录请求不加密。
 */
export function encryptResponse(req, res, next) {
  if (req.method !== 'GET') return next();
  if (isAuthenticated(req)) return next();

  const secret = getApiSignSecret();
  const originalJson = res.json.bind(res);
  res.json = function (body) {
    const encrypted = encryptPayload(secret, JSON.stringify(body));
    return originalJson({ e: encrypted });
  };
  next();
}
