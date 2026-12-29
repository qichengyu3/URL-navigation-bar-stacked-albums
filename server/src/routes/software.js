import { Router } from 'express';
import { prisma } from '../db.js';
import { authMiddleware, optionalAuth } from '../middlewares/auth.js';
import { requireSignature, encryptResponse } from '../middlewares/signature.js';
import { parseId } from '../utils/validate.js';
import { createRateLimiter } from '../middlewares/rateLimit.js';

/**
 * 专业软件下载（独立于网址导航 Site/Category）
 * - 前台公开接口（签名 + 响应加密）：
 *   GET    /api/software               列表（含分类与下载链接；隐藏项仅管理员 all=1 可见）
 *   GET    /api/software/:id           详情
 *   POST   /api/software/:id/click     点击计数（限流，隐藏项不计数）
 * - 后台接口（管理员 JWT）：
 *   POST   /api/software               新增软件（可带 links）
 *   PUT    /api/software/:id           编辑软件（links 全量替换）
 *   DELETE /api/software/:id           删除软件
 *   POST   /api/software/batch-delete  批量删除
 *   POST   /api/software/batch-sort    批量排序
 *   POST   /api/software/categories    新增分类
 *   PUT    /api/software/categories/:id 编辑分类
 *   DELETE /api/software/categories/:id 删除分类（分类下软件变为未分类）
 */
const router = Router();

const clickLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 120 });

// 单 IP + 软件 ID 10 分钟最多计 3 次防刷（与 sites.js 保持一致）
const CLICK_WINDOW_MS = 10 * 60 * 1000;
const CLICK_MAX_PER_SOFTWARE = 3;
const clickBuckets = new Map();

function shouldCountClick(ip, softwareId) {
  const now = Date.now();
  const key = `${ip}:${softwareId}`;
  const arr = (clickBuckets.get(key) || []).filter((t) => now - t < CLICK_WINDOW_MS);

  if (arr.length >= CLICK_MAX_PER_SOFTWARE) {
    clickBuckets.set(key, arr);
    return false;
  }

  arr.push(now);
  clickBuckets.set(key, arr);

  if (clickBuckets.size > 10000) {
    for (const [k, ts] of clickBuckets) {
      const live = ts.filter((t) => now - t < CLICK_WINDOW_MS);
      if (live.length === 0) clickBuckets.delete(k);
      else clickBuckets.set(k, live);
    }
  }

  return true;
}

function str(value, max = 200) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function isHttpUrl(value) {
  try {
    const u = new URL(String(value || '').trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

/** 整理夸克网盘链接数组：过滤空链接，限制字段长度 */
function normalizeLinks(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i] || {};
    const url = str(item.url, 1000);
    if (!url) continue;
    out.push({
      version: str(item.version, 80) || null,
      url,
      sortOrder: Number.isFinite(Number(item.sortOrder)) ? Number(item.sortOrder) : i
    });
    if (out.length >= 30) break;
  }
  return out;
}

/** 校验并返回存在的分类 id，否则 null */
async function resolveCategoryId(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) return null;
  const cat = await prisma.softwareCategory.findUnique({ where: { id }, select: { id: true } });
  return cat ? id : null;
}

/** 只允许夸克网盘分享链接（pan.quark.cn/s/...），其他链接直接拒绝 */
function isQuarkShareUrl(value) {
  if (!isHttpUrl(value)) return false;
  try {
    const u = new URL(String(value).trim());
    const host = u.hostname.toLowerCase();
    return (host === 'pan.quark.cn' || host === 'www.pan.quark.cn') && u.pathname.startsWith('/s/');
  } catch {
    return false;
  }
}

/* ============================================================
   前台公开接口
   ============================================================ */

