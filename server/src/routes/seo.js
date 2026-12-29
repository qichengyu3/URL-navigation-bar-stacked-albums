import { Router } from 'express';
import * as cheerio from 'cheerio';
import { prisma } from '../db.js';
import { Marked } from 'marked';
import { config } from '../config.js';
import { escapeHtml, pageTitle, renderDocument } from '../utils/seoHtml.js';
import { absoluteUrl } from '../utils/url.js';
import { postSummary, readTags } from '../utils/blogContent.js';
import { collectSitemapEntries, renderSitemapXml } from '../services/sitemap.js';
import { findRelatedPosts } from '../services/relatedPosts.js';
import { readCosConfig, buildUrl } from '../services/cosService.js';
import { sanitizeHtml } from '../utils/sanitizeHtml.js';

/**
 * 面向搜索引擎的「直出」路由（给不执行 / 不依赖 JS 的爬虫看）：
 * - 由 nginx 按 User-Agent 把 Baiduspider / Googlebot / Bingbot 等爬虫请求反代到本服务
 * - 普通访客仍然走 Vite 构建的 SPA，两者数据完全一致，仅呈现方式不同
 * - 另提供 /sitemap.xml、/robots.txt（所有 UA 均可访问）
 *
 * 注意：只有管理员能写文章，正文 Markdown 视为可信内容；其它字段一律 escapeHtml 后再输出。
 */

const router = Router();
const SITE = config.siteUrl;
const LIST_PAGE_SIZE = 9;

const marked = new Marked({ gfm: true, breaks: true });

/* ============================================================
   通用小工具
   ============================================================ */

function str(value, max = 100) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function fmtDate(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}

function isoDate(value) {
  if (!value) return '';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString();
}

/** Markdown → HTML；先做服务端白名单消毒，再用 cheerio 仅改写真实 a[href] / img[src] 的站内相对路径，不篡改 <pre><code> 代码块 */
export function renderMarkdown(md) {
  const html = sanitizeHtml(marked.parse(String(md || '')));
  const $ = cheerio.load(String(html), null, false);
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href');
    if (href && href.startsWith('/') && !href.startsWith('//')) {
      $(el).attr('href', `${SITE}${href}`);
    }
  });
  $('img[src]').each((_, el) => {
    const src = $(el).attr('src');
    if (src && src.startsWith('/') && !src.startsWith('//')) {
      $(el).attr('src', `${SITE}${src}`);
    }
  });
  return $.html();
}

function sendHtml(res, html, status = 200, cacheSeconds = 0) {
  res.status(status);
  res.set('Content-Type', 'text/html; charset=utf-8');
  res.set('Vary', 'User-Agent');
  res.set('Cache-Control', cacheSeconds > 0 ? `public, max-age=${cacheSeconds}` : 'no-cache');
  res.send(html);
}

async function getSiteSettings() {
  const rows = await prisma.setting.findMany({
    where: { key: { in: ['siteName', 'siteSubtitle', 'bannerTitle'] } }
  });
  const map = {};
  for (const row of rows) map[row.key] = row.value || '';
  const siteName = String(map.siteName || 'TabHub 导航').trim() || 'TabHub 导航';
  return {
    siteName,
    siteSubtitle: String(map.siteSubtitle || '').trim()
  };
}

function defaultDescription(siteName, siteSubtitle) {
  return siteSubtitle || `${siteName} - 精选网址导航与个人博客，收录实用网站、分享原创文章。`;
}

/** 统一的 404 页面（noindex，避免被收录） */
function sendNotFound(res, siteName = 'TabHub 导航', message = '页面不存在或已被移除') {
  const html = renderDocument(
    {
      siteName,
      title: pageTitle(siteName, '页面不存在'),
      description: message,
      robots: 'noindex,follow'
    },
    `<section class="card">
      <h1 style="margin:0 0 10px;font-size:26px">404</h1>
      <p style="margin:0 0 16px;color:#4e5969">${escapeHtml(message)}</p>
      <p style="margin:0"><a href="/">返回首页</a> · <a href="/blog">查看博客</a></p>
    </section>`
  );
  sendHtml(res, html, 404);
}

