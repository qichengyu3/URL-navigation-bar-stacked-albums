import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { config } from '../config.js';
import {
  prisma,
  collectExportData,
  normalizeImportPayload,
  replaceAllData
} from './dataTransfer.js';
import { clearPrivacyIpModeCache } from '../routes/stats.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// 备份目录用绝对路径，避免依赖进程启动时的 cwd
const BACKUP_DIR = path.join(__dirname, '../../backups');
const INDEX_FILE = path.join(BACKUP_DIR, 'index.json');

/** 服务端保留的备份份数，超出后自动删除最旧的 */
export const MAX_BACKUPS = 10;

// 文件名格式固定，任何不匹配的一律拒绝，杜绝 ../ 之类的路径穿越
const NAME_RE = /^backup-\d{8}-\d{6}(?:-\d+)?\.json$/;

function pad(n) {
  return String(n).padStart(2, '0');
}

function buildBaseName(date) {
  const stamp = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}` +
    `-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
  return `backup-${stamp}`;
}

/** 校验文件名并解析成绝对路径；非法一律抛错 */
function resolveBackupPath(name) {
  if (typeof name !== 'string' || !NAME_RE.test(name)) {
    throw new Error('非法的备份文件名');
  }
  const target = path.resolve(BACKUP_DIR, name);
  // 双重保险：解析后的路径必须仍在备份目录内
  if (target !== path.join(BACKUP_DIR, name)) {
    throw new Error('非法的备份文件名');
  }
  return target;
}

async function ensureDir() {
  await fs.mkdir(BACKUP_DIR, { recursive: true });
}

async function fileExists(target) {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

/* ============================================================
   进程锁：定时自动备份、手动备份、恢复三条路径互斥，避免同时写 index.json / 备份文件
   ============================================================ */

const LOCK_FILE = path.join(BACKUP_DIR, '.backup.lock');
const LOCK_STALE_MS = 10 * 60 * 1000; // 超过 10 分钟视为进程异常退出遗留的僵尸锁

function makeLockError() {
  const err = new Error('备份任务正在进行中，请稍后再试');
  err.code = 'BACKUP_LOCKED';
  return err;
}

function isProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === 'EPERM';
  }
}

/** 锁文件已存在时判断是否僵尸锁（进程已不存在或超过 10 分钟），是则清掉返回 true */
async function clearStaleLock() {
  try {
    const st = await fs.stat(LOCK_FILE);
    let stale = Date.now() - st.mtimeMs > LOCK_STALE_MS;
    if (!stale) {
      try {
        const info = JSON.parse(await fs.readFile(LOCK_FILE, 'utf8'));
        if (info?.pid && !isProcessAlive(info.pid)) stale = true;
      } catch {
        // 锁内容损坏：按修改时间判断是否过期
      }
    }
    if (stale) {
      await fs.unlink(LOCK_FILE).catch(() => {});
      return true;
    }
    return false;
  } catch {
    // 锁文件已被释放
    return true;
  }
}

/**
 * 获取备份进程锁（独家创建锁文件 O_EXCL，跨协程/跨进程互斥）。
 * 成功返回 { ok: true, release }，被占用返回 { ok: false }。
 */
export async function acquireBackupLock(reason = 'backup') {
  await ensureDir();
  const payload = JSON.stringify({ pid: process.pid, reason, startedAt: new Date().toISOString() });
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const handle = await fs.open(LOCK_FILE, 'wx');
      try {
        await handle.writeFile(payload, 'utf8');
      } finally {
        await handle.close();
      }
      return {
        ok: true,
        release: async () => {
          try {
            await fs.unlink(LOCK_FILE);
          } catch {
            // 已经被清理过就不管了
          }
        }
      };
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
      const cleared = await clearStaleLock();
      if (!cleared) return { ok: false, reason: 'locked' };
    }
  }
  return { ok: false, reason: 'locked' };
}

/** 在进程锁保护下执行备份/恢复任务；锁被占用时抛出 code=BACKUP_LOCKED 的错误 */
export async function withBackupLock(fn, { reason = 'backup' } = {}) {
  const lock = await acquireBackupLock(reason);
  if (!lock.ok) throw makeLockError();
  try {
    return await fn();
  } finally {
    await lock.release();
  }
}

