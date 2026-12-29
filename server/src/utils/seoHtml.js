import { config } from '../config.js';

/**
 * 给搜索引擎爬虫（百度 / 谷歌 / Bing 等不执行或不依赖 JS 渲染的抓取）直出的 HTML 模板。
 * 纯服务端拼接、无任何前端依赖；样式内联，单页自包含。
 * 注意：所有来自数据库的文本字段都必须先经过 escapeHtml 再拼进 HTML。
 */

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** 站点标题拼装：`文章标题 - 站点名` */
export function pageTitle(siteName, text) {
  return text ? `${text} - ${siteName}` : siteName;
}

function jsonLdScripts(items) {
  const list = (Array.isArray(items) ? items : [items]).filter(Boolean);
  return list
    .map((item) => {
      // 转义 < 防止正文里出现 </script> 截断脚本块
      const json = JSON.stringify(item).replace(/</g, '\\u003c');
      return `<script type="application/ld+json">${json}</script>`;
    })
    .join('\n  ');
}

const BASE_CSS = `
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:#f6f7f9;color:#1f2430;font:16px/1.75 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif}
a{color:#165dff;text-decoration:none}
a:hover{text-decoration:underline}
img{max-width:100%}
.wrap{max-width:860px;margin:0 auto;padding:0 20px}
.site-header{background:#fff;border-bottom:1px solid #e5e6eb}
.site-header .wrap{display:flex;align-items:center;justify-content:space-between;gap:16px;height:60px}
.site-title{font-size:18px;font-weight:600;color:#1d2129;white-space:nowrap}
.site-nav{display:flex;gap:18px;font-size:14px}
.site-nav a{color:#4e5969}
.site-nav a:hover{color:#165dff;text-decoration:none}
main.wrap{padding-top:28px;padding-bottom:44px}
.card{background:#fff;border:1px solid #e5e6eb;border-radius:10px;padding:24px}
.hero{margin-bottom:22px}
.hero h1{margin:0 0 8px;font-size:27px;line-height:1.35}
.hero p{margin:0;color:#4e5969}
.section-title{font-size:20px;line-height:1.4;margin:32px 0 14px;padding-bottom:8px;border-bottom:1px solid #e5e6eb}
.post-list{list-style:none;margin:0;padding:0;display:grid;gap:14px}
.post-item{display:flex;gap:16px;background:#fff;border:1px solid #e5e6eb;border-radius:10px;padding:16px}
.post-item .thumb{width:150px;height:94px;object-fit:cover;border-radius:8px;flex:none;background:#eef1f6}
.post-item .body{min-width:0}
.post-item h3{margin:0 0 6px;font-size:17px;line-height:1.45}
.post-item h3 a{color:#1d2129}
.post-item h3 a:hover{color:#165dff}
.post-item p{margin:0 0 8px;color:#4e5969;font-size:14px}
.meta{color:#86909c;font-size:13px;display:flex;flex-wrap:wrap;gap:4px 14px;align-items:center}
.pill{display:inline-block;padding:1px 9px;border-radius:999px;background:#e8f0ff;color:#165dff;font-size:12px;line-height:1.7}
.crumbs{font-size:13px;color:#86909c;margin-bottom:14px}
.crumbs a{color:#4e5969}
.article-head h1{margin:0 0 12px;font-size:28px;line-height:1.4}
.article-cover{display:block;width:100%;max-height:420px;object-fit:cover;border-radius:10px;margin:18px 0 0}
.bili-card{display:flex;gap:14px;align-items:center;margin:18px 0 0;padding:12px;border-radius:10px;background:#fff;border:1px solid rgba(251,114,153,.5);text-decoration:none;color:#1d2129}
.bili-card:hover{border-color:#fb7299;text-decoration:none}
.bili-card img{width:150px;height:88px;object-fit:cover;border-radius:8px;flex:none;background:linear-gradient(135deg,#fb7299,#23ade5)}
.bili-info{min-width:0}
.bili-info strong{display:block;font-size:15px;line-height:1.5;font-weight:600}
.bili-info em{display:block;margin-top:6px;font-style:normal;font-size:13px;color:#fb7299}
.article-body{margin-top:24px;font-size:16px;word-break:break-word}
.article-body h2{margin:30px 0 12px;font-size:22px;line-height:1.45;padding-bottom:6px;border-bottom:1px solid #eef0f3}
.article-body h3{margin:24px 0 10px;font-size:19px;line-height:1.45}
.article-body h4{margin:20px 0 8px;font-size:17px}
.article-body p{margin:0 0 16px}
.article-body img{display:block;margin:16px auto;border-radius:8px}
.article-body pre{background:#0f172a;color:#e2e8f0;padding:16px;border-radius:8px;overflow:auto;font-size:14px;line-height:1.6}
.article-body code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.92em;background:#f1f3f6;padding:2px 5px;border-radius:4px}
.article-body pre code{background:transparent;padding:0}
.article-body blockquote{margin:16px 0;padding:10px 16px;border-left:4px solid #165dff;background:#f4f7ff;color:#4e5969;border-radius:0 8px 8px 0}
.article-body blockquote p:last-child{margin-bottom:0}
.article-body table{display:block;width:100%;border-collapse:collapse;margin:16px 0;font-size:14px;overflow-x:auto}
.article-body th,.article-body td{border:1px solid #e5e6eb;padding:8px 10px;text-align:left}
.article-body th{background:#f7f8fa}
.article-body ul,.article-body ol{margin:0 0 16px;padding-left:24px}
.article-body li{margin:4px 0}
.article-body hr{border:0;border-top:1px solid #e5e6eb;margin:24px 0}
.tags{margin-top:26px;display:flex;flex-wrap:wrap;gap:8px}
.pager{display:flex;flex-wrap:wrap;gap:12px;margin-top:26px}
.pager a{flex:1 1 240px;background:#fff;border:1px solid #e5e6eb;border-radius:10px;padding:12px 16px}
.pager a span{display:block;font-size:12px;color:#86909c;margin-bottom:2px}
.pager a strong{font-weight:500;color:#1d2129}
.paging{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:26px}
.paging a,.paging span{min-width:38px;text-align:center;padding:6px 12px;border-radius:8px;border:1px solid #e5e6eb;background:#fff;color:#4e5969;font-size:14px}
.paging .current{background:#165dff;border-color:#165dff;color:#fff}
.nav-cats{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:18px}
.nav-cats a{padding:4px 12px;border-radius:999px;background:#fff;border:1px solid #e5e6eb;color:#4e5969;font-size:13px}
.nav-cats a.active{background:#165dff;border-color:#165dff;color:#fff}
.site-group{margin-bottom:22px}
.site-group h3{font-size:17px;margin:0 0 10px}
.site-links{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px}
.site-link{display:block;background:#fff;border:1px solid #e5e6eb;border-radius:8px;padding:10px 12px}
.site-link:hover{border-color:#165dff;text-decoration:none}
.site-link strong{display:block;color:#1d2129;font-size:15px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.site-link span{display:block;color:#86909c;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}
.gallery figure{margin:0;background:#fff;border:1px solid #e5e6eb;border-radius:8px;overflow:hidden}
.gallery img{display:block;width:100%;height:170px;object-fit:cover}
.gallery figcaption{padding:8px 10px;font-size:13px;color:#4e5969}
.album-card{display:flex;gap:16px;background:#fff;border:1px solid #e5e6eb;border-radius:10px;padding:16px}
.album-card img{width:180px;height:112px;object-fit:cover;border-radius:8px;flex:none}
.soft-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(158px,1fr));gap:14px}
.soft-group{margin-bottom:26px}
.soft-group h3{font-size:18px;margin:0 0 6px}
.soft-group-desc{margin:0 0 10px;color:#86909c;font-size:13px;line-height:1.6;white-space:pre-line}
.soft-tile{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;aspect-ratio:1/1;padding:12px 10px;background:#fff;border:1px solid #e5e6eb;border-radius:16px;text-align:center;overflow:hidden}
.soft-tile:hover{border-color:#165dff;text-decoration:none;box-shadow:0 8px 20px rgba(22,93,255,.12)}
.soft-tile strong{font-size:14px;line-height:1.35;font-weight:600;color:#1d2129;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word}
.soft-tile span{max-width:100%;font-size:12px;color:#86909c;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dl-list{display:grid;gap:12px}
.dl-row{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:14px 16px;background:#fff;border:1px solid #e5e6eb;border-radius:12px}
.dl-row:hover{border-color:#165dff;text-decoration:none;box-shadow:0 8px 20px rgba(22,93,255,.1)}
.dl-row span{min-width:0}
.dl-row strong{display:block;font-size:15px;color:#1d2129;word-break:break-word}
.dl-row em{display:block;margin-top:3px;font-style:normal;font-size:12px;color:#86909c}
.dl-row b{flex:none;padding:8px 14px;border-radius:999px;font-size:13px;font-weight:600;color:#fff;background:linear-gradient(135deg,#3b82f6,#6366f1);white-space:nowrap}
@media (max-width:640px){.soft-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.soft-tile{padding:8px 6px;border-radius:12px}.soft-tile strong{font-size:12px}.dl-row{flex-direction:column;align-items:stretch}.dl-row b{text-align:center}}
.empty{color:#86909c;text-align:center;padding:36px 0}
.site-footer{color:#86909c;font-size:13px;text-align:center;padding:0 20px 40px}
@media (max-width:640px){.post-item .thumb{width:104px;height:72px}.article-head h1{font-size:23px}.hero h1{font-size:23px}.site-header .wrap{height:54px}.album-card img{width:120px;height:80px}}
.related{margin-top:18px;padding:16px 18px;border-radius:12px;background:#fff;border:1px solid #e2e8f0}
.related h2{margin:0 0 8px;font-size:16px;color:#1e293b}
.related ul{margin:0;padding-left:20px}
.related li{margin:7px 0;line-height:1.65;color:#334155}
.related li a{color:#1d4ed8;text-decoration:none}
.related li a:hover{text-decoration:underline}
.related .pill{margin-left:6px;font-size:12px;color:#64748b;background:#f1f5f9;border-radius:999px;padding:1px 8px}
`.trim();

