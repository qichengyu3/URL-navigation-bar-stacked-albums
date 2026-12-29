import { Router } from 'express';
import { prisma } from '../db.js';
import { optionalAuth } from '../middlewares/auth.js';
import { requireSignature, encryptResponse } from '../middlewares/signature.js';
import { SENSITIVE_KEYS } from './settings.js';
import { buildCategoryTree } from './categories.js';
import { toPublicListItem } from './blog.js';

const router = Router();

/**
 * GET /api/home/bootstrap
 * 首页首屏聚合接口：一次并发查询返回首页所需的全部基础数据，减少首屏往返与重复 DB 查询。
 * - settings：已过滤 SENSITIVE_KEYS
 * - categories：排序后的完整分类树（同 GET /api/categories/tree）
 * - sites：精简字段（同 GET /api/sites?light=1，仅公开可见站点）
 * - popularSites：直接从 sites 内存排序取点击量 > 0 的前 10，零额外 DB 查询
 * - blogPosts：最新 8 篇已发布且未隐藏文章（同 GET /api/blog/posts?pageSize=8 的 items 字段结构）
 * - softwareMeta：{ count, catCount } 仅 count() 聚合，不查全表与大图标
 */
router.get('/bootstrap', requireSignature, encryptResponse, optionalAuth, async (req, res) => {
  try {
    const [
      settingRows,
      allCategories,
      sites,
      rawPosts,
      softwareCount,
      softwareCatCount
    ] = await Promise.all([
      prisma.setting.findMany({
        where: { key: { notIn: SENSITIVE_KEYS } }
      }),
      prisma.category.findMany({
        include: {
          _count: { select: { sites: { where: { hidden: false } } } }
        },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }]
      }),
      prisma.site.findMany({
        where: { hidden: false },
        select: {
          id: true,
          title: true,
          url: true,
          description: true,
          icon: true,
          categoryId: true,
          categoryIds: true,
          sortOrder: true,
          clickCount: true
        },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }]
      }),
      prisma.blogPost.findMany({
        where: { status: 'published', noindex: false },
        include: { category: true },
        orderBy: [{ pinned: 'desc' }, { publishedAt: 'desc' }, { id: 'desc' }],
        take: 8
      }),
      prisma.software.count({ where: { hidden: false } }),
      prisma.softwareCategory.count()
    ]);

    const settings = {};
    for (const s of settingRows) {
      settings[s.key] = s.value;
    }

    const categories = buildCategoryTree(allCategories);

    const popularSites = sites
      .filter((s) => (s.clickCount || 0) > 0)
      .sort((a, b) => (b.clickCount || 0) - (a.clickCount || 0) || a.id - b.id)
      .slice(0, 10);

    const blogPosts = rawPosts.map(toPublicListItem);

    res.json({
      settings,
      categories,
      sites,
      popularSites,
      blogPosts,
      softwareMeta: {
        count: softwareCount,
        catCount: softwareCatCount
      }
    });
  } catch (err) {
    console.error('Get home bootstrap error:', err);
    res.status(500).json({ error: 'Failed to get home bootstrap data' });
  }
});

export default router;
