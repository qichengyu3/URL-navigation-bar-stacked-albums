import express, { Router } from 'express';
import crypto from 'crypto';
import { prisma } from '../db.js';
import { authMiddleware } from '../middlewares/auth.js';
import { requireSignature, encryptResponse } from '../middlewares/signature.js';
import { config } from '../config.js';
import { pushBaiduUrls } from '../services/baiduPush.js';
import { collectSitemapEntries } from '../services/sitemap.js';
import { parseBilibiliInput, fetchBilibiliMeta } from '../services/bilibili.js';
import { findRelatedPosts } from '../services/relatedPosts.js';
import { parseId } from '../utils/validate.js';
import { stripMarkdown, countWords, calcReadingTime, markdownSummary, readTags, normalizeTags } from '../utils/blogContent.js';

const router = Router();
const largeJsonParser = express.json({ limit: config.largeJsonBodyLimit });

/* ============================================================
   工具函数
   ============================================================ */

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const COLORS = ['blue', 'cyan', 'indigo', 'violet', 'emerald', 'amber', 'rose'];
const STATUSES = ['draft', 'published'];

/** 校验用户填写的 slug（只允许小写字母、数字、短横线） */
function isValidSlug(slug) {
  return typeof slug === 'string' && slug.length >= 1 && slug.length <= 80 && SLUG_RE.test(slug);
}

/** 由任意文本生成 slug 片段；非 ASCII 内容（如纯中文）返回空串，由调用方兜底随机值 */
function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
}

function randomSlug(prefix = 'post') {
  return `${prefix}-${crypto.randomBytes(3).toString('hex')}`;
}

/** 生成在表中不重复的 slug：从 base 开始，重名时依次追加 -2、-3… */
async function uniqueSlug(base, excludeId = null) {
  const root = base || randomSlug();
  for (let i = 1; i <= 50; i++) {
    const candidate = i === 1 ? root : `${root}-${i}`;
    const existing = await prisma.blogPost.findUnique({ where: { slug: candidate }, select: { id: true } });
    if (!existing || existing.id === excludeId) return candidate;
  }
  return randomSlug();
}

async function uniqueCategorySlug(base, excludeId = null) {
  const root = base || randomSlug('cat');
  for (let i = 1; i <= 50; i++) {
    const candidate = i === 1 ? root : `${root}-${i}`;
    const existing = await prisma.blogCategory.findUnique({ where: { slug: candidate }, select: { id: true } });
    if (!existing || existing.id === excludeId) return candidate;
  }
  return randomSlug('cat');
}

/** 公开列表用的字段（不含正文，减小体积）；摘要留空时由正文前 140 字自动截取 */
export function toPublicListItem(p) {
  return {
    id: p.id,
    title: p.title,
    slug: p.slug,
    summary: p.summary || markdownSummary(p.content || ''),
    cover: p.cover,
    bilibiliUrl: p.bilibiliUrl || '',
    bilibiliBvid: p.bilibiliBvid || '',
    bilibiliTitle: p.bilibiliTitle || '',
    bilibiliCover: p.bilibiliCover || '',
    tags: readTags(p.tags),
    category: p.category ? { id: p.category.id, name: p.category.name, slug: p.category.slug, color: p.category.color } : null,
    pinned: p.pinned,
    viewCount: p.viewCount,
    wordCount: p.wordCount,
    readingTime: p.readingTime,
    publishedAt: p.publishedAt,
    createdAt: p.createdAt
  };
}

function toAdminListItem(p) {
  return {
    ...toPublicListItem(p),
    // 后台编辑时拿到的是原始摘要（空 = 自动截取正文），避免把自动摘要写死进输入框
    summary: p.summary,
    categoryId: p.categoryId,
    status: p.status,
    noindex: !!p.noindex,
    updatedAt: p.updatedAt
  };
}

/**
 * 新发布 / 取消隐藏 / 换了 slug 的文章，异步推送给百度「普通收录」API。
 * 未配置 BAIDU_PUSH_TOKEN 时自动跳过；失败只记日志，绝不阻塞保存。
 * （自动保存/普通编辑不重复推送，避免消耗每日配额）
 */