router.get('/', requireSignature, encryptResponse, optionalAuth, async (req, res) => {
  try {
    const all = req.query.all === '1' || req.query.all === 'true';
    const includeHidden = Boolean(req.user) && all;
    const where = includeHidden ? {} : { hidden: false };

    const [categories, items] = await Promise.all([
      prisma.softwareCategory.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }),
      prisma.software.findMany({
        where,
        include: { links: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] } },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }]
      })
    ]);

    const counts = new Map();
    for (const item of items) {
      if (item.categoryId != null) counts.set(item.categoryId, (counts.get(item.categoryId) || 0) + 1);
    }

    res.json({
      categories: categories.map((c) => ({ ...c, count: counts.get(c.id) || 0 })),
      items
    });
  } catch (err) {
    console.error('Get software list error:', err);
    res.status(500).json({ error: 'Failed to get software list' });
  }
});

router.get('/:id', requireSignature, encryptResponse, optionalAuth, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json({ error: 'Invalid software id' });

    const item = await prisma.software.findUnique({
      where: { id },
      include: {
        category: true,
        links: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }
      }
    });
    if (!item || (item.hidden && !req.user)) {
      return res.status(404).json({ error: 'Software not found' });
    }
    res.json(item);
  } catch (err) {
    console.error('Get software detail error:', err);
    res.status(500).json({ error: 'Failed to get software' });
  }
});

router.post('/:id/click', clickLimiter, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json({ error: 'Invalid software id' });

    const target = await prisma.software.findUnique({ where: { id }, select: { hidden: true } });
    if (!target) return res.status(404).json({ error: 'Software not found' });
    if (target.hidden) return res.json({ id, counted: false });

    // 防刷：同一 IP 对同一软件 10 分钟内最多计 3 次，超出静默忽略
    const ip = req.ip || 'unknown';
    if (!shouldCountClick(ip, id)) {
      return res.json({ id, counted: false });
    }

    // 累计点击 + 明细日志（明细用于后台按时间范围统计，与站点点击排行同一口径）
    await prisma.software.update({
      where: { id },
      data: { clickCount: { increment: 1 }, clicks: { create: {} } }
    });
    res.json({ id, counted: true });
  } catch (err) {
    console.error('Software click error:', err);
    res.status(500).json({ error: 'Failed to record click' });
  }
});

/* ============================================================
   分类管理（后台）
   ============================================================ */

router.post('/categories', authMiddleware, async (req, res) => {
  try {
    const name = str(req.body?.name, 40);
    if (!name) return res.status(400).json({ error: '请输入分类名称' });
    const desc = str(req.body?.desc, 500) || null;
    const sortOrder = Number.isFinite(Number(req.body?.sortOrder)) ? Number(req.body.sortOrder) : 0;
    const created = await prisma.softwareCategory.create({ data: { name, desc, sortOrder } });
    res.status(201).json(created);
  } catch (err) {
    console.error('Create software category error:', err);
    res.status(500).json({ error: 'Failed to create category' });
  }
});

router.put('/categories/:id', authMiddleware, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json({ error: 'Invalid category id' });
    const existing = await prisma.softwareCategory.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: '分类不存在' });

    const data = {};
    if (req.body?.name !== undefined) {
      const name = str(req.body.name, 40);
      if (!name) return res.status(400).json({ error: '请输入分类名称' });
      data.name = name;
    }
    if (req.body?.desc !== undefined) data.desc = str(req.body.desc, 500) || null;
    if (req.body?.sortOrder !== undefined && Number.isFinite(Number(req.body.sortOrder))) {
      data.sortOrder = Number(req.body.sortOrder);
    }
    const updated = await prisma.softwareCategory.update({ where: { id }, data });
    res.json(updated);
  } catch (err) {
    console.error('Update software category error:', err);
    res.status(500).json({ error: 'Failed to update category' });
  }
});

router.delete('/categories/:id', authMiddleware, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json({ error: 'Invalid category id' });
    const existing = await prisma.softwareCategory.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: '分类不存在' });
    await prisma.softwareCategory.delete({ where: { id } });
    res.json({ success: true });
  } catch (err) {
    console.error('Delete software category error:', err);
    res.status(500).json({ error: 'Failed to delete category' });
  }
});

/* ============================================================
   软件管理（后台）
   ============================================================ */

