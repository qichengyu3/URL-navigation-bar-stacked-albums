import express, { Router } from 'express';
import { prisma } from '../db.js';
import { config } from '../config.js';
import { authMiddleware, optionalAuth } from '../middlewares/auth.js';
import { requireSignature, encryptResponse } from '../middlewares/signature.js';
import { fetchFavicon } from '../services/iconService.js';
import { buildWorkbookBuffer } from '../utils/excelExport.js';
import { normalizeImportPayload, replaceAllData, collectExportData } from '../services/dataTransfer.js';
import { createBackup, decryptBackupRaw, withBackupLock } from '../services/backupService.js';
import { recordAudit } from '../services/auditService.js';
import { clearPrivacyIpModeCache } from './stats.js';
import { parseId } from '../utils/validate.js';
import { createRateLimiter } from '../middlewares/rateLimit.js';

const router = Router();
const largeJsonParser = express.json({ limit: config.largeJsonBodyLimit });

/**
 * 点击防刷：同一 IP 对同一站点在时间窗口内最多计 N 次。
 * - 维度是「IP + 站点」，不是全局：正常用户点不同站点互不影响
 * - 超出次数静默忽略（返回成功但不计数），用户无感知、不打断使用
 * - 内存 Map 存储，进程重启即清空；带过期清理，避免 Map 无限增长
 */
const CLICK_WINDOW_MS = 10 * 60 * 1000; // 窗口：10 分钟
const CLICK_MAX_PER_SITE = 3; // 同一站点最多计 3 次
const clickBuckets = new Map(); // key: `${ip}:${siteId}` -> number[]（最近点击时间戳）

// 匿名点击接口全局限流：正常用户远达不到，防止脚本遍历站点批量刷计数写库
const clickLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 120 });

function shouldCountClick(ip, siteId) {
  const now = Date.now();
  const key = `${ip}:${siteId}`;
  const arr = (clickBuckets.get(key) || []).filter((t) => now - t < CLICK_WINDOW_MS);

  if (arr.length >= CLICK_MAX_PER_SITE) {
    clickBuckets.set(key, arr);
    return false;
  }

  arr.push(now);
  clickBuckets.set(key, arr);

  // 兜底清理：Map 过大时清掉所有已过期的时间戳/键，防止长期运行内存膨胀
  if (clickBuckets.size > 10000) {
    for (const [k, ts] of clickBuckets) {
      const live = ts.filter((t) => now - t < CLICK_WINDOW_MS);
      if (live.length === 0) clickBuckets.delete(k);
      else clickBuckets.set(k, live);
    }
  }

  return true;
}

function siteMatchesCategory(site, targetCid) {
  if (site.categoryId === targetCid) return true;
  if (!site.categoryIds) return false;
  try {
    const parsed = JSON.parse(site.categoryIds);
    return Array.isArray(parsed) && parsed.some((n) => Number(n) === targetCid);
  } catch {
    return false;
  }
}

router.get('/', requireSignature, encryptResponse, optionalAuth, async (req, res) => {
  try {
    const { categoryId, search, light, all } = req.query;

    const where = {};

    // 隐藏站点：默认只在前台可见（不返回）；仅后台带登录态且显式传 all=1 时返回全部
    const includeHidden = Boolean(req.user) && (all === '1' || all === 'true');
    if (!includeHidden) where.hidden = false;

    let filterCid = null;
    if (categoryId !== undefined && String(categoryId).trim() !== '') {
      filterCid = parseId(categoryId);
      if (filterCid === null) {
        return res.status(400).json({ error: 'Invalid categoryId' });
      }
    }

    if (search) {
      where.OR = [
        { title: { contains: search } },
        { description: { contains: search } },
        { url: { contains: search } }
      ];
    }

    // 前台首页只要展示所需字段（light=1）：去掉嵌套分类对象与时间字段
    if (light === '1' || light === 'true') {
      const sites = await prisma.site.findMany({
        where,
        select: {
          id: true,
          title: true,
          url: true,
          description: true,
          icon: true,
          categoryId: true,
          categoryIds: true,
          clickCount: true
        },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }]
      });
      return res.json(filterCid !== null ? sites.filter((s) => siteMatchesCategory(s, filterCid)) : sites);
    }

    const sites = await prisma.site.findMany({
      where,
      include: { category: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }]
    });

    res.json(filterCid !== null ? sites.filter((s) => siteMatchesCategory(s, filterCid)) : sites);
  } catch (err) {
    console.error('Get sites error:', err);
    res.status(500).json({ error: 'Failed to get sites' });
  }
});