async function pushPostToBaidu(post) {
  if (!post || post.status !== 'published' || post.noindex) return null;
  const url = `${config.siteUrl}/blog/${encodeURIComponent(post.slug)}`;
  try {
    const r = await pushBaiduUrls([url]);
    if (r?.skipped) return { skipped: true, reason: r.reason };
    if (r.ok) console.log(`[baidu-push] 已推送 ${url}`, JSON.stringify(r.result));
    else console.warn(`[baidu-push] 推送失败 ${url}: ${r.error}`);
    return r;
  } catch (err) {
    console.warn(`[baidu-push] 推送异常 ${url}:`, err?.message || err);
    return { ok: false, error: '推送异常' };
  }
}

function parsePaging(query, defaultSize = 10, maxSize = 50) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const pageSize = Math.min(maxSize, Math.max(1, parseInt(query.pageSize, 10) || defaultSize));
  return { page, pageSize, skip: (page - 1) * pageSize };
}

/* ============================================================
   公开读接口（匿名访问需要签名，与其他公开接口一致）
   ============================================================ */

// 阅读量防刷：同一 IP 对同一篇文章 10 分钟内仅计 1 次（防止刷新与 SWR 静默请求虚增阅读量）
const VIEW_WINDOW_MS = 10 * 60 * 1000;
const viewBuckets = new Map(); // key: `${ip}:${slug}` -> timestamp

function shouldCountView(ip, slug) {
  const now = Date.now();
  const key = `${ip}:${slug}`;
  const last = viewBuckets.get(key);
  if (last && now - last < VIEW_WINDOW_MS) {
    return false;
  }
  viewBuckets.set(key, now);
  if (viewBuckets.size > 10000) {
    for (const [k, ts] of viewBuckets) {
      if (now - ts >= VIEW_WINDOW_MS) viewBuckets.delete(k);
    }
  }
  return true;
}

// 已发布文章列表
router.get('/posts', requireSignature, encryptResponse, async (req, res) => {
  try {
    const { page, pageSize, skip } = parsePaging(req.query, 10, 50);
    // 被隐藏（noindex）的文章不出现在前台列表、首页卡片与 sitemap 中
    const where = { status: 'published', noindex: false };

    const categorySlug = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    if (categorySlug) where.category = { slug: categorySlug };

    const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 50) : '';
    if (search) {
      where.OR = [{ title: { contains: search } }, { summary: { contains: search } }, { tags: { contains: search } }];
    }

    const tag = typeof req.query.tag === 'string' ? req.query.tag.trim().slice(0, 20) : '';
    if (tag) {
      // 先用 contains 缩小候选集，再用 readTags 精确比对，彻底消除 "Java" 误命中 "JavaScript"
      where.tags = { contains: tag };
      const candidates = await prisma.blogPost.findMany({
        where,
        include: { category: true },
        orderBy: [{ pinned: 'desc' }, { publishedAt: 'desc' }, { id: 'desc' }]
      });
      const tagLower = tag.toLowerCase();
      const matched = candidates.filter((p) =>
        readTags(p.tags).some((t) => t.toLowerCase() === tagLower)
      );
      const total = matched.length;
      const posts = matched.slice(skip, skip + pageSize);
      return res.json({
        items: posts.map(toPublicListItem),
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize))
      });
    }

    const [total, posts] = await Promise.all([
      prisma.blogPost.count({ where }),
      prisma.blogPost.findMany({
        where,
        include: { category: true },
        orderBy: [{ pinned: 'desc' }, { publishedAt: 'desc' }, { id: 'desc' }],
        skip,
        take: pageSize
      })
    ]);

    res.json({
      items: posts.map(toPublicListItem),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize))
    });
  } catch (err) {
    console.error('Get blog posts error:', err);
    res.status(500).json({ error: 'Failed to get blog posts' });
  }
});