/** 包裹路由处理函数：任何异常都降级成 500 HTML 页，不把堆栈返回给爬虫 */
function wrap(handler) {
  return (req, res) => {
    Promise.resolve(handler(req, res)).catch((err) => {
      console.error(`[seo] ${req.method} ${req.originalUrl}:`, err);
      if (res.headersSent) return;
      try {
        const html = renderDocument(
          { siteName: 'TabHub 导航', title: '服务暂时不可用', robots: 'noindex' },
          '<section class="card"><h1 style="margin:0 0 10px;font-size:24px">服务暂时不可用</h1><p style="margin:0;color:#4e5969">请稍后再试。</p></section>'
        );
        sendHtml(res, html, 500);
      } catch {
        res.status(500).type('text/plain').send('Internal Server Error');
      }
    });
  };
}

/* ============================================================
   公共片段
   ============================================================ */

function renderPostList(posts) {
  if (!posts.length) return '<div class="card empty">暂无文章</div>';
  const items = posts.map((p) => {
    const cover = absoluteUrl(p.cover);
    const summary = postSummary(p);
    const date = fmtDate(p.publishedAt || p.createdAt);
    return `    <li class="post-item">
      ${cover ? `<img class="thumb" src="${escapeHtml(cover)}" alt="${escapeHtml(p.title)}" loading="lazy">` : ''}
      <div class="body">
        <h3><a href="/blog/${encodeURIComponent(p.slug)}">${escapeHtml(p.title)}</a></h3>
        <p>${escapeHtml(summary)}</p>
        <div class="meta">
          ${p.category ? `<span class="pill">${escapeHtml(p.category.name)}</span>` : ''}
          <span>${escapeHtml(date)}</span>
          ${p.readingTime ? `<span>约 ${p.readingTime} 分钟</span>` : ''}
        </div>
      </div>
    </li>`;
  });
  return `<ul class="post-list">\n${items.join('\n')}\n  </ul>`;
}

/* ============================================================
   /sitemap.xml  &  /robots.txt
   ============================================================ */

router.get(
  '/sitemap.xml',
  wrap(async (req, res) => {
    const entries = await collectSitemapEntries(prisma);
    res.set('Content-Type', 'application/xml; charset=utf-8');
    res.set('Cache-Control', 'public, max-age=600');
    res.send(renderSitemapXml(entries));
  })
);

const ROBOTS_TXT = `# 允许所有搜索引擎抓取（含图片）
User-agent: *
Allow: /
Disallow: /api/
Disallow: /admin
Disallow: /login

Sitemap: ${SITE}/sitemap.xml

# 以下为 AI 训练 / 抓取爬虫：禁止抓取全站（与 nginx 层 444 拦截保持一致，不影响百度、谷歌、Bing 搜索收录）
User-agent: GPTBot
Disallow: /

User-agent: ChatGPT-User
Disallow: /

User-agent: OAI-SearchBot
Disallow: /

User-agent: PerplexityBot
Disallow: /

User-agent: ClaudeBot
Disallow: /

User-agent: Claude-Web
Disallow: /

User-agent: anthropic-ai
Disallow: /

User-agent: CCBot
Disallow: /

User-agent: Bytespider
Disallow: /

User-agent: Google-Extended
Disallow: /

User-agent: Amazonbot
Disallow: /

User-agent: meta-externalagent
Disallow: /

User-agent: FacebookBot
Disallow: /

User-agent: Applebot-Extended
Disallow: /

User-agent: cohere-ai
Disallow: /

User-agent: Diffbot
Disallow: /

User-agent: ImagesiftBot
Disallow: /

User-agent: YouBot
Disallow: /
`;

router.get('/robots.txt', (req, res) => {
  res.set('Content-Type', 'text/plain; charset=utf-8');
  res.set('Cache-Control', 'public, max-age=3600');
  res.send(ROBOTS_TXT);
});

/* ============================================================
   首页
   ============================================================ */

