import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { prisma } from '../db.js';

const TOKEN_CACHE_TTL_MS = 30 * 1000;
const userTokenCache = new Map(); // userId -> { user, expiresAt }

/** 主动使指定用户的 tokenVersion 缓存失效（改密后立即吊销旧令牌） */
export function invalidateUserTokenCache(userId) {
  const id = Number(userId);
  if (Number.isInteger(id)) {
    userTokenCache.delete(id);
  }
}

async function getCachedUserMeta(userId) {
  const id = Number(userId);
  if (!Number.isInteger(id) || id <= 0) return null;
  const now = Date.now();
  const cached = userTokenCache.get(id);
  if (cached && cached.expiresAt > now) {
    return cached.user;
  }
  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, username: true, role: true, tokenVersion: true }
  });
  if (!user) {
    userTokenCache.delete(id);
    return null;
  }
  userTokenCache.set(id, { user, expiresAt: now + TOKEN_CACHE_TTL_MS });
  if (userTokenCache.size > 500) {
    for (const [k, v] of userTokenCache) {
      if (v.expiresAt <= now) userTokenCache.delete(k);
    }
  }
  return user;
}

function isTokenVersionValid(decoded, user) {
  if (!user) return false;
  // 平滑兼容：tokenVersion === 0 时兼容旧无 tv 字段的 Token；一旦改密 tokenVersion >= 1，旧 Token 立即吊销
  if (decoded.tv === undefined || decoded.tv === null) {
    return user.tokenVersion === 0;
  }
  return Number(decoded.tv) === user.tokenVersion;
}

export async function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No token provided' });
  }

  const token = authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'No token provided' });
  }

  let decoded;
  try {
    // 固定校验算法，避免算法混淆类攻击面
    decoded = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  } catch (err) {
    // 不区分具体失败原因（过期/签名错误），避免信息泄露
    return res.status(401).json({ error: 'Invalid token' });
  }

  try {
    const user = await getCachedUserMeta(decoded.id);
    if (!isTokenVersionValid(decoded, user)) {
      return res.status(401).json({ error: 'Token revoked' });
    }
    req.user = {
      ...decoded,
      id: user.id,
      username: user.username,
      role: user.role,
      tv: user.tokenVersion
    };
    next();
  } catch (err) {
    console.error('[auth] tokenVersion check failed:', err.message);
    return res.status(500).json({ error: 'Authentication error' });
  }
}

/**
 * 解析并校验请求头中的 Bearer Token（含 HS256 验签 + 缓存/数据库 tokenVersion 吊销核对）。
 * 返回有效用户对象，或在无令牌 / 无效 / 已吊销时返回 null（严格 Fail-Closed）。
 * 供 authMiddleware、optionalAuth 与 signature.js 共用，确保全站只有唯一一套令牌有效性口径。
 */
export async function verifyActiveToken(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.split(' ')[1];
  if (!token) return null;

  let decoded;
  try {
    decoded = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    return null;
  }

  try {
    const user = await getCachedUserMeta(decoded.id);
    if (!isTokenVersionValid(decoded, user)) return null;
    return {
      ...decoded,
      id: user.id,
      username: user.username,
      role: user.role,
      tv: user.tokenVersion
    };
  } catch (err) {
    console.error('[auth] verifyActiveToken check failed:', err.message);
    return null;
  }
}

export async function optionalAuth(req, res, next) {
  const activeUser = await verifyActiveToken(req);
  if (activeUser) {
    req.user = activeUser;
  }
  next();
}
