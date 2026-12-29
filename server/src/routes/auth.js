import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../db.js';
import { config } from '../config.js';
import { authMiddleware, invalidateUserTokenCache } from '../middlewares/auth.js';
import { createLoginLimiter, createRateLimiter } from '../middlewares/rateLimit.js';
import { recordAudit } from '../services/auditService.js';
import {
  DUMMY_PASSWORD_HASH,
  hashPassword,
  needsRehash,
  verifyPassword
} from '../utils/password.js';

const router = Router();

// 本项目是个人使用的单管理员站点，注册接口已关闭（不再开放任何人自助创建管理员）。
// 管理员账号通过 `npm run db:seed` 初始化，密码通过 `npm run set-password` 或后台在线修改。

// 登录限流：IP + username 双维度防爆破，预占计数杜绝并发竞态，成功登录清零计数
const loginLimiter = createLoginLimiter({
  windowMs: config.loginWindowMs,
  max: config.loginMaxAttempts
});

function signUserToken(user) {
  return jwt.sign(
    {
      id: user.id,
      username: user.username,
      role: user.role || 'admin',
      tv: user.tokenVersion ?? 0
    },
    config.jwtSecret,
    {
      algorithm: 'HS256',
      expiresIn: config.jwtExpiresIn
    }
  );
}

router.post('/login', loginLimiter, async (req, res) => {
  try {
    const { username, password } = req.body || {};

    if (typeof username !== 'string' || typeof password !== 'string' || !username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    const user = await prisma.user.findUnique({ where: { username } });

    // 用户不存在时同样执行一次异步 scrypt 比对，抹平时序差异，防止用户名枚举
    const isValid = await verifyPassword(password, user ? user.password : DUMMY_PASSWORD_HASH);

    if (!user || !isValid) {
      // 统一错误信息，不泄露账号是否存在
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // 兼容旧 bcrypt 哈希：验证通过后静默升级为异步 scrypt 哈希落库
    if (needsRehash(user.password)) {
      try {
        const upgradedHash = await hashPassword(password);
        await prisma.user.update({
          where: { id: user.id },
          data: { password: upgradedHash }
        });
      } catch (upgradeErr) {
        console.warn('[auth] silent scrypt password upgrade skipped:', upgradeErr.message);
      }
    }

    const token = signUserToken(user);
    recordAudit(req, {
      userId: user.id,
      username: user.username,
      action: 'auth.login',
      target: user.username,
      detail: '管理员登录成功'
    });

    res.json({
      token,
      user: { id: user.id, username: user.username, role: user.role || 'admin' }
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed' });
  }
});

// 在线修改密码专用限流：防止短时泄露的有效 Token 暴力枚举原密码（15 分钟最多 10 次）
const changePasswordLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyGenerator: (req) => `chgpwd:${req.user?.id || 'anon'}:${req.ip || 'unknown'}`,
  message: '修改密码尝试过于频繁，请 15 分钟后再试'
});

/** 在线修改管理员密码：校验原密码后更新 scrypt 哈希并自增 tokenVersion（吊销全部旧 Token） */
router.post('/change-password', authMiddleware, changePasswordLimiter, async (req, res) => {
  try {
    const { oldPassword, newPassword } = req.body || {};

    if (typeof oldPassword !== 'string' || !oldPassword) {
      return res.status(400).json({ error: '请输入当前密码' });
    }
    if (typeof newPassword !== 'string' || newPassword.length < 8 || !newPassword.trim()) {
      return res.status(400).json({ error: '新密码长度至少 8 位且不能为空白' });
    }
    if (oldPassword === newPassword) {
      return res.status(400).json({ error: '新密码不能与当前密码相同' });
    }

    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) {
      return res.status(401).json({ error: 'User not found' });
    }

    const validOld = await verifyPassword(oldPassword, user.password);
    if (!validOld) {
      return res.status(400).json({ error: '当前密码错误' });
    }

    const hashed = await hashPassword(newPassword);
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        password: hashed,
        tokenVersion: { increment: 1 }
      }
    });

    invalidateUserTokenCache(user.id);
    const token = signUserToken(updated);

    recordAudit(req, {
      action: 'auth.change_password',
      target: updated.username,
      detail: '管理员在线修改密码，已吊销旧令牌'
    });

    res.json({
      message: '密码修改成功',
      token,
      user: { id: updated.id, username: updated.username, role: updated.role || 'admin' }
    });
  } catch (err) {
    console.error('Change password error:', err);
    res.status(500).json({ error: '修改密码失败' });
  }
});

export default router;
