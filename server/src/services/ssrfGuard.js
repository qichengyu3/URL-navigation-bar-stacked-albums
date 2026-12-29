import dns from 'dns/promises';
import net, { isIP } from 'net';

/**
 * SSRF 防护：在服务端发起外部请求前，校验目标地址是否安全。
 *
 * 防护层次：
 * 1. 协议白名单（仅 http/https）
 * 2. 主机名黑名单（localhost、metadata 等）
 * 3. IP 字面量私网段拦截（IPv4 + IPv6 子网，基于 net.BlockList）
 * 4. DNS 解析后逐条校验解析结果，拦截指向内网/本机/云元数据服务的域名
 */

const BLOCKED_HOSTS = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata',
  'metadata.google.internal',
  'instance-data',
  'instance-data.ec2.internal',
  '169.254.169.254' // 各家云元数据服务
]);

const BLOCKED_HOST_SUFFIXES = ['.localhost', '.local', '.internal'];

// 内网 / 保留 / 组播 / 文档 / 云元数据等不允许访问的网段
const blockList = new net.BlockList();
for (const [addr, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10], // CGNAT
  ['127.0.0.0', 8],
  ['169.254.0.0', 16], // link-local / cloud metadata
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4], // reserved / broadcast
  ['255.255.255.255', 32]
]) {
  blockList.addSubnet(addr, prefix, 'ipv4');
}
for (const [addr, prefix] of [
  ['::', 128],
  ['::1', 128],
  ['64:ff9b::', 96], // NAT64
  ['64:ff9b:1::', 48],
  ['100::', 64],
  ['2001::', 32], // Teredo
  ['2001:db8::', 32],
  ['2002::', 16], // 6to4
  ['fc00::', 7], // unique local
  ['fe80::', 10], // link-local
  ['fec0::', 10], // site-local（已废弃）
  ['ff00::', 8] // multicast
]) {
  blockList.addSubnet(addr, prefix, 'ipv6');
}

/** 把 IPv6 文本展开成 8 个 16 位分组（支持 :: 缩写与末尾内嵌 IPv4）；非法返回 null */
function expandIPv6(input) {
  let v = String(input || '').toLowerCase().trim();
  if (!v || !v.includes(':')) return null;
  const lastColon = v.lastIndexOf(':');
  const tail = v.slice(lastColon + 1);
  if (tail.includes('.')) {
    const octets = tail.split('.').map((n) => Number(n));
    if (octets.length !== 4 || octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
    const hi = ((octets[0] << 8) | octets[1]).toString(16);
    const lo = ((octets[2] << 8) | octets[3]).toString(16);
    v = `${v.slice(0, lastColon + 1)}${hi}:${lo}`;
  }
  const halves = v.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':') : [];
  const tailParts = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - head.length - tailParts.length;
  if (halves.length === 1 && missing !== 0) return null;
  if (missing < 0) return null;
  const groups = [...head, ...Array(Math.max(0, missing)).fill('0'), ...tailParts];
  if (groups.length !== 8) return null;
  const nums = groups.map((g) => parseInt(g, 16));
  if (nums.some((n) => !Number.isFinite(n) || n < 0 || n > 0xffff)) return null;
  return nums;
}

function groupsToIPv4(hi, lo) {
  return `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
}

export function isPrivateAddress(ip) {
  if (!ip) return true;
  let value = String(ip).toLowerCase().trim().replace(/^\[|\]$/g, '');
  const zone = value.indexOf('%');
  if (zone !== -1) value = value.slice(0, zone);
  if (!value) return true;

  const family = isIP(value);
  if (family === 4) return blockList.check(value, 'ipv4');
  if (family !== 6) return true; // 非法 IP 一律视为不安全

  const groups = expandIPv6(value);
  if (!groups) return true;

  // IPv4-mapped（::ffff:a.b.c.d）与 IPv4-compatible（::a.b.c.d）统一按 IPv4 规则判断
  if (groups.slice(0, 5).every((g) => g === 0) && (groups[5] === 0xffff || groups[5] === 0)) {
    return blockList.check(groupsToIPv4(groups[6], groups[7]), 'ipv4');
  }
  // NAT64（64:ff9b::/96）内嵌 IPv4 同样按 IPv4 判断
  if (groups[0] === 0x64 && groups[1] === 0xff9b && groups.slice(2, 6).every((g) => g === 0)) {
    return blockList.check(groupsToIPv4(groups[6], groups[7]), 'ipv4');
  }

  return blockList.check(value, 'ipv6');
}

/**
 * 校验 URL 是否允许被服务端请求。
 * 通过返回 { url, address, family }（已校验的公网解析结果，用于绑定连接防 DNS Rebinding），不通过抛出 Error。
 */
export async function assertSafeUrl(rawUrl) {
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Only http/https protocols are allowed');
  }

  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  if (!hostname) {
    throw new Error('Missing hostname');
  }

  const lowerHost = hostname.toLowerCase();
  if (BLOCKED_HOSTS.has(lowerHost)) {
    throw new Error('Blocked hostname');
  }
  if (BLOCKED_HOST_SUFFIXES.some((suffix) => lowerHost.endsWith(suffix))) {
    throw new Error('Blocked hostname');
  }

  // 直接是 IP 字面量
  const ipFamily = isIP(hostname);
  if (ipFamily) {
    if (isPrivateAddress(hostname)) {
      throw new Error('Private/internal addresses are not allowed');
    }
    return { url, address: hostname, family: ipFamily };
  }

  // 域名：解析后逐条校验
  let addresses;
  try {
    addresses = await dns.lookup(hostname, { all: true });
  } catch {
    throw new Error('DNS resolution failed');
  }

  if (!addresses || addresses.length === 0) {
    throw new Error('DNS resolution returned no addresses');
  }

  for (const { address } of addresses) {
    if (isPrivateAddress(address)) {
      throw new Error('Private/internal addresses are not allowed');
    }
  }

  const preferred = addresses.find((a) => a.family === 4) || addresses[0];
  const resolvedFamily = preferred.family || isIP(preferred.address) || 4;
  return { url, address: preferred.address, family: resolvedFamily };
}

/** 非抛出版本：返回 { ok, reason, url, address, family } */
export async function checkSafeUrl(rawUrl) {
  try {
    const { url, address, family } = await assertSafeUrl(rawUrl);
    return { ok: true, url, address, family };
  } catch (err) {
    return { ok: false, reason: err.message };
  }
}
