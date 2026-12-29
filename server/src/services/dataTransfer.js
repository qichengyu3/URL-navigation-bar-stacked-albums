import { prisma } from '../db.js';

/**
 * 统一的数据进出通道（v2.0 全量格式，100% 向下兼容 v1.0 / v1.1 备份）。
 *
 * - normalizeImportPayload：把任意来源（用户上传的 JSON / 服务端备份文件）
 *   归一化成可以安全落库的结构，任何一条不合法就整体拒绝。
 * - replaceAllData：清库 + 写入，必须运行在事务里。
 * - collectExportData：导出当前全量数据，格式与导入完全兼容（可闭环复用）。
 */
export { prisma };

export const SENSITIVE_SETTING_KEYS = new Set([
  'cos.secretId',
  'cos.secretKey',
  'cos.bucket',
  'cos.region',
  'cos.cdnDomain'
]);

function toDate(v) {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

function parseCategoryIdList(raw) {
  if (Array.isArray(raw)) {
    return raw.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n > 0);
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n > 0);
      }
    } catch {
      return [];
    }
  }
  return [];
}

/**
 * 归一化导入数据。
 * 返回 { categories, sites, blogCategories?, blogPosts?, albums?, softwareCategories?, softwares?, settings?, clickLogs? } 或 { error }。
 */