// 按 slug 读取已发布文章详情（同 IP+slug 10 分钟内去重计数）
router.get('/posts/:slug', requireSignature, encryptResponse, async (req, res) => {
  try {
    const slug = String(req.params.slug || '').trim();
    if (!slug || slug.length > 100) return res.status(400).json({ error: 'Invalid slug' });

    const post = await prisma.blogPost.findFirst({
      where: { slug, status: 'published', noindex: false },
      include: { category: true }
    });
    if (!post) return res.status(404).json({ error: '文章不存在或尚未发布' });

    // 阅读量 +1（同 IP + slug 10 分钟内仅计一次；失败不影响正文返回）
    const ip = req.ip || 'unknown';
    const counted = shouldCountView(ip, slug);
    if (counted) {
      prisma.blogPost
        .update({ where: { id: post.id }, data: { viewCount: { increment: 1 } } })
        .catch(() => {});
    }

    const anchor = post.publishedAt || post.createdAt;
    const [prev, next, relatedPosts] = await Promise.all([
      prisma.blogPost.findFirst({
        where: {
          status: 'published',
          noindex: false,
          id: { not: post.id },
          OR: [{ publishedAt: { lt: anchor } }, { publishedAt: anchor, id: { lt: post.id } }]
        },
        orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
        select: { title: true, slug: true }
      }),
      prisma.blogPost.findFirst({
        where: {
          status: 'published',
          noindex: false,
          id: { not: post.id },
          OR: [{ publishedAt: { gt: anchor } }, { publishedAt: anchor, id: { gt: post.id } }]
        },
        orderBy: [{ publishedAt: 'asc' }, { id: 'asc' }],
        select: { title: true, slug: true }
      }),
      // 相关文章：同分类 → 同标签 → 最新发布补足，最多 3 篇
      findRelatedPosts(post, 3).catch(() => [])
    ]);

    res.json({
      post: {
        ...toPublicListItem(post),
        content: post.content,
        viewCount: counted ? post.viewCount + 1 : post.viewCount
      },
      prev,
      next,
      related: relatedPosts.map(toPublicListItem)
    });
  } catch (err) {
    console.error('Get blog post error:', err);
    res.status(500).json({ error: 'Failed to get blog post' });
  }
});

// 文章分类（带已发布文章数）
router.get('/categories', requireSignature, encryptResponse, async (req, res) => {
  try {
    const [categories, grouped] = await Promise.all([
      prisma.blogCategory.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }),
      prisma.blogPost.groupBy({ by: ['categoryId'], where: { status: 'published', noindex: false }, _count: { _all: true } })
    ]);
    const countMap = new Map(grouped.map((g) => [g.categoryId, g._count._all]));
    res.json(
      categories.map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        color: c.color,
        sortOrder: c.sortOrder,
        postCount: countMap.get(c.id) || 0
      }))
    );
  } catch (err) {
    console.error('Get blog categories error:', err);
    res.status(500).json({ error: 'Failed to get blog categories' });
  }
});

/* ============================================================
   后台管理接口（需要登录）
   ============================================================ */

// ---------- B 站视频元信息代理（替代后台前端 JSONP 注入，固定仅请求 B 站官方接口） ----------

router.get('/admin/bilibili-meta', authMiddleware, async (req, res) => {
  try {
    const raw = typeof req.query.bvid === 'string' ? req.query.bvid.trim() : '';
    const parsed = parseBilibiliInput(raw);
    if (parsed.error || !parsed.bvid) {
      return res.status(400).json({ error: '请提供合法的 B 站 BV 号或视频链接' });
    }
    const meta = await fetchBilibiliMeta(parsed.bvid);
    res.json({
      bvid: parsed.bvid,
      title: meta?.title || '',
      cover: meta?.cover || ''
    });
  } catch (err) {
    console.error('Admin fetch bilibili meta error:', err);
    res.status(500).json({ error: '获取 B 站视频信息失败' });
  }
});

// ---------- 文章 ----------

