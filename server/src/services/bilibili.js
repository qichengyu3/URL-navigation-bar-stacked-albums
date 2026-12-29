import axios from 'axios';

/**
 * 哔哩哔哩视频链接处理：
 * - parseBilibiliInput：校验后台填写的链接 / BV 号，规范化为视频链接并提取 BV 号
 * - fetchBilibiliMeta：调用 B 站公开接口抓视频标题和封面（用于文章页预览卡片），失败返回 null
 * 只允许 bilibili.com / b23.tv / bilibili.tv 域名，不请求用户提供的任意地址（无 SSRF 面）。
 */

const BVID_EXACT_RE = /^BV[0-9A-Za-z]{10}$/;
const BVID_IN_TEXT_RE = /BV[0-9A-Za-z]{10}/;
const BILI_HOST_RE = /^(?:[a-z0-9-]+\.)*(?:bilibili\.com|b23\.tv|bilibili\.tv)$/i;

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

/** 用户输入（链接或 BV 号）→ { url, bvid }；不合法 → { error } */
export function parseBilibiliInput(raw) {
  const input = String(raw ?? '').trim();
  if (!input) return { url: '', bvid: '' };
  if (input.length > 500) return { error: 'B 站链接过长' };

  // 直接填 BV 号
  if (BVID_EXACT_RE.test(input)) {
    return { url: `https://www.bilibili.com/video/${input}`, bvid: input };
  }

  let parsed;
  try {
    parsed = new URL(input);
  } catch {
    return { error: 'B 站链接格式不正确（请粘贴视频页链接或 BV 号）' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { error: 'B 站链接只支持 http(s)' };
  }
  if (!BILI_HOST_RE.test(parsed.hostname)) {
    return { error: '只支持哔哩哔哩（bilibili.com / b23.tv）的视频链接' };
  }

  // 从路径或查询参数里提取 BV 号（b23.tv 短链没有，保留原链接）
  const m = `${parsed.pathname}${parsed.search}`.match(BVID_IN_TEXT_RE);
  const bvid = m ? m[0] : '';
  if (bvid) {
    const p = parsed.searchParams.get('p');
    const page = p && /^\d{1,3}$/.test(p) && p !== '1' ? `?p=${p}` : '';
    return { url: `https://www.bilibili.com/video/${bvid}${page}`, bvid };
  }
  return { url: input, bvid: '' };
}

/* B 站接口在机房 IP 上不带 Cookie 会返回 412，先拿一个 buvid3 再带上去请求 */
let fingerCache = { value: '', at: 0 };
async function getBuvid3() {
  if (fingerCache.value && Date.now() - fingerCache.at < 30 * 60 * 1000) return fingerCache.value;
  try {
    const { data } = await axios.get('https://api.bilibili.com/x/frontend/finger/spi', {
      timeout: 5000,
      headers: { 'User-Agent': UA }
    });
    const b3 = data?.data?.b_3;
    if (typeof b3 === 'string' && b3) {
      fingerCache = { value: b3, at: Date.now() };
      return b3;
    }
  } catch {
    // 拿不到就不带 Cookie 重试
  }
  return '';
}

async function biliHeaders() {
  const b3 = await getBuvid3();
  const headers = { 'User-Agent': UA, Referer: 'https://www.bilibili.com/' };
  if (b3) headers.Cookie = `buvid3=${b3}infoc; b_nut=${Math.floor(Date.now() / 1000)}`;
  return headers;
}

/** 抓取 B 站视频标题与封面（固定请求 api.bilibili.com）；失败返回 null，不抛异常 */
export async function fetchBilibiliMeta(bvid) {
  if (!BVID_EXACT_RE.test(String(bvid || ''))) return null;
  try {
    const { data } = await axios.get('https://api.bilibili.com/x/web-interface/view', {
      params: { bvid },
      timeout: 6000,
      headers: await biliHeaders()
    });
    if (!data || data.code !== 0 || !data.data) return null;
    const title = typeof data.data.title === 'string' ? data.data.title.trim().slice(0, 120) : '';
    const pic = typeof data.data.pic === 'string' ? data.data.pic.trim() : '';
    // B 站返回的封面是 http://i0.hdslb.com/...，统一升级成 https，避免 HTTPS 页面混合内容被浏览器拦截
    const cover = /^https?:\/\//i.test(pic) ? pic.replace(/^http:\/\//i, 'https://') : '';
    return { title, cover };
  } catch {
    return null;
  }
}