/**
 * 渲染完整 HTML 文档。
 * @param {object} opts
 * @param {string} opts.siteName 站点名
 * @param {string} opts.title 完整 <title>
 * @param {string} [opts.description]
 * @param {string} [opts.canonical] 绝对 URL
 * @param {string} [opts.robots]
 * @param {string} [opts.image] 绝对 URL
 * @param {'website'|'article'} [opts.type]
 * @param {string} [opts.publishedTime] ISO
 * @param {string} [opts.modifiedTime] ISO
 * @param {string} [opts.section] 分类名
 * @param {string[]} [opts.tags]
 * @param {string} [opts.prevUrl]
 * @param {string} [opts.nextUrl]
 * @param {object|object[]} [opts.jsonLd]
 * @param {string} bodyHtml
 */
export function renderDocument(opts, bodyHtml) {
  const {
    siteName = config.siteUrl.replace(/^https?:\/\//, ''),
    title,
    description = '',
    canonical = '',
    robots = 'index,follow',
    image = '',
    type = 'website',
    publishedTime = '',
    modifiedTime = '',
    section = '',
    tags = [],
    prevUrl = '',
    nextUrl = '',
    jsonLd = []
  } = opts || {};

  const head = [];
  head.push(`<meta charset="UTF-8">`);
  head.push(`<meta name="viewport" content="width=device-width, initial-scale=1.0">`);
  head.push(`<title>${escapeHtml(title || siteName)}</title>`);
  if (description) {
    head.push(`<meta name="description" content="${escapeHtml(description)}">`);
  }
  head.push(`<meta name="robots" content="${escapeHtml(robots)}">`);
  if (canonical) {
    head.push(`<link rel="canonical" href="${escapeHtml(canonical)}">`);
    head.push(`<meta property="og:url" content="${escapeHtml(canonical)}">`);
  }
  if (prevUrl) head.push(`<link rel="prev" href="${escapeHtml(prevUrl)}">`);
  if (nextUrl) head.push(`<link rel="next" href="${escapeHtml(nextUrl)}">`);
  head.push(`<link rel="icon" type="image/png" href="/favicon.png">`);
  head.push(`<meta name="theme-color" content="#165dff">`);
  head.push(`<meta property="og:site_name" content="${escapeHtml(siteName)}">`);
  head.push(`<meta property="og:locale" content="zh_CN">`);
  head.push(`<meta property="og:type" content="${escapeHtml(type)}">`);
  head.push(`<meta property="og:title" content="${escapeHtml(title || siteName)}">`);
  if (description) head.push(`<meta property="og:description" content="${escapeHtml(description)}">`);
  if (image) {
    head.push(`<meta property="og:image" content="${escapeHtml(image)}">`);
    head.push(`<meta name="twitter:card" content="summary_large_image">`);
  } else {
    head.push(`<meta name="twitter:card" content="summary">`);
  }
  head.push(`<meta name="twitter:title" content="${escapeHtml(title || siteName)}">`);
  if (description) head.push(`<meta name="twitter:description" content="${escapeHtml(description)}">`);
  if (image) head.push(`<meta name="twitter:image" content="${escapeHtml(image)}">`);
  if (type === 'article') {
    if (publishedTime) head.push(`<meta property="article:published_time" content="${escapeHtml(publishedTime)}">`);
    if (modifiedTime) head.push(`<meta property="article:modified_time" content="${escapeHtml(modifiedTime)}">`);
    if (section) head.push(`<meta property="article:section" content="${escapeHtml(section)}">`);
    for (const t of tags || []) {
      head.push(`<meta property="article:tag" content="${escapeHtml(t)}">`);
    }
  }
  const ld = jsonLdScripts(jsonLd);
  if (ld) head.push(ld);

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  ${head.join('\n  ')}
  <style>
${BASE_CSS}
  </style>
</head>
<body>
  <header class="site-header">
    <div class="wrap">
      <a class="site-title" href="/">${escapeHtml(siteName)}</a>
      <nav class="site-nav">
        <a href="/">首页</a>
        <a href="/blog">博客</a>
        <a href="/albums">相册</a>
        <a href="/software">专业软件下载</a>
      </nav>
    </div>
  </header>
  <main class="wrap">
${bodyHtml}
  </main>
  <footer class="site-footer">
    © ${new Date().getFullYear()} ${escapeHtml(siteName)} · <a href="/sitemap.xml">站点地图</a>
  </footer>
</body>
</html>
`;
}
