import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../db.js';
import { buildWorkbookBuffer } from '../utils/excelExport.js';
import { authMiddleware, optionalAuth } from '../middlewares/auth.js';
import { createRateLimiter } from '../middlewares/rateLimit.js';
import {
  dayKey, hourOf, isValidDay, addDays, weekStart, monthStart, eachDay, countDays,
  dayStartUtc, STATS_TZ
} from '../utils/statsTime.js';
import {
  isBot, parseDevice, parseBrowser, parsePlatform, buildVisitorId,
  classifyReferrer, sanitizePath, sanitizeHost, sanitizeLanguage
} from '../utils/clientInfo.js';
import { lookupIp, normalizeIp } from '../utils/ipGeo.js';

const router = Router();

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_RANGE_DAYS = 3660; // 最多查 10 年，防止误传超大范围拖垮查询
const RETENTION_DAYS = 730; // 原始访问明细保留 2 年

// 访客 IP 脱敏策略缓存（60s TTL）：full | masked | none
const PRIVACY_IP_CACHE_TTL_MS = 60 * 1000;
const VALID_PRIVACY_MODES = new Set(['full', 'masked', 'none']);
let privacyIpCache = { mode: 'full', expiresAt: 0 };

export function clearPrivacyIpModeCache() {
  privacyIpCache = { mode: 'full', expiresAt: 0 };
}

async function getPrivacyIpMode() {
  const now = Date.now();
  if (privacyIpCache.expiresAt > now) {
    return privacyIpCache.mode;
  }
  try {
    const row = await prisma.setting.findUnique({ where: { key: 'privacyIpMode' } });
    const raw = String(row?.value || 'full').trim().toLowerCase();
    const mode = VALID_PRIVACY_MODES.has(raw) ? raw : 'full';
    privacyIpCache = { mode, expiresAt: now + PRIVACY_IP_CACHE_TTL_MS };
    return mode;
  } catch {
    return privacyIpCache.mode || 'full';
  }
}

function maskVisitorIp(ip, mode) {
  if (mode === 'none') return '';
  if (mode !== 'masked' || !ip) return ip;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(ip)) {
    return ip.replace(/\.\d{1,3}$/, '.0');
  }
  if (ip.includes(':')) {
    const [head, tail] = ip.split('::');
    const headParts = head ? head.split(':').filter(Boolean) : [];
    const tailParts = tail !== undefined ? tail.split(':').filter(Boolean) : [];
    const missing = Math.max(0, 8 - headParts.length - tailParts.length);
    const full = [...headParts, ...Array(missing).fill('0'), ...tailParts];
    return `${full.slice(0, 3).join(':')}::`;
  }
  return ip;
}

/* ------------------------------------------------------------------ */
/* 上报：POST /api/stats/track                                         */
/* ------------------------------------------------------------------ */

// 单 IP 5 分钟最多 120 次上报，超出直接丢弃（正常浏览远达不到）
const trackLimiter = createRateLimiter({ windowMs: 5 * 60 * 1000, max: 120 });

// 同一访客 3 秒内重复上报同一页面只算一次（刷新抖动、开发热更新）
const DEDUPE_MS = 3000;
const recentHits = new Map();
function isDuplicate(visitorId, path) {
  const now = Date.now();
  const key = `${visitorId}:${path}`;
  const last = recentHits.get(key);
  if (last && now - last < DEDUPE_MS) return true;
  recentHits.set(key, now);
  if (recentHits.size > 20000) {
    for (const [k, t] of recentHits) {
      if (now - t >= DEDUPE_MS) recentHits.delete(k);
    }
  }
  return false;
}

let lastCleanupDay = null;
async function pruneOldLogs() {
  const today = dayKey();
  if (lastCleanupDay === today) return;
  lastCleanupDay = today;
  try {
    await prisma.visitLog.deleteMany({ where: { day: { lt: addDays(today, -RETENTION_DAYS) } } });
  } catch (err) {
    console.error('VisitLog prune failed:', err.message);
  }
}

router.post('/track', trackLimiter, optionalAuth, async (req, res) => {
  try {
    const ua = String(req.headers['user-agent'] || '');
    const path = sanitizePath(req.body?.path);

    // 路径非法 / 预抓取类 UA：不落库，但照常返回成功，不向前端暴露判定细节
    if (!path || isBot(ua)) {
      return res.json({ ok: true, counted: false });
    }

    const visitorId = buildVisitorId(req.ip, ua);
    if (isDuplicate(visitorId, path)) {
      return res.json({ ok: true, counted: false });
    }

    const referrerHost = sanitizeHost(req.body?.referrerHost);
    const ownHosts = [req.headers.host, (() => { try { return new URL(req.headers.origin).host; } catch { return ''; } })()];

    // 访问日志明细：IP（按 privacyIpMode 脱敏）+ 离线归属地（精确到省）+ 浏览器语言；查不到时字段留空，不阻塞上报
    const language = sanitizeLanguage(req.body?.language, req.headers['accept-language']);
    const [privacyMode, lookupResult] = await Promise.all([
      getPrivacyIpMode(),
      lookupIp(req.ip).catch((err) => {
        console.warn('IP geo lookup failed:', err.message);
        return { ip: normalizeIp(req.ip), country: '', region: '', city: '', isp: '' };
      })
    ]);
    const geo = lookupResult;
    const storedIp = maskVisitorIp(geo.ip, privacyMode);

    const created = await prisma.visitLog.create({
      data: {
        day: dayKey(),
        hour: hourOf(),
        path,
        visitorId,
        ip: storedIp,
        country: geo.country,
        region: geo.region,
        city: geo.city,
        isp: geo.isp,
        language,
        device: parseDevice(ua),
        browser: parseBrowser(ua),
        platform: parsePlatform(ua),
        referrerHost,
        referrerType: classifyReferrer(referrerHost, ownHosts),
        isAdmin: Boolean(req.user)
      }
    });

    pruneOldLogs(); // 后台清理，不阻塞响应

    res.json({ ok: true, counted: true, id: created.id });
  } catch (err) {
    console.error('Track visit error:', err);
    res.status(500).json({ error: 'Failed to track visit' });
  }
});

/**
 * 停留时长回传：POST /api/stats/duration  { id, ms }
 * 前端在当前页面累计「可见时间」后（切走/翻页/隐藏时）回传本页访问记录的停留毫秒数。
 * - 只允许「调大」：取 max(已有值, 新值)，避免乱序/重放把已记录时长改小
 * - 只更新 48 小时内的访问记录，历史数据不能被改写
 * - 单页上限 6 小时，防止挂机把平均值拉飞
 */
const MAX_DURATION_MS = 6 * 60 * 60 * 1000;
const DURATION_EDIT_WINDOW_MS = 48 * 60 * 60 * 1000;
const DURATION_FLUSH_INTERVAL_MS = 5000;
const DURATION_FLUSH_BATCH_SIZE = 100;