/* ============================================================
   备份加密：落盘前用 AES-256-GCM 整体加密，下载到的也是密文文件；
   恢复/导入时服务端自动解密（兼容旧版明文备份与旧密钥加密备份）。
   密钥与 JWT_SECRET 解耦：
   - 生产环境加密必须配置独立 BACKUP_ENC_KEY，否则拒绝执行；
   - 解密时优先用 BACKUP_ENC_KEY，失败后依次回退 COS_ENC_KEY / JWT_SECRET 以平滑兼容历史备份。
   ============================================================ */

function deriveAesKey(secret) {
  return crypto.createHash('sha256').update(String(secret)).digest();
}

function getBackupEncKey() {
  const dedicated = (process.env.BACKUP_ENC_KEY || '').trim();
  if (dedicated) return deriveAesKey(dedicated);
  if (process.env.NODE_ENV === 'production') {
    throw new Error('生产环境必须配置独立备份加密密钥（BACKUP_ENC_KEY）');
  }
  const devFallback = (process.env.COS_ENC_KEY || config.jwtSecret || '').trim();
  if (!devFallback) throw new Error('未配置备份加密密钥（BACKUP_ENC_KEY）');
  return deriveAesKey(devFallback);
}

function getDecryptionCandidateKeys() {
  const secrets = [
    process.env.BACKUP_ENC_KEY,
    process.env.COS_ENC_KEY,
    config.jwtSecret
  ]
    .map((s) => (typeof s === 'string' ? s.trim() : ''))
    .filter(Boolean);
  return [...new Set(secrets)].map(deriveAesKey);
}

function isEncryptedEnvelope(obj) {
  return !!(obj && typeof obj === 'object' && obj.encrypted === true && obj.format === 'tabhub-backup' && typeof obj.data === 'string');
}

function encryptBackupData(data) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getBackupEncKey(), iv);
  const plain = Buffer.from(JSON.stringify(data), 'utf8');
  const ciphertext = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  return JSON.stringify(
    {
      format: 'tabhub-backup',
      version: 2,
      encrypted: true,
      alg: 'aes-256-gcm',
      exportedAt: data?.exportedAt || new Date().toISOString(),
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      data: ciphertext.toString('base64')
    },
    null,
    2
  );
}

/** 明文（旧版备份）或加密信封（字符串或已解析对象）→ 备份数据对象 */
export function decryptBackupRaw(raw) {
  let parsed;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error('备份文件已损坏，无法解析');
    }
  } else {
    parsed = raw;
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('备份文件已损坏，无法解析');
  }
  if (isEncryptedEnvelope(parsed)) {
    const candidateKeys = getDecryptionCandidateKeys();
    if (candidateKeys.length === 0) {
      throw new Error('未配置备份解密密钥（BACKUP_ENC_KEY）');
    }
    const iv = Buffer.from(String(parsed.iv || ''), 'base64');
    const tag = Buffer.from(String(parsed.tag || ''), 'base64');
    const ciphertext = Buffer.from(String(parsed.data || ''), 'base64');

    for (const key of candidateKeys) {
      try {
        const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
        decipher.setAuthTag(tag);
        const plain = Buffer.concat([
          decipher.update(ciphertext),
          decipher.final()
        ]).toString('utf8');
        return JSON.parse(plain);
      } catch {
        // 尝试下一把历史兼容密钥
      }
    }
    throw new Error('备份文件解密失败（密钥不匹配或文件已损坏）');
  }
  return parsed;
}

