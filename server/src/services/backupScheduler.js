import { listBackups, createBackup, withBackupLock } from './backupService.js';

/**
 * 每日自动备份调度：
 * - 每天凌晨 3:00（BACKUP_TZ，默认 Asia/Shanghai）自动创建一份「自动备份」
 * - 全程走 backupService 的进程锁（.backup.lock），与手动备份 / 恢复互斥，
 *   3:00 恰好有手动备份在跑时每隔 5 分钟重试，最多 3 次
 * - 服务启动时若最近一次 3:00 之后还没有自动备份（例如 3 点时服务没在跑），延迟 10 秒补一份
 * - 保留份数沿用 MAX_BACKUPS=10，超出自动删最旧的
 */

export const AUTO_BACKUP_LABEL = '自动备份';
const BACKUP_HOUR = 3;
const BACKUP_TZ = process.env.BACKUP_TZ || 'Asia/Shanghai';
const LOCK_RETRY_MS = 5 * 60 * 1000;
const MAX_LOCK_RETRIES = 3;
const STARTUP_CATCH_UP_MS = 10 * 1000;

let timer = null;
let startupTimer = null;
let started = false;

const partsFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: BACKUP_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23'
});

function zonedParts(date) {
  const out = {};
  for (const part of partsFormatter.formatToParts(date)) {
    if (part.type !== 'literal') out[part.type] = part.value;
  }
  return {
    year: Number(out.year),
    month: Number(out.month),
    day: Number(out.day),
    hour: Number(out.hour),
    minute: Number(out.minute),
    second: Number(out.second)
  };
}

/** 指定时区的墙上时间 → 对应 UTC 时刻（迭代修正时区偏移，兼容夏令时） */
function zonedTimeToUtc(year, month, day, hour, minute = 0, second = 0) {
  const wall = Date.UTC(year, month - 1, day, hour, minute, second);
  let guess = wall;
  for (let i = 0; i < 2; i++) {
    const p = zonedParts(new Date(guess));
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    const diff = wall - asUtc;
    if (diff === 0) break;
    guess += diff;
  }
  return new Date(guess);
}

/** 最近一次已经过去的 03:00（BACKUP_TZ） */
export function lastBackupBoundary(now = new Date()) {
  const p = zonedParts(now);
  const today = zonedTimeToUtc(p.year, p.month, p.day, BACKUP_HOUR);
  if (now.getTime() >= today.getTime()) return today;
  const prev = new Date(Date.UTC(p.year, p.month - 1, p.day - 1));
  return zonedTimeToUtc(prev.getUTCFullYear(), prev.getUTCMonth() + 1, prev.getUTCDate(), BACKUP_HOUR);
}

/** 下一次 03:00（BACKUP_TZ），严格晚于 now */
export function nextBackupTime(now = new Date()) {
  const p = zonedParts(now);
  let target = zonedTimeToUtc(p.year, p.month, p.day, BACKUP_HOUR);
  if (target.getTime() <= now.getTime()) {
    const next = new Date(Date.UTC(p.year, p.month - 1, p.day + 1));
    target = zonedTimeToUtc(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate(), BACKUP_HOUR);
  }
  return target;
}

function fmtInTz(date) {
  return date.toLocaleString('zh-CN', { timeZone: BACKUP_TZ, hour12: false });
}

/**
 * 执行一次自动备份（带进程锁）。
 * 锁内先检查「最近一次 3:00 之后是否已有自动备份」，已有则跳过，避免定时器与启动补跑重复创建。
 */
export async function runAutoBackup(retries = 0) {
  try {
    const result = await withBackupLock(
      async () => {
        const entries = await listBackups().catch(() => []);
        const boundary = lastBackupBoundary();
        const already = entries.some(
          (e) =>
            e.label === AUTO_BACKUP_LABEL &&
            e.createdAt &&
            new Date(e.createdAt).getTime() >= boundary.getTime()
        );
        if (already) return { skipped: true };
        const entry = await createBackup({ label: AUTO_BACKUP_LABEL });
        return { skipped: false, entry };
      },
      { reason: 'auto-backup' }
    );

    if (result.skipped) {
      console.log('[backup] 本周期已有自动备份，跳过');
    } else {
      const e = result.entry;
      console.log(
        `[backup] 自动备份完成：${e.filename}（${e.categoryCount} 个分类 / ${e.siteCount} 个网站 / ${e.size} 字节）`
      );
    }
    return result;
  } catch (err) {
    if (err?.code === 'BACKUP_LOCKED' && retries < MAX_LOCK_RETRIES) {
      console.warn(
        `[backup] 自动备份时检测到其他备份任务占用进程锁，${LOCK_RETRY_MS / 60000} 分钟后重试（${retries + 1}/${MAX_LOCK_RETRIES}）`
      );
      setTimeout(() => runAutoBackup(retries + 1), LOCK_RETRY_MS).unref?.();
    } else if (err?.code === 'BACKUP_LOCKED') {
      console.warn(`[backup] 自动备份多次遇到进程锁占用，今天跳过，明天 03:00 再试`);
    } else {
      console.error('[backup] 自动备份失败：', err);
    }
    return { skipped: false, error: err?.message || String(err) };
  }
}

function scheduleNext() {
  const now = new Date();
  const next = nextBackupTime(now);
  const delay = Math.max(1000, next.getTime() - now.getTime());
  timer = setTimeout(async () => {
    timer = null;
    await runAutoBackup();
    scheduleNext();
  }, delay);
  console.log(`[backup] 每日自动备份已启用：下次 ${fmtInTz(next)}（约 ${Math.round(delay / 60000)} 分钟后，时区 ${BACKUP_TZ}）`);
}

/** 启动每日自动备份调度（幂等：重复调用只生效一次） */
export function startBackupScheduler() {
  if (started) return;
  started = true;
  scheduleNext();
  // 启动补跑：若最近一次 3:00 之后还没有自动备份（例如 3 点服务没在运行），延迟 10 秒补一份
  startupTimer = setTimeout(() => {
    startupTimer = null;
    runAutoBackup();
  }, STARTUP_CATCH_UP_MS);
}

/** 停止调度（测试/优雅退出用） */
export function stopBackupScheduler() {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  if (startupTimer) {
    clearTimeout(startupTimer);
    startupTimer = null;
  }
  started = false;
}