export function normalizeImportPayload(payload) {
  const { categories, sites } = payload || {};

  if (!Array.isArray(categories)) {
    return { error: 'Invalid import data: categories must be an array' };
  }
  if (!Array.isArray(sites)) {
    return { error: 'Invalid import data: sites must be an array' };
  }

  // 博客数据（v1.1 起）：旧版备份/导入没有这两个字段 → 恢复时不改动现有博客数据
  const hasBlogData = !!(payload && (payload.blogCategories !== undefined || payload.blogPosts !== undefined));
  const rawBlogCategories = payload?.blogCategories ?? [];
  const rawBlogPosts = payload?.blogPosts ?? [];
  if (hasBlogData) {
    if (!Array.isArray(rawBlogCategories)) {
      return { error: 'Invalid import data: blogCategories must be an array' };
    }
    if (!Array.isArray(rawBlogPosts)) {
      return { error: 'Invalid import data: blogPosts must be an array' };
    }
  }

  // 相册数据（v2.0 起）
  const hasAlbums = !!(payload && payload.albums !== undefined);
  if (hasAlbums && !Array.isArray(payload.albums)) {
    return { error: 'Invalid import data: albums must be an array' };
  }

  // 专业软件下载数据（v2.0 起）
  const hasSoftware = !!(payload && (payload.softwareCategories !== undefined || payload.softwares !== undefined));
  const rawSoftwareCategories = payload?.softwareCategories ?? [];
  const rawSoftwares = payload?.softwares ?? [];
  if (hasSoftware) {
    if (!Array.isArray(rawSoftwareCategories)) {
      return { error: 'Invalid import data: softwareCategories must be an array' };
    }
    if (!Array.isArray(rawSoftwares)) {
      return { error: 'Invalid import data: softwares must be an array' };
    }
  }

  // 站点设置（v2.0 起，自动剔除敏感 COS 密钥项）
  const hasSettings = !!(payload && payload.settings !== undefined);
  if (hasSettings && !Array.isArray(payload.settings) && (typeof payload.settings !== 'object' || payload.settings === null)) {
    return { error: 'Invalid import data: settings must be an array or object' };
  }

  // 点击明细日志（v2.0 起）
  const hasClickLogs = !!(payload && payload.clickLogs !== undefined);
  if (hasClickLogs && !Array.isArray(payload.clickLogs)) {
    return { error: 'Invalid import data: clickLogs must be an array' };
  }

  // 软件点击明细日志（v2.0 起）
  const hasSoftwareClickLogs = !!(payload && payload.softwareClickLogs !== undefined);
  if (hasSoftwareClickLogs && !Array.isArray(payload.softwareClickLogs)) {
    return { error: 'Invalid import data: softwareClickLogs must be an array' };
  }

  // 访问日志与操作审计日志（v2.1 起；旧版备份不含时保持现有数据不变）
  const hasVisitLogs = !!(payload && payload.visitLogs !== undefined);
  if (hasVisitLogs && !Array.isArray(payload.visitLogs)) {
    return { error: 'Invalid import data: visitLogs must be an array' };
  }
  const hasAuditLogs = !!(payload && payload.auditLogs !== undefined);
  if (hasAuditLogs && !Array.isArray(payload.auditLogs)) {
    return { error: 'Invalid import data: auditLogs must be an array' };
  }

  const normalizedCategories = [];
  const categoryIdSet = new Set();
  const slugSet = new Set();

  for (const cat of categories) {
    if (!cat || typeof cat.name !== 'string' || !cat.name.trim()) {
      return { error: 'Invalid import data: category missing name' };
    }
    const slug = String(cat.slug || cat.name.toLowerCase().replace(/\s+/g, '-')).trim();
    if (!slug) {
      return { error: 'Invalid import data: category slug is empty' };
    }
    if (slugSet.has(slug)) {
      return { error: `Invalid import data: duplicated category slug "${slug}"` };
    }
    slugSet.add(slug);

    const id = Number.isInteger(cat.id) ? cat.id : undefined;
    if (id !== undefined) {
      if (categoryIdSet.has(id)) {
        return { error: `Invalid import data: duplicated category id ${id}` };
      }
      categoryIdSet.add(id);
    }

    normalizedCategories.push({
      id,
      name: cat.name.trim(),
      slug,
      parentId: Number.isInteger(cat.parentId) ? cat.parentId : null,
      sortOrder: Number.isInteger(cat.sortOrder) ? cat.sortOrder : 0
    });
  }

  // 成环检测：分类层级一旦成环，前台构建分类树会死循环
  const byId = new Map(normalizedCategories.filter((c) => c.id !== undefined).map((c) => [c.id, c]));
  for (const cat of byId.values()) {
    const seen = new Set([cat.id]);
    let cursor = cat.parentId;
    while (cursor !== null) {
      if (seen.has(cursor)) {
        return { error: `Invalid import data: category hierarchy contains a cycle at id ${cursor}` };
      }
      seen.add(cursor);
      const parent = byId.get(cursor);
      if (!parent) break;
      cursor = parent.parentId;
    }
  }

  const normalizedSites = [];
  const urlSet = new Set();

  for (const site of sites) {
    if (!site || typeof site.title !== 'string' || !site.title.trim()) {
      return { error: 'Invalid import data: site missing title' };
    }
    if (typeof site.url !== 'string' || !site.url.trim()) {
      return { error: `Invalid import data: site "${site.title}" missing url` };
    }

    // URL 必须合法且为 http/https，避免导入 javascript: 等危险协议
    let parsedUrl;
    try {
      parsedUrl = new URL(site.url.trim());
    } catch {
      return { error: `Invalid import data: invalid url "${site.url}"` };
    }
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      return { error: `Invalid import data: url protocol not allowed "${site.url}"` };
    }

    // 保留 trim 后的原始合法 http(s) 字符串（与 SQLite @unique 精确口径一致），
    // 避免存量库中同时存在 https://a.com 与 https://a.com/ 时被 URL.toString() 归一化冲突导致无法恢复
    const url = site.url.trim();
    if (urlSet.has(url)) {
      return { error: `Invalid import data: duplicated url "${url}"` };
    }
    urlSet.add(url);

    const parsedCatIds = parseCategoryIdList(site.categoryIds);
    normalizedSites.push({
      id: Number.isInteger(site.id) ? site.id : undefined,
      title: site.title.trim(),
      url,
      description: typeof site.description === 'string' ? site.description : '',
      icon: typeof site.icon === 'string' && site.icon ? site.icon : null,
      iconType: typeof site.iconType === 'string' && site.iconType ? site.iconType : 'auto',
      categoryId: Number.isInteger(site.categoryId) ? site.categoryId : null,
      categoryIds: parsedCatIds.length > 0 ? JSON.stringify(parsedCatIds) : null,
      sortOrder: Number.isInteger(site.sortOrder) ? site.sortOrder : 0,
      // 备份恢复时保留点击量，否则恢复一次热度就清零
      clickCount: Number.isInteger(site.clickCount) && site.clickCount > 0 ? site.clickCount : 0,
      hidden: !!site.hidden
    });
  }

  const result = {
    categories: normalizedCategories,
    sites: normalizedSites
  };

  // ---------- 博客分类与文章 ----------
  if (hasBlogData) {
    const normalizedBlogCategories = [];
    const blogCatIdSet = new Set();
    const blogCatSlugSet = new Set();

    for (const c of rawBlogCategories) {
      if (!c || typeof c.name !== 'string' || !c.name.trim()) {
        return { error: 'Invalid import data: blog category missing name' };
      }
      const slug = String(c.slug || '').trim().toLowerCase();
      if (!slug) {
        return { error: 'Invalid import data: blog category slug is empty' };
      }
      if (blogCatSlugSet.has(slug)) {
        return { error: `Invalid import data: duplicated blog category slug "${slug}"` };
      }
      blogCatSlugSet.add(slug);
      const id = Number.isInteger(c.id) ? c.id : undefined;
      if (id !== undefined) {
        if (blogCatIdSet.has(id)) {
          return { error: `Invalid import data: duplicated blog category id ${id}` };
        }
        blogCatIdSet.add(id);
      }
      normalizedBlogCategories.push({
        id,
        name: c.name.trim(),
        slug,
        color: typeof c.color === 'string' && c.color ? c.color : 'blue',
        sortOrder: Number.isInteger(c.sortOrder) ? c.sortOrder : 0
      });
    }

    const normalizedBlogPosts = [];
    const postSlugSet = new Set();

    for (const p of rawBlogPosts) {
      if (!p || typeof p.title !== 'string' || !p.title.trim()) {
        return { error: 'Invalid import data: blog post missing title' };
      }
      const slug = String(p.slug || '').trim().toLowerCase();
      if (!slug) {
        return { error: `Invalid import data: blog post "${p.title}" missing slug` };
      }
      if (postSlugSet.has(slug)) {
        return { error: `Invalid import data: duplicated blog post slug "${slug}"` };
      }
      postSlugSet.add(slug);
      normalizedBlogPosts.push({
        id: Number.isInteger(p.id) ? p.id : undefined,
        title: p.title.trim(),
        slug,
        summary: typeof p.summary === 'string' ? p.summary : '',
        content: typeof p.content === 'string' ? p.content : '',
        cover: typeof p.cover === 'string' ? p.cover : '',
        bilibiliUrl: typeof p.bilibiliUrl === 'string' ? p.bilibiliUrl : '',
        bilibiliBvid: typeof p.bilibiliBvid === 'string' ? p.bilibiliBvid : '',
        bilibiliTitle: typeof p.bilibiliTitle === 'string' ? p.bilibiliTitle : '',
        bilibiliCover: typeof p.bilibiliCover === 'string' ? p.bilibiliCover : '',
        categoryId: Number.isInteger(p.categoryId) ? p.categoryId : null,
        tags: typeof p.tags === 'string' ? p.tags : (Array.isArray(p.tags) ? p.tags.join(',') : ''),
        status: p.status === 'published' ? 'published' : 'draft',
        pinned: !!p.pinned,
        noindex: !!p.noindex,
        viewCount: Number.isInteger(p.viewCount) && p.viewCount > 0 ? p.viewCount : 0,
        wordCount: Number.isInteger(p.wordCount) && p.wordCount > 0 ? p.wordCount : 0,
        readingTime: Number.isInteger(p.readingTime) && p.readingTime > 0 ? p.readingTime : 1,
        publishedAt: toDate(p.publishedAt),
        createdAt: toDate(p.createdAt) || undefined,
        updatedAt: toDate(p.updatedAt) || undefined
      });
    }

    result.blogCategories = normalizedBlogCategories;
    result.blogPosts = normalizedBlogPosts;
  }

  // ---------- 相册与照片（v2.0） ----------
  if (hasAlbums) {
    const normalizedAlbums = [];
    for (const a of payload.albums) {
      if (!a || typeof a.name !== 'string' || !a.name.trim()) {
        return { error: 'Invalid import data: album missing name' };
      }
      const rawPhotos = Array.isArray(a.photos) ? a.photos : [];
      const photos = [];
      for (const ph of rawPhotos) {
        if (!ph || typeof ph.url !== 'string' || !ph.url.trim()) continue;
        photos.push({
          url: ph.url.trim(),
          key: typeof ph.key === 'string' ? ph.key : '',
          thumbKey: typeof ph.thumbKey === 'string' && ph.thumbKey ? ph.thumbKey : null,
          title: typeof ph.title === 'string' && ph.title ? ph.title : null,
          ar: typeof ph.ar === 'string' && ph.ar ? ph.ar : '16 / 9',
          width: Number.isInteger(ph.width) ? ph.width : null,
          height: Number.isInteger(ph.height) ? ph.height : null,
          sortOrder: Number.isInteger(ph.sortOrder) ? ph.sortOrder : 0,
          createdAt: toDate(ph.createdAt) || undefined
        });
      }
      normalizedAlbums.push({
        id: Number.isInteger(a.id) ? a.id : undefined,
        name: a.name.trim(),
        city: typeof a.city === 'string' && a.city ? a.city : null,
        desc: typeof a.desc === 'string' && a.desc ? a.desc : null,
        cover: typeof a.cover === 'string' && a.cover ? a.cover : null,
        coverKey: typeof a.coverKey === 'string' && a.coverKey ? a.coverKey : null,
        dir: typeof a.dir === 'string' && a.dir ? a.dir : 'h',
        ar: typeof a.ar === 'string' && a.ar ? a.ar : '16 / 10',
        sortOrder: Number.isInteger(a.sortOrder) ? a.sortOrder : 0,
        createdAt: toDate(a.createdAt) || undefined,
        photos
      });
    }
    result.albums = normalizedAlbums;
  }

  // ---------- 专业软件下载（v2.0） ----------
  if (hasSoftware) {
    const normalizedSoftwareCategories = [];
    for (const sc of rawSoftwareCategories) {
      if (!sc || typeof sc.name !== 'string' || !sc.name.trim()) {
        return { error: 'Invalid import data: software category missing name' };
      }
      normalizedSoftwareCategories.push({
        id: Number.isInteger(sc.id) ? sc.id : undefined,
        name: sc.name.trim(),
        desc: typeof sc.desc === 'string' && sc.desc ? sc.desc : null,
        sortOrder: Number.isInteger(sc.sortOrder) ? sc.sortOrder : 0
      });
    }

    const normalizedSoftwares = [];
    for (const sw of rawSoftwares) {
      if (!sw || typeof sw.name !== 'string' || !sw.name.trim()) {
        return { error: 'Invalid import data: software missing name' };
      }
      const rawLinks = Array.isArray(sw.links) ? sw.links : [];
      const links = [];
      for (const lk of rawLinks) {
        if (!lk || typeof lk.url !== 'string' || !lk.url.trim()) continue;
        let parsed;
        try {
          parsed = new URL(lk.url.trim());
        } catch {
          continue;
        }
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue;
        links.push({
          version: typeof lk.version === 'string' && lk.version ? lk.version : null,
          url: parsed.toString(),
          sortOrder: Number.isInteger(lk.sortOrder) ? lk.sortOrder : 0
        });
      }
      normalizedSoftwares.push({
        id: Number.isInteger(sw.id) ? sw.id : undefined,
        name: sw.name.trim(),
        icon: typeof sw.icon === 'string' && sw.icon ? sw.icon : null,
        description: typeof sw.description === 'string' && sw.description ? sw.description : null,
        categoryId: Number.isInteger(sw.categoryId) ? sw.categoryId : null,
        sortOrder: Number.isInteger(sw.sortOrder) ? sw.sortOrder : 0,
        hidden: !!sw.hidden,
        clickCount: Number.isInteger(sw.clickCount) && sw.clickCount > 0 ? sw.clickCount : 0,
        links
      });
    }

    result.softwareCategories = normalizedSoftwareCategories;
    result.softwares = normalizedSoftwares;
  }

  // ---------- 非敏感站点设置（v2.0） ----------
  if (hasSettings) {
    const normalizedSettings = [];
    const seenKeys = new Set();
    const rawEntries = Array.isArray(payload.settings)
      ? payload.settings
      : Object.entries(payload.settings).map(([key, value]) => ({ key, value }));

    for (const item of rawEntries) {
      if (!item || typeof item.key !== 'string') continue;
      const key = item.key.trim();
      if (!key || SENSITIVE_SETTING_KEYS.has(key) || seenKeys.has(key)) continue;
      if (typeof item.value !== 'string') continue;
      seenKeys.add(key);
      normalizedSettings.push({ key, value: item.value });
    }
    result.settings = normalizedSettings;
  }

  // ---------- 点击明细日志（v2.0） ----------
  if (hasClickLogs) {
    const normalizedClickLogs = [];
    for (const log of payload.clickLogs) {
      if (!log || !Number.isInteger(log.siteId)) continue;
      normalizedClickLogs.push({
        siteId: log.siteId,
        createdAt: toDate(log.createdAt) || new Date()
      });
    }
    result.clickLogs = normalizedClickLogs;
  }

  // ---------- 软件点击明细日志（v2.0） ----------
  if (hasSoftwareClickLogs) {
    const normalizedSoftwareClickLogs = [];
    for (const log of payload.softwareClickLogs) {
      if (!log || !Number.isInteger(log.softwareId)) continue;
      normalizedSoftwareClickLogs.push({
        softwareId: log.softwareId,
        createdAt: toDate(log.createdAt) || new Date()
      });
    }
    result.softwareClickLogs = normalizedSoftwareClickLogs;
  }

  // ---------- 访问日志（v2.1） ----------
  if (hasVisitLogs) {
    const str = (v, fallback = '') => (typeof v === 'string' ? v : fallback);
    const normalizedVisitLogs = [];
    for (const log of payload.visitLogs) {
      if (!log || typeof log !== 'object') continue;
      normalizedVisitLogs.push({
        day: str(log.day),
        hour: Number.isInteger(log.hour) && log.hour >= 0 && log.hour <= 23 ? log.hour : 0,
        path: str(log.path),
        visitorId: str(log.visitorId),
        ip: str(log.ip),
        country: str(log.country),
        region: str(log.region),
        city: str(log.city),
        isp: str(log.isp),
        language: str(log.language),
        device: str(log.device, 'desktop') || 'desktop',
        browser: str(log.browser, '其他') || '其他',
        platform: str(log.platform, '其他') || '其他',
        referrerHost: str(log.referrerHost),
        referrerType: str(log.referrerType, 'direct') || 'direct',
        durationMs: Number.isInteger(log.durationMs) && log.durationMs >= 0 ? log.durationMs : 0,
        isAdmin: !!log.isAdmin,
        createdAt: toDate(log.createdAt) || new Date()
      });
    }
    result.visitLogs = normalizedVisitLogs;
  }

  // ---------- 操作审计日志（v2.1） ----------
  if (hasAuditLogs) {
    const str = (v) => (typeof v === 'string' ? v : '');
    const normalizedAuditLogs = [];
    for (const log of payload.auditLogs) {
      if (!log || typeof log !== 'object') continue;
      normalizedAuditLogs.push({
        userId: Number.isInteger(log.userId) ? log.userId : null,
        username: str(log.username),
        action: str(log.action),
        target: str(log.target),
        detail: str(log.detail),
        ip: str(log.ip),
        createdAt: toDate(log.createdAt) || new Date()
      });
    }
    result.auditLogs = normalizedAuditLogs;
  }

  return result;
}