router.get(
  '/',
  wrap(async (req, res) => {
    const [settings, categories, sites, posts] = await Promise.all([
      getSiteSettings(),
      prisma.category.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }),
      prisma.site.findMany({ where: { hidden: false }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], take: 600 }),
      prisma.blogPost.findMany({
        where: { status: 'published', noindex: false },
        include: { category: true },
        orderBy: [{ pinned: 'desc' }, { publishedAt: 'desc' }, { id: 'desc' }],
        take: 8
      })
    ]);

    const { siteName, siteSubtitle } = settings;
    const description = defaultDescription(siteName, siteSubtitle);

    // 按分类把站点分组（只看主分类 categoryId；无效链接跳过）
    const sitesByCategory = new Map();
    const uncategorized = [];
    for (const s of sites) {
      if (!/^https?:\/\//i.test(String(s.url || '').trim())) continue;
      if (s.categoryId && categories.some((c) => c.id === s.categoryId)) {
        if (!sitesByCategory.has(s.categoryId)) sitesByCategory.set(s.categoryId, []);
        sitesByCategory.get(s.categoryId).push(s);
      } else {
        uncategorized.push(s);
      }
    }

    const groups = categories
      .filter((c) => (sitesByCategory.get(c.id) || []).length > 0)
      .map((c) => ({ name: c.name, sites: sitesByCategory.get(c.id) }));
    if (uncategorized.length) groups.push({ name: '未分类', sites: uncategorized });

    const renderGroup = (g) => `    <section class="site-group">
      <h3>${escapeHtml(g.name)}</h3>
      <div class="site-links">
${g.sites
  .map((s) => {
    const host = (() => {
      try {
        return new URL(s.url).hostname;
      } catch {
        return s.url;
      }
    })();
    return `        <a class="site-link" href="${escapeHtml(s.url)}" rel="noopener" target="_blank"><strong>${escapeHtml(s.title)}</strong><span>${escapeHtml(s.description || host)}</span></a>`;
  })
  .join('\n')}
      </div>
    </section>`;

    const body = `<section class="card hero">
    <h1>${escapeHtml(siteName)}</h1>
    ${siteSubtitle ? `<p>${escapeHtml(siteSubtitle)}</p>` : ''}
  </section>

  <h2 class="section-title">最新文章</h2>
  ${renderPostList(posts)}
  <p style="margin:12px 0 0"><a href="/blog">查看全部文章 →</a></p>

  <h2 class="section-title">网址导航</h2>
  ${groups.length ? groups.map(renderGroup).join('\n') : '<div class="card empty">暂无收录站点</div>'}`;

    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: siteName,
      url: `${SITE}/`,
      description,
      inLanguage: 'zh-CN'
    };

    const html = renderDocument(
      {
        siteName,
        title: siteName,
        description,
        canonical: `${SITE}/`,
        robots: 'index,follow',
        type: 'website',
        jsonLd
      },
      body
    );
    sendHtml(res, html, 200, 60);
  })
);

/* ============================================================
   博客列表（分页 / 分类 / 标签 / 搜索）
   ============================================================ */

function renderPaging(current, totalPages) {
  if (totalPages <= 1) return '';
  const pages = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) pages.push(i);
  } else {
    const start = Math.max(1, Math.min(current - 2, totalPages - 4));
    for (let i = start; i < start + 5; i++) pages.push(i);
  }
  const link = (n, label) =>
    n === current
      ? `<span class="current">${escapeHtml(label)}</span>`
      : `<a href="${n === 1 ? '/blog' : `/blog?page=${n}`}">${escapeHtml(label)}</a>`;
  const parts = [];
  if (current > 1) parts.push(`<a href="${current === 2 ? '/blog' : `/blog?page=${current - 1}`}">上一页</a>`);
  for (const p of pages) parts.push(link(p, String(p)));
  if (current < totalPages) parts.push(`<a href="/blog?page=${current + 1}">下一页</a>`);
  return `<nav class="paging" aria-label="分页">${parts.join('')}</nav>`;
}