// 内存缓冲 Map(visitId -> maxDurationMs)：高频停留时长先合并取最大值，定时或满批通过事务统一刷盘
const durationBuffer = new Map();
let durationFlushTimer = null;
let durationFlushChain = Promise.resolve();

function scheduleDurationFlush() {
  if (durationFlushTimer) return;
  durationFlushTimer = setTimeout(() => {
    durationFlushTimer = null;
    flushDurationBuffer().catch(() => {});
  }, DURATION_FLUSH_INTERVAL_MS);
  durationFlushTimer.unref?.();
}

/** 将缓冲中的停留时长批量写入数据库（供定时器、满批触发与优雅停机复用） */
export function flushDurationBuffer() {
  if (durationFlushTimer) {
    clearTimeout(durationFlushTimer);
    durationFlushTimer = null;
  }
  const run = async () => {
    let flushed = 0;
    while (durationBuffer.size > 0) {
      const entries = Array.from(durationBuffer.entries());
      durationBuffer.clear();
      try {
        await prisma.$transaction(
          entries.map(([id, ms]) =>
            prisma.visitLog.updateMany({
              where: { id, durationMs: { lt: ms } },
              data: { durationMs: ms }
            })
          )
        );
        flushed += entries.length;
      } catch (err) {
        // 刷盘异常时回填较大值避免数据丢失，跳出循环等待下一次刷盘
        if (durationBuffer.size < 10000) {
          for (const [id, ms] of entries) {
            const cur = durationBuffer.get(id) || 0;
            if (ms > cur) durationBuffer.set(id, ms);
          }
        }
        console.error('Flush duration buffer error:', err);
        break;
      }
    }
    return flushed;
  };
  durationFlushChain = durationFlushChain.catch(() => {}).then(run);
  return durationFlushChain;
}

router.post('/duration', trackLimiter, async (req, res) => {
  try {
    const id = Number(req.body?.id);
    const ms = Number(req.body?.ms);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid visit id' });
    }
    if (!Number.isFinite(ms) || ms < 0) {
      return res.status(400).json({ error: 'Invalid duration' });
    }
    const clamped = Math.min(Math.round(ms), MAX_DURATION_MS);
    if (clamped < 1000) {
      // 不到 1 秒的停留不记录（误触、预加载），保持为 0
      return res.json({ ok: true, updated: false });
    }

    const row = await prisma.visitLog.findUnique({
      where: { id },
      select: { createdAt: true, visitorId: true, durationMs: true }
    });
    // 只允许上报者本人更新自己那条访问记录的停留时长，防止枚举 id 篡改他人统计
    const ua = String(req.headers['user-agent'] || '');
    if (
      !row ||
      row.visitorId !== buildVisitorId(req.ip, ua) ||
      Date.now() - row.createdAt.getTime() > DURATION_EDIT_WINDOW_MS
    ) {
      return res.json({ ok: true, updated: false });
    }

    const prevMax = Math.max(row.durationMs || 0, durationBuffer.get(id) || 0);
    if (clamped <= prevMax) {
      return res.json({ ok: true, updated: false });
    }

    durationBuffer.set(id, clamped);
    if (durationBuffer.size >= DURATION_FLUSH_BATCH_SIZE) {
      flushDurationBuffer().catch(() => {});
    } else {
      scheduleDurationFlush();
    }
    res.json({ ok: true, updated: true });
  } catch (err) {
    console.error('Track duration error:', err);
    res.status(500).json({ error: 'Failed to update duration' });
  }
});

/* ------------------------------------------------------------------ */
/* 聚合辅助                                                            */
/* ------------------------------------------------------------------ */

function parseRange(query) {
  const today = dayKey();
  let start = query.start || addDays(today, -29);
  let end = query.end || today;
  if (!isValidDay(start) || !isValidDay(end)) return { error: 'start / end 必须是 YYYY-MM-DD 格式的有效日期' };
  if (start > end) [start, end] = [end, start];
  if (countDays(start, end) > MAX_RANGE_DAYS) return { error: `时间范围最多 ${MAX_RANGE_DAYS} 天` };
  return { start, end };
}

function visitWhere(start, end, includeAdmin) {
  const conds = [Prisma.sql`"day" >= ${start}`, Prisma.sql`"day" <= ${end}`];
  if (!includeAdmin) conds.push(Prisma.sql`"isAdmin" = 0`);
  return Prisma.join(conds, ' AND ');
}

const toInt = (v) => (typeof v === 'bigint' ? Number(v) : Number(v) || 0);

/** SQLite 原生查询里的 COUNT() 返回 BigInt，统一转成普通数字再参与运算/序列化 */
function numRows(rows, keys) {
  return rows.map((row) => {
    const out = { ...row };
    for (const k of keys) out[k] = toInt(out[k]);
    return out;
  });
}

async function visitTotals(start, end, includeAdmin) {
  const where = visitWhere(start, end, includeAdmin);
  const rows = await prisma.$queryRaw`
    SELECT COUNT(*) AS pv, COUNT(DISTINCT "visitorId") AS uv
    FROM "VisitLog" WHERE ${where}`;
  const [row] = numRows(rows, ['pv', 'uv']);
  return { pv: row?.pv || 0, uv: row?.uv || 0 };
}

/** 环比：上期为 0 时无法计算，返回 null，由前端显示「—」而不是无穷大 */
function change(cur, prev) {
  if (!prev) return cur ? null : 0;
  return Math.round(((cur - prev) / prev) * 1000) / 10;
}

function buildPeriod({ key, label, start, end, compareLabel, compareStart, compareEnd, cur, prev }) {
  return {
    key,
    label,
    start,
    end,
    days: countDays(start, end),
    pv: cur.pv,
    uv: cur.uv,
    compare: {
      label: compareLabel,
      start: compareStart,
      end: compareEnd,
      pv: prev.pv,
      uv: prev.uv,
      pvChange: change(cur.pv, prev.pv),
      uvChange: change(cur.uv, prev.uv)
    }
  };
}

/** 上月同一天：遇到 1 月 31 日 → 2 月没有 31 号时，取上月最后一天 */
function sameDayLastMonth(day) {
  const prevStart = addDays(monthStart(day), -1); // 上月最后一天
  const dayOfMonth = Number(day.slice(8));
  const candidate = addDays(monthStart(prevStart), dayOfMonth - 1);
  return candidate.slice(0, 7) === prevStart.slice(0, 7) ? candidate : prevStart;
}

async function groupDimension(column, start, end, includeAdmin, limit = 10) {
  const where = visitWhere(start, end, includeAdmin);
  const rows = await prisma.$queryRaw`
    SELECT ${Prisma.raw(`"${column}"`)} AS name, COUNT(*) AS pv, COUNT(DISTINCT "visitorId") AS uv
    FROM "VisitLog" WHERE ${where}
    GROUP BY name ORDER BY pv DESC, name ASC LIMIT ${limit}`;
  return numRows(rows, ['pv', 'uv']);
}

