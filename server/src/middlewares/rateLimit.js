/**
 * 轻量内存限流中间件。
 *
 * 说明：本项目是单实例部署，内存计数足够。
 * 若将来多实例横向扩展，需把 hits 换成 Redis 等共享存储，
 * 否则限流只在当前进程内生效。
 */
function clientIp(req) {
  // 只用 req.ip（Express 是否采信 X-Forwarded-For 由 app.set('trust proxy') 决定）。
  // 直接读 XFF 头部会让攻击者伪造 IP、绕过登录限流和上传限流。
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

/** 清理 Map 中已过期的计数，避免大量不同 IP 访问后内存无限增长（DoS 防护） */
function sweepExpired(hits, now) {
  for (const [k, v] of hits) {
    if (now >= v.resetAt) hits.delete(k);
  }
  // 极端情况下（短时间内涌入海量 IP）仍然超限时，按最早过期淘汰到安全规模
  if (hits.size > 50000) {
    const sorted = [...hits.entries()].sort((a, b) => a[1].resetAt - b[1].resetAt);
    const drop = sorted.length - 40000;
    for (let i = 0; i < drop; i++) hits.delete(sorted[i][0]);
  }
}

/** 通用限流：每次请求都计数，超过上限直接 429。 */
export function createRateLimiter({ windowMs, max, keyGenerator = clientIp, message }) {
  const hits = new Map();
  let lastSweep = 0;

  return function rateLimiter(req, res, next) {
    const key = keyGenerator(req);
    const now = Date.now();

    // 最多每 60 秒清理一次过期项；计数规模过大时立即清理
    if (now - lastSweep >= 60 * 1000 || hits.size >= 5000) {
      lastSweep = now;
      sweepExpired(hits, now);
    }

    let entry = hits.get(key);
    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }

    entry.count += 1;

    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - entry.count)));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(entry.resetAt / 1000)));

    if (entry.count > max) {
      const retryAfter = Math.ceil((entry.resetAt - now) / 1000);
      res.setHeader('Retry-After', String(retryAfter));
      return res.status(429).json({
        error: message || `请求过于频繁，请 ${retryAfter} 秒后再试`
      });
    }

    next();
  };
}

/**
 * 登录专用限流（IP + IP:username + 高阈值全局 username 三维度 + 防并发竞态）：
 * - 进入路由前同步预占/递增计数，彻底堵住并发请求同时绕过 max 上限的竞态漏洞；
 * - 请求成功（<400）立即清零对应维度的失败计数；失败（>=400）保留计数并延长锁定窗口；
 * - 单 IP 与「IP+用户名」沿用严格上限 max（默认 10 次），全局「纯用户名」采用更高上限（默认 max*5=50 次），
 *   避免攻击者仅凭已知管理员用户名从单个外部 IP 刷 10 次错密就全网锁死真实管理员的 DoS 风险，同时仍约束分布式爆破。
 */
export function createLoginLimiter({ windowMs, max, userMax, keyGenerator = clientIp }) {
  const hits = new Map();
  const globalUserMax = Math.max(max * 5, Number(userMax) || 50);
  let lastSweep = 0;

  return function loginLimiter(req, res, next) {
    const now = Date.now();

    if (now - lastSweep >= 60 * 1000 || hits.size >= 5000) {
      lastSweep = now;
      sweepExpired(hits, now);
    }

    const ip = keyGenerator(req);
    const rawUser =
      typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase().slice(0, 128) : '';
    const dimensions = [{ key: `ip:${ip}`, limit: max }];
    if (rawUser) {
      dimensions.push({ key: `ipuser:${ip}:${rawUser}`, limit: max });
      dimensions.push({ key: `user:${rawUser}`, limit: globalUserMax });
    }

    const entries = dimensions.map(({ key, limit }) => {
      let entry = hits.get(key);
      if (!entry || now >= entry.resetAt) {
        entry = { count: 0, resetAt: now + windowMs };
        hits.set(key, entry);
      }
      return { key, limit, entry };
    });

    // 任意维度已达到对应上限，立即拦截 429
    const blocked = entries.find(({ entry, limit }) => entry.count >= limit);
    if (blocked) {
      const retryAfter = Math.max(1, Math.ceil((blocked.entry.resetAt - now) / 1000));
      res.setHeader('X-RateLimit-Limit', String(blocked.limit));
      res.setHeader('X-RateLimit-Remaining', '0');
      res.setHeader('Retry-After', String(retryAfter));
      res.setHeader('X-RateLimit-Reset', String(Math.ceil(blocked.entry.resetAt / 1000)));
      return res.status(429).json({
        error: `登录尝试失败次数过多，请 ${Math.max(1, Math.round(retryAfter / 60))} 分钟后再试`
      });
    }

    // 同步预占计数：确保同一毫秒到达的并发请求严格按序消耗配额
    let minRemaining = max;
    for (const { entry, limit } of entries) {
      entry.count += 1;
      const rem = Math.max(0, limit - entry.count);
      if (rem < minRemaining) minRemaining = rem;
    }

    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(minRemaining));

    res.on('finish', () => {
      if (res.statusCode >= 200 && res.statusCode < 400) {
        // 登录成功：清零当前 IP 与该用户名的失败计数
        for (const { key } of entries) {
          hits.delete(key);
        }
      } else {
        // 登录失败：保留已预占计数并刷新窗口期
        const nextReset = Date.now() + windowMs;
        for (const { entry } of entries) {
          entry.resetAt = Math.max(entry.resetAt, nextReset);
        }
      }
    });

    next();
  };
}
