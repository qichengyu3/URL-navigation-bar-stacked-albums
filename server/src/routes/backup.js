import { Router } from 'express';
import { authMiddleware } from '../middlewares/auth.js';
import {
  MAX_BACKUPS,
  listBackups,
  createBackup,
  readBackup,
  readBackupRaw,
  deleteBackups,
  restoreBackup,
  withBackupLock
} from '../services/backupService.js';
import { recordAudit } from '../services/auditService.js';

const router = Router();

/**
 * 服务端备份快照（全量分类/网站 + 博客分类/文章）。
 * - 备份文件在服务端以 AES-256-GCM 加密信封落盘，下载得到的也是密文文件；
 * - 「恢复」由服务端用同一把密钥解密后整体写回，旧版明文备份仍可恢复。
 */

/** 列表 */
router.get('/', authMiddleware, async (req, res) => {
  try {
    const backups = await listBackups();
    res.json({ maxBackups: MAX_BACKUPS, backups });
  } catch (err) {
    console.error('List backups error:', err);
    res.status(500).json({ error: '获取备份列表失败' });
  }
});

/** 创建一份新备份（与自动备份、恢复互斥：进程锁被占用时返回 409） */
router.post('/', authMiddleware, async (req, res) => {
  try {
    const label = typeof req.body?.label === 'string' ? req.body.label.slice(0, 100) : '';
    const entry = await withBackupLock(() => createBackup({ label }), { reason: 'manual' });
    recordAudit(req, {
      action: 'backup.create',
      target: entry.filename,
      detail: `label=${label || '手动备份'}, sites=${entry.siteCount}, posts=${entry.postCount || 0}`
    });
    res.json(entry);
  } catch (err) {
    if (err?.code === 'BACKUP_LOCKED') return res.status(409).json({ error: err.message });
    console.error('Create backup error:', err);
    res.status(500).json({ error: '创建备份失败' });
  }
});

/** 下载指定备份（返回加密后的备份文件原文） */
router.get('/:name/download', authMiddleware, async (req, res) => {
  try {
    const raw = await readBackupRaw(req.params.name);

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${req.params.name}"`);
    res.send(raw);
  } catch (err) {
    if (err.message === '备份文件不存在') {
      return res.status(404).json({ error: err.message });
    }
    if (err.message === '非法的备份文件名') {
      return res.status(400).json({ error: err.message });
    }
    console.error('Download backup error:', err);
    res.status(500).json({ error: '下载备份失败' });
  }
});

/** 用备份整体恢复数据 */
router.post('/:name/restore', authMiddleware, async (req, res) => {
  try {
    // 恢复期间持有进程锁，避免自动备份在替换数据的中途生成快照
    const result = await withBackupLock(() => restoreBackup(req.params.name), { reason: 'restore' });

    if (result.error) {
      return res.status(400).json({ error: result.error });
    }

    recordAudit(req, {
      action: 'backup.restore',
      target: req.params.name,
      detail: result.counts || {}
    });

    res.json({
      message: '数据已恢复',
      counts: result.counts,
      safetyBackup: result.safetyBackup
    });
  } catch (err) {
    if (err?.code === 'BACKUP_LOCKED') return res.status(409).json({ error: err.message });
    if (err.message === '备份文件不存在') {
      return res.status(404).json({ error: err.message });
    }
    if (
      err.message === '非法的备份文件名' ||
      err.message === '备份文件已损坏，无法解析' ||
      err.message === '备份文件解密失败（密钥不匹配或文件已损坏）'
    ) {
      return res.status(400).json({ error: err.message });
    }
    console.error('Restore backup error:', err);
    res.status(500).json({ error: '恢复失败' });
  }
});

/** 删除备份（单个） */
router.delete('/:name', authMiddleware, async (req, res) => {
  try {
    const result = await deleteBackups([req.params.name]);

    if (result.removed === 0) {
      return res.status(404).json({ error: '备份文件不存在' });
    }

    recordAudit(req, {
      action: 'backup.delete',
      target: req.params.name,
      detail: `removed=${result.removed}`
    });

    res.json({ message: '已删除', removed: result.removed });
  } catch (err) {
    if (err.message === '非法的备份文件名') {
      return res.status(400).json({ error: err.message });
    }
    console.error('Delete backup error:', err);
    res.status(500).json({ error: '删除备份失败' });
  }
});

export default router;