function resolveGranularity(start, end, granularity) {
  if (['day', 'week', 'month'].includes(granularity)) return granularity;
  const days = countDays(start, end);
  return days <= 62 ? 'day' : days <= 400 ? 'week' : 'month';
}

/** SQL 下推按粒度聚合趋势桶（避免拉取全量访客行入 Node 内存） */
function queryTrendBuckets(where, mode) {
  if (mode === 'month') {
    return prisma.$queryRaw`
      SELECT SUBSTR("day", 1, 7) AS bucketKey, COUNT(*) AS pv, COUNT(DISTINCT "visitorId") AS uv
      FROM "VisitLog" WHERE ${where}
      GROUP BY SUBSTR("day", 1, 7)
      ORDER BY bucketKey ASC`;
  }
  if (mode === 'week') {
    return prisma.$queryRaw`
      SELECT date("day", '-' || ((CAST(strftime('%w', "day") AS INTEGER) + 6) % 7) || ' days') AS bucketKey,
             COUNT(*) AS pv,
             COUNT(DISTINCT "visitorId") AS uv
      FROM "VisitLog" WHERE ${where}
      GROUP BY date("day", '-' || ((CAST(strftime('%w', "day") AS INTEGER) + 6) % 7) || ' days')
      ORDER BY bucketKey ASC`;
  }
  return prisma.$queryRaw`
    SELECT "day" AS bucketKey, COUNT(*) AS pv, COUNT(DISTINCT "visitorId") AS uv
    FROM "VisitLog" WHERE ${where}
    GROUP BY "day"
    ORDER BY bucketKey ASC`;
}

/** 补齐范围内空桶并格式化展示标签；PV/UV 已在 SQLite 按粒度去重算好 */
function buildTrend(bucketRows, start, end, mode) {
  const keyOf = (day) => (mode === 'week' ? weekStart(day) : mode === 'month' ? day.slice(0, 7) : day);
  const labelOf = (key) => {
    if (mode === 'month') {
      const [y, m] = key.split('-').map(Number);
      return `${y}年${m}月`;
    }
    return `${Number(key.slice(5, 7))}/${Number(key.slice(8))}`;
  };

  const byKey = new Map();
  for (const row of numRows(bucketRows, ['pv', 'uv'])) {
    if (row.bucketKey != null) {
      byKey.set(String(row.bucketKey), { pv: row.pv, uv: row.uv });
    }
  }

  const buckets = [];
  const seen = new Set();
  for (const day of eachDay(start, end)) {
    const key = keyOf(day);
    if (seen.has(key)) continue;
    seen.add(key);
    const b = byKey.get(key);
    buckets.push({
      key,
      pv: b ? b.pv : 0,
      uv: b ? b.uv : 0,
      label: labelOf(key)
    });
  }
  return { granularity: mode, buckets };
}

async function clickStats(start, end, limit = 10) {
  const gte = new Date(dayStartUtc(start));
  const lt = new Date(dayStartUtc(end) + DAY_MS);
  const [totalRows, groups] = await Promise.all([
    prisma.$queryRaw`SELECT COUNT(*) AS clicks FROM "ClickLog" WHERE "createdAt" >= ${gte} AND "createdAt" < ${lt}`,
    prisma.clickLog.groupBy({
      by: ['siteId'],
      where: { createdAt: { gte, lt } },
      _count: { siteId: true },
      orderBy: { _count: { siteId: 'desc' } },
      take: limit
    })
  ]);
  const sites = groups.length
    ? await prisma.site.findMany({ where: { id: { in: groups.map((g) => g.siteId) } }, include: { category: true } })
    : [];
  const siteMap = new Map(sites.map((s) => [s.id, s]));
  return {
    clicks: toInt(totalRows[0]?.clicks),
    topSites: groups
      .map((g) => ({ site: siteMap.get(g.siteId), clicks: g._count.siteId }))
      .filter((x) => x.site)
  };
}

/** 专业软件点击统计：期间点击明细 + 软件基础数据概览（同站点点击排行口径） */
async function softwareClickStats(start, end, limit = 10) {
  const gte = new Date(dayStartUtc(start));
  const lt = new Date(dayStartUtc(end) + DAY_MS);
  const [totalRows, groups, overviewRows, linkCount, clickedCount] = await Promise.all([
    prisma.$queryRaw`SELECT COUNT(*) AS clicks FROM "SoftwareClickLog" WHERE "createdAt" >= ${gte} AND "createdAt" < ${lt}`,
    prisma.softwareClickLog.groupBy({
      by: ['softwareId'],
      where: { createdAt: { gte, lt } },
      _count: { softwareId: true },
      orderBy: { _count: { softwareId: 'desc' } },
      take: limit
    }),
    prisma.software.aggregate({
      _count: { _all: true },
      _sum: { clickCount: true }
    }),
    prisma.softwareLink.count(),
    prisma.software.count({ where: { clickCount: { gt: 0 } } })
  ]);
  const [totalSoftwares, hiddenSoftwares, categories, softwares, cumulativeTop] = await Promise.all([
    Promise.resolve(overviewRows._count._all),
    prisma.software.count({ where: { hidden: true } }),
    prisma.softwareCategory.count(),
    groups.length
      ? prisma.software.findMany({
          where: { id: { in: groups.map((g) => g.softwareId) } },
          include: { category: true }
        })
      : Promise.resolve([]),
    // 累计点击排行：明细日志为空（功能上线前的历史点击）时的兜底展示
    prisma.software.findMany({
      where: { clickCount: { gt: 0 } },
      orderBy: { clickCount: 'desc' },
      take: limit,
      include: { category: true }
    })
  ]);
  const softwareMap = new Map(softwares.map((s) => [s.id, s]));
  return {
    clicks: toInt(totalRows[0]?.clicks),
    overview: {
      totalSoftwares,
      hiddenSoftwares,
      visibleSoftwares: totalSoftwares - hiddenSoftwares,
      categories,
      links: linkCount,
      clickedSoftwares: clickedCount,
      totalClicks: toInt(overviewRows._sum.clickCount)
    },
    topSoftware: groups
      .map((g) => ({ software: softwareMap.get(g.softwareId), clicks: g._count.softwareId }))
      .filter((x) => x.software),
    topByTotal: cumulativeTop.map((s) => ({ software: s, clicks: s.clickCount }))
  };
}

// 统计查询短时内存缓存（30s TTL）+ 同参并发合并（inflight），防止管理端多开或自动刷新重复压库
const VISIT_STATS_CACHE_TTL_MS = 30 * 1000;
const VISIT_STATS_CACHE_MAX = 50;
const visitStatsCache = new Map(); // cacheKey -> { data, expiresAt }
const visitStatsInflight = new Map(); // cacheKey -> Promise