router.get(
  '/blog',
  wrap(async (req, res) => {
    const settings = await getSiteSettings();
    const { siteName, siteSubtitle } = settings;

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const categorySlug = str(req.query.category, 40);
    const tag = str(req.query.tag, 30);
    const keyword = str(req.query.q ?? req.query.search, 50);
    const isFiltered = !!(categorySlug || tag || keyword);

    const where = { status: 'published', noindex: false };
    if (categorySlug) where.category = { slug: categorySlug };
    if (tag) where.tags = { contains: tag };
    if (keyword) {
      where.OR = [{ title: { contains: keyword } }, { summary: { contains: keyword } }, { tags: { contains: keyword } }];
    }

    const [total, posts, categories, grouped] = await Promise.all([
      prisma.blogPost.count({ where }),
      prisma.blogPost.findMany({
        where,
        include: { category: true },
        orderBy: [{ pinned: 'desc' }, { publishedAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * LIST_PAGE_SIZE,
        take: LIST_PAGE_SIZE
      }),
      prisma.blogCategory.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }),
      prisma.blogPost.groupBy({
        by: ['categoryId'],
        where: { status: 'published', noindex: false },
        _count: { _all: true }
      })
    ]);

    const countMap = new Map(grouped.map((g) => [g.categoryId, g._count._all]));
    const totalAll = grouped.reduce((sum, g) => sum + g._count._all, 0);
    const totalPages = Math.max(1, Math.ceil(total / LIST_PAGE_SIZE));
    const activeCategory = categories.find((c) => c.slug === categorySlug) || null;

    const heading = activeCategory
      ? `分类：${activeCategory.name}`
      : tag
        ? `标签：${tag}`
        : keyword
          ? `搜索：${keyword}`
          : '博客';
    const headingSuffix = !isFiltered && page > 1 ? ` - 第 ${page} 页` : '';

    const canonical = isFiltered
      ? `${SITE}/blog`
      : page > 1
        ? `${SITE}/blog?page=${page}`
        : `${SITE}/blog`;
    const robots = isFiltered ? 'noindex,follow' : 'index,follow';
    const description = isFiltered
      ? `${siteName} 博客文章筛选结果`
      : `${siteName} 博客频道，共 ${totalAll} 篇原创文章，涵盖技术笔记、AI 工具与实用攻略。`;

    const prevUrl = !isFiltered && page > 1 ? (page === 2 ? `${SITE}/blog` : `${SITE}/blog?page=${page - 1}`) : '';
    const nextUrl = !isFiltered && page < totalPages ? `${SITE}/blog?page=${page + 1}` : '';

    const catLinks = [
      `<a href="/blog"${!categorySlug ? ' class="active"' : ''}>全部 (${totalAll})</a>`,
      ...categories
        .filter((c) => countMap.get(c.id))
        .map(
          (c) =>
            `<a href="/blog?category=${encodeURIComponent(c.slug)}"${categorySlug === c.slug ? ' class="active"' : ''}>${escapeHtml(c.name)} (${countMap.get(c.id)})</a>`
        )
    ].join('');

    const body = `<nav class="crumbs"><a href="/">首页</a> › 博客</nav>
  <section class="card hero">
    <h1>${escapeHtml(heading)}${escapeHtml(headingSuffix)}</h1>
    <p>${isFiltered ? `共找到 ${total} 篇文章` : `共 ${totalAll} 篇文章`}${tag ? ` · 标签：${escapeHtml(tag)}` : ''}${keyword ? ` · 关键词：${escapeHtml(keyword)}` : ''}</p>
  </section>

  <nav class="nav-cats" aria-label="文章分类">${catLinks}</nav>
  ${renderPostList(posts)}
  ${isFiltered ? '<p style="margin-top:20px"><a href="/blog">清除筛选，查看全部文章 →</a></p>' : renderPaging(page, totalPages)}`;

    const jsonLd = [
      {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: pageTitle(siteName, '博客'),
        url: canonical,
        description,
        inLanguage: 'zh-CN'
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: '首页', item: `${SITE}/` },
          { '@type': 'ListItem', position: 2, name: '博客', item: `${SITE}/blog` }
        ]
      }
    ];

    const html = renderDocument(
      {
        siteName,
        title: pageTitle(siteName, `${heading}${headingSuffix}`),
        description,
        canonical,
        robots,
        type: 'website',
        prevUrl,
        nextUrl,
        jsonLd
      },
      body
    );
    sendHtml(res, html, 200, isFiltered ? 0 : 60);
  })
);

