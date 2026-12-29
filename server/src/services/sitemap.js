import { absoluteUrl } from '../utils/url.js';

export function xmlEscape(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * 收集需要被搜索引擎收录的 URL（与前台展示、sitemap 完全一致）：
 * - 首页、博客列表、相册列表
 * - 所有已发布且未隐藏（noindex=false）的文章
 * - 所有相册详情
 * 筛选/搜索等带参数页面不进 sitemap。
 */
export async function collectSitemapEntries(prisma) {
  const [posts, albums] = await Promise.all([
    prisma.blogPost.findMany({
      where: { status: 'published', noindex: false },
      select: { slug: true, updatedAt: true },
      orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }]
    }),
    prisma.album.findMany({
      select: { id: true, updatedAt: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }]
    })
  ]);

  const latest = (list) => list.reduce((max, item) => (item.updatedAt > max ? item.updatedAt : max), null);
  const latestPost = latest(posts) || new Date();
  const latestAlbum = latest(albums);

  // 专业软件下载页 + 软件详情（独立于网址导航）
  const softwareList = await prisma.software.findMany({
    where: { hidden: false },
    select: { id: true, updatedAt: true },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }]
  });
  const latestSoftware = latest(softwareList);

  const entries = [
    { loc: absoluteUrl('/'), lastmod: latestPost, changefreq: 'daily', priority: '1.0' },
    { loc: absoluteUrl('/blog'), lastmod: latestPost, changefreq: 'daily', priority: '0.9' }
  ];
  entries.push({
    loc: absoluteUrl('/software'),
    lastmod: latestSoftware || latestPost,
    changefreq: 'weekly',
    priority: '0.6'
  });
  for (const s of softwareList) {
    entries.push({
      loc: absoluteUrl(`/software/${s.id}`),
      lastmod: s.updatedAt,
      changefreq: 'weekly',
      priority: '0.5'
    });
  }
  for (const p of posts) {
    entries.push({
      loc: absoluteUrl(`/blog/${encodeURIComponent(p.slug)}`),
      lastmod: p.updatedAt,
      changefreq: 'monthly',
      priority: '0.8'
    });
  }
  entries.push({
    loc: absoluteUrl('/albums'),
    lastmod: latestAlbum || latestPost,
    changefreq: 'weekly',
    priority: '0.5'
  });
  for (const a of albums) {
    entries.push({
      loc: absoluteUrl(`/albums/${a.id}`),
      lastmod: a.updatedAt,
      changefreq: 'monthly',
      priority: '0.4'
    });
  }
  return entries;
}

export function renderSitemapXml(entries) {
  const rows = entries.map((e) => {
    const parts = [`<loc>${xmlEscape(e.loc)}</loc>`];
    if (e.lastmod) parts.push(`<lastmod>${new Date(e.lastmod).toISOString()}</lastmod>`);
    if (e.changefreq) parts.push(`<changefreq>${e.changefreq}</changefreq>`);
    if (e.priority) parts.push(`<priority>${e.priority}</priority>`);
    return `  <url>${parts.join('')}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join('\n')}\n</urlset>\n`;
}