/**
 * 用给定数据替换全部分类、网站及可选的扩展模块（博客、相册、软件、非敏感设置、点击日志）。
 * 调用方必须把它放进事务：await prisma.$transaction(tx => replaceAllData(tx, ...))
 * 第 4 个参数 extras 可选（兼容旧签名 blog = { blogCategories, blogPosts }）：
 *   - 仅当某个模块字段存在于 extras 中时才替换该模块，旧版 v1.0/v1.1 备份不传时保持现有数据不动。
 */
export async function replaceAllData(client, categories, sites, extras = null) {
  // 若导入数据未携带 clickLogs（旧版备份），先按站点 URL 暂存现有点击历史，
  // 防止 site.deleteMany({}) 级联清空 ClickLog 表导致历史点击趋势归零。
  const hasExplicitClickLogs = Array.isArray(extras?.clickLogs);
  let preservedClicksByUrl = null;
  if (!hasExplicitClickLogs) {
    const existingSites = await client.site.findMany({
      select: { id: true, url: true }
    });
    if (existingSites.length > 0) {
      const urlByOldId = new Map(existingSites.map((s) => [s.id, s.url]));
      const existingLogs = await client.clickLog.findMany({
        select: { siteId: true, createdAt: true }
      });
      if (existingLogs.length > 0) {
        preservedClicksByUrl = new Map();
        for (const row of existingLogs) {
          const url = urlByOldId.get(row.siteId);
          if (!url) continue;
          if (!preservedClicksByUrl.has(url)) preservedClicksByUrl.set(url, []);
          preservedClicksByUrl.get(url).push(row.createdAt);
        }
      }
    }
  }

  await client.site.deleteMany({});
  await client.category.deleteMany({});

  /**
   * 两阶段建分类：
   * 先把所有分类建成顶级，再回填 parentId。
   * 否则只要数据里子分类排在父分类前面（按 sortOrder 排序时很常见），
   * 建表就会撞上 parentId 的外键约束而整批失败。
   */
  const idMap = new Map(); // 原始数据里的 id -> 实际落库 id
  const createdIdByCat = new Map(); // 分类对象 -> 实际落库 id
  const actualIds = new Set();

  for (const cat of categories) {
    const created = await client.category.create({
      data: {
        id: cat.id,
        name: cat.name,
        slug: cat.slug,
        parentId: null,
        sortOrder: cat.sortOrder
      }
    });
    if (cat.id !== undefined) idMap.set(cat.id, created.id);
    createdIdByCat.set(cat, created.id);
    actualIds.add(created.id);
  }

  // 引用解析：原始数据没有显式 id 时，只能按实际落库 id 判断
  const resolveRef = (value) => {
    if (value === null || value === undefined) return null;
    if (idMap.size > 0) {
      const mapped = idMap.get(value);
      return mapped === undefined ? null : mapped;
    }
    return actualIds.has(value) ? value : null;
  };

  for (const cat of categories) {
    if (cat.parentId === null || cat.parentId === undefined) continue;
    const parentId = resolveRef(cat.parentId);
    if (parentId === null) continue;
    await client.category.update({
      where: { id: createdIdByCat.get(cat) },
      data: { parentId }
    });
  }

  // 重映射附加分类数组 JSON 字符串中的每一个分类 ID
  const remapCategoryIds = (rawCategoryIds) => {
    const ids = parseCategoryIdList(rawCategoryIds);
    if (ids.length === 0) return null;
    const mapped = [];
    const seen = new Set();
    for (const oldId of ids) {
      const nextId = resolveRef(oldId);
      if (nextId !== null && !seen.has(nextId)) {
        seen.add(nextId);
        mapped.push(nextId);
      }
    }
    return mapped.length > 0 ? JSON.stringify(mapped) : null;
  };

  const siteIdMap = new Map(); // 备份中的 site.id -> 实际落库 site.id
  const siteIdByUrl = new Map(); // site.url -> 实际落库 site.id

  for (const site of sites) {
    const { id: originalSiteId, ...rest } = site;
    const remappedCategoryIds = remapCategoryIds(rest.categoryIds);
    const created = await client.site.create({
      data: {
        ...rest,
        id: originalSiteId,
        categoryId: resolveRef(rest.categoryId),
        categoryIds: remappedCategoryIds
      }
    });
    if (originalSiteId !== undefined) siteIdMap.set(originalSiteId, created.id);
    siteIdByUrl.set(created.url, created.id);
  }

  // ---------- 点击日志恢复 ----------
  const clickLogRows = [];
  if (hasExplicitClickLogs) {
    for (const log of extras.clickLogs) {
      const mappedSiteId = siteIdMap.get(log.siteId);
      if (mappedSiteId === undefined) continue;
      clickLogRows.push({
        siteId: mappedSiteId,
        createdAt: log.createdAt || new Date()
      });
    }
  } else if (preservedClicksByUrl) {
    for (const [url, dates] of preservedClicksByUrl.entries()) {
      const nextSiteId = siteIdByUrl.get(url);
      if (nextSiteId === undefined) continue;
      for (const createdAt of dates) {
        clickLogRows.push({ siteId: nextSiteId, createdAt });
      }
    }
  }

  const CLICK_BATCH_SIZE = 500;
  for (let i = 0; i < clickLogRows.length; i += CLICK_BATCH_SIZE) {
    await client.clickLog.createMany({
      data: clickLogRows.slice(i, i + CLICK_BATCH_SIZE)
    });
  }

  // ---------- 博客：分类与文章（含 B 站 4 个字段） ----------
  if (extras && Array.isArray(extras.blogCategories) && Array.isArray(extras.blogPosts)) {
    await client.blogPost.deleteMany({});
    await client.blogCategory.deleteMany({});

    const blogCatIdMap = new Map();
    for (const c of extras.blogCategories) {
      const created = await client.blogCategory.create({
        data: {
          id: c.id,
          name: c.name,
          slug: c.slug,
          color: c.color || 'blue',
          sortOrder: c.sortOrder || 0
        }
      });
      if (c.id !== undefined) blogCatIdMap.set(c.id, created.id);
    }

    const resolveBlogCat = (value) => {
      if (value === null || value === undefined) return null;
      return blogCatIdMap.has(value) ? blogCatIdMap.get(value) : null;
    };

    for (const p of extras.blogPosts) {
      const data = {
        id: p.id,
        title: p.title,
        slug: p.slug,
        summary: p.summary || '',
        content: p.content || '',
        cover: p.cover || '',
        bilibiliUrl: p.bilibiliUrl || '',
        bilibiliBvid: p.bilibiliBvid || '',
        bilibiliTitle: p.bilibiliTitle || '',
        bilibiliCover: p.bilibiliCover || '',
        categoryId: resolveBlogCat(p.categoryId),
        tags: p.tags || '',
        status: p.status === 'published' ? 'published' : 'draft',
        pinned: !!p.pinned,
        noindex: !!p.noindex,
        viewCount: p.viewCount || 0,
        wordCount: p.wordCount || 0,
        readingTime: p.readingTime || 1,
        publishedAt: p.publishedAt || null
      };
      if (p.createdAt) data.createdAt = p.createdAt;
      if (p.updatedAt) data.updatedAt = p.updatedAt;
      await client.blogPost.create({ data });
    }
  }

  // ---------- 相册与照片（v2.0） ----------
  if (extras && Array.isArray(extras.albums)) {
    await client.photo.deleteMany({});
    await client.album.deleteMany({});

    for (const a of extras.albums) {
      const albumData = {
        id: a.id,
        name: a.name,
        city: a.city || null,
        desc: a.desc || null,
        cover: a.cover || null,
        coverKey: a.coverKey || null,
        dir: a.dir || 'h',
        ar: a.ar || '16 / 10',
        sortOrder: a.sortOrder || 0
      };
      if (a.createdAt) albumData.createdAt = a.createdAt;
      const createdAlbum = await client.album.create({ data: albumData });

      if (Array.isArray(a.photos) && a.photos.length > 0) {
        for (const ph of a.photos) {
          const photoData = {
            albumId: createdAlbum.id,
            url: ph.url,
            key: ph.key || '',
            thumbKey: ph.thumbKey || null,
            title: ph.title || null,
            ar: ph.ar || '16 / 9',
            width: ph.width ?? null,
            height: ph.height ?? null,
            sortOrder: ph.sortOrder || 0
          };
          if (ph.createdAt) photoData.createdAt = ph.createdAt;
          await client.photo.create({ data: photoData });
        }
      }
    }
  }

  // ---------- 专业软件下载（v2.0） ----------
  if (extras && (Array.isArray(extras.softwareCategories) || Array.isArray(extras.softwares))) {
    // 若备份未显式携带 softwareClickLogs（旧版 v2.0 快照），先按软件名称暂存现有点击明细，避免级联清空
    const hasExplicitSoftwareClickLogs = Array.isArray(extras.softwareClickLogs);
    let preservedSwClicksByName = null;
    if (!hasExplicitSoftwareClickLogs) {
      const existingSoftwares = await client.software.findMany({ select: { id: true, name: true } });
      if (existingSoftwares.length > 0) {
        const nameByOldId = new Map(existingSoftwares.map((sw) => [sw.id, sw.name]));
        const existingSwLogs = await client.softwareClickLog.findMany({
          select: { softwareId: true, createdAt: true }
        });
        if (existingSwLogs.length > 0) {
          preservedSwClicksByName = new Map();
          for (const row of existingSwLogs) {
            const name = nameByOldId.get(row.softwareId);
            if (!name) continue;
            if (!preservedSwClicksByName.has(name)) preservedSwClicksByName.set(name, []);
            preservedSwClicksByName.get(name).push(row.createdAt);
          }
        }
      }
    }

    await client.softwareClickLog.deleteMany({});
    await client.softwareLink.deleteMany({});
    await client.software.deleteMany({});
    await client.softwareCategory.deleteMany({});

    const swCatIdMap = new Map();
    for (const sc of extras.softwareCategories || []) {
      const created = await client.softwareCategory.create({
        data: {
          id: sc.id,
          name: sc.name,
          desc: sc.desc || null,
          sortOrder: sc.sortOrder || 0
        }
      });
      if (sc.id !== undefined) swCatIdMap.set(sc.id, created.id);
    }

    const swIdMap = new Map();
    const restoredSwIdByName = new Map();
    for (const sw of extras.softwares || []) {
      const mappedCatId = sw.categoryId != null && swCatIdMap.has(sw.categoryId)
        ? swCatIdMap.get(sw.categoryId)
        : null;
      const createdSw = await client.software.create({
        data: {
          id: sw.id,
          name: sw.name,
          icon: sw.icon || null,
          description: sw.description || null,
          categoryId: mappedCatId,
          sortOrder: sw.sortOrder || 0,
          hidden: !!sw.hidden,
          clickCount: sw.clickCount || 0
        }
      });
      if (sw.id !== undefined) swIdMap.set(sw.id, createdSw.id);
      if (!restoredSwIdByName.has(sw.name)) restoredSwIdByName.set(sw.name, createdSw.id);

      if (Array.isArray(sw.links) && sw.links.length > 0) {
        for (const lk of sw.links) {
          await client.softwareLink.create({
            data: {
              softwareId: createdSw.id,
              version: lk.version || null,
              url: lk.url,
              sortOrder: lk.sortOrder || 0
            }
          });
        }
      }
    }

    // 恢复软件点击明细日志（分批写入，避免 SQLite 单条 SQL 参数超限）
    const swLogsToInsert = [];
    if (hasExplicitSoftwareClickLogs) {
      for (const log of extras.softwareClickLogs) {
        const mappedSwId = swIdMap.get(log.softwareId);
        if (!mappedSwId) continue;
        swLogsToInsert.push({ softwareId: mappedSwId, createdAt: log.createdAt });
      }
    } else if (preservedSwClicksByName) {
      for (const [name, dates] of preservedSwClicksByName.entries()) {
        const mappedSwId = restoredSwIdByName.get(name);
        if (!mappedSwId) continue;
        for (const createdAt of dates) {
          swLogsToInsert.push({ softwareId: mappedSwId, createdAt });
        }
      }
    }
    const SW_LOG_CHUNK = 500;
    for (let i = 0; i < swLogsToInsert.length; i += SW_LOG_CHUNK) {
      await client.softwareClickLog.createMany({ data: swLogsToInsert.slice(i, i + SW_LOG_CHUNK) });
    }
  }

  // ---------- 非敏感站点设置（v2.0，绝不覆盖/删除 COS 敏感密钥） ----------
  if (extras && Array.isArray(extras.settings)) {
    const sensitiveList = [...SENSITIVE_SETTING_KEYS];
    await client.setting.deleteMany({
      where: { key: { notIn: sensitiveList } }
    });
    for (const s of extras.settings) {
      if (!s || SENSITIVE_SETTING_KEYS.has(s.key)) continue;
      await client.setting.upsert({
        where: { key: s.key },
        update: { value: s.value },
        create: { key: s.key, value: s.value }
      });
    }
  }

  // ---------- 访问日志（v2.1） ----------
  if (extras && Array.isArray(extras.visitLogs)) {
    await client.visitLog.deleteMany({});
    const VISIT_CHUNK = 200;
    for (let i = 0; i < extras.visitLogs.length; i += VISIT_CHUNK) {
      await client.visitLog.createMany({ data: extras.visitLogs.slice(i, i + VISIT_CHUNK) });
    }
  }

  // ---------- 操作审计日志（v2.1） ----------
  if (extras && Array.isArray(extras.auditLogs)) {
    await client.auditLog.deleteMany({});
    const AUDIT_CHUNK = 500;
    for (let i = 0; i < extras.auditLogs.length; i += AUDIT_CHUNK) {
      await client.auditLog.createMany({ data: extras.auditLogs.slice(i, i + AUDIT_CHUNK) });
    }
  }
}