/* ============================================================
   文章详情
   ============================================================ */

router.get(
  '/blog/:slug',
  wrap(async (req, res) => {
    const settings = await getSiteSettings();
    const { siteName } = settings;

    const slug = str(req.params.slug, 120);
    if (!slug) return sendNotFound(res, siteName, '文章不存在或已被隐藏');

    const post = await prisma.blogPost.findFirst({
      where: { slug, status: 'published', noindex: false },
      include: { category: true }
    });
    if (!post) return sendNotFound(res, siteName, '文章不存在或已被隐藏');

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
      findRelatedPosts(post, 3).catch(() => [])
    ]);

    const summary = postSummary(post);
    const description = summary.length > 160 ? `${summary.slice(0, 160).trim()}…` : summary;
    const cover = absoluteUrl(post.cover);
    const biliUrl = /^https?:\/\//i.test(post.bilibiliUrl || '') ? post.bilibiliUrl : '';
    const biliCover = /^https?:\/\//i.test(post.bilibiliCover || '') ? post.bilibiliCover : '';
    const biliTitle = post.bilibiliTitle || '哔哩哔哩视频';
    const tags = readTags(post.tags);
    const canonical = `${SITE}/blog/${encodeURIComponent(post.slug)}`;
    const publishedISO = isoDate(post.publishedAt || post.createdAt);
    const modifiedISO = isoDate(post.updatedAt);
    const category = post.category || null;

    const body = `<nav class="crumbs">
    <a href="/">首页</a> › <a href="/blog">博客</a>${category ? ` › <a href="/blog?category=${encodeURIComponent(category.slug)}">${escapeHtml(category.name)}</a>` : ''} › <span>正文</span>
  </nav>
  <article class="card">
    <header class="article-head">
      <h1>${escapeHtml(post.title)}</h1>
      <div class="meta">
        ${category ? `<a class="pill" href="/blog?category=${encodeURIComponent(category.slug)}">${escapeHtml(category.name)}</a>` : ''}
        <time datetime="${escapeHtml(publishedISO)}">${escapeHtml(fmtDate(post.publishedAt || post.createdAt))}</time>
        <span>更新于 ${escapeHtml(fmtDate(post.updatedAt))}</span>
        ${post.readingTime ? `<span>约 ${post.readingTime} 分钟</span>` : ''}
        ${post.wordCount ? `<span>${post.wordCount} 字</span>` : ''}
      </div>
    </header>
    ${biliUrl ? `<a class="bili-card" href="${escapeHtml(biliUrl)}" rel="noopener" target="_blank">${biliCover ? `<img src="${escapeHtml(biliCover)}" alt="${escapeHtml(biliTitle)}" loading="lazy">` : ''}<span class="bili-info"><strong>哔哩哔哩 · ${escapeHtml(biliTitle)}</strong><em>点击前往 B 站观看原视频 →</em></span></a>` : ''}
    ${cover ? `<img class="article-cover" src="${escapeHtml(cover)}" alt="${escapeHtml(post.title)}">` : ''}
    <div class="article-body">
${renderMarkdown(post.content)}
    </div>
    ${
      tags.length
        ? `<div class="tags">${tags
            .map((t) => `<a class="pill" href="/blog?tag=${encodeURIComponent(t)}">#${escapeHtml(t)}</a>`)
            .join('')}</div>`
        : ''
    }
  </article>
  ${
    prev || next
      ? `<nav class="pager">
    ${prev ? `<a href="/blog/${encodeURIComponent(prev.slug)}"><span>上一篇</span><strong>${escapeHtml(prev.title)}</strong></a>` : ''}
    ${next ? `<a href="/blog/${encodeURIComponent(next.slug)}"><span>下一篇</span><strong>${escapeHtml(next.title)}</strong></a>` : ''}
  </nav>`
      : ''
  }
  ${
    relatedPosts.length
      ? `<section class="related">
    <h2>相关文章</h2>
    <ul>${relatedPosts
      .map(
        (r) =>
          `<li><a href="/blog/${encodeURIComponent(r.slug)}">${escapeHtml(r.title)}</a>${
            r.category ? `<span class="pill">${escapeHtml(r.category.name)}</span>` : ''
          }</li>`
      )
      .join('')}</ul>
  </section>`
      : ''
  }
  <p style="margin:20px 0 0"><a href="/blog">← 返回博客列表</a></p>`;

    const jsonLd = [
      {
        '@context': 'https://schema.org',
        '@type': 'BlogPosting',
        headline: post.title.slice(0, 110),
        description,
        image: cover ? [cover] : undefined,
        datePublished: publishedISO,
        dateModified: modifiedISO,
        author: { '@type': 'Organization', name: siteName, url: `${SITE}/` },
        publisher: { '@type': 'Organization', name: siteName, url: `${SITE}/` },
        mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
        url: canonical,
        articleSection: category?.name || undefined,
        keywords: tags.length ? tags.join(',') : undefined,
        wordCount: post.wordCount || undefined,
        inLanguage: 'zh-CN'
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: '首页', item: `${SITE}/` },
          { '@type': 'ListItem', position: 2, name: '博客', item: `${SITE}/blog` },
          { '@type': 'ListItem', position: 3, name: post.title, item: canonical }
        ]
      }
    ];

    const html = renderDocument(
      {
        siteName,
        title: pageTitle(siteName, post.title),
        description,
        canonical,
        robots: 'index,follow',
        image: cover,
        type: 'article',
        publishedTime: publishedISO,
        modifiedTime: modifiedISO,
        section: category?.name || '',
        tags,
        jsonLd
      },
      body
    );
    sendHtml(res, html, 200, 60);
  })
);