router.get('/admin/posts', authMiddleware, async (req, res) => {
  try {
    const { page, pageSize, skip } = parsePaging(req.query, 10, 100);
    const where = {};

    const status = req.query.status;
    if (status === 'draft' || status === 'published') where.status = status;

    if (req.query.categoryId === 'none') {
      where.categoryId = null;
    } else if (req.query.categoryId) {
      const cid = parseId(req.query.categoryId);
      if (cid === null) return res.status(400).json({ error: 'Invalid categoryId' });
      where.categoryId = cid;
    }

    const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 50) : '';
    if (search) {
      where.OR = [{ title: { contains: search } }, { summary: { contains: search } }, { tags: { contains: search } }];
    }

    const [total, posts, statusGroups, viewAgg] = await Promise.all([
      prisma.blogPost.count({ where }),
      prisma.blogPost.findMany({
        where,
        include: { category: true },
        orderBy: [{ pinned: 'desc' }, { updatedAt: 'desc' }],
        skip,
        take: pageSize
      }),
      prisma.blogPost.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.blogPost.aggregate({ _sum: { viewCount: true } })
    ]);

    const stats = { total: 0, published: 0, draft: 0, views: viewAgg._sum.viewCount || 0 };
    for (const g of statusGroups) {
      stats.total += g._count._all;
      if (g.status === 'published') stats.published = g._count._all;
      if (g.status === 'draft') stats.draft = g._count._all;
    }

    res.json({
      items: posts.map(toAdminListItem),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      stats
    });
  } catch (err) {
    console.error('Admin get blog posts error:', err);
    res.status(500).json({ error: 'Failed to get blog posts' });
  }
});

router.get('/admin/posts/:id', authMiddleware, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json({ error: 'Invalid post id' });
    const post = await prisma.blogPost.findUnique({ where: { id }, include: { category: true } });
    if (!post) return res.status(404).json({ error: '文章不存在' });
    res.json({ ...toAdminListItem(post), content: post.content });
  } catch (err) {
    console.error('Admin get blog post error:', err);
    res.status(500).json({ error: 'Failed to get blog post' });
  }
});

/**
 * 校验并整理文章字段。
 * partial=true 时（更新）只处理传入的字段；create 时必填 title。
 */