router.get('/export', authMiddleware, async (req, res) => {
  try {
    const { format = 'json' } = req.query;

    const categories = await prisma.category.findMany({
      include: { children: { include: { children: true } } },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
    });

    const sites = await prisma.site.findMany({
      include: { category: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }]
    });

    if (format === 'excel') {
      const sitesData = sites.map(site => ({
        ID: site.id,
        标题: site.title,
        URL: site.url,
        描述: site.description || '',
        分类: site.category?.name || '',
        分类ID: site.categoryId || '',
        图标: site.icon || '',
        点击次数: site.clickCount || 0
      }));

      const categoriesData = categories.map(cat => ({
        ID: cat.id,
        名称: cat.name,
        Slug: cat.slug,
        父分类ID: cat.parentId || '',
        排序: cat.sortOrder
      }));

      const buffer = await buildWorkbookBuffer([
        {
          name: '网站列表',
          rows: sitesData,
          colWidths: [10, 24, 36, 36, 18, 12, 32, 12],
          emptyMessage: '暂无网站数据'
        },
        {
          name: '分类列表',
          rows: categoriesData,
          colWidths: [10, 24, 24, 14, 10],
          emptyMessage: '暂无分类数据'
        }
      ]);

      res.setHeader('Content-Disposition', `attachment; filename=tabb-backup-${new Date().toISOString().slice(0, 10)}.xlsx`);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.send(buffer);
    } else {
      // 与备份文件同一套结构，导出的 JSON 可以直接再导入
      const data = await collectExportData({ source: 'manual-export' });

      res.json(data);
    }
  } catch (err) {
    console.error('Export error:', err);
    res.status(500).json({ error: 'Failed to export data' });
  }
});

router.get('/:id', requireSignature, encryptResponse, optionalAuth, async (req, res) => {
  try {
    const id = parseId(req.params.id);

    if (id === null) {
      return res.status(400).json({ error: 'Invalid site id' });
    }

    const site = await prisma.site.findUnique({
      where: { id },
      include: { category: true }
    });

    // 隐藏站点对未登录访客等同于不存在
    if (!site || (site.hidden && !req.user)) {
      return res.status(404).json({ error: 'Site not found' });
    }

    res.json(site);
  } catch (err) {
    console.error('Get site error:', err);
    res.status(500).json({ error: 'Failed to get site' });
  }
});

router.post('/', authMiddleware, async (req, res) => {
  try {
    const { title, url, description, categoryId, categoryIds, icon, iconType, hidden } = req.body;

    if (!title || !url || (!categoryId && (!categoryIds || categoryIds.length === 0))) {
      return res.status(400).json({ error: 'Title, URL, and category are required' });
    }

    // 只允许 http/https，避免写入 javascript: 等可执行 URL（与 PUT 接口保持一致）
    let parsedUrl;
    try {
      parsedUrl = new URL(String(url).trim());
    } catch {
      return res.status(400).json({ error: 'Invalid URL' });
    }
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      return res.status(400).json({ error: 'URL must use http or https' });
    }
    const safeUrl = parsedUrl.toString();

    let finalIcon = icon;
    let finalIconType = iconType || 'auto';

    if (!icon && safeUrl) {
      try {
        const faviconResult = await fetchFavicon(safeUrl);
        finalIcon = faviconResult.icon;
        finalIconType = 'auto';
      } catch (err) {
        console.log('Failed to fetch favicon:', err.message);
      }
    }

    const validCatIds = Array.isArray(categoryIds)
      ? [...new Set(categoryIds.map((c) => parseId(c)).filter((n) => n !== null))]
      : [];
    const parsedSingleCatId = categoryId !== undefined && categoryId !== null && categoryId !== ''
      ? parseId(categoryId)
      : null;
    const primaryCategoryId = validCatIds.length > 0 ? validCatIds[0] : parsedSingleCatId;
    const finalCategoryIds = validCatIds.length > 0 ? JSON.stringify(validCatIds) : null;

    const site = await prisma.site.create({
      data: {
        title,
        url: safeUrl,
        description,
        categoryId: primaryCategoryId,
        categoryIds: finalCategoryIds,
        icon: finalIcon,
        iconType: finalIconType,
        hidden: !!hidden
      }
    });

    res.json(site);
  } catch (err) {
    console.error('Create site error:', err);
    if (err.code === 'P2002') {
      return res.status(400).json({ error: 'URL already exists' });
    }
    res.status(500).json({ error: 'Failed to create site' });
  }
});