/* ============================================================
   相册（列表 / 详情）
   ============================================================ */

router.get(
  '/albums',
  wrap(async (req, res) => {
    const settings = await getSiteSettings();
    const { siteName } = settings;
    const [albums, cfg] = await Promise.all([
      prisma.album.findMany({
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        include: { _count: { select: { photos: true } } }
      }),
      readCosConfig()
    ]);

    const coverOf = (a) => (a.coverKey && cfg.configured ? buildUrl(cfg, a.coverKey) : a.cover || '');

    const list = albums.length
      ? `<div class="post-list">\n${albums
          .map((a) => {
            const cover = coverOf(a);
            return `    <a class="album-card" href="/albums/${a.id}" style="text-decoration:none;color:inherit">
      ${cover ? `<img src="${escapeHtml(cover)}" alt="${escapeHtml(a.name)}" loading="lazy">` : ''}
      <div>
        <h3 style="margin:0 0 6px;font-size:18px">${escapeHtml(a.name)}</h3>
        ${a.desc ? `<p style="margin:0 0 8px;color:#4e5969;font-size:14px">${escapeHtml(a.desc)}</p>` : ''}
        <div class="meta">${a.city ? `<span>${escapeHtml(a.city)}</span>` : ''}<span>${a._count.photos} 张照片</span><span>${escapeHtml(fmtDate(a.createdAt))}</span></div>
      </div>
    </a>`;
          })
          .join('\n')}\n  </div>`
      : '<div class="card empty">暂无相册</div>';

    const body = `<nav class="crumbs"><a href="/">首页</a> › 相册</nav>
  <section class="card hero">
    <h1>相册</h1>
    <p>共 ${albums.length} 个相册，记录旅途与生活。</p>
  </section>
  <div style="height:18px"></div>
  ${list}`;

    const description = `${siteName} 相册，共 ${albums.length} 个相册，记录旅途与生活的照片集。`;
    const html = renderDocument(
      {
        siteName,
        title: pageTitle(siteName, '相册'),
        description,
        canonical: `${SITE}/albums`,
        robots: 'index,follow',
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: '首页', item: `${SITE}/` },
            { '@type': 'ListItem', position: 2, name: '相册', item: `${SITE}/albums` }
          ]
        }
      },
      body
    );
    sendHtml(res, html, 200, 60);
  })
);