async function buildPostData(body, { partial = false, current = null } = {}) {
  const data = {};

  if (!partial || body.title !== undefined) {
    if (typeof body.title !== 'string') return { error: '标题不能为空' };
    const title = body.title.trim();
    if (!title) return { error: '标题不能为空' };
    if (title.length > 200) return { error: '标题不能超过 200 字' };
    data.title = title;
  }

  if (body.content !== undefined) {
    if (typeof body.content !== 'string') return { error: '正文格式不正确' };
    if (body.content.length > 300000) return { error: '正文过长（最多 30 万字符）' };
    data.content = body.content;
  }

  if (body.summary !== undefined) {
    if (typeof body.summary !== 'string') return { error: '摘要格式不正确' };
    const summary = body.summary.trim();
    if (summary.length > 1000) return { error: '摘要不能超过 1000 字' };
    data.summary = summary;
  }

  if (body.cover !== undefined) {
    if (typeof body.cover !== 'string') return { error: '封面格式不正确' };
    const cover = body.cover.trim();
    if (cover.length > 500) return { error: '封面地址过长' };
    if (cover && !/^(https?:\/\/|\/)/i.test(cover)) return { error: '封面地址只支持 http(s) 链接或站内路径' };
    data.cover = cover;
  }

  // B 站视频链接：只接受 bilibili.com / b23.tv / bilibili.tv 域名或 BV 号；没有 BV 号的短链只存链接
  let bilibiliToFetch = '';
  if (body.bilibiliUrl !== undefined) {
    if (typeof body.bilibiliUrl !== 'string') return { error: 'B 站链接格式不正确' };
    const parsed = parseBilibiliInput(body.bilibiliUrl);
    if (parsed.error) return { error: parsed.error };
    data.bilibiliUrl = parsed.url;
    data.bilibiliBvid = parsed.bvid;
    if (!parsed.url) {
      data.bilibiliTitle = '';
      data.bilibiliCover = '';
    } else if (parsed.bvid) {
      bilibiliToFetch = parsed.bvid;
    } else {
      // b23.tv 短链等拿不到 BV 号：清掉旧视频的预览信息，避免标题/封面与链接错配
      data.bilibiliTitle = '';
      data.bilibiliCover = '';
    }
  }

  if (body.categoryId !== undefined) {
    if (body.categoryId === null || body.categoryId === '' || body.categoryId === 0) {
      data.categoryId = null;
    } else {
      const cid = parseId(body.categoryId);
      if (cid === null) return { error: '分类不正确' };
      const cat = await prisma.blogCategory.findUnique({ where: { id: cid }, select: { id: true } });
      if (!cat) return { error: '所选分类不存在' };
      data.categoryId = cid;
    }
  }

  if (body.tags !== undefined) {
    const tags = normalizeTags(body.tags);
    if (tags.error) return { error: tags.error };
    data.tags = tags.value;
  }

  if (body.status !== undefined) {
    if (!STATUSES.includes(body.status)) return { error: '状态不正确' };
    data.status = body.status;
  }

  if (body.pinned !== undefined) {
    if (typeof body.pinned !== 'boolean') return { error: '置顶参数不正确' };
    data.pinned = body.pinned;
  }

  // 搜索引擎隐藏：前台不展示、不进 sitemap、不推送百度
  if (body.noindex !== undefined) {
    if (typeof body.noindex !== 'boolean') return { error: '隐藏参数不正确' };
    data.noindex = body.noindex;
  }

  // 发布时间：首次发布时写入当前时间；已有发布时间保持不变；也支持传入合法时间
  if (body.publishedAt !== undefined && body.publishedAt !== null && body.publishedAt !== '') {
    const d = new Date(body.publishedAt);
    if (Number.isNaN(d.getTime())) return { error: '发布时间格式不正确' };
    data.publishedAt = d;
  }

  // slug：传入则校验；更新时未传保持原值；新建时未传自动生成
  if (body.slug !== undefined) {
    const slug = String(body.slug).trim().toLowerCase();
    if (slug === '') {
      // 留空 = 自动生成（更新时也允许清空以重新生成）
      const base = slugify(data.title ?? current?.title ?? '') || randomSlug();
      data.slug = await uniqueSlug(base, current?.id ?? null);
    } else {
      if (!isValidSlug(slug)) return { error: 'URL 别名只能包含小写字母、数字和短横线，最长 80 字符' };
      const conflict = await prisma.blogPost.findUnique({ where: { slug }, select: { id: true } });
      if (conflict && conflict.id !== current?.id) return { error: '该 URL 别名已被其他文章使用' };
      data.slug = slug;
    }
  } else if (!partial) {
    const base = slugify(data.title || '') || randomSlug();
    data.slug = await uniqueSlug(base);
  }

  // 根据正文计算字数、阅读时间（摘要留空时不写死，展示时按正文自动截取）
  if (data.content !== undefined) {
    const plain = stripMarkdown(data.content);
    data.wordCount = countWords(plain);
    data.readingTime = calcReadingTime(data.wordCount);
  } else if (!partial) {
    data.wordCount = 0;
    data.readingTime = 1;
  }

  // 发布时补 publishedAt；草稿状态不写
  const nextStatus = data.status ?? current?.status ?? 'draft';
  if (nextStatus === 'published' && !data.publishedAt && !current?.publishedAt) {
    data.publishedAt = new Date();
  }

  // 抓取 B 站视频预览信息（标题/封面），优先级：
  //   1) 后台浏览器通过 B 站 JSONP 拿到的标题/封面（随保存请求一起提交，需校验）
  //   2) 服务端自己请求 B 站公开接口（部分云服务器 IP 会被 B 站 412 风控，失败则留空）
  //   3) 都拿不到时前台显示通用 B 站预览卡片（渐变封面 + 通用文案），不影响跳转
  if (bilibiliToFetch) {
    const sameBvid = current?.bilibiliBvid === bilibiliToFetch;
    const clientTitle = typeof body.bilibiliTitle === 'string' ? body.bilibiliTitle.trim().slice(0, 120) : '';
    const rawClientCover = typeof body.bilibiliCover === 'string' ? body.bilibiliCover.trim() : '';
    const clientCover =
      /^https?:\/\//i.test(rawClientCover) && rawClientCover.length <= 500
        ? rawClientCover.replace(/^http:\/\//i, 'https://')
        : '';

    if (clientTitle || clientCover) {
      data.bilibiliTitle = clientTitle || (sameBvid ? current?.bilibiliTitle || '' : '');
      data.bilibiliCover = clientCover || (sameBvid ? current?.bilibiliCover || '' : '');
    } else {
      const hasCache = !!(sameBvid && current?.bilibiliTitle && current?.bilibiliCover);
      if (!hasCache) {
        const meta = await fetchBilibiliMeta(bilibiliToFetch);
        if (meta) {
          if (meta.title) data.bilibiliTitle = meta.title;
          if (meta.cover) data.bilibiliCover = meta.cover;
        } else if (!sameBvid) {
          // 换了视频又抓不到信息：清掉旧视频的预览，避免标题/封面与链接错配
          data.bilibiliTitle = '';
          data.bilibiliCover = '';
        }
      }
    }
  }

  return { data };
}

router.post('/admin/posts', authMiddleware, largeJsonParser, async (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { data, error } = await buildPostData(body, { partial: false });
    if (error) return res.status(400).json({ error });

    if (data.status === 'published' && !data.publishedAt) data.publishedAt = new Date();

    const post = await prisma.blogPost.create({ data, include: { category: true } });
    // 发布时同步推给百度并把结果带回去（失败不影响文章创建；最多等 5 秒）
    const baiduPush = await pushPostToBaidu(post);
    res.json({ ...toAdminListItem(post), content: post.content, baiduPush });
  } catch (err) {
    if (err?.code === 'P2002') return res.status(400).json({ error: '该 URL 别名已被其他文章使用' });
    console.error('Create blog post error:', err);
    res.status(500).json({ error: 'Failed to create blog post' });
  }
});