/**
 * 导出当前全量数据（v2.0）。
 * 输出结构与导入接口接受的结构一致，因此导出/备份的文件可以直接再导入。
 * 分类不嵌套 children、站点不内联 category 对象，避免冗余和循环引用。
 */
export async function collectExportData(meta = {}) {
  const sensitiveList = [...SENSITIVE_SETTING_KEYS];
  const [
    categories,
    sites,
    blogCategories,
    blogPosts,
    albums,
    softwareCategories,
    softwares,
    settings,
    clickLogs,
    softwareClickLogs,
    visitLogs,
    auditLogs
  ] = await Promise.all([
    prisma.category.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
    }),
    prisma.site.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }]
    }),
    prisma.blogCategory.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }),
    prisma.blogPost.findMany({ orderBy: [{ id: 'asc' }] }),
    prisma.album.findMany({
      include: { photos: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] } },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }]
    }),
    prisma.softwareCategory.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }),
    prisma.software.findMany({
      include: { links: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] } },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }]
    }),
    prisma.setting.findMany({
      where: { key: { notIn: sensitiveList } },
      orderBy: [{ key: 'asc' }]
    }),
    prisma.clickLog.findMany({
      select: { siteId: true, createdAt: true },
      orderBy: [{ id: 'asc' }]
    }),
    prisma.softwareClickLog.findMany({
      select: { softwareId: true, createdAt: true },
      orderBy: [{ id: 'asc' }]
    }),
    prisma.visitLog.findMany({ orderBy: [{ id: 'asc' }] }),
    prisma.auditLog.findMany({ orderBy: [{ id: 'asc' }] })
  ]);

  const photoCount = albums.reduce((sum, a) => sum + (a.photos?.length || 0), 0);

  return {
    version: '2.1',
    exportedAt: new Date().toISOString(),
    meta: {
      categoryCount: categories.length,
      siteCount: sites.length,
      blogCategoryCount: blogCategories.length,
      postCount: blogPosts.length,
      albumCount: albums.length,
      photoCount,
      softwareCategoryCount: softwareCategories.length,
      softwareCount: softwares.length,
      settingCount: settings.length,
      clickLogCount: clickLogs.length,
      softwareClickLogCount: softwareClickLogs.length,
      visitLogCount: visitLogs.length,
      auditLogCount: auditLogs.length,
      ...meta
    },
    categories: categories.map((cat) => ({
      id: cat.id,
      name: cat.name,
      slug: cat.slug,
      parentId: cat.parentId,
      sortOrder: cat.sortOrder
    })),
    sites: sites.map((site) => ({
      id: site.id,
      title: site.title,
      url: site.url,
      description: site.description || '',
      icon: site.icon || null,
      iconType: site.iconType || 'auto',
      categoryId: site.categoryId,
      categoryIds: site.categoryIds || null,
      sortOrder: site.sortOrder,
      clickCount: site.clickCount || 0,
      hidden: !!site.hidden
    })),
    // ---------- 博客全量数据（含 B 站视频卡片 4 个字段） ----------
    blogCategories: blogCategories.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      color: c.color || 'blue',
      sortOrder: c.sortOrder || 0
    })),
    blogPosts: blogPosts.map((p) => ({
      id: p.id,
      title: p.title,
      slug: p.slug,
      summary: p.summary || '',
      content: p.content || '',
      cover: p.cover || '',
      bilibiliUrl: p.bilibiliUrl || '',
      bilibiliBvid: p.bilibiliBvid || '',
      bilibiliTitle: p.bilibiliTitle || '',
      bilibiliCover: p.bilibiliCover || '',
      categoryId: p.categoryId,
      tags: p.tags || '',
      status: p.status,
      pinned: !!p.pinned,
      noindex: !!p.noindex,
      viewCount: p.viewCount || 0,
      wordCount: p.wordCount || 0,
      readingTime: p.readingTime || 1,
      publishedAt: p.publishedAt,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt
    })),
    // ---------- 相册与照片 ----------
    albums: albums.map((a) => ({
      id: a.id,
      name: a.name,
      city: a.city || null,
      desc: a.desc || null,
      cover: a.cover || null,
      coverKey: a.coverKey || null,
      dir: a.dir || 'h',
      ar: a.ar || '16 / 10',
      sortOrder: a.sortOrder || 0,
      createdAt: a.createdAt,
      photos: (a.photos || []).map((ph) => ({
        url: ph.url,
        key: ph.key,
        thumbKey: ph.thumbKey || null,
        title: ph.title || null,
        ar: ph.ar || '16 / 9',
        width: ph.width ?? null,
        height: ph.height ?? null,
        sortOrder: ph.sortOrder || 0,
        createdAt: ph.createdAt
      }))
    })),
    // ---------- 专业软件下载 ----------
    softwareCategories: softwareCategories.map((sc) => ({
      id: sc.id,
      name: sc.name,
      desc: sc.desc || null,
      sortOrder: sc.sortOrder || 0
    })),
    softwares: softwares.map((sw) => ({
      id: sw.id,
      name: sw.name,
      icon: sw.icon || null,
      description: sw.description || null,
      categoryId: sw.categoryId,
      sortOrder: sw.sortOrder || 0,
      hidden: !!sw.hidden,
      clickCount: sw.clickCount || 0,
      links: (sw.links || []).map((lk) => ({
        version: lk.version || null,
        url: lk.url,
        sortOrder: lk.sortOrder || 0
      }))
    })),
    // ---------- 非敏感站点设置 ----------
    settings: settings.map((s) => ({
      key: s.key,
      value: s.value
    })),
    // ---------- 站点点击日志 ----------
    clickLogs: clickLogs.map((log) => ({
      siteId: log.siteId,
      createdAt: log.createdAt
    })),
    // ---------- 软件点击日志 ----------
    softwareClickLogs: softwareClickLogs.map((log) => ({
      softwareId: log.softwareId,
      createdAt: log.createdAt
    })),
    // ---------- 访问日志（v2.1） ----------
    visitLogs: visitLogs.map((log) => ({
      day: log.day,
      hour: log.hour,
      path: log.path,
      visitorId: log.visitorId,
      ip: log.ip,
      country: log.country,
      region: log.region,
      city: log.city,
      isp: log.isp,
      language: log.language,
      device: log.device,
      browser: log.browser,
      platform: log.platform,
      referrerHost: log.referrerHost,
      referrerType: log.referrerType,
      durationMs: log.durationMs,
      isAdmin: !!log.isAdmin,
      createdAt: log.createdAt
    })),
    // ---------- 操作审计日志（v2.1） ----------
    auditLogs: auditLogs.map((log) => ({
      userId: log.userId ?? null,
      username: log.username,
      action: log.action,
      target: log.target,
      detail: log.detail,
      ip: log.ip,
      createdAt: log.createdAt
    }))
  };
}
