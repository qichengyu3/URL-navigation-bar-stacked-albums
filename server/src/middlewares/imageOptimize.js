import fsp from 'fs/promises';
import path from 'path';
import { createReadStream } from 'fs';
import sharp from 'sharp';

/**
 * 上传图片按需缩放（/uploads/xxx.jpg?w=640&f=webp）。
 *
 * 设计要点：
 * - 只处理 /uploads 根目录下的 jpg/jpeg/png/webp；.ico/.svg/动图等自动回退到原图（next()）
 * - 宽度收敛为固定白名单 [320, 480, 640, 800, 1400, 1600]（映射到最接近的档位），
 *   格式仅允许 webp / jpg（默认 webp），防任意参数组合导致的 CPU 与磁盘放大 DoS
 * - 限制 sharp 并发转码上限（默认 3），缓存未命中路径支持挂独立限流器
 * - 转码结果落盘缓存（uploads_cache/），同一规格只转一次；并发请求合并成一次转码
 * - 文件名严格校验（禁止路径分隔符与 ..），缓存目录与原上传目录分离
 * - 任何异常都静默回退到原始静态文件，不影响图片访问
 */
const RESIZABLE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const MIME = { webp: 'image/webp', jpg: 'image/jpeg' };
const ALLOWED_IMAGE_WIDTHS = [96, 320, 480, 640, 800, 1400, 1600];
// 与 utils/image.js 一致，拦截像素解压炸弹（约 1 亿像素上限）
const MAX_INPUT_PIXELS = 100 * 1e6;
export { ALLOWED_IMAGE_WIDTHS };

const inflight = new Map();

export function mapToAllowedWidth(rawWidth) {
  let best = ALLOWED_IMAGE_WIDTHS[0];
  let bestDiff = Math.abs(rawWidth - best);
  for (let i = 1; i < ALLOWED_IMAGE_WIDTHS.length; i++) {
    const candidate = ALLOWED_IMAGE_WIDTHS[i];
    const diff = Math.abs(rawWidth - candidate);
    if (diff < bestDiff) {
      best = candidate;
      bestDiff = diff;
    }
  }
  return best;
}

function createSemaphore(limit) {
  let active = 0;
  const queue = [];

  const acquire = () =>
    new Promise((resolve) => {
      if (active < limit) {
        active += 1;
        resolve();
      } else {
        queue.push(resolve);
      }
    });

  const release = () => {
    active -= 1;
    const next = queue.shift();
    if (next) {
      active += 1;
      next();
    }
  };

  return async function withSlot(task) {
    await acquire();
    try {
      return await task();
    } finally {
      release();
    }
  };
}

export function createImageOptimizer(uploadDir, cacheDir, options = {}) {
  const resolvedUpload = path.resolve(uploadDir);
  const resolvedCache = path.resolve(cacheDir);
  const maxConcurrency = Math.max(1, Number(options.maxConcurrency) || 3);
  const missLimiter = typeof options.missLimiter === 'function' ? options.missLimiter : null;
  const runWithConcurrency = createSemaphore(maxConcurrency);

  let cacheReady = null;
  const ensureCacheDir = () => {
    if (!cacheReady) {
      cacheReady = fsp.mkdir(resolvedCache, { recursive: true }).catch(() => {});
    }
    return cacheReady;
  };

  const runMissLimiter = (req, res) =>
    new Promise((resolve) => {
      if (!missLimiter) return resolve(true);
      let settled = false;
      const done = (allowed) => {
        if (settled) return;
        settled = true;
        resolve(allowed);
      };
      res.once('finish', () => done(false));
      missLimiter(req, res, () => done(true));
    });

  return function imageOptimizer(req, res, next) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();

    const widthParam = req.query?.w;
    if (widthParam === undefined || widthParam === '') return next();

    let name;
    try {
      name = decodeURIComponent(String(req.path || '').replace(/^\/+/, ''));
    } catch {
      return next();
    }
    if (!name || name.includes('/') || name.includes('\\') || name.includes('..') || !SAFE_NAME.test(name)) {
      return next();
    }
    const ext = path.extname(name).toLowerCase();
    if (!RESIZABLE_EXT.has(ext)) return next();

    const rawWidth = Number.parseInt(String(widthParam), 10);
    if (!Number.isFinite(rawWidth) || rawWidth <= 0) return next();
    const width = mapToAllowedWidth(rawWidth);
    const rawFmt = String(req.query?.f || '').toLowerCase();
    const fmt = rawFmt === 'jpg' || rawFmt === 'jpeg' ? 'jpg' : 'webp';

    const src = path.join(resolvedUpload, name);
    if (!src.startsWith(resolvedUpload + path.sep)) return next();
    const cacheFile = path.join(resolvedCache, `${name}.w${width}.${fmt}`);

    (async () => {
      try {
        await fsp.access(cacheFile);
        return await sendCache(res, cacheFile, fmt, width, req.method === 'HEAD');
      } catch {
        // 缓存未命中，继续检查原图
      }

      try {
        await fsp.access(src);
      } catch {
        return next();
      }

      // 优先复用正在进行中的同规格转码任务，避免冷缓存并发把限流配额重复扣光
      let pending = inflight.get(cacheFile);
      if (!pending) {
        // 仅在真正触发新的动态转码前走独立限流，防止恶意遍历未缓存规格打爆 CPU/磁盘
        const allowed = await runMissLimiter(req, res);
        if (!allowed || res.headersSent) return;

        // await 限流后再次检查 inflight，彻底杜绝并发重复入队
        pending = inflight.get(cacheFile);
        if (!pending) {
          pending = runWithConcurrency(async () => {
            await ensureCacheDir();
            const tmp = `${cacheFile}.${process.pid}.${Date.now()}.tmp`;
            try {
              const pipeline = sharp(src, { failOn: 'none', limitInputPixels: MAX_INPUT_PIXELS })
                .rotate()
                .resize({ width, withoutEnlargement: true });
              if (fmt === 'webp') await pipeline.webp({ quality: 78, effort: 4 }).toFile(tmp);
              else await pipeline.jpeg({ quality: 80, progressive: true, mozjpeg: true }).toFile(tmp);
              await fsp.rename(tmp, cacheFile);
            } catch (err) {
              fsp.unlink(tmp).catch(() => {});
              throw err;
            }
          }).finally(() => inflight.delete(cacheFile));
          inflight.set(cacheFile, pending);
        }
      }

      try {
        await pending;
        await sendCache(res, cacheFile, fmt, width, req.method === 'HEAD');
      } catch (err) {
        console.warn('[image] resize failed, fallback to original:', name, err.message);
        if (!res.headersSent) next();
      }
    })().catch((err) => {
      console.warn('[image] unexpected error, fallback to original:', name, err.message);
      if (!res.headersSent) next();
    });
  };
}

async function sendCache(res, cacheFile, fmt, width, headOnly) {
  const stat = await fsp.stat(cacheFile);
  res.setHeader('Content-Type', MIME[fmt]);
  res.setHeader('Content-Length', stat.size);
  res.setHeader('X-Image-Width', String(width));
  res.setHeader('X-Image-Format', fmt);
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
  res.setHeader('Content-Disposition', 'inline');
  if (headOnly) {
    res.end();
    return;
  }
  await new Promise((resolve, reject) => {
    const stream = createReadStream(cacheFile);
    stream.on('error', reject);
    stream.on('end', resolve);
    res.on('error', reject);
    stream.pipe(res);
  });
}