/** 单次条件聚合扫描算出 10 个固定周期（今日/昨日/本周/上周/本月/上月/近7天/前7天/近30天/前30天）的 PV/UV */
async function queryFixedPeriodTotals(today, weekFrom, monthFrom, prevMonthFrom, prevMonthTo, includeAdmin) {
  const yesterday = addDays(today, -1);
  const lastWeekFrom = addDays(weekFrom, -7);
  const lastWeekTo = addDays(today, -7);
  const last7dFrom = addDays(today, -6);
  const prev7dFrom = addDays(today, -13);
  const prev7dTo = addDays(today, -7);
  const last30dFrom = addDays(today, -29);
  const prev30dFrom = addDays(today, -59);
  const prev30dTo = addDays(today, -30);

  const minStart = [prev30dFrom, prevMonthFrom, lastWeekFrom].sort()[0];
  const periodWhere = visitWhere(minStart, today, includeAdmin);

  const rows = await prisma.$queryRaw`
    SELECT
      SUM(CASE WHEN "day" = ${today} THEN 1 ELSE 0 END) AS todayPv,
      COUNT(DISTINCT CASE WHEN "day" = ${today} THEN "visitorId" END) AS todayUv,
      SUM(CASE WHEN "day" = ${yesterday} THEN 1 ELSE 0 END) AS yesterdayPv,
      COUNT(DISTINCT CASE WHEN "day" = ${yesterday} THEN "visitorId" END) AS yesterdayUv,
      SUM(CASE WHEN "day" >= ${weekFrom} AND "day" <= ${today} THEN 1 ELSE 0 END) AS weekPv,
      COUNT(DISTINCT CASE WHEN "day" >= ${weekFrom} AND "day" <= ${today} THEN "visitorId" END) AS weekUv,
      SUM(CASE WHEN "day" >= ${lastWeekFrom} AND "day" <= ${lastWeekTo} THEN 1 ELSE 0 END) AS lastWeekPv,
      COUNT(DISTINCT CASE WHEN "day" >= ${lastWeekFrom} AND "day" <= ${lastWeekTo} THEN "visitorId" END) AS lastWeekUv,
      SUM(CASE WHEN "day" >= ${monthFrom} AND "day" <= ${today} THEN 1 ELSE 0 END) AS monthPv,
      COUNT(DISTINCT CASE WHEN "day" >= ${monthFrom} AND "day" <= ${today} THEN "visitorId" END) AS monthUv,
      SUM(CASE WHEN "day" >= ${prevMonthFrom} AND "day" <= ${prevMonthTo} THEN 1 ELSE 0 END) AS lastMonthPv,
      COUNT(DISTINCT CASE WHEN "day" >= ${prevMonthFrom} AND "day" <= ${prevMonthTo} THEN "visitorId" END) AS lastMonthUv,
      SUM(CASE WHEN "day" >= ${last7dFrom} AND "day" <= ${today} THEN 1 ELSE 0 END) AS last7dPv,
      COUNT(DISTINCT CASE WHEN "day" >= ${last7dFrom} AND "day" <= ${today} THEN "visitorId" END) AS last7dUv,
      SUM(CASE WHEN "day" >= ${prev7dFrom} AND "day" <= ${prev7dTo} THEN 1 ELSE 0 END) AS prev7dPv,
      COUNT(DISTINCT CASE WHEN "day" >= ${prev7dFrom} AND "day" <= ${prev7dTo} THEN "visitorId" END) AS prev7dUv,
      SUM(CASE WHEN "day" >= ${last30dFrom} AND "day" <= ${today} THEN 1 ELSE 0 END) AS last30dPv,
      COUNT(DISTINCT CASE WHEN "day" >= ${last30dFrom} AND "day" <= ${today} THEN "visitorId" END) AS last30dUv,
      SUM(CASE WHEN "day" >= ${prev30dFrom} AND "day" <= ${prev30dTo} THEN 1 ELSE 0 END) AS prev30dPv,
      COUNT(DISTINCT CASE WHEN "day" >= ${prev30dFrom} AND "day" <= ${prev30dTo} THEN "visitorId" END) AS prev30dUv
    FROM "VisitLog" WHERE ${periodWhere}`;

  const r = rows[0] || {};
  return {
    todayTotal: { pv: toInt(r.todayPv), uv: toInt(r.todayUv) },
    yesterdayTotal: { pv: toInt(r.yesterdayPv), uv: toInt(r.yesterdayUv) },
    weekTotal: { pv: toInt(r.weekPv), uv: toInt(r.weekUv) },
    lastWeekTotal: { pv: toInt(r.lastWeekPv), uv: toInt(r.lastWeekUv) },
    monthTotal: { pv: toInt(r.monthPv), uv: toInt(r.monthUv) },
    lastMonthTotal: { pv: toInt(r.lastMonthPv), uv: toInt(r.lastMonthUv) },
    last7dTotal: { pv: toInt(r.last7dPv), uv: toInt(r.last7dUv) },
    prev7dTotal: { pv: toInt(r.prev7dPv), uv: toInt(r.prev7dUv) },
    last30dTotal: { pv: toInt(r.last30dPv), uv: toInt(r.last30dUv) },
    prev30dTotal: { pv: toInt(r.prev30dPv), uv: toInt(r.prev30dUv) }
  };
}