router.put('/:id', authMiddleware, async (req, res) => {
  try {
    const id = parseId(req.params.id);

    if (id === null) {
      return res.status(400).json({ error: 'Invalid site id' });
    }

    const { title, url, description, categoryId, categoryIds, icon, iconType, sortOrder, hidden } = req.body;

    const site = await prisma.site.findUnique({ where: { id } });

    if (!site) {
      return res.status(404).json({ error: 'Site not found' });
    }

    // 只允许 http/https，避免写入 javascript: 等可执行的 URL
    let safeUrl;
    if (url !== undefined) {
      if (typeof url !== 'string' || !url.trim()) {
        return res.status(400).json({ error: 'URL is required' });
      }
      let parsed;
      try {
        parsed = new URL(url.trim());
      } catch {
        return res.status(400).json({ error: 'Invalid URL' });
      }
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return res.status(400).json({ error: 'URL must use http or https' });
      }
      safeUrl = parsed.toString();
    }

    let primaryCategoryId;
    let finalCategoryIds;
    if (categoryIds !== undefined) {
      if (Array.isArray(categoryIds)) {
        const validCatIds = [...new Set(categoryIds.map((c) => parseId(c)).filter((n) => n !== null))];
        if (validCatIds.length > 0) {
          primaryCategoryId = validCatIds[0];
          finalCategoryIds = JSON.stringify(validCatIds);
        } else {
          finalCategoryIds = null;
          if (categoryId !== undefined) {
            primaryCategoryId = (categoryId === null || categoryId === '') ? null : parseId(categoryId);
          }
        }
      } else if (categoryIds === null) {
        finalCategoryIds = null;
        if (categoryId !== undefined) {
          primaryCategoryId = (categoryId === null || categoryId === '') ? null : parseId(categoryId);
        }
      }
    } else if (categoryId !== undefined) {
      if (categoryId === null || categoryId === '') {
        primaryCategoryId = null;
        finalCategoryIds = null;
      } else {
        const cid = parseId(categoryId);
        if (cid === null) return res.status(400).json({ error: 'Invalid categoryId' });
        primaryCategoryId = cid;
        finalCategoryIds = null;
      }
    }

    const updated = await prisma.site.update({
      where: { id },
      data: {
        title,
        url: safeUrl,
        description,
        categoryId: primaryCategoryId,
        categoryIds: finalCategoryIds,
        icon,
        iconType,
        sortOrder,
        hidden: typeof hidden === 'boolean' ? hidden : undefined
      }
    });

    res.json(updated);
  } catch (err) {
    console.error('Update site error:', err);
    if (err.code === 'P2002') {
      return res.status(400).json({ error: 'URL already exists' });
    }
    res.status(500).json({ error: 'Failed to update site' });
  }
});

router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const id = parseId(req.params.id);

    if (id === null) {
      return res.status(400).json({ error: 'Invalid site id' });
    }

    await prisma.site.delete({ where: { id } });

    res.json({ message: 'Site deleted successfully' });
  } catch (err) {
    console.error('Delete site error:', err);
    if (err.code === 'P2025') {
      return res.status(404).json({ error: 'Site not found' });
    }
    res.status(500).json({ error: 'Failed to delete site' });
  }
});

