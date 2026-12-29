import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { prisma } from './db.js';
import authRoutes from './routes/auth.js';
import categoryRoutes from './routes/categories.js';
import siteRoutes from './routes/sites.js';
import uploadRoutes from './routes/upload.js';
import iconRoutes from './routes/icons.js';
import settingsRoutes from './routes/settings.js';
import backupRoutes from './routes/backup.js';
import statsRoutes, { flushDurationBuffer } from './routes/stats.js';
import albumRoutes from './routes/albums.js';
import cosRoutes from './routes/cos.js';
import blogRoutes from './routes/blog.js';
import softwareRoutes from './routes/software.js';
import homeRoutes from './routes/home.js';
import seoRoutes from './routes/seo.js';
import { config } from './config.js';
import { createRateLimiter } from './middlewares/rateLimit.js';
import { createImageOptimizer } from './middlewares/imageOptimize.js';
import { startBackupScheduler, stopBackupScheduler } from './services/backupScheduler.js';
import { warmupIpGeo } from './utils/ipGeo.js';

const app = express();
// 不返回 X-Powered-By，少一个指纹头
app.disable('x-powered-by');
const PORT = config.port;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// 上传目录用绝对路径，避免依赖进程启动时的 cwd
const UPLOAD_DIR = path.join(__dirname, '../uploads');
// 缩放后的图片缓存目录（与原上传目录分离，不对外暴露目录列表）
const UPLOAD_CACHE_DIR = path.join(__dirname, '../uploads_cache');

// 只有明确部署在反向代理（nginx 等）后面才信任 X-Forwarded-For。
// 直接暴露公网时若信任 XFF，客户端可随意伪造该头，每次换一个「IP」，
// 从而绕过登录限流（暴力破解）和上传限流（盗刷对象存储流量）。
// 部署在反代后请设置环境变量 TRUST_PROXY=1。
if (process.env.TRUST_PROXY === '1') {
  app.set('trust proxy', 1);
}

/**
 * CORS 白名单。
 * - CORS_ORIGIN='*'（默认，开发）：放行全部
 * - 生产：写具体域名，多个用英文逗号分隔，如 https://blog.example.com
 * - 无 Origin 的请求（curl、服务端调用）与 Electron 打包后的 file:// 来源（Origin: null）需放行，
 *   否则电脑端「链接速存」连线上 API 会被浏览器 CORS 拦掉。
 *   鉴权走 Authorization: Bearer，不依赖 Cookie，因此放行 null 来源不会带来 CSRF 风险。
 */
const allowedOrigins =
  config.corsOrigin === '*' ? null : config.corsOrigin.split(',').map((s) => s.trim()).filter(Boolean);

app.use(cors({
  origin(origin, cb) {
    if (!origin || origin === 'null') return cb(null, true);
    if (!allowedOrigins) return cb(null, true);
    return cb(null, allowedOrigins.includes(origin));
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Timestamp', 'X-Sign']
}));

// 全局 JSON 请求体收紧为 512kb，防止匿名大请求体放大攻击；
// 仅对站点导入与博客发文/编辑路由跳过全局限制，在其路由鉴权后局部放宽至 10mb。
const defaultJsonParser = express.json({ limit: config.jsonBodyLimit });
const LARGE_JSON_ROUTES = [
  { method: 'POST', pattern: /^\/api\/sites\/import\/?$/ },
  { method: 'POST', pattern: /^\/api\/blog\/admin\/posts\/?$/ },
  { method: 'PUT', pattern: /^\/api\/blog\/admin\/posts\/\d+\/?$/ }
];
app.use((req, res, next) => {
  if (LARGE_JSON_ROUTES.some((r) => r.method === req.method && r.pattern.test(req.path))) {
    return next();
  }
  return defaultJsonParser(req, res, next);
});

// 全局限流：拦住脚本化的批量请求（登录接口另有更严格的失败计数限流）
const apiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 300
});

// /uploads 独立限流 + 缓存未命中动态转码限流，防 CPU / 磁盘放大 DoS
const uploadsLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 300,
  message: '静态资源请求过于频繁，请稍后再试'
});
const imageResizeMissLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 40,
  message: '图片动态缩放请求过于频繁，请稍后再试'
});

/**
 * 用户上传目录属于不可信内容：
 * - nosniff 阻止浏览器把响应猜成可执行类型
 * - CSP sandbox 让即使存在 SVG/HTML，直接打开时也无法执行脚本、无法访问同源存储
 *
 * 前面挂一层按需缩放中间件：/uploads/xxx.jpg?w=640&f=webp 走 sharp 转码并落盘缓存，
 * 不带 w 参数或不是位图（ico/svg 等）时直接交给下面的静态目录返回原文件。
 */