/** 实际计算一份完整的统计结果 */
async function computeVisitStats({ today, start, end, includeAdmin, mode }) {
  const rangeDays = countDays(start, end);
  const where = visitWhere(start, end, includeAdmin);
  const weekFrom = weekStart(today);
  const monthFrom = monthStart(today);
  const prevMonthFrom = sameDayLastMonth(monthFrom);
  const prevMonthTo = sameDayLastMonth(today);

  const [
    rangeTotal, prevRangeTotal, allTimeRows, peakRows, newVisitorRows, trendRows, hourlyRows,
    deviceRows, browserRows, platformRows, refTypeRows, refHostRows, pageRows,
    fixedPeriods, realtimeRows, siteClicks, softwareClicks
  ] = await Promise.all([
    visitTotals(start, end, includeAdmin),
    // 上期：与所选范围等长的紧邻前一段
    visitTotals(addDays(start, -rangeDays), addDays(start, -1), includeAdmin),
    prisma.$queryRaw`SELECT MIN("day") AS firstDay, COUNT(*) AS pv, COUNT(DISTINCT "visitorId") AS uv FROM "VisitLog" WHERE ${visitWhere('0001-01-01', '9999-12-31', includeAdmin)}`,
    prisma.$queryRaw`SELECT "day" AS day, COUNT(*) AS pv FROM "VisitLog" WHERE ${where} GROUP BY "day" ORDER BY pv DESC, "day" ASC LIMIT 1`,
    // 新访客：历史上第一次访问落在所选范围内的访客
    prisma.$queryRaw`
      SELECT COUNT(*) AS c FROM (
        SELECT "visitorId", MIN("day") AS firstDay FROM "VisitLog" WHERE ${visitWhere('0001-01-01', '9999-12-31', includeAdmin)} GROUP BY "visitorId"
      ) WHERE firstDay >= ${start} AND firstDay <= ${end}`,
    queryTrendBuckets(where, mode),
    prisma.$queryRaw`SELECT "hour" AS hour, COUNT(*) AS pv, COUNT(DISTINCT "visitorId") AS uv FROM "VisitLog" WHERE ${where} GROUP BY "hour" ORDER BY "hour" ASC`,
    groupDimension('device', start, end, includeAdmin),
    groupDimension('browser', start, end, includeAdmin),
    groupDimension('platform', start, end, includeAdmin),
    groupDimension('referrerType', start, end, includeAdmin),
    prisma.$queryRaw`
      SELECT "referrerHost" AS name, "referrerType" AS type, COUNT(*) AS pv, COUNT(DISTINCT "visitorId") AS uv
      FROM "VisitLog" WHERE ${where}
      GROUP BY "referrerHost", "referrerType" ORDER BY pv DESC, name ASC LIMIT 15`,
    groupDimension('path', start, end, includeAdmin, 20),
    queryFixedPeriodTotals(today, weekFrom, monthFrom, prevMonthFrom, prevMonthTo, includeAdmin),
    // 近 30 分钟：作为「当前活跃」口径
    prisma.$queryRaw`
      SELECT COUNT(*) AS pv, COUNT(DISTINCT "visitorId") AS uv FROM "VisitLog"
      WHERE "createdAt" >= ${new Date(Date.now() - 30 * 60 * 1000)} ${includeAdmin ? Prisma.empty : Prisma.sql`AND "isAdmin" = 0`}`,
    clickStats(start, end),
    softwareClickStats(start, end)
  ]);

  const {
    todayTotal, yesterdayTotal, weekTotal, lastWeekTotal, monthTotal, lastMonthTotal,
    last7dTotal, prev7dTotal, last30dTotal, prev30dTotal
  } = fixedPeriods;

  const periods = [
    buildPeriod({
      key: 'today', label: '今日', start: today, end: today, compareLabel: '昨日全天',
      compareStart: addDays(today, -1), compareEnd: addDays(today, -1), cur: todayTotal, prev: yesterdayTotal
    }),
    buildPeriod({
      key: 'week', label: '本周', start: weekFrom, end: today, compareLabel: '上周同期',
      compareStart: addDays(weekFrom, -7), compareEnd: addDays(today, -7), cur: weekTotal, prev: lastWeekTotal
    }),
    buildPeriod({
      key: 'month', label: '本月', start: monthFrom, end: today, compareLabel: '上月同期',
      compareStart: prevMonthFrom, compareEnd: prevMonthTo, cur: monthTotal, prev: lastMonthTotal
    }),
    buildPeriod({
      key: 'last7d', label: '近 7 天', start: addDays(today, -6), end: today, compareLabel: '前 7 天',
      compareStart: addDays(today, -13), compareEnd: addDays(today, -7), cur: last7dTotal, prev: prev7dTotal
    }),
    buildPeriod({
      key: 'last30d', label: '近 30 天', start: addDays(today, -29), end: today, compareLabel: '前 30 天',
      compareStart: addDays(today, -59), compareEnd: addDays(today, -30), cur: last30dTotal, prev: prev30dTotal
    })
  ];

  const allTimeRow = allTimeRows[0];
  const peak = peakRows[0];
  const realtime = realtimeRows[0];
  const refHosts = numRows(refHostRows, ['pv', 'uv']);
  const refTypes = numRows(refTypeRows, ['pv', 'uv']);
  const hourlyMap = new Map(numRows(hourlyRows, ['pv', 'uv']).map((r) => [r.hour, r]));
  const hourly = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    pv: hourlyMap.get(hour)?.pv || 0,
    uv: hourlyMap.get(hour)?.uv || 0
  }));

  const withShare = (rows, total) => rows.map((r) => ({
    name: r.name,
    pv: r.pv,
    uv: r.uv,
    share: total ? Math.round((r.pv / total) * 1000) / 10 : 0
  }));

  return {
    timezone: STATS_TZ,
    generatedAt: new Date().toISOString(),
    excludeAdmin: !includeAdmin,
    range: { start, end, days: rangeDays },
    summary: {
      pv: rangeTotal.pv,
      uv: rangeTotal.uv,
      newVisitors: toInt(newVisitorRows[0]?.c),
      returningVisitors: Math.max(0, rangeTotal.uv - toInt(newVisitorRows[0]?.c)),
      avgDailyPv: rangeDays ? Math.round((rangeTotal.pv / rangeDays) * 10) / 10 : 0,
      avgPvPerVisitor: rangeTotal.uv ? Math.round((rangeTotal.pv / rangeTotal.uv * 100)) / 100 : 0,
      peak: peak ? { day: peak.day, pv: toInt(peak.pv) } : null
    },
    compare: {
      start: addDays(start, -rangeDays),
      end: addDays(start, -1),
      pv: prevRangeTotal.pv,
      uv: prevRangeTotal.uv,
      pvChange: change(rangeTotal.pv, prevRangeTotal.pv),
      uvChange: change(rangeTotal.uv, prevRangeTotal.uv)
    },
    periods,
    allTime: {
      pv: toInt(allTimeRow?.pv),
      uv: toInt(allTimeRow?.uv),
      firstDay: allTimeRow?.firstDay || null
    },
    realtime: { pv30m: toInt(realtime?.pv), uv30m: toInt(realtime?.uv) },
    trend: buildTrend(trendRows, start, end, mode),
    hourly,
    dimensions: {
      device: withShare(deviceRows, rangeTotal.pv),
      browser: withShare(browserRows, rangeTotal.pv),
      platform: withShare(platformRows, rangeTotal.pv),
      referrerType: withShare(refTypes, rangeTotal.pv).map((r) => ({ ...r, key: r.name, name: REF_TYPE_NAME[r.name] || r.name })),
      referrerHost: refHosts.map((r) => ({ ...r, type: r.type || 'direct', share: rangeTotal.pv ? Math.round((r.pv / rangeTotal.pv) * 1000) / 10 : 0 })),
      page: pageRows.map((r) => ({ ...r, share: rangeTotal.pv ? Math.round((r.pv / rangeTotal.pv) * 1000) / 10 : 0 }))
    },
    siteClicks,
    softwareClicks
  };
}

