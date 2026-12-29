import axios from 'axios';
import http from 'http';
import https from 'https';
import path from 'path';
import { fileURLToPath } from 'url';
import fsp from 'fs/promises';
import crypto from 'crypto';
import { checkSafeUrl } from './ssrfGuard.js';
import { validateSvgContent } from '../utils/svgGuard.js';
import { optimizeIconBuffer } from '../utils/iconConvert.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOAD_DIR = path.join(__dirname, '../../uploads');

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

const commonIconPaths = [
  '/favicon.ico',
];

const MAX_ICON_BYTES = 2 * 1024 * 1024; // 单张图标最多 2MB，防止被大文件刷盘
const MAX_HTML_BYTES = 512 * 1024; // 解析 HTML <link rel="icon"> 最多读 512KB
const MAX_REDIRECT_HOPS = 3;

/**
 * 构造绑定到指定公网 IP 的 Agent，杜绝校验后二次 DNS 解析导致的 DNS Rebinding。
 */
function createPinnedAgents(address, family) {
  const lookup = (_hostname, options, callback) => {
    if (typeof options === 'function') {
      callback = options;
      options = {};
    }
    if (options && options.all) {
      return callback(null, [{ address, family }]);
    }
    return callback(null, address, family);
  };

  return {
    httpAgent: new http.Agent({ lookup, keepAlive: false }),
    httpsAgent: new https.Agent({ lookup, keepAlive: false })
  };
}

async function fetchWithSsrfGuard(initialUrl, timeout = 3000, maxBytes = MAX_ICON_BYTES) {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
    // 每一跳在发请求前都做完整异步 SSRF + DNS 校验
    const guard = await checkSafeUrl(currentUrl);
    if (!guard.ok) {
      return null;
    }

    const { httpAgent, httpsAgent } = createPinnedAgents(guard.address, guard.family);
    try {
      const response = await axios.get(guard.url.toString(), {
        timeout,
        responseType: 'arraybuffer',
        headers: { 'User-Agent': USER_AGENT },
        maxRedirects: 0,
        proxy: false,
        httpAgent,
        httpsAgent,
        maxContentLength: maxBytes,
        maxBodyLength: maxBytes,
        validateStatus: (status) => status >= 200 && status < 400
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers?.location;
        if (!location || hop === MAX_REDIRECT_HOPS) {
          return null;
        }
        currentUrl = new URL(location, guard.url).toString();
        continue;
      }

      return { response, finalUrl: guard.url.toString() };
    } finally {
      httpAgent.destroy();
      httpsAgent.destroy();
    }
  }

  return null;
}

function decodeBasicHtmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

/**
 * 线性扫描 HTML 中的 <link ...> 标签并解析 rel / href 属性。
 * 不构建完整 DOM 树，避免把不可信外部网站 HTML 交给 parse5/domutils 触发深层嵌套栈溢出或低代理对 DoS。
 */
export function parseHtmlIconLinks(html) {
  const cleaned = String(html || '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ');

  const links = [];
  const LINK_TAG_RE = /<link\b([^>]{1,2048})>/gi;
  const ATTR_RE = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;

  let match;
  let count = 0;
  while ((match = LINK_TAG_RE.exec(cleaned)) !== null && count < 200) {
    count += 1;
    const rawAttrs = match[1];
    let rel = '';
    let href = '';
    ATTR_RE.lastIndex = 0;
    let attrMatch;
    while ((attrMatch = ATTR_RE.exec(rawAttrs)) !== null) {
      const name = attrMatch[1].toLowerCase();
      const val = decodeBasicHtmlEntities(attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? '').trim();
      if (name === 'rel') rel = val.toLowerCase();
      else if (name === 'href') href = val;
    }
    if (rel && href) {
      links.push({ rel, href });
    }
  }
  return links;
}

/**
 * 抓取目标网页 HTML 并线性解析 <link rel="icon" / "shortcut icon" / "apple-touch-icon">。
 * 全程复用 fetchWithSsrfGuard（每跳校验 + 禁自动重定向 + 锁公网 IP）。
 */
async function extractHtmlIconUrls(pageUrl, timeout = 4000) {
  try {
    const fetched = await fetchWithSsrfGuard(pageUrl, timeout, MAX_HTML_BYTES);
    if (!fetched) return [];
    const { response, finalUrl } = fetched;
    const ct = String(response.headers['content-type'] || '').toLowerCase();
    if (!ct.includes('text/html') && !ct.includes('application/xhtml+xml')) {
      return [];
    }
    const buf = Buffer.from(response.data);
    if (buf.length === 0 || buf.length > MAX_HTML_BYTES) return [];

    const candidates = [];
    const seen = new Set();

    for (const { rel, href } of parseHtmlIconLinks(buf.toString('utf8'))) {
      if (!href || href.startsWith('data:')) continue;

      const tokens = rel.split(/\s+/);
      let priority = 99;
      if (rel === 'icon' || (tokens.includes('icon') && !tokens.includes('mask-icon'))) {
        priority = 1;
      } else if (rel === 'shortcut icon') {
        priority = 2;
      } else if (tokens.includes('apple-touch-icon') || tokens.includes('apple-touch-icon-precomposed')) {
        priority = 3;
      } else {
        continue;
      }

      try {
        const resolved = new URL(href, finalUrl);
        if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') continue;
        const abs = resolved.toString();
        if (!seen.has(abs)) {
          seen.add(abs);
          candidates.push({ url: abs, priority });
        }
      } catch {
        // 忽略非法 href
      }
    }

    candidates.sort((a, b) => a.priority - b.priority);
    return candidates.slice(0, 6).map((c) => c.url);
  } catch {
    return [];
  }
}