router.post('/batch-delete', authMiddleware, async (req, res) => {
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter((n) => Number.isInteger(n) && n > 0) : [];
    if (!ids.length) return res.status(400).json({ error: '请选择要删除的软件' });
    const result = await prisma.software.deleteMany({ where: { id: { in: ids } } });
    res.json({ success: true, count: result.count });
  } catch (err) {
    console.error('Batch delete software error:', err);
    res.status(500).json({ error: 'Failed to delete software' });
  }
});

router.post('/batch-sort', authMiddleware, async (req, res) => {
  try {
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    const ops = items
      .map((it) => ({ id: Number(it?.id), sortOrder: Number(it?.sortOrder) }))
      .filter((it) => Number.isInteger(it.id) && it.id > 0 && Number.isFinite(it.sortOrder));
    if (!ops.length) return res.status(400).json({ error: '排序数据为空' });
    await prisma.$transaction(ops.map((it) => prisma.software.update({ where: { id: it.id }, data: { sortOrder: it.sortOrder } })));
    res.json({ success: true });
  } catch (err) {
    console.error('Batch sort software error:', err);
    res.status(500).json({ error: 'Failed to save order' });
  }
});

router.post('/', authMiddleware, async (req, res) => {
  try {
    const body = req.body || {};
    const name = str(body.name, 80);
    if (!name) return res.status(400).json({ error: '请输入软件名称' });

    const links = normalizeLinks(body.links);
    const badLink = links.find((l) => !isQuarkShareUrl(l.url));
    if (badLink) return res.status(400).json({ error: '目前仅支持夸克网盘分享链接（https://pan.quark.cn/s/...）' });

    const categoryId = await resolveCategoryId(body.categoryId);
    const icon = str(body.icon, 500000) || null;
    const description = str(body.description, 2000) || null;
    const sortOrder = Number.isFinite(Number(body.sortOrder)) ? Number(body.sortOrder) : 0;
    const hidden = Boolean(body.hidden);

    const created = await prisma.software.create({
      data: {
        name,
        icon,
        description,
        categoryId,
        sortOrder,
        hidden,
        links: { create: links }
      },
      include: { category: true, links: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] } }
    });
    res.status(201).json(created);
  } catch (err) {
    console.error('Create software error:', err);
    res.status(500).json({ error: 'Failed to create software' });
  }
});

router.put('/:id', authMiddleware, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json({ error: 'Invalid software id' });
    const existing = await prisma.software.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: '软件不存在' });

    const body = req.body || {};
    const data = {};
    if (body.name !== undefined) {
      const name = str(body.name, 80);
      if (!name) return res.status(400).json({ error: '请输入软件名称' });
      data.name = name;
    }
    if (body.icon !== undefined) data.icon = str(body.icon, 500000) || null;
    if (body.description !== undefined) data.description = str(body.description, 2000) || null;
    if (body.categoryId !== undefined) data.categoryId = await resolveCategoryId(body.categoryId);
    if (body.sortOrder !== undefined && Number.isFinite(Number(body.sortOrder))) data.sortOrder = Number(body.sortOrder);
    if (body.hidden !== undefined) data.hidden = Boolean(body.hidden);

    let links = null;
    if (body.links !== undefined) {
      links = normalizeLinks(body.links);
      const badLink = links.find((l) => !isQuarkShareUrl(l.url));
      if (badLink) return res.status(400).json({ error: '目前仅支持夸克网盘分享链接（https://pan.quark.cn/s/...）' });
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (links !== null) {
        await tx.softwareLink.deleteMany({ where: { softwareId: id } });
        if (links.length) {
          await tx.softwareLink.createMany({ data: links.map((l) => ({ ...l, softwareId: id })) });
        }
      }
      return tx.software.update({
        where: { id },
        data,
        include: { category: true, links: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] } }
      });
    });
    res.json(updated);
  } catch (err) {
    console.error('Update software error:', err);
    res.status(500).json({ error: 'Failed to update software' });
  }
});

router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json({ error: 'Invalid software id' });
    const existing = await prisma.software.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: '软件不存在' });
    await prisma.software.delete({ where: { id } });
    res.json({ success: true });
  } catch (err) {
    console.error('Delete software error:', err);
    res.status(500).json({ error: 'Failed to delete software' });
  }
});

export default router;