/** 组装一份完整的统计结果（接口与 Excel 导出共用；带 30s 短缓存 + inflight 并发合并） */
async function buildVisitStats({ start, end, includeAdmin, granularity = 'auto' }) {
  const today = dayKey();
  const mode = resolveGranularity(start, end, granularity);
  const cacheKey = `${today}|${start}|${end}|${includeAdmin ? 1 : 0}|${mode}`;
  const now = Date.now();

  const cached = visitStatsCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  const pending = visitStatsInflight.get(cacheKey);
  if (pending) {
    return pending;
  }

  const promise = computeVisitStats({ today, start, end, includeAdmin, mode })
    .then((data) => {
      visitStatsCache.set(cacheKey, { data, expiresAt: Date.now() + VISIT_STATS_CACHE_TTL_MS });
      if (visitStatsCache.size > VISIT_STATS_CACHE_MAX) {
        const t = Date.now();
        for (const [k, v] of visitStatsCache) {
          if (v.expiresAt <= t) visitStatsCache.delete(k);
        }
        while (visitStatsCache.size > VISIT_STATS_CACHE_MAX) {
          const oldestKey = visitStatsCache.keys().next().value;
          visitStatsCache.delete(oldestKey);
        }
      }
      return data;
    })
    .finally(() => {
      visitStatsInflight.delete(cacheKey);
    });

  visitStatsInflight.set(cacheKey, promise);
  return promise;
}

/**
 * GET /api/stats/visits?start=YYYY-MM-DD&end=YYYY-MM-DD&granularity=day|week|month|auto&includeAdmin=0|1
 * 访问统计汇总（需登录）
 */
router.get('/visits', authMiddleware, async (req, res) => {
  try {
    const range = parseRange(req.query);
    if (range.error) return res.status(400).json({ error: range.error });

    const stats = await buildVisitStats({
      start: range.start,
      end: range.end,
      includeAdmin: req.query.includeAdmin === '1',
      granularity: req.query.granularity || 'auto'
    });
    res.json(stats);
  } catch (err) {
    console.error('Visits stats error:', err);
    res.status(500).json({ error: 'Failed to get visit stats' });
  }
});

/**
 * GET /api/stats/visits/export?start&end&includeAdmin
 * 导出 Excel 报表（需登录）
 */
