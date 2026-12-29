import { prisma } from '../db.js';
import { normalizeIp } from '../utils/ipGeo.js';

const SENSITIVE_FIELD_RE = /password|secret|token|key/i;

function sanitizeDetail(detail) {
  if (detail === null || detail === undefined) return '';
  if (typeof detail === 'string') return detail.slice(0, 1000);
  if (typeof detail === 'object') {
    try {
      const clean = {};
      for (const [k, v] of Object.entries(detail)) {
        clean[k] = SENSITIVE_FIELD_RE.test(k) ? '[REDACTED]' : v;
      }
      return JSON.stringify(clean).slice(0, 1000);
    } catch {
      return '';
    }
  }
  return String(detail).slice(0, 1000);
}

/**
 * 记录管理操作审计日志（异步不阻塞主请求，内部兜底捕获异常，绝不记录密码/密钥明文）。
 */
export function recordAudit(req, { action, target = '', detail = '', userId = null, username = '' } = {}) {
  const act = String(action || '').trim().slice(0, 80);
  if (!act) return Promise.resolve();

  const resolvedUserId =
    Number.isInteger(Number(req?.user?.id))
      ? Number(req.user.id)
      : Number.isInteger(Number(userId))
        ? Number(userId)
        : null;
  const resolvedUsername = String(req?.user?.username || username || '').trim().slice(0, 80);
  const ip = normalizeIp(req?.ip || '');

  return prisma.auditLog
    .create({
      data: {
        userId: resolvedUserId,
        username: resolvedUsername,
        action: act,
        target: String(target || '').trim().slice(0, 200),
        detail: sanitizeDetail(detail),
        ip
      }
    })
    .catch((err) => {
      console.warn('[audit] failed to record audit log:', err.message);
    });
}