router.post('/:id/refresh-icon', authMiddleware, async (req, res) => {
  try {
    const id = parseId(req.params.id);

    if (id === null) {
      return res.status(400).json({ error: 'Invalid site id' });
    }

    const site = await prisma.site.findUnique({ where: { id } });

    if (!site) {
      return res.status(404).json({ error: 'Site not found' });
    }

    if (!site.url) {
      return res.status(400).json({ error: 'Site URL is required' });
    }

    const faviconResult = await fetchFavicon(site.url);

    if (!faviconResult.icon) {
      return res.status(400).json({ error: faviconResult.reason || '未能抓取到该站点的图标' });
    }

    const updated = await prisma.site.update({
      where: { id },
      data: {
        icon: faviconResult.icon,
        iconType: 'auto'
      }
    });

    res.json(updated);
  } catch (err) {
    console.error('Refresh icon error:', err);
    res.status(500).json({ error: 'Failed to refresh icon' });
  }
});

router.post('/:id/click', clickLimiter, optionalAuth, async (req, res) => {
  try {
    const id = parseId(req.params.id);

    if (id === null) {
      return res.status(400).json({ error: 'Invalid site id' });
    }

    // 隐藏站点不对外展示，点击也不计数（防止通过遍历 id 给隐藏站点刷点击）
    const target = await prisma.site.findUnique({ where: { id }, select: { hidden: true } });
    if (!target) {
      return res.status(404).json({ error: 'Site not found' });
    }
    if (target.hidden) {
      return res.json({ id, counted: false });
    }

    // 防刷：同一 IP 对同一站点 10 分钟内最多计 3 次，超出静默忽略（不报错、不计数）
    const ip = req.ip || 'unknown';
    if (!shouldCountClick(ip, id)) {
      return res.json({ id, counted: false });
    }

    // 事务：自增累计点击 + 写一条点击日志（供按天/周/月/季度统计）
    const updated = await prisma.$transaction(async (tx) => {
      const site = await tx.site.update({
        where: { id },
        data: {
          clickCount: { increment: 1 }
        }
      });
      await tx.clickLog.create({ data: { siteId: id } });
      return site;
    });

    res.json(updated);
  } catch (err) {
    if (err.code === 'P2025') {
      return res.status(404).json({ error: 'Site not found' });
    }
    console.error('Click count error:', err);
    res.status(500).json({ error: 'Failed to update click count' });
  }
});

router.post('/batch-delete', authMiddleware, async (req, res) => {
  try {
    const { ids } = req.body;

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'Invalid ids array' });
    }
    const parsedIds = ids.map((id) => parseId(id));
    if (parsedIds.some((id) => id === null)) {
      return res.status(400).json({ error: 'Invalid ids array' });
    }

    const result = await prisma.site.deleteMany({
      where: {
        id: { in: parsedIds }
      }
    });

    res.json({ message: 'Sites deleted successfully', count: result.count });
  } catch (err) {
    console.error('Batch delete error:', err);
    res.status(500).json({ error: 'Failed to batch delete sites' });
  }
});

router.post('/batch-move', authMiddleware, async (req, res) => {
  try {
    const { ids, categoryId, categoryIds } = req.body;

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'Invalid ids array' });
    }
    const parsedIds = ids.map((id) => parseId(id));
    if (parsedIds.some((id) => id === null)) {
      return res.status(400).json({ error: 'Invalid ids array' });
    }

    if (!categoryId && (!categoryIds || categoryIds.length === 0)) {
      return res.status(400).json({ error: 'Category is required' });
    }

    const validCategoryIds = Array.isArray(categoryIds)
      ? [...new Set(categoryIds.map((c) => parseId(c)).filter((n) => n !== null))]
      : [];
    const parsedCategoryId = parseId(categoryId);
    const primaryCategoryId = validCategoryIds.length > 0 ? validCategoryIds[0] : parsedCategoryId;
    if (primaryCategoryId === null) {
      return res.status(400).json({ error: 'Invalid categoryId' });
    }
    const finalCategoryIds = validCategoryIds.length > 0 ? JSON.stringify(validCategoryIds) : null;

    const result = await prisma.site.updateMany({
      where: {
        id: { in: parsedIds }
      },
      data: {
        categoryId: primaryCategoryId,
        categoryIds: finalCategoryIds
      }
    });

    res.json({ message: 'Sites moved successfully', count: result.count });
  } catch (err) {
    console.error('Batch move error:', err);
    res.status(500).json({ error: 'Failed to batch move sites' });
  }
});