router.get(
  '/albums/:id',
  wrap(async (req, res) => {
    const settings = await getSiteSettings();
    const { siteName } = settings;

    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return sendNotFound(res, siteName, '相册不存在');

    const [album, cfg] = await Promise.all([
      prisma.album.findUnique({
        where: { id },
        include: { photos: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] } }
      }),
      readCosConfig()
    ]);
    if (!album) return sendNotFound(res, siteName, '相册不存在');

    const cover = album.coverKey && cfg.configured ? buildUrl(cfg, album.coverKey) : album.cover || '';
    const photos = album.photos.map((p) => ({
      id: p.id,
      url: p.key && cfg.configured ? buildUrl(cfg, p.key) : p.url,
      title: p.title || ''
    }));

    const gallery = photos.length
      ? `<div class="gallery">\n${photos
          .map(
            (p) =>
              `    <figure><img src="${escapeHtml(absoluteUrl(p.url))}" alt="${escapeHtml(p.title || album.name)}" loading="lazy"><figcaption>${escapeHtml(p.title || album.name)}</figcaption></figure>`
          )
          .join('\n')}\n  </div>`
      : '<div class="card empty">相册里还没有照片</div>';

    const body = `<nav class="crumbs"><a href="/">首页</a> › <a href="/albums">相册</a> › <span>${escapeHtml(album.name)}</span></nav>
  <section class="card hero">
    <h1>${escapeHtml(album.name)}</h1>
    ${album.desc ? `<p>${escapeHtml(album.desc)}</p>` : ''}
    <div class="meta" style="margin-top:10px">
      ${album.city ? `<span>${escapeHtml(album.city)}</span>` : ''}
      <span>${photos.length} 张照片</span>
      <span>${escapeHtml(fmtDate(album.createdAt))}</span>
    </div>
  </section>
  <div style="height:18px"></div>
  ${gallery}
  <p style="margin:20px 0 0"><a href="/albums">← 返回相册列表</a></p>`;

    const canonical = `${SITE}/albums/${album.id}`;
    const description = album.desc || `${siteName} 相册「${album.name}」，共 ${photos.length} 张照片。`;
    const html = renderDocument(
      {
        siteName,
        title: pageTitle(siteName, `${album.name} - 相册`),
        description,
        canonical,
        robots: 'index,follow',
        image: absoluteUrl(cover),
        type: 'article',
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: '首页', item: `${SITE}/` },
            { '@type': 'ListItem', position: 2, name: '相册', item: `${SITE}/albums` },
            { '@type': 'ListItem', position: 3, name: album.name, item: canonical }
          ]
        }
      },
      body
    );
    sendHtml(res, html, 200, 60);
  })
);

/* ============================================================
   专业软件下载（列表 + 详情，独立于网址导航）
   ============================================================ */