/** 索引只存摘要，列表接口就不必把每个备份文件都读一遍 */
async function readIndex() {
  try {
    const raw = await fs.readFile(INDEX_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed.filter((e) => e && typeof e.filename === 'string');
  } catch {
    return null;
  }
}

async function writeIndex(entries) {
  const tmp = `${INDEX_FILE}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(entries, null, 2), 'utf8');
  await fs.rename(tmp, INDEX_FILE);
}

async function statEntry(filename) {
  const target = resolveBackupPath(filename);
  const stat = await fs.stat(target);

  let meta = {};
  try {
    const raw = await fs.readFile(target, 'utf8');
    let encrypted = false;
    try {
      encrypted = isEncryptedEnvelope(JSON.parse(raw));
    } catch {
      // 解析失败交给 decryptBackupRaw 统一抛「已损坏」
    }
    const data = decryptBackupRaw(raw);
    meta = {
      version: data?.version || '1.0',
      label: data?.meta?.label || '',
      createdAt: data?.exportedAt || stat.mtime.toISOString(),
      categoryCount: Array.isArray(data?.categories) ? data.categories.length : (data?.meta?.categoryCount ?? 0),
      siteCount: Array.isArray(data?.sites) ? data.sites.length : (data?.meta?.siteCount ?? 0),
      blogCategoryCount: Array.isArray(data?.blogCategories) ? data.blogCategories.length : (data?.meta?.blogCategoryCount ?? 0),
      postCount: Array.isArray(data?.blogPosts) ? data.blogPosts.length : (data?.meta?.postCount ?? 0),
      albumCount: Array.isArray(data?.albums) ? data.albums.length : (data?.meta?.albumCount ?? null),
      photoCount: Array.isArray(data?.albums)
        ? data.albums.reduce((s, a) => s + (Array.isArray(a?.photos) ? a.photos.length : 0), 0)
        : (data?.meta?.photoCount ?? null),
      softwareCount: Array.isArray(data?.softwares) ? data.softwares.length : (data?.meta?.softwareCount ?? null),
      settingCount: Array.isArray(data?.settings) ? data.settings.length : (data?.meta?.settingCount ?? null),
      visitLogCount: Array.isArray(data?.visitLogs) ? data.visitLogs.length : (data?.meta?.visitLogCount ?? null),
      auditLogCount: Array.isArray(data?.auditLogs) ? data.auditLogs.length : (data?.meta?.auditLogCount ?? null),
      encrypted
    };
  } catch {
    // 文件损坏或密钥不匹配时至少保证能列出来，让用户在界面上看到并删除
    meta = {
      label: '',
      createdAt: stat.mtime.toISOString(),
      categoryCount: 0,
      siteCount: 0,
      blogCategoryCount: 0,
      postCount: 0,
      corrupted: true
    };
  }

  return { filename, size: stat.size, ...meta };
}

/** 索引丢失或损坏时，扫描目录重新建立 */
async function rebuildIndex() {
  await ensureDir();
  const files = (await fs.readdir(BACKUP_DIR)).filter((f) => NAME_RE.test(f));

  const entries = [];
  for (const filename of files) {
    try {
      entries.push(await statEntry(filename));
    } catch {
      // 跳过读不了的文件
    }
  }

  entries.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  await writeIndex(entries);
  return entries;
}

/**
 * 创建一份备份快照。
 * 返回该备份的摘要信息。
 */
export async function createBackup({ label = '' } = {}) {
  await ensureDir();

  const data = await collectExportData({ label });
  const now = new Date();
  const base = buildBaseName(now);

  let filename = `${base}.json`;
  let suffix = 1;
  while (await fileExists(path.join(BACKUP_DIR, filename))) {
    suffix += 1;
    filename = `${base}-${suffix}.json`;
  }

  const target = path.join(BACKUP_DIR, filename);
  const tmp = `${target}.tmp`;
  // 落盘前整体加密（AES-256-GCM）：磁盘上、下载到的都是密文信封，只有服务端能用密钥还原
  await fs.writeFile(tmp, encryptBackupData(data), { encoding: 'utf8', mode: 0o600 });
  // 先落临时文件再改名，避免进程中断留下写了一半的备份
  await fs.rename(tmp, target);

  let entries = (await readIndex()) || [];
  entries = entries.filter((e) => e.filename !== filename);
  entries.push({
    filename,
    version: data.version || '2.0',
    label: label || '',
    createdAt: data.exportedAt,
    categoryCount: data.meta.categoryCount,
    siteCount: data.meta.siteCount,
    blogCategoryCount: data.meta.blogCategoryCount ?? 0,
    postCount: data.meta.postCount ?? 0,
    albumCount: data.meta.albumCount ?? 0,
    photoCount: data.meta.photoCount ?? 0,
    softwareCount: data.meta.softwareCount ?? 0,
    settingCount: data.meta.settingCount ?? 0,
    visitLogCount: data.meta.visitLogCount ?? 0,
    auditLogCount: data.meta.auditLogCount ?? 0,
    encrypted: true,
    size: (await fs.stat(target)).size
  });

  const pruned = await prune(entries);
  await writeIndex(pruned);

  return pruned.find((e) => e.filename === filename) || entries[entries.length - 1];
}

/** 只保留最新 MAX_BACKUPS 份，超出的删文件 */
async function prune(entries) {
  const sorted = [...entries].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const keep = sorted.slice(0, MAX_BACKUPS);
  const drop = sorted.slice(MAX_BACKUPS);

  for (const entry of drop) {
    try {
      await fs.unlink(path.join(BACKUP_DIR, entry.filename));
    } catch {
      // 文件已经不在就算了，索引里剔掉即可
    }
  }

  return keep;
}

/** 列出所有备份，按时间倒序 */
export async function listBackups() {
  let entries = await readIndex();

  if (!entries) {
    return rebuildIndex();
  }

  // 与磁盘对账：文件被手工删掉的条目直接剔除
  const onDisk = new Set((await fs.readdir(BACKUP_DIR).catch(() => [])).filter((f) => NAME_RE.test(f)));
  const valid = entries.filter((e) => NAME_RE.test(e.filename) && onDisk.has(e.filename));

  if (valid.length !== entries.length) {
    await writeIndex(valid);
  }

  return valid.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

/** 读取备份文件原始内容（加密信封原样返回，供下载使用） */
export async function readBackupRaw(filename) {
  const target = resolveBackupPath(filename);

  if (!(await fileExists(target))) {
    throw new Error('备份文件不存在');
  }

  return fs.readFile(target, 'utf8');
}

/** 读取备份并解密为数据对象（兼容旧版明文备份） */
export async function readBackup(filename) {
  const raw = await readBackupRaw(filename);
  return decryptBackupRaw(raw);
}

/** 删除指定备份（支持批量） */
export async function deleteBackups(filenames) {
  if (!Array.isArray(filenames) || filenames.length === 0) {
    throw new Error('请选择要删除的备份');
  }

  // 先全部校验，任何一个文件名非法就整批拒绝，避免删掉一半才报错
  filenames.map(resolveBackupPath);

  let entries = (await readIndex()) || [];
  const removed = [];
  const missing = [];

  for (const filename of filenames) {
    try {
      await fs.unlink(path.join(BACKUP_DIR, filename));
      removed.push(filename);
    } catch (err) {
      // 文件本来就不在：索引里照旧剔除，但要如实告诉调用方没删到东西
      if (err.code !== 'ENOENT') throw err;
      missing.push(filename);
    }
  }

  const gone = [...removed, ...missing];
  entries = entries.filter((e) => !gone.includes(e.filename));
  await writeIndex(entries);

  return { removed: removed.length, missing: missing.length };
}

/**
 * 用备份文件整体恢复数据。
 * 恢复前会先给当前数据留一份快照，恢复错了还能退回去。
 */
export async function restoreBackup(filename) {
  const data = await readBackup(filename);
  const normalized = normalizeImportPayload(data);

  if (normalized.error) {
    return { error: normalized.error };
  }

  const safety = await createBackup({ label: `恢复 ${filename} 前自动备份` });

  // 传入完整的归一化数据（兼容 v1.0 / v1.1 / v2.0 备份，未包含的扩展模块保持现状不动）
  await prisma.$transaction((tx) => replaceAllData(tx, normalized.categories, normalized.sites, normalized), {
    timeout: 60000,
    maxWait: 10000
  });
  if (Array.isArray(normalized.settings)) {
    clearPrivacyIpModeCache();
  }

  return {
    counts: {
      categories: normalized.categories.length,
      sites: normalized.sites.length,
      posts: Array.isArray(normalized.blogPosts) ? normalized.blogPosts.length : null,
      blogCategories: Array.isArray(normalized.blogCategories) ? normalized.blogCategories.length : null,
      albums: Array.isArray(normalized.albums) ? normalized.albums.length : null,
      softwares: Array.isArray(normalized.softwares) ? normalized.softwares.length : null,
      settings: Array.isArray(normalized.settings) ? normalized.settings.length : null,
      clickLogs: Array.isArray(normalized.clickLogs) ? normalized.clickLogs.length : null,
      softwareClickLogs: Array.isArray(normalized.softwareClickLogs) ? normalized.softwareClickLogs.length : null,
      visitLogs: Array.isArray(normalized.visitLogs) ? normalized.visitLogs.length : null,
      auditLogs: Array.isArray(normalized.auditLogs) ? normalized.auditLogs.length : null
    },
    safetyBackup: safety.filename
  };
}

export { BACKUP_DIR };