app.use('/uploads', uploadsLimiter, createImageOptimizer(UPLOAD_DIR, UPLOAD_CACHE_DIR, {
  maxConcurrency: 3,
  missLimiter: imageResizeMissLimiter
}));
app.use('/uploads', express.static(UPLOAD_DIR, {
  setHeaders(res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
    res.setHeader('Content-Disposition', 'inline');
  }
}));

// 注意：限流必须在业务路由之前注册，才能覆盖所有 /api 请求
app.use('/api', apiLimiter);

app.use('/api/auth', authRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/sites', siteRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/icons', iconRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/backup', backupRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/albums', albumRoutes);
app.use('/api/cos', cosRoutes);
app.use('/api/blog', blogRoutes);
app.use('/api/software', softwareRoutes);
app.use('/api/home', homeRoutes);

app.get('/api/health', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', db: 'ok', timestamp: new Date().toISOString() });
  } catch (err) {
    res.status(503).json({ status: 'error', db: 'unavailable', timestamp: new Date().toISOString() });
  }
});

// /api 下未匹配的路由统一返回 JSON，避免前端拿到 HTML 错误页
app.use('/api', (req, res) => {
  res.status(404).json({ error: `Not found: ${req.method} ${req.originalUrl}` });
});

// 面向搜索引擎的直出页面 + /sitemap.xml + /robots.txt：
// nginx 按 User-Agent 把爬虫请求反代到这里，普通访客仍由 nginx 直接返回 SPA 静态文件
app.use('/', seoRoutes);

app.use((err, req, res, next) => {
  console.error('Error:', err);
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: '请求体过大' });
  }
  // 5xx 不把内部错误信息（路径、堆栈、数据库细节）返回给客户端，避免泄露内部实现；
  // 详细信息只记录在服务端日志。4xx 保留 message（通常是无害的输入错误提示）。
  const status = Number.isInteger(err.status) ? err.status : 500;
  if (status >= 500) {
    return res.status(status).json({ error: 'Internal server error' });
  }
  res.status(status).json({
    error: typeof err.message === 'string' ? err.message : 'Bad request'
  });
});

// HOST 默认 0.0.0.0（本地开发时手机要能直连）；
// 生产部署在 Nginx 后面时设 HOST=127.0.0.1，让 Node 只监听本机，外网无法绕过 Nginx 直连。
const HOST = process.env.HOST || '0.0.0.0';

/**
 * SQLite 启动调优（失败不阻断启动）：
 * - WAL：读写不再互相阻塞，访问埋点/点击计数写入时列表接口仍可并发读
 * - synchronous=NORMAL：WAL 模式下兼顾安全与写入速度
 * - busy_timeout：写锁竞争时最多等待 5 秒，避免直接抛 SQLITE_BUSY
 */
async function tuneSqlite() {
  try {
    await prisma.$queryRawUnsafe('PRAGMA journal_mode=WAL');
    await prisma.$queryRawUnsafe('PRAGMA synchronous=NORMAL');
    await prisma.$queryRawUnsafe('PRAGMA busy_timeout=5000');
  } catch (err) {
    console.warn('[sqlite] tune skipped:', err.message);
  }
}
await tuneSqlite();

const server = app.listen(PORT, HOST, () => {
  console.log(`Server running on http://${HOST}:${PORT} (${config.isProd ? 'production' : 'development'})`);
  // 每天凌晨 3:00 自动备份数据（带进程锁，与手动备份/恢复互斥）
  startBackupScheduler();
  // 异步预热离线 IP 归属地库，避免首个海外/IPv6 请求阻塞事件循环
  warmupIpGeo().catch(() => {});
});

let shuttingDown = false;
async function gracefulShutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[server] Received ${signal}, shutting down gracefully...`);

  const forceTimer = setTimeout(() => {
    console.error('[server] Graceful shutdown timed out after 10s, forcing exit');
    process.exit(1);
  }, 10000);
  forceTimer.unref?.();

  try {
    stopBackupScheduler();

    await new Promise((resolve) => {
      server.close((err) => {
        if (err) console.warn('[server] server.close error:', err.message);
        resolve();
      });
    });

    await flushDurationBuffer();
    await prisma.$disconnect();
    clearTimeout(forceTimer);
    process.exit(0);
  } catch (err) {
    console.error('[server] Shutdown error:', err);
    clearTimeout(forceTimer);
    process.exit(1);
  }
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
