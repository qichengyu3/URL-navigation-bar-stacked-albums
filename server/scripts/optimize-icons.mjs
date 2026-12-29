import fsp from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { prisma } from '../src/db.js';
import { optimizeIconBuffer } from '../src/utils/iconConvert.js';

/**
 * 批量优化存量站点图标、软件图标与站点 Logo：
 * - 将 /uploads/ 下的 .ico 与大尺寸位图（> 96px 或 > 8KB）转换为最大 96×96 的轻量 WebP；
 * - 更新数据库对应 URL（默认保留原文件以防旧缓存引用 404；加 --delete-old 可删除已替换旧文件）；
 * - 加 --dry-run 仅统计预计节省体积，不改文件也不改数据库。
 *
 * 用法（在 server/ 目录下）：
 *   npm run optimize:icons -- --dry-run
 *   npm run optimize:icons
 */

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOAD_DIR = path.resolve(__dirname, '../uploads');
const DRY_RUN = process.argv.includes('--dry-run');
const DELETE_OLD = process.argv.includes('--delete-old');

const RASTER_EXTS = new Set(['.ico', '.png', '.jpg', '.jpeg', '.bmp', '.webp']);

function extractLocalFilename(url) {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim().split('?')[0];
  if (!trimmed.startsWith('/uploads/')) return null;
  const name = trimmed.slice('/uploads/'.length);
  if (!name || name.includes('/') || name.includes('\\') || name.includes('..')) return null;
  return name;
}

async function main() {
  const [sites, softwares, logoSetting] = await Promise.all([
    prisma.site.findMany({ where: { icon: { startsWith: '/uploads/' } }, select: { id: true, title: true, icon: true } }),
    prisma.software.findMany({ where: { icon: { startsWith: '/uploads/' } }, select: { id: true, name: true, icon: true } }),
    prisma.setting.findUnique({ where: { key: 'logo' } })
  ]);

  // 汇总待优化文件 -> 引用列表
  const refsByFile = new Map();
  const addRef = (url, ref) => {
    const name = extractLocalFilename(url);
    if (!name) return;
    const ext = path.extname(name).toLowerCase();
    if (!RASTER_EXTS.has(ext)) return;
    if (!refsByFile.has(name)) refsByFile.set(name, []);
    refsByFile.get(name).push(ref);
  };

  for (const s of sites) addRef(s.icon, { type: 'site', id: s.id, label: s.title });
  for (const sw of softwares) addRef(sw.icon, { type: 'software', id: sw.id, label: sw.name });
  if (logoSetting?.value) addRef(logoSetting.value, { type: 'setting', key: 'logo', label: 'site.logo' });

  let convertedFiles = 0;
  let skippedFiles = 0;
  let failedFiles = 0;
  let totalBefore = 0;
  let totalAfter = 0;

  for (const [name, refs] of refsByFile.entries()) {
    const srcPath = path.join(UPLOAD_DIR, name);
    const ext = path.extname(name).toLowerCase();
    let buf;
    try {
      buf = await fsp.readFile(srcPath);
    } catch {
      skippedFiles += 1;
      continue;
    }

    // 已经是很小的 WebP（<= 8KB）且非 ICO，直接跳过
    if (ext === '.webp' && buf.length <= 8 * 1024) {
      skippedFiles += 1;
      continue;
    }

    const res = await optimizeIconBuffer(buf, ext, { maxDim: 96, quality: 85 });
    if (!res.optimized || res.ext !== 'webp') {
      if (ext === '.ico') failedFiles += 1;
      else skippedFiles += 1;
      continue;
    }

    // 若已是 .webp 文件且体积缩小超过 5%，覆写为新文件名避免强缓存冲突
    const baseName = name.slice(0, -ext.length);
    const newName = ext === '.webp' ? `${baseName}-96.webp` : `${baseName}.webp`;
    const newUrl = `/uploads/${newName}`;
    const dstPath = path.join(UPLOAD_DIR, newName);

    totalBefore += buf.length;
    totalAfter += res.buffer.length;
    convertedFiles += 1;

    if (!DRY_RUN) {
      await fsp.writeFile(dstPath, res.buffer);
      for (const ref of refs) {
        if (ref.type === 'site') {
          await prisma.site.update({ where: { id: ref.id }, data: { icon: newUrl } });
        } else if (ref.type === 'software') {
          await prisma.software.update({ where: { id: ref.id }, data: { icon: newUrl } });
        } else if (ref.type === 'setting') {
          await prisma.setting.update({ where: { key: ref.key }, data: { value: newUrl } });
        }
      }
      if (DELETE_OLD && newName !== name) {
        await fsp.unlink(srcPath).catch(() => {});
      }
    }
  }

  const savedKb = ((totalBefore - totalAfter) / 1024).toFixed(1);
  console.log(
    JSON.stringify(
      {
        dryRun: DRY_RUN,
        referencedFiles: refsByFile.size,
        convertedFiles,
        skippedFiles,
        failedFiles,
        beforeKB: Number((totalBefore / 1024).toFixed(1)),
        afterKB: Number((totalAfter / 1024).toFixed(1)),
        savedKB: Number(savedKb)
      },
      null,
      2
    )
  );
}

main()
  .catch((err) => {
    console.error('[optimize-icons] failed:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