router.put('/admin/posts/:id', authMiddleware, largeJsonParser, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json({ error: 'Invalid post id' });

    const current = await prisma.blogPost.findUnique({ where: { id } });
    if (!current) return res.status(404).json({ error: '文章不存在' });

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { data, error } = await buildPostData(body, { partial: true, current });
    if (error) return res.status(400).json({ error });

    const updated = await prisma.blogPost.update({ where: { id }, data, include: { category: true } });
    // 仅在「新发布 / 取消隐藏 / 换 slug」时推送，普通编辑（含 20s 自动保存）不浪费每日配额
    const becameVisible =
      updated.status === 'published' &&
      !updated.noindex &&
      (current.status !== 'published' || current.noindex || current.slug !== updated.slug);
    const baiduPush = becameVisible ? await pushPostToBaidu(updated) : null;
    res.json({ ...toAdminListItem(updated), content: updated.content, baiduPush });
  } catch (err) {
    if (err?.code === 'P2002') return res.status(400).json({ error: '该 URL 别名已被其他文章使用' });
    console.error('Update blog post error:', err);
    res.status(500).json({ error: 'Failed to update blog post' });
  }
});

router.delete('/admin/posts/:id', authMiddleware, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json({ error: 'Invalid post id' });
    const current = await prisma.blogPost.findUnique({ where: { id }, select: { id: true } });
    if (!current) return res.status(404).json({ error: '文章不存在' });
    await prisma.blogPost.delete({ where: { id } });
    res.json({ message: '文章已删除' });
  } catch (err) {
    console.error('Delete blog post error:', err);
    res.status(500).json({ error: 'Failed to delete blog post' });
  }
});

// 手动推送：把 sitemap 里的 URL 提交给百度普通收录 API。
// 新站每天配额只有 10 条左右，按优先级（首页 → 博客列表 → 最新文章 → 相册）只推前 10 条，
// 避免把配额浪费在相册页上；单篇文章发布时由 pushPostToBaidu 单独推送。
router.post('/admin/push-baidu', authMiddleware, async (req, res) => {
  try {
    const entries = await collectSitemapEntries(prisma);
    const urls = entries.slice(0, 10).map((e) => e.loc);
    const result = await pushBaiduUrls(urls);
    res.json({ ...result, total: entries.length, planned: urls.length });
  } catch (err) {
    console.error('Push baidu error:', err);
    res.status(500).json({ error: '推送失败' });
  }
});

// ---------- 分类 ----------

router.get('/admin/categories', authMiddleware, async (req, res) => {
  try {
    const [categories, totals, published] = await Promise.all([
      prisma.blogCategory.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }),
      prisma.blogPost.groupBy({ by: ['categoryId'], _count: { _all: true } }),
      prisma.blogPost.groupBy({ by: ['categoryId'], where: { status: 'published' }, _count: { _all: true } })
    ]);
    const totalMap = new Map(totals.map((g) => [g.categoryId, g._count._all]));
    const pubMap = new Map(published.map((g) => [g.categoryId, g._count._all]));
    res.json(
      categories.map((c) => ({
        ...c,
        postCount: totalMap.get(c.id) || 0,
        publishedCount: pubMap.get(c.id) || 0
      }))
    );
  } catch (err) {
    console.error('Admin get blog categories error:', err);
    res.status(500).json({ error: 'Failed to get blog categories' });
  }
});

