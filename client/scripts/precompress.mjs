/**
 * 构建后把 dist 下的文本资源预压缩成 .gz（nginx 开启 gzip_static 后直接发送 .gz，省掉实时压缩 CPU）。
 * 体积小于 1KB 的不压，收益太小。
 */
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
const EXTS = new Set(['.js', '.css', '.html', '.svg']);
let count = 0;
let saved = 0;

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
      continue;
    }
    if (!EXTS.has(path.extname(entry.name).toLowerCase())) continue;
    const buf = fs.readFileSync(full);
    if (buf.length < 1024) continue;
    const gz = zlib.gzipSync(buf, { level: 9 });
    if (gz.length >= buf.length) continue;
    fs.writeFileSync(full + '.gz', gz);
    count += 1;
    saved += buf.length - gz.length;
  }
}

if (!fs.existsSync(dist)) {
  console.error('[precompress] dist 不存在，请先执行 vite build');
  process.exit(1);
}

// 把当前版本的前台静态资源清单注入 sw.js，Service Worker 安装时一次性预缓存（离线也能打开应用壳）
function injectSwPrecache() {
  const swPath = path.join(dist, 'sw.js');
  if (!fs.existsSync(swPath)) return;
  const assetsDir = path.join(dist, 'assets');
  const list = [];
  if (fs.existsSync(assetsDir)) {
    for (const name of fs.readdirSync(assetsDir).sort()) {
      if (!/\.(js|css)$/.test(name)) continue;
      // 仅预缓存轻量前台核心壳；后台页、Element Plus 组件、dayjs、Markdown 解析器等一律按需访问时再由 SW 运行时缓存
      if (/^(Admin|el-|dayjs|markdown|LoginPage|NotFound|BarList)/i.test(name)) continue;
      list.push('/assets/' + name);
    }
  }
  const src = fs.readFileSync(swPath, 'utf8');
  const marker = '/*__PRECACHE__*/ []';
  if (!src.includes(marker)) {
    console.warn('[precompress] sw.js 未找到预缓存占位符，跳过注入');
    return;
  }
  fs.writeFileSync(swPath, src.replace(marker, JSON.stringify(list)));
  console.log(`[precompress] sw 预缓存清单已注入：${list.length} 个前台资源`);
}
injectSwPrecache();

walk(dist);
console.log(`[precompress] ${count} 个文件已生成 .gz，共节省 ${(saved / 1024).toFixed(0)} KB`);