router.post('/batch-sort', authMiddleware, async (req, res) => {
  try {
    const { items } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Invalid items array' });
    }

    const parsedItems = [];
    for (const item of items) {
      const id = parseId(item?.id);
      const sortOrder = Number(item?.sortOrder);
      if (id === null || !Number.isFinite(sortOrder)) {
        return res.status(400).json({ error: 'Invalid sort item' });
      }
      parsedItems.push({ id, sortOrder: Math.trunc(sortOrder) });
    }

    await prisma.$transaction(
      parsedItems.map((item) =>
        prisma.site.update({
          where: { id: item.id },
          data: { sortOrder: item.sortOrder }
        })
      )
    );

    res.json({ message: 'Sort order updated successfully' });
  } catch (err) {
    console.error('Batch sort error:', err);
    res.status(500).json({ error: 'Failed to update sort order' });
  }
});

router.post('/import', authMiddleware, largeJsonParser, async (req, res) => {
  try {
    let rawPayload;
    try {
      rawPayload = decryptBackupRaw(req.body);
    } catch (decryptErr) {
      return res.status(400).json({ error: decryptErr.message || '备份文件解密失败' });
    }

    const normalized = normalizeImportPayload(rawPayload);
    if (normalized.error) {
      return res.status(400).json({ error: normalized.error });
    }

    const { categories, sites } = normalized;

    // 导入会整体覆盖数据，先自动留一份快照，导入后悔了还能退回去。
    // 快照失败不阻断导入，但会把失败原因回传给前端让用户知情。
    // 与自动/手动备份、恢复互斥，避免并发写竞争；导入事务给足 60 秒防止大库 P2028 超时
    const safetyBackup = await withBackupLock(async () => {
      let backup = null;
      try {
        backup = await createBackup({ label: '导入前自动备份' });
      } catch (err) {
        console.error('Auto backup before import failed:', err.message);
      }
      await prisma.$transaction((tx) => replaceAllData(tx, categories, sites, normalized), {
        timeout: 60000,
        maxWait: 10000
      });
      if (Array.isArray(normalized.settings)) {
        clearPrivacyIpModeCache();
      }
      return backup;
    }, { reason: 'import' });

    recordAudit(req, {
      action: 'sites.import',
      target: 'import',
      detail: `categories=${categories.length}, sites=${sites.length}`
    });

    res.json({
      message: 'Import completed successfully',
      counts: {
        categories: categories.length,
        sites: sites.length,
        posts: Array.isArray(normalized.blogPosts) ? normalized.blogPosts.length : null,
        albums: Array.isArray(normalized.albums) ? normalized.albums.length : null,
        softwares: Array.isArray(normalized.softwares) ? normalized.softwares.length : null
      },
      safetyBackup: safetyBackup ? safetyBackup.filename : null
    });
  } catch (err) {
    if (err?.code === 'BACKUP_LOCKED') {
      return res.status(409).json({ error: err.message });
    }
    console.error('Import error:', err);
    res.status(500).json({ error: 'Failed to import data' });
  }
});

router.get('/stats/popular', requireSignature, encryptResponse, async (req, res) => {
  try {
    const limit = Number.parseInt(req.query.limit, 10);
    const take = Number.isInteger(limit) && limit > 0 && limit <= 100 ? limit : 10;

    // 只统计真正被点过的站点，否则排行榜会被一堆 0 次点击的站点占满
    const sites = await prisma.site.findMany({
      where: { clickCount: { gt: 0 }, hidden: false },
      orderBy: [{ clickCount: 'desc' }, { id: 'asc' }],
      take,
      include: { category: true }
    });

    res.json(sites);
  } catch (err) {
    console.error('Popular sites error:', err);
    res.status(500).json({ error: 'Failed to get popular sites' });
  }
});

export default router;