router.get('/visits/export', authMiddleware, async (req, res) => {
  try {
    const range = parseRange(req.query);
    if (range.error) return res.status(400).json({ error: range.error });

    const stats = await buildVisitStats({ start: range.start, end: range.end, includeAdmin: req.query.includeAdmin === '1' });

    const overviewSheet = [
      { 指标: '统计时区', 数值: stats.timezone },
      { 指标: '统计范围', 数值: `${stats.range.start} 至 ${stats.range.end}（${stats.range.days} 天）` },
      { 指标: '是否包含管理员访问', 数值: stats.excludeAdmin ? '否' : '是' },
      { 指标: '访问量 PV', 数值: stats.summary.pv },
      { 指标: '独立访客 UV', 数值: stats.summary.uv },
      { 指标: '新访客', 数值: stats.summary.newVisitors },
      { 指标: '回访访客', 数值: stats.summary.returningVisitors },
      { 指标: '日均访问量', 数值: stats.summary.avgDailyPv },
      { 指标: '人均访问次数', 数值: stats.summary.avgPvPerVisitor },
      { 指标: '访问峰值', 数值: stats.summary.peak ? `${stats.summary.peak.day}（${stats.summary.peak.pv} 次）` : '无' },
      { 指标: '上期访问量 PV', 数值: stats.compare.pv },
      { 指标: '上期独立访客 UV', 数值: stats.compare.uv },
      { 指标: '访问量环比', 数值: formatChange(stats.compare.pvChange) },
      { 指标: '访客数环比', 数值: formatChange(stats.compare.uvChange) },
      { 指标: '报表生成时间', 数值: new Date(stats.generatedAt).toLocaleString('zh-CN', { timeZone: stats.timezone, hour12: false }) }
    ];

    const periodSheet = stats.periods.map((p) => ({
      时段: p.label,
      开始日期: p.start,
      结束日期: p.end,
      访问量PV: p.pv,
      独立访客UV: p.uv,
      对比时段: p.compare.label,
      对比访问量: p.compare.pv,
      对比访客数: p.compare.uv,
      访问量环比: formatChange(p.compare.pvChange),
      访客数环比: formatChange(p.compare.uvChange)
    }));

    const trendSheet = stats.trend.buckets.map((b) => ({
      时间: b.label,
      开始日期: b.key,
      访问量PV: b.pv,
      访客人次UV: b.uv
    }));

    const hourlySheet = stats.hourly.map((h) => ({ 小时: `${String(h.hour).padStart(2, '0')}:00 - ${String(h.hour).padStart(2, '0')}:59`, 访问量PV: h.pv, 独立访客UV: h.uv }));

    const dimSheet = (title, rows) => rows.map((r) => ({ [title]: r.name, 访问量PV: r.pv, 独立访客UV: r.uv, 占比: `${r.share}%` }));

    const refSheet = stats.dimensions.referrerHost.map((r) => ({
      来源站点: r.name || '直接访问',
      来源类型: REF_TYPE_NAME[r.type] || '外部链接',
      访问量PV: r.pv,
      独立访客UV: r.uv,
      占比: `${r.share}%`
    }));

    const siteSheet = stats.siteClicks.topSites.map((s, i) => ({
      排名: i + 1,
      站点名称: s.site.title,
      分类: s.site.category?.name || '未分类',
      网址: s.site.url,
      点击次数: s.clicks
    }));

    const softwareSheet = stats.softwareClicks.topSoftware.map((s, i) => ({
      排名: i + 1,
      软件名称: s.software.name,
      分类: s.software.category?.name || '未分类',
      点击次数: s.clicks,
      累计点击: s.software.clickCount
    }));

    const colWidths = [24, 24, 16, 14, 14, 14];
    const emptyMessage = '该时间范围内没有数据';
    const buffer = await buildWorkbookBuffer([
      { name: '概览', rows: overviewSheet, colWidths, emptyMessage },
      { name: '时段汇总', rows: periodSheet, colWidths, emptyMessage },
      { name: '访问趋势', rows: trendSheet, colWidths, emptyMessage },
      { name: '小时分布', rows: hourlySheet, colWidths, emptyMessage },
      { name: '热门页面', rows: dimSheet('页面路径', stats.dimensions.page), colWidths, emptyMessage },
      { name: '来源类型', rows: dimSheet('来源类型', stats.dimensions.referrerType), colWidths, emptyMessage },
      { name: '来源站点', rows: refSheet, colWidths, emptyMessage },
      { name: '设备', rows: dimSheet('设备', stats.dimensions.device), colWidths, emptyMessage },
      { name: '浏览器', rows: dimSheet('浏览器', stats.dimensions.browser), colWidths, emptyMessage },
      { name: '操作系统', rows: dimSheet('操作系统', stats.dimensions.platform), colWidths, emptyMessage },
      { name: '站点点击排行', rows: siteSheet, colWidths, emptyMessage },
      { name: '专业软件点击排行', rows: softwareSheet, colWidths, emptyMessage }
    ]);

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=visit-report-${stats.range.start}_${stats.range.end}.xlsx`);
    res.send(buffer);
  } catch (err) {
    console.error('Visits export error:', err);
    res.status(500).json({ error: 'Failed to export visit stats' });
  }
});

function formatChange(v) {
  if (v === null || v === undefined) return '—';
  return `${v > 0 ? '+' : ''}${v}%`;
}

const REF_TYPE_NAME = { direct: '直接访问', search: '搜索引擎', internal: '站内跳转', external: '外部链接' };

/* ------------------------------------------------------------------ */
/* 点击排行：GET /api/stats/clicks?range=today|week|month|quarter|all 或 start&end */
/* ------------------------------------------------------------------ */

/** 把站点点击归并到分类维度 */
function aggregateCategories(topSites) {
  const map = new Map();
  for (const item of topSites) {
    const s = item.site;
    const cid = s.categoryId ?? 'none';
    const cur = map.get(cid) || {
      categoryId: s.categoryId,
      name: s.category?.name || '未分类',
      clicks: 0
    };
    cur.clicks += item.clicks;
    map.set(cid, cur);
  }
  return [...map.values()].sort((a, b) => b.clicks - a.clicks);
}

function clickRange(query) {
  const today = dayKey();
  if (query.start || query.end) {
    const range = parseRange({ start: query.start || today, end: query.end || today });
    return range.error ? range : { start: range.start, end: range.end };
  }
  switch (query.range) {
    case 'today': return { start: today, end: today };
    case 'week': return { start: weekStart(today), end: today };
    case 'month': return { start: monthStart(today), end: today };
    case 'quarter': {
      const y = Number(today.slice(0, 4));
      const m = Number(today.slice(5, 7));
      return { start: `${y}-${String(Math.floor((m - 1) / 3) * 3 + 1).padStart(2, '0')}-01`, end: today };
    }
    case 'all': return { start: null, end: null };
    default: return { start: today, end: today };
  }
}

router.get('/clicks', authMiddleware, async (req, res) => {
  try {
    const range = clickRange(req.query);
    if (range.error) return res.status(400).json({ error: range.error });

    // 「累计」维度直接读 clickCount（含 ClickLog 表建立之前的历史点击）
    if (!range.start) {
      const sites = await prisma.site.findMany({
        where: { clickCount: { gt: 0 } },
        orderBy: [{ clickCount: 'desc' }, { id: 'asc' }],
        take: 100,
        include: { category: true }
      });
      const topSites = sites.map((s) => ({ site: s, clicks: s.clickCount }));
      return res.json({
        range: req.query.range || 'all',
        totalClicks: sites.reduce((sum, s) => sum + s.clickCount, 0),
        activeSites: sites.length,
        topSites,
        topCategories: aggregateCategories(topSites)
      });
    }

    const { clicks, topSites } = await clickStats(range.start, range.end, 100);
    res.json({
      range: req.query.range || 'custom',
      start: range.start,
      end: range.end,
      totalClicks: clicks,
      activeSites: topSites.length,
      topSites,
      topCategories: aggregateCategories(topSites)
    });
  } catch (err) {
    console.error('Stats clicks error:', err);
    res.status(500).json({ error: 'Failed to get click stats' });
  }
});

/* ------------------------------------------------------------------ */
/* 访问日志：GET /api/stats/logs                                        */
/* 仅管理员可见；返回逐条访问明细（IP、归属地到省、设备、浏览器、语言等）      */
/* ------------------------------------------------------------------ */

const LOG_DEVICES = new Set(['desktop', 'mobile', 'tablet']);

router.get('/logs', authMiddleware, async (req, res) => {
  try {
    const today = dayKey();
    const start = String(req.query.start || today);
    const end = String(req.query.end || start);
    if (!isValidDay(start) || !isValidDay(end)) {
      return res.status(400).json({ error: 'start / end 必须是 YYYY-MM-DD 格式的有效日期' });
    }
    const [from, to] = start <= end ? [start, end] : [end, start];
    if (countDays(from, to) > MAX_RANGE_DAYS) {
      return res.status(400).json({ error: `时间范围最多 ${MAX_RANGE_DAYS} 天` });
    }

    const includeAdmin = req.query.includeAdmin === '1' || req.query.includeAdmin === 'true';
    const device = LOG_DEVICES.has(String(req.query.device)) ? String(req.query.device) : '';
    const keyword = String(req.query.keyword || '').trim().slice(0, 80);
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize, 10) || 20));

    const where = { day: { gte: from, lte: to } };
    if (!includeAdmin) where.isAdmin = false;
    if (device) where.device = device;
    if (keyword) {
      where.OR = [
        { ip: { contains: keyword } },
        { country: { contains: keyword } },
        { region: { contains: keyword } },
        { city: { contains: keyword } },
        { isp: { contains: keyword } },
        { path: { contains: keyword } },
        { referrerHost: { contains: keyword } },
        { browser: { contains: keyword } },
        { platform: { contains: keyword } },
        { language: { contains: keyword } }
      ];
    }

    const summaryConds = [visitWhere(from, to, includeAdmin)];
    if (device) {
      summaryConds.push(Prisma.sql`"device" = ${device}`);
    }
    if (keyword) {
      const kwLower = keyword.toLowerCase();
      summaryConds.push(Prisma.sql`(
        INSTR(LOWER("ip"), ${kwLower}) > 0 OR
        INSTR(LOWER("country"), ${kwLower}) > 0 OR
        INSTR(LOWER("region"), ${kwLower}) > 0 OR
        INSTR(LOWER("city"), ${kwLower}) > 0 OR
        INSTR(LOWER("isp"), ${kwLower}) > 0 OR
        INSTR(LOWER("path"), ${kwLower}) > 0 OR
        INSTR(LOWER("referrerHost"), ${kwLower}) > 0 OR
        INSTR(LOWER("browser"), ${kwLower}) > 0 OR
        INSTR(LOWER("platform"), ${kwLower}) > 0 OR
        INSTR(LOWER("language"), ${kwLower}) > 0
      )`);
    }
    const summaryWhere = Prisma.join(summaryConds, ' AND ');
    const [total, items, summaryRows] = await Promise.all([
      prisma.visitLog.count({ where }),
      prisma.visitLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize
      }),
      prisma.$queryRaw`
        SELECT
          COUNT(*) AS pv,
          COUNT(DISTINCT "visitorId") AS uv,
          COUNT(DISTINCT CASE WHEN "ip" <> '' THEN "ip" END) AS ipCount,
          COUNT(DISTINCT CASE WHEN "region" <> '' THEN "country" || '|' || "region" END) AS provinceCount,
          ROUND(AVG(CASE WHEN "durationMs" > 0 THEN "durationMs" END)) AS avgDurationMs
        FROM "VisitLog" WHERE ${summaryWhere}`
    ]);

    const [summary] = numRows(summaryRows, ['pv', 'uv', 'ipCount', 'provinceCount', 'avgDurationMs']);

    res.json({
      start: from,
      end: to,
      page,
      pageSize,
      total,
      includeAdmin,
      device,
      keyword,
      summary: {
        pv: summary?.pv || 0,
        uv: summary?.uv || 0,
        ipCount: summary?.ipCount || 0,
        provinceCount: summary?.provinceCount || 0,
        avgDurationMs: summary?.avgDurationMs || 0
      },
      items: items.map((item) => ({
        id: item.id,
        time: item.createdAt,
        day: item.day,
        hour: item.hour,
        path: item.path,
        ip: item.ip,
        country: item.country,
        region: item.region,
        city: item.city,
        isp: item.isp,
        language: item.language,
        device: item.device,
        browser: item.browser,
        platform: item.platform,
        referrerHost: item.referrerHost,
        referrerType: item.referrerType,
        durationMs: item.durationMs,
        isAdmin: item.isAdmin
      }))
    });
  } catch (err) {
    console.error('Stats logs error:', err);
    res.status(500).json({ error: 'Failed to get visit logs' });
  }
});

/* ------------------------------------------------------------------ */
/* 文章访问统计：GET /api/stats/articles                               */
/* 每篇已发布文章在所选范围内的访问量/访客/平均停留/累计访问 + 合计     */
/* ------------------------------------------------------------------ */

router.get('/articles', authMiddleware, async (req, res) => {
  try {
    const range = parseRange(req.query);
    if (range.error) return res.status(400).json({ error: range.error });
    const { start, end } = range;
    const includeAdmin = req.query.includeAdmin === '1' || req.query.includeAdmin === 'true';
    const where = visitWhere(start, end, includeAdmin);

    const [totalRows, blogRows, pathRows, totalPathRows, posts] = await Promise.all([
      prisma.$queryRaw`SELECT COUNT(*) AS pv, COUNT(DISTINCT "visitorId") AS uv FROM "VisitLog" WHERE ${where}`,
      prisma.$queryRaw`
        SELECT COUNT(*) AS pv, COUNT(DISTINCT "visitorId") AS uv
        FROM "VisitLog" WHERE ${where} AND "path" LIKE '/blog/%'`,
      prisma.$queryRaw`
        SELECT "path" AS path, COUNT(*) AS pv, COUNT(DISTINCT "visitorId") AS uv,
               AVG(CASE WHEN "durationMs" > 0 THEN "durationMs" END) AS avgDurationMs
        FROM "VisitLog"
        WHERE ${where} AND "path" LIKE '/blog/%'
        GROUP BY "path"`,
      prisma.$queryRaw`
        SELECT "path" AS path, COUNT(*) AS pv
        FROM "VisitLog"
        WHERE "path" LIKE '/blog/%' ${includeAdmin ? Prisma.empty : Prisma.sql`AND "isAdmin" = 0`}
        GROUP BY "path"`,
      prisma.blogPost.findMany({
        where: { status: 'published', noindex: false },
        select: {
          id: true, title: true, slug: true, pinned: true, viewCount: true, publishedAt: true, createdAt: true,
          category: { select: { name: true, slug: true, color: true } }
        },
        orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }]
      })
    ]);

    const slugOfPath = (path) => {
      const raw = String(path || '');
      if (!raw.startsWith('/blog/')) return '';
      let slug = raw.slice(6);
      try { slug = decodeURIComponent(slug); } catch { /* 保留原始 slug */ }
      return slug;
    };

    const rangeBySlug = new Map();
    for (const row of pathRows) {
      const slug = slugOfPath(row.path);
      if (!slug || slug.includes('/')) continue;
      rangeBySlug.set(slug, {
        pv: toInt(row.pv),
        uv: toInt(row.uv),
        avgDurationMs: row.avgDurationMs == null ? null : Math.round(Number(row.avgDurationMs))
      });
    }

    const totalBySlug = new Map();
    for (const row of totalPathRows) {
      const slug = slugOfPath(row.path);
      if (!slug || slug.includes('/')) continue;
      totalBySlug.set(slug, toInt(row.pv));
    }

    const articles = posts.map((p) => {
      const r = rangeBySlug.get(p.slug);
      return {
        id: p.id,
        title: p.title,
        slug: p.slug,
        pinned: p.pinned,
        category: p.category || null,
        publishedAt: p.publishedAt || p.createdAt,
        viewCount: p.viewCount,
        pv: r?.pv || 0,
        uv: r?.uv || 0,
        avgDurationMs: r?.avgDurationMs ?? null,
        totalPv: totalBySlug.get(p.slug) || 0
      };
    });
    articles.sort(
      (a, b) =>
        b.pv - a.pv ||
        b.totalPv - a.totalPv ||
        new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
    );

    const total = numRows(totalRows, ['pv', 'uv'])[0] || { pv: 0, uv: 0 };
    const blog = numRows(blogRows, ['pv', 'uv'])[0] || { pv: 0, uv: 0 };
    const listedPv = articles.reduce((sum, a) => sum + a.pv, 0);
    // 访问路径可能来自已隐藏 / 已删除的文章，单独统计出来提示用户，避免合计对不上
    const hiddenOrDeletedPv = Math.max(0, blog.pv - listedPv);

    res.json({
      start,
      end,
      includeAdmin,
      summary: {
        totalPv: total.pv,
        totalUv: total.uv,
        articlePv: blog.pv,
        articleUv: blog.uv,
        otherPv: Math.max(0, total.pv - blog.pv),
        hiddenOrDeletedPv,
        articleShare: total.pv > 0 ? Math.round((blog.pv / total.pv) * 1000) / 10 : 0,
        postCount: posts.length,
        visitedCount: articles.filter((a) => a.pv > 0).length
      },
      articles
    });
  } catch (err) {
    console.error('Stats articles error:', err);
    res.status(500).json({ error: 'Failed to get article stats' });
  }
});

/* ------------------------------------------------------------------ */
/* 操作审计日志：GET /api/stats/audit-logs                             */
/* ------------------------------------------------------------------ */
router.get('/audit-logs', authMiddleware, async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize, 10) || 20));
    const action = typeof req.query.action === 'string' ? req.query.action.trim().slice(0, 80) : '';

    const where = {};
    if (action) where.action = action;

    const [total, items] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize
      })
    ]);

    res.json({
      items,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize))
    });
  } catch (err) {
    console.error('Get audit logs error:', err);
    res.status(500).json({ error: 'Failed to get audit logs' });
  }
});

export default router;