function isHttpUrl(value) {
  try {
    const u = new URL(String(value || '').trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function renderSoftTiles(items) {
  return `<div class="soft-grid">\n${items
    .map(
      (it) =>
        `    <a class="soft-tile" href="/software/${it.id}" title="${escapeHtml(it.description || it.name)}"><strong>${escapeHtml(it.name)}</strong>${it.description ? `<span>${escapeHtml(it.description)}</span>` : ''}</a>`
    )
    .join('\n')}\n  </div>`;
}

router.get(
  '/software',
  wrap(async (req, res) => {
    const settings = await getSiteSettings();
    const { siteName } = settings;
    const [categories, items] = await Promise.all([
      prisma.softwareCategory.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }),
      prisma.software.findMany({ where: { hidden: false }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] })
    ]);

    const knownIds = new Set(categories.map((c) => c.id));
    const byCat = new Map();
    const uncategorized = [];
    for (const it of items) {
      if (it.categoryId != null && knownIds.has(it.categoryId)) {
        if (!byCat.has(it.categoryId)) byCat.set(it.categoryId, []);
        byCat.get(it.categoryId).push(it);
      } else {
        uncategorized.push(it);
      }
    }

    const sections = [];
    for (const cat of categories) {
      const list = byCat.get(cat.id) || [];
      if (!list.length) continue;
      sections.push(`<section class="soft-group">
      <h3>${escapeHtml(cat.name)} (${list.length})</h3>
      ${cat.desc ? `<p class="soft-group-desc">${escapeHtml(cat.desc)}</p>` : ''}
      ${renderSoftTiles(list)}
    </section>`);
    }
    if (uncategorized.length) {
      sections.push(`<section class="soft-group">
      <h3>未分类 (${uncategorized.length})</h3>
      ${renderSoftTiles(uncategorized)}
    </section>`);
    }

    const body = `<nav class="crumbs"><a href="/">首页</a> › 专业软件下载</nav>
  <section class="card hero">
    <h1>专业软件下载</h1>
    <p>按分类浏览，点击方块查看夸克网盘下载链接${items.length ? `，共 ${items.length} 个软件` : ''}。</p>
  </section>
  <div style="height:18px"></div>
  ${sections.length ? sections.join('\n') : '<div class="card empty">还没有添加软件，稍后再来看看</div>'}`;

    const description = `${siteName} 专业软件下载，按分类收录 ${items.length} 款专业软件，点击查看夸克网盘分享链接。`;
    const html = renderDocument(
      {
        siteName,
        title: pageTitle(siteName, '专业软件下载'),
        description,
        canonical: `${SITE}/software`,
        robots: 'index,follow',
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: '首页', item: `${SITE}/` },
            { '@type': 'ListItem', position: 2, name: '专业软件下载', item: `${SITE}/software` }
          ]
        }
      },
      body
    );
    sendHtml(res, html, 200, 60);
  })
);

router.get(
  '/software/:id',
  wrap(async (req, res) => {
    const settings = await getSiteSettings();
    const { siteName } = settings;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return sendNotFound(res, siteName, '软件不存在或已下架');

    const item = await prisma.software.findFirst({
      where: { id, hidden: false },
      include: {
        category: true,
        links: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }
      }
    });
    if (!item) return sendNotFound(res, siteName, '软件不存在或已下架');

    const links = (item.links || []).filter((l) => isHttpUrl(l.url));
    const linkRows = links.length
      ? `<div class="dl-list">\n${links
          .map((l) => {
            const title = l.version || item.name;
            return `    <a class="dl-row" href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer"><span><strong>${escapeHtml(title)}</strong><em>夸克网盘分享链接</em></span><b>夸克网盘下载 →</b></a>`;
          })
          .join('\n')}\n  </div>`
      : '<div class="card empty">暂无下载链接，稍后再来看看</div>';

    const body = `<nav class="crumbs"><a href="/">首页</a> › <a href="/software">专业软件下载</a> › <span>${escapeHtml(item.name)}</span></nav>
  <section class="card hero">
    <h1>${escapeHtml(item.name)}</h1>
    ${item.category ? `<p class="pill" style="display:inline-block;margin-bottom:8px">${escapeHtml(item.category.name)}</p>` : ''}
    ${item.description ? `<p style="white-space:pre-line">${escapeHtml(item.description)}</p>` : ''}
  </section>
  <h2 class="section-title">夸克网盘下载</h2>
  <p style="margin:0 0 14px;color:#86909c;font-size:13px">以下均为夸克网盘分享链接，点击后将跳转到夸克网盘页面，保存到自己的网盘后即可下载。</p>
  ${linkRows}
  <p style="margin:20px 0 0"><a href="/software">← 返回专业软件下载</a></p>`;

    const desc = (item.description || `${item.name} 夸克网盘分享链接，点击前往下载。`).replace(/\s+/g, ' ').trim().slice(0, 130);
    const html = renderDocument(
      {
        siteName,
        title: pageTitle(siteName, `${item.name} 夸克网盘下载`),
        description: desc,
        canonical: `${SITE}/software/${item.id}`,
        robots: 'index,follow'
      },
      body
    );
    sendHtml(res, html, 200, 60);
  })
);

/* ============================================================
   兜底：其余路径（/admin、/login、不存在的地址）一律 404
   ============================================================ */

router.use((req, res) => {
  sendNotFound(res, 'TabHub 导航', '页面不存在或已被移除');
});

export default router;