async function buildCategoryData(body, { partial = false, current = null } = {}) {
  const data = {};

  if (!partial || body.name !== undefined) {
    if (typeof body.name !== 'string') return { error: '分类名称不能为空' };
    const name = body.name.trim();
    if (!name) return { error: '分类名称不能为空' };
    if (name.length > 40) return { error: '分类名称不能超过 40 字' };
    const conflict = await prisma.blogCategory.findFirst({
      where: { name, ...(current ? { id: { not: current.id } } : {}) },
      select: { id: true }
    });
    if (conflict) return { error: '分类名称已存在' };
    data.name = name;
  }

  if (body.color !== undefined) {
    if (!COLORS.includes(body.color)) return { error: '颜色不在允许范围内' };
    data.color = body.color;
  }

  if (body.sortOrder !== undefined) {
    const n = Number(body.sortOrder);
    if (!Number.isFinite(n)) return { error: '排序值不正确' };
    data.sortOrder = Math.trunc(n);
  }

  if (body.slug !== undefined) {
    const slug = String(body.slug).trim().toLowerCase();
    if (slug === '') {
      const base = slugify(data.name ?? current?.name ?? '') || randomSlug('cat');
      data.slug = await uniqueCategorySlug(base, current?.id ?? null);
    } else {
      if (!isValidSlug(slug)) return { error: 'URL 别名只能包含小写字母、数字和短横线，最长 80 字符' };
      const conflict = await prisma.blogCategory.findUnique({ where: { slug }, select: { id: true } });
      if (conflict && conflict.id !== current?.id) return { error: '该 URL 别名已被其他分类使用' };
      data.slug = slug;
    }
  } else if (!partial) {
    const base = slugify(data.name || '') || randomSlug('cat');
    data.slug = await uniqueCategorySlug(base);
  }

  return { data };
}

router.post('/admin/categories', authMiddleware, async (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { data, error } = await buildCategoryData(body, { partial: false });
    if (error) return res.status(400).json({ error });
    const category = await prisma.blogCategory.create({ data });
    res.json({ ...category, postCount: 0, publishedCount: 0 });
  } catch (err) {
    if (err?.code === 'P2002') return res.status(400).json({ error: '名称或 URL 别名已存在' });
    console.error('Create blog category error:', err);
    res.status(500).json({ error: 'Failed to create blog category' });
  }
});

router.put('/admin/categories/:id', authMiddleware, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json({ error: 'Invalid category id' });
    const current = await prisma.blogCategory.findUnique({ where: { id } });
    if (!current) return res.status(404).json({ error: '分类不存在' });

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { data, error } = await buildCategoryData(body, { partial: true, current });
    if (error) return res.status(400).json({ error });

    const category = await prisma.blogCategory.update({ where: { id }, data });
    res.json(category);
  } catch (err) {
    if (err?.code === 'P2002') return res.status(400).json({ error: '名称或 URL 别名已存在' });
    console.error('Update blog category error:', err);
    res.status(500).json({ error: 'Failed to update blog category' });
  }
});

router.delete('/admin/categories/:id', authMiddleware, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json({ error: 'Invalid category id' });
    const current = await prisma.blogCategory.findUnique({ where: { id }, select: { id: true } });
    if (!current) return res.status(404).json({ error: '分类不存在' });

    // 分类下的文章不删除，只解除关联（变成「未分类」）
    const result = await prisma.$transaction(async (tx) => {
      const detached = await tx.blogPost.updateMany({ where: { categoryId: id }, data: { categoryId: null } });
      await tx.blogCategory.delete({ where: { id } });
      return detached.count;
    });

    res.json({ message: '分类已删除', detachedPosts: result });
  } catch (err) {
    console.error('Delete blog category error:', err);
    res.status(500).json({ error: 'Failed to delete blog category' });
  }
});

export default router;
