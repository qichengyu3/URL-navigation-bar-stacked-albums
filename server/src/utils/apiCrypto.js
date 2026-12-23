import crypto from 'crypto';

/**
 * API 反爬：请求签名 + 响应加密。
 *
 * 说明：前端 JS 是公开的，任何写死在前端的密钥理论上都能被「分析 JS」的高级爬虫
 * 提取复现，因此本方案无法做到 100% 杜绝，目标是：
 *   1. 挡住「直接 curl /api 拿明文」的低成本爬虫；
 *   2. 抬高「抓包看明文 / 批量重放」的成本。
 *
 * 密钥来源：环境变量 API_SIGN_SECRET；本地开发回退到固定默认值（生产部署时在
 * 后端 .env 与前端构建环境变量里保持一致）。
 */

export function getApiSignSecret() {
  return process.env.API_SIGN_SECRET || 'local-dev-api-sign-secret-2026';
}

/** 由签名密钥派生 AES-256 密钥（与签名共用同一把密钥，简化配置） */
function aesKey(secret) {
  return crypto.createHash('sha256').update(secret).digest();
}

/**
 * 计算请求签名：HMAC-SHA256(`${timestamp}.${method}.${path}`)
 * 注意：path 取路径部分（不含 query），前后端需保持一致。
 */
export function signRequest(secret, timestamp, method, path) {
  return crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${method}.${path}`)
    .digest('hex');
}

/** AES-256-GCM 加密，输出带 'enc:' 前缀的 base64（iv+tag+cipher） */
export function encryptPayload(secret, plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', aesKey(secret), iv);
  const enc = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return 'enc:' + Buffer.concat([iv, tag, enc]).toString('base64');
}

/** 解密 encryptPayload() 的输出；失败返回 null */
export function decryptPayload(secret, ciphertext) {
  if (!ciphertext || !String(ciphertext).startsWith('enc:')) return null;
  try {
    const buf = Buffer.from(String(ciphertext).slice(4), 'base64');
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const enc = buf.subarray(28);
    const decipher = crypto.createDecipheriv('aes-256-gcm', aesKey(secret), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}