async function downloadIcon(url, timeout = 3000) {
  try {
    const fetched = await fetchWithSsrfGuard(url, timeout, MAX_ICON_BYTES);
    if (!fetched) {
      return null;
    }
    const { response } = fetched;

    const contentType = String(response.headers['content-type'] || '').toLowerCase();

    if (!contentType.startsWith('image/')) {
      return null;
    }

    const buffer = Buffer.from(response.data);

    // 响应体大小兜底（部分服务端不返回 content-length）
    if (buffer.length > MAX_ICON_BYTES || buffer.length < 16) {
      return null;
    }

    // 抓取的 SVG 同样要走严格内容安全校验，避免把可执行的 SVG 存进同源目录
    const headText = buffer.subarray(0, 512).toString('utf8').toLowerCase();
    const isSvg = contentType.includes('image/svg') || headText.includes('<svg');

    const extension = contentType.includes('image/png') ? 'png' :
                     contentType.includes('image/jpeg') || contentType.includes('image/jpg') ? 'jpg' :
                     contentType.includes('image/gif') ? 'gif' :
                     contentType.includes('image/webp') ? 'webp' :
                     isSvg ? 'svg' :
                     'ico';

    if (extension === 'svg') {
      const check = validateSvgContent(buffer.toString('utf8'));
      if (!check.ok) {
        return null;
      }
    }

    // 入库前自动将大尺寸 PNG/JPG 与 .ico 转为最大 96×96 的轻量 WebP，避免前台重复传输数百 KB 图标
    const finalIcon = await optimizeIconBuffer(buffer, extension, { maxDim: 96, quality: 85 });

    const fileName = `${crypto.randomBytes(12).toString('hex')}.${finalIcon.ext}`;
    const filePath = path.join(UPLOAD_DIR, fileName);

    await fsp.mkdir(UPLOAD_DIR, { recursive: true });
    await fsp.writeFile(filePath, finalIcon.buffer);

    return `/uploads/${fileName}`;
  } catch (err) {
    return null;
  }
}

export async function fetchFavicon(siteUrl) {
  try {
    // 入口处先做一次 SSRF 校验，非法目标直接拒绝并给出原因
    const guard = await checkSafeUrl(siteUrl);
    if (!guard.ok) {
      console.warn(`[icon] blocked unsafe url (${siteUrl}): ${guard.reason}`);
      return { icon: null, iconType: 'none', reason: `不允许抓取该地址：${guard.reason}` };
    }

    const urlObj = guard.url;
    const baseUrl = `${urlObj.protocol}//${urlObj.host}`;

    const triedUrls = new Set();

    // 1) 先解析目标页 HTML <link rel="icon" / "shortcut icon" / "apple-touch-icon">
    const htmlIconUrls = await extractHtmlIconUrls(urlObj.toString());
    const allIconUrls = [
      ...htmlIconUrls,
      ...commonIconPaths.map((p) => `${baseUrl}${p}`),
    ];

    for (const iconUrl of allIconUrls) {
      if (triedUrls.has(iconUrl)) continue;
      triedUrls.add(iconUrl);

      const result = await downloadIcon(iconUrl);
      if (result) {
        return { icon: result, iconType: 'auto' };
      }
    }

    // 2) 已经是 www. 开头或 IP 主机时，不再尝试 www 变体
    const hostname = urlObj.hostname.toLowerCase();
    const skipWww = hostname.startsWith('www.') ||
      /^\d+\.\d+\.\d+\.\d+$/.test(hostname) ||
      hostname.includes(':');

    if (!skipWww) {
      const wwwBaseUrl = baseUrl.replace('://', '://www.');
      for (const p of commonIconPaths) {
        const iconUrl = `${wwwBaseUrl}${p}`;
        if (triedUrls.has(iconUrl)) continue;
        triedUrls.add(iconUrl);

        const result = await downloadIcon(iconUrl);
        if (result) {
          return { icon: result, iconType: 'auto' };
        }
      }
    }

    return { icon: null, iconType: 'none', reason: '未能抓取到该站点的图标' };
  } catch (err) {
    return { icon: null, iconType: 'none', reason: '未能抓取到该站点的图标' };
  }
}

export function getIconUrl(icon) {
  if (!icon) return null;
  if (icon.startsWith('http') || icon.startsWith('/') || icon.startsWith('data:')) {
    return icon;
  }
  return `/uploads/${icon}`;
}
