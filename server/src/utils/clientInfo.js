import crypto from 'crypto';
import { config } from '../config.js';

/**
 * 访客信息解析：设备 / 浏览器 / 操作系统 / 爬虫识别 / 访客指纹。
 * 全部基于请求头里的 User-Agent，不依赖前端上报，前端也伪造不了统计口径。
 */

// 爬虫与健康检查。JS 上报本身已经挡掉了绝大多数纯爬虫，这里再兜一层预抓取类 UA（微信/手机厂商的链接预览）。
const BOT_RE = /bot|crawler|spider|slurp|crawl|bingpreview|facebookexternalhit|facebookcatalog|embedly|quora link preview|vkshare|telegrambot|headless|phantomjs|puppeteer|playwright|selenium|python-requests|python-urllib|curl\/|wget\/|okhttp|apache-httpclient|scrapy|ahrefs|semrush|mj12bot|dotbot|petalbot|bytespider|yisouspider|applebot|duckduckbot|yandexbot|yandexsearch|yandeximages|baiduspider|sogou\s*(web|inst)?\s*spider|360spider|haosouspider|sitecheck|lighthouse|gtmetrix|pingdom|uptimerobot|siteuptime|statuscake/i;

const MOBILE_RE = /Mobi|iPhone|iPod|Windows Phone|IEMobile|Mobile|BlackBerry|Opera Mini|Opera Mobi/i;
const TABLET_RE = /iPad|Tablet|PlayBook|Silk|Kindle|SM-T|SM-P|GT-P|Nexus (?:7|9|10)|MediaPad|Mi Pad/i;

export function isBot(ua) {
  return !ua || BOT_RE.test(ua);
}

export function parseDevice(ua) {
  if (TABLET_RE.test(ua)) return 'tablet';
  if (MOBILE_RE.test(ua)) return 'mobile';
  return 'desktop';
}

export function parseBrowser(ua) {
  const rules = [
    [/\bMicroMessenger\//i, '微信内置浏览器'],
    [/\bQQBrowser\//i, 'QQ 浏览器'],
    [/\bMQQBrowser\//i, 'QQ 浏览器'],
    [/\bHuaweiBrowser\//i, '华为浏览器'],
    [/\bMiuiBrowser\//i, '小米浏览器'],
    [/\bQuark\//i, '夸克浏览器'],
    [/\bUBrowser\//i, 'UC 浏览器'],
    [/\bUCBrowser\//i, 'UC 浏览器'],
    [/\bVivaldi\//i, 'Vivaldi'],
    [/\bBrave\//i, 'Brave'],
    [/\bEdg(?:e|A|iOS)?\//i, 'Edge'],
    [/\bOPR\/|\bOpera/i, 'Opera'],
    [/\bSamsungBrowser\//i, 'Samsung Internet'],
    [/\bFirefox\//i, 'Firefox'],
    [/\bCriOS\//i, 'Chrome'],
    [/\bChrome\//i, 'Chrome'],
    [/\bSafari\//i, 'Safari']
  ];
  for (const [re, name] of rules) {
    if (re.test(ua)) return name;
  }
  return '其他';
}

export function parsePlatform(ua) {
  const rules = [
    [/HarmonyOS|OpenHarmony|ArkWeb/i, 'HarmonyOS'],
    [/Windows NT/i, 'Windows'],
    [/iPhone|iPad|iPod/i, 'iOS'],
    [/Mac OS X|Macintosh/i, 'macOS'],
    [/Android/i, 'Android'],
    [/CrOS/i, 'ChromeOS'],
    [/Linux|X11/i, 'Linux']
  ];
  for (const [re, name] of rules) {
    if (re.test(ua)) return name;
  }
  return '其他';
}

/** 去掉 IPv4 映射前缀；IPv6 只取 /64 前缀，进一步降低可识别性 */
function anonymizeIp(ip) {
  let value = String(ip || '');
  value = value.replace(/^::ffff:/i, '');
  if (value.includes(':')) {
    const head = value.split(':').slice(0, 4).join(':');
    return `v6:${head}`;
  }
  return value;
}

/**
 * 访客指纹：HMAC(IP + UA)。
 * - 数据库里只存这串不可逆的哈希，不存原始 IP，统计「独立访客」时用
 * - 同一个人换网络或换浏览器会被算作新访客（与 GA 的口径一致）
 */
export function buildVisitorId(ip, ua) {
  const salt = process.env.VISIT_SALT || config.jwtSecret;
  return crypto
    .createHmac('sha256', salt)
    .update(`${anonymizeIp(ip)}|${String(ua || '').trim().slice(0, 512)}`)
    .digest('hex')
    .slice(0, 32);
}

const SEARCH_HOST_RE = /(^|\.)(baidu\.com|bdstatic\.com|m\.baidu\.com|google\.[a-z.]+|googleusercontent\.com|bing\.com|cn\.bing\.com|so\.com|sogou\.com|soso\.com|sm\.cn|m\.sm\.cn|so\.com|360\.cn|duckduckgo\.com|yandex\.[a-z.]+|search\.yahoo\.com|ask\.com|quark\.cn|chinaso\.com|yisou\.com|toutiao\.com)$/i;

export function classifyReferrer(host, ownHosts) {
  if (!host) return 'direct';
  const h = host.toLowerCase();
  if (ownHosts.some((own) => own && (h === own || h.endsWith(`.${own}`) || own.endsWith(`.${h}`)))) {
    return 'internal';
  }
  if (SEARCH_HOST_RE.test(h)) return 'search';
  return 'external';
}

/** 访问路径：必须是以 / 开头的站内路径，不带查询串 */
export function sanitizePath(value) {
  if (typeof value !== 'string') return null;
  let p = value.split(/[?#]/)[0].trim();
  if (!p.startsWith('/') || p.startsWith('//') || /\s/.test(p)) return null;
  if (p.length > 200) return null;
  if (/^\/(admin|login)(\/|$)/.test(p)) return null; // 后台与登录页不计入
  if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
  return p;
}

const HOST_RE = /^[a-z0-9.-]{1,253}(:\d{2,5})?$/i;

/** 来源域名：只保留主机名，不保留路径与参数 */
export function sanitizeHost(value) {
  if (typeof value !== 'string') return '';
  const host = value.trim().toLowerCase().slice(0, 253);
  if (!host || !HOST_RE.test(host)) return '';
  return host.replace(/:\d{2,5}$/, '');
}

/**
 * 浏览器语言：优先用前端上报的 navigator.language，取不到再退回 Accept-Language 第一项。
 * 只保留形如 zh-CN / en / zh-Hans-CN 的语言标签，避免把任意字符串写进日志。
 */
export function sanitizeLanguage(bodyLanguage, acceptLanguage) {
  let raw = '';
  if (typeof bodyLanguage === 'string' && bodyLanguage.trim()) {
    raw = bodyLanguage.trim();
  } else if (typeof acceptLanguage === 'string') {
    raw = acceptLanguage.split(',')[0].trim();
  }
  const match = raw.slice(0, 40).match(/^[A-Za-z]{2,3}(?:[-_][A-Za-z0-9]{2,8}){0,2}/);
  if (!match) return '';
  return match[0].replace(/_/g, '-').slice(0, 24);
}
