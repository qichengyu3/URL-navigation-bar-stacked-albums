import fsp from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import * as ip2region from 'ip2region-ts';
import { Reader as MmdbReader } from 'mmdb-lib';

/**
 * 离线 IP 归属地查询，不请求任何外部接口。
 *
 * 数据来源（两库互补）：
 * - ip2region（随 ip2region-ts 依赖内置）：中国大陆 IPv4 精确到省/市/运营商，作为国内地址的首选；
 * - GeoLite2 City（server/data/GeoLite2-City.mmdb，可选）：海外地址与 IPv6 的补充。
 *   实测 ip2region 对部分海外网段会整段误判（例如华为云新加坡的地址被标成美国/法国），
 *   因此「非中国大陆」和 IPv6 一律优先用 GeoLite2 校正；库文件缺失时自动退回 ip2region。
 *
 * 返回结构：{ ip, country, region(省), city, isp }
 *
 * This product includes GeoLite2 data created by MaxMind, available from https://www.maxmind.com
 */

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GEOLITE_FILE = path.join(__dirname, '../../data/GeoLite2-City.mmdb');

/* ---------------- ip2region & GeoLite2 异步加载 ---------------- */
let searcher = null;
let ip2regionFailed = false;
let mmdbReader = null;
let mmdbFailed = false;
let warmupPromise = null;

async function loadIp2regionAsync() {
  if (searcher || ip2regionFailed) return searcher;
  try {
    const buffer = await fsp.readFile(ip2region.defaultDbFile);
    searcher = ip2region.newWithBuffer(buffer);
  } catch (err) {
    ip2regionFailed = true;
    console.warn('[ipGeo] ip2region 数据加载失败：', err.message);
  }
  return searcher;
}

async function loadMmdbAsync() {
  if (mmdbReader || mmdbFailed) return mmdbReader;
  try {
    const buffer = await fsp.readFile(GEOLITE_FILE);
    mmdbReader = new MmdbReader(buffer);
  } catch (err) {
    mmdbFailed = true;
    if (err?.code !== 'ENOENT') {
      console.warn('[ipGeo] GeoLite2 数据库加载失败，海外归属地将退回 ip2region：', err.message);
    }
  }
  return mmdbReader;
}

/**
 * 异步预热离线 IP 归属地库（ip2region + GeoLite2-City.mmdb）。
 * 使用 fs/promises 非阻塞加载，消除首个海外/IPv6 请求同步 readFileSync 阻塞主线程。
 */
export function warmupIpGeo() {
  if (!warmupPromise) {
    warmupPromise = Promise.all([loadIp2regionAsync(), loadMmdbAsync()]).then(() => ({
      ip2region: Boolean(searcher),
      mmdb: Boolean(mmdbReader)
    }));
  }
  return warmupPromise;
}

const MUNICIPALITIES = { 北京: '北京市', 上海: '上海市', 天津: '天津市', 重庆: '重庆市' };

const CN_PROVINCE_SHORT = {
  河北: '河北省', 山西: '山西省', 辽宁: '辽宁省', 吉林: '吉林省', 黑龙江: '黑龙江省',
  江苏: '江苏省', 浙江: '浙江省', 安徽: '安徽省', 福建: '福建省', 江西: '江西省',
  山东: '山东省', 河南: '河南省', 湖北: '湖北省', 湖南: '湖南省', 广东: '广东省',
  海南: '海南省', 四川: '四川省', 贵州: '贵州省', 云南: '云南省', 陕西: '陕西省',
  甘肃: '甘肃省', 青海: '青海省',
  内蒙古: '内蒙古自治区', 广西: '广西壮族自治区', 西藏: '西藏自治区',
  宁夏: '宁夏回族自治区', 新疆: '新疆维吾尔自治区'
};

/** GeoLite2 的中文省份是短称（如「浙江」），统一成和 ip2region 一致的「浙江省」 */
function normalizeCnProvince(region) {
  if (!region) return '';
  if (/[省市]$|自治区|特别行政区/.test(region)) return region;
  if (MUNICIPALITIES[region]) return MUNICIPALITIES[region];
  return CN_PROVINCE_SHORT[region] || region;
}

function mmdbLookup(ip) {
  const reader = mmdbReader;
  if (!reader) return null;
  try {
    const r = reader.get(ip);
    if (!r || !r.country) return null;
    const name = (o) => (o?.names ? (o.names['zh-CN'] || o.names.en || '') : '');
    const rawCountry = name(r.country);
    if (!rawCountry) return null;

    // 港澳台按国内规范称呼
    if (/香港/.test(rawCountry)) return { country: '中国香港', region: '', city: '', isp: '' };
    if (/澳门/.test(rawCountry)) return { country: '中国澳门', region: '', city: '', isp: '' };
    if (/台湾/.test(rawCountry)) return { country: '中国台湾', region: '', city: '', isp: '' };

    const country = rawCountry.trim();
    let region = name(r.subdivisions?.[0]);
    if (country === '中国') region = normalizeCnProvince(region);
    return { country, region, city: name(r.city), isp: '' };
  } catch {
    return null;
  }
}

/* ---------------- 对外接口 ---------------- */

/** 归一化客户端 IP：去掉 IPv4 映射前缀、IPv6 zone id 和方括号 */
export function normalizeIp(raw) {
  let ip = String(raw || '').trim();
  if (!ip) return '';
  if (ip.startsWith('[') && ip.endsWith(']')) ip = ip.slice(1, -1);
  const zone = ip.indexOf('%');
  if (zone !== -1) ip = ip.slice(0, zone);
  ip = ip.replace(/^::ffff:/i, '');
  return ip.slice(0, 64);
}

const pick = (value) => (value && value !== '0' ? value : '');

/**
 * 查询 IP 归属地。
 * 返回 { ip, country, region, city, isp }，查询失败/内网/未收录时归属地字段为空串。
 */
export async function lookupIp(raw) {
  const ip = normalizeIp(raw);
  const empty = { ip, country: '', region: '', city: '', isp: '' };
  if (!ip) return empty;
  if (ip === '::1' || ip === 'localhost' || ip === '127.0.0.1') {
    return { ...empty, country: '本机' };
  }

  if ((!searcher && !ip2regionFailed) || (!mmdbReader && !mmdbFailed)) {
    await warmupIpGeo();
  }

  // 1) IPv4 先用 ip2region（国内省级 + 运营商准确率更高）
  if (ip2region.isValidIp(ip)) {
    const s = searcher;
    if (s) {
      try {
        const res = await s.search(ip);
        const rawRegion = String(res?.region || '');
        if (/内网IP/.test(rawRegion)) return { ...empty, country: '内网' };

        // ip2region 格式：国家|区域|省份|城市|ISP
        const parts = rawRegion.split('|');
        let country = pick(parts[0]);
        let region = pick(parts[2]);
        const city = pick(parts[3]);
        const isp = pick(parts[4]) === '内网IP' ? '' : pick(parts[4]);

        if (country === '中国') {
          if (MUNICIPALITIES[region]) region = MUNICIPALITIES[region];
          return { ip, country, region, city, isp };
        }

        // 海外地址：ip2region 对云厂商网段精度差，优先用 GeoLite2 校正
        const mm = mmdbLookup(ip);
        if (mm && mm.country) return { ip, ...mm };
        return { ip, country, region, city, isp };
      } catch {
        // 落到 GeoLite2
      }
    }
  }

  // 2) IPv6（ip2region 不收录）或 ip2region 不可用：交给 GeoLite2
  const mm = mmdbLookup(ip);
  if (mm && mm.country) return { ip, ...mm };
  return empty;
}
