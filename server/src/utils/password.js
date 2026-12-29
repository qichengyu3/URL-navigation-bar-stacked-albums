import crypto from 'crypto';
import bcrypt from 'bcryptjs';

/**
 * 基于 Node 内置 crypto.scrypt 的异步密码哈希工具（在 C++ 线程池执行，不阻塞事件循环）。
 * 存储格式：scrypt$<N>$<r>$<p>$<saltHex>$<derivedKeyHex>
 * 同时向下兼容旧 bcryptjs 哈希（$2a$ / $2b$ / $2y$），支持登录成功后静默升级。
 */

const SCRYPT_PREFIX = 'scrypt$';
const DEFAULT_N = 16384;
const DEFAULT_R = 8;
const DEFAULT_P = 1;
const KEY_LEN = 64;
const SALT_BYTES = 16;

// 固定合法格式的虚拟 scrypt 哈希，用于用户不存在时做常量时间比对，防止用户名枚举
export const DUMMY_PASSWORD_HASH =
  'scrypt$16384$8$1$000102030405060708090a0b0c0d0e0f$' + 'a'.repeat(128);

function scryptAsync(password, salt, keylen, options) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keylen, options, (err, derivedKey) => {
      if (err) return reject(err);
      resolve(derivedKey);
    });
  });
}

export async function hashPassword(password) {
  const salt = crypto.randomBytes(SALT_BYTES).toString('hex');
  const derived = await scryptAsync(String(password), salt, KEY_LEN, {
    N: DEFAULT_N,
    r: DEFAULT_R,
    p: DEFAULT_P
  });
  return `${SCRYPT_PREFIX}${DEFAULT_N}$${DEFAULT_R}$${DEFAULT_P}$${salt}$${derived.toString('hex')}`;
}

export function isScryptHash(storedHash) {
  return typeof storedHash === 'string' && storedHash.startsWith(SCRYPT_PREFIX);
}

export function isBcryptHash(storedHash) {
  return typeof storedHash === 'string' && /^\$2[aby]\$\d{2}\$/.test(storedHash);
}

export function needsRehash(storedHash) {
  return !isScryptHash(storedHash);
}

export async function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string' || !storedHash) {
    return false;
  }

  if (isScryptHash(storedHash)) {
    const parts = storedHash.split('$');
    if (parts.length !== 6) return false;
    const N = Number.parseInt(parts[1], 10);
    const r = Number.parseInt(parts[2], 10);
    const p = Number.parseInt(parts[3], 10);
    const salt = parts[4];
    const hashHex = parts[5];

    if (!Number.isInteger(N) || !Number.isInteger(r) || !Number.isInteger(p) || !salt || !hashHex) {
      return false;
    }

    const expected = Buffer.from(hashHex, 'hex');
    if (expected.length === 0) return false;

    const derived = await scryptAsync(password, salt, expected.length, {
      N,
      r,
      p,
      maxmem: Math.max(32 * 1024 * 1024, 128 * N * r * 2)
    });

    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  }

  if (isBcryptHash(storedHash)) {
    return bcrypt.compare(password, storedHash);
  }

  return false;
}
