import fsp from 'fs/promises';
import path from 'path';
import { createReadStream } from 'fs';
import sharp from 'sharp';

/**
 * 上传图片按需缩放（/uploads/xxx.jpg?w=640&f=webp）。
 *
 * 设计要点：
 * - 只处理 /uploads 根目录下的 jpg/jpeg/png/webp；.ico/.svg/动图等自动回退到原图（next()）
 * - 宽度量化到 80px 步长并限制在 16~2400，避免任意 w 参数把缓存目录撑爆
 * - 转码结果落盘缓存（uploads_cache/），同一规格只转一次；并发请求合并成一次转码
 * - 文件名严格校验（禁止路径分隔符与 ..），缓存目录与原上传目录分离
 * - 任何异常都静默回退到原始静态文件，不影响图片访问
 */
const RESIZABLE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const MIME = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg' };

const inflight = new Map();

export function createImageOptimizer(uploadDir, cacheDir) {
  const resolvedUpload = path.resolve(uploadDir);
  const resolvedCache = path.resolve(cacheDir);
  let cacheReady = null;
  const ensureCacheDir = () => {
    if (!cacheReady) {
      cacheReady = fsp.mkdir(resolvedCache, { recursive: true }).catch(() => {});
    }
    return cacheReady;
  };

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
    if (!Number.isFinite(rawWidth)) return next();
    const width = Math.min(2400, Math.max(16, Math.round(rawWidth / 80) * 80));
    const fmt = req.query.f === 'webp' ? 'webp' : req.query.f === 'png' ? 'png' : 'jpg';

    const src = path.join(resolvedUpload, name);
    if (!src.startsWith(resolvedUpload + path.sep)) return next();
    const cacheFile = path.join(resolvedCache, `${name}.w${width}.${fmt}`);

    (async () => {
      try {
        await fsp.access(cacheFile);
        return await sendCache(res, cacheFile, fmt, req.method === 'HEAD');
      } catch {
        // 缓存未命中，继续检查原图
      }

      try {
        await fsp.access(src);
      } catch {
        return next();
      }

      let pending = inflight.get(cacheFile);
      if (!pending) {
        pending = (async () => {
          await ensureCacheDir();
          const tmp = `${cacheFile}.${process.pid}.${Date.now()}.tmp`;
          try {
            const pipeline = sharp(src, { failOn: 'none' }).rotate().resize({ width, withoutEnlargement: true });
            if (fmt === 'webp') await pipeline.webp({ quality: 78, effort: 4 }).toFile(tmp);
            else if (fmt === 'png') await pipeline.png({ compressionLevel: 9, palette: true }).toFile(tmp);
            else await pipeline.jpeg({ quality: 80, progressive: true, mozjpeg: true }).toFile(tmp);
            await fsp.rename(tmp, cacheFile);
          } catch (err) {
            fsp.unlink(tmp).catch(() => {});
            throw err;
          }
        })().finally(() => inflight.delete(cacheFile));
        inflight.set(cacheFile, pending);
      }

      try {
        await pending;
        await sendCache(res, cacheFile, fmt, req.method === 'HEAD');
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

async function sendCache(res, cacheFile, fmt, headOnly) {
  const stat = await fsp.stat(cacheFile);
  res.setHeader('Content-Type', MIME[fmt]);
  res.setHeader('Content-Length', stat.size);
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
