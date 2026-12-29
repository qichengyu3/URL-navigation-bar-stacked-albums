import sharp from 'sharp';

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MAX_ICON_PIXELS = 25 * 1e6;

/**
 * 解码标准 Windows ICO 容器中的 BMP DIB 帧（支持 32/24/8/4 bit 未压缩 BI_RGB + AND 透明掩码）。
 * 返回 { raw: Buffer(RGBA), width, height } 或 null。
 */
function decodeIcoBmpDib(frame, dirWidth, dirHeight) {
  if (!frame || frame.length < 40) return null;
  const headerSize = frame.readUInt32LE(0);
  if (headerSize < 40 || headerSize > frame.length) return null;

  const biWidth = frame.readInt32LE(4) || dirWidth;
  const rawBiHeight = frame.readInt32LE(8);
  const topDown = rawBiHeight < 0;
  // ICO 里的 BMP DIB 高度固定为 2 * 真实高度（包含 XOR 颜色位图 + AND 透明度掩码）
  const biHeight = Math.floor(Math.abs(rawBiHeight) / 2) || dirHeight;
  const bitCount = frame.readUInt16LE(14);
  const compression = frame.readUInt32LE(16);
  const clrUsed = frame.readUInt32LE(32);

  if (compression !== 0) return null;
  if (biWidth <= 0 || biHeight <= 0 || biWidth > 1024 || biHeight > 1024) return null;
  if (![32, 24, 8, 4].includes(bitCount)) return null;

  const paletteCount = bitCount <= 8 ? (clrUsed > 0 ? clrUsed : 1 << bitCount) : 0;
  const paletteOffset = headerSize;
  const xorOffset = paletteOffset + paletteCount * 4;

  const xorRowStride = Math.floor((biWidth * bitCount + 31) / 32) * 4;
  const xorSize = xorRowStride * biHeight;
  const andOffset = xorOffset + xorSize;
  const andRowStride = Math.floor((biWidth + 31) / 32) * 4;

  if (xorOffset + xorSize > frame.length) return null;
  const hasAndMask = andOffset + andRowStride * biHeight <= frame.length;

  const rgba = Buffer.alloc(biWidth * biHeight * 4);

  let anyNonZeroAlpha = false;
  if (bitCount === 32) {
    for (let y = 0; y < biHeight; y++) {
      const rowOff = xorOffset + y * xorRowStride;
      for (let x = 0; x < biWidth; x++) {
        if (frame[rowOff + x * 4 + 3] !== 0) {
          anyNonZeroAlpha = true;
          break;
        }
      }
      if (anyNonZeroAlpha) break;
    }
  }

  for (let y = 0; y < biHeight; y++) {
    const srcY = topDown ? y : biHeight - 1 - y;
    const xorRow = xorOffset + srcY * xorRowStride;
    const andRow = andOffset + srcY * andRowStride;

    for (let x = 0; x < biWidth; x++) {
      const dst = (y * biWidth + x) * 4;
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 255;

      if (bitCount === 32) {
        const p = xorRow + x * 4;
        b = frame[p];
        g = frame[p + 1];
        r = frame[p + 2];
        a = anyNonZeroAlpha ? frame[p + 3] : 255;
      } else if (bitCount === 24) {
        const p = xorRow + x * 3;
        b = frame[p];
        g = frame[p + 1];
        r = frame[p + 2];
      } else if (bitCount === 8) {
        const idx = frame[xorRow + x];
        if (idx < paletteCount) {
          const po = paletteOffset + idx * 4;
          b = frame[po];
          g = frame[po + 1];
          r = frame[po + 2];
        }
      } else if (bitCount === 4) {
        const byte = frame[xorRow + (x >> 1)];
        const idx = (x & 1) === 0 ? (byte >> 4) & 0x0f : byte & 0x0f;
        if (idx < paletteCount) {
          const po = paletteOffset + idx * 4;
          b = frame[po];
          g = frame[po + 1];
          r = frame[po + 2];
        }
      }

      if (hasAndMask && (bitCount !== 32 || !anyNonZeroAlpha)) {
        const maskBit = (frame[andRow + (x >> 3)] >> (7 - (x & 7))) & 1;
        if (maskBit === 1) a = 0;
      }

      rgba[dst] = r;
      rgba[dst + 1] = g;
      rgba[dst + 2] = b;
      rgba[dst + 3] = a;
    }
  }

  return { raw: rgba, width: biWidth, height: biHeight };
}

/**
 * 解析 .ico 容器，按清晰度优选最合适的一帧（优先 >= 64px、其次最大尺寸与高色深）并转换为 sharp 实例。
 */
function extractBestIcoSharpInputs(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 22) return [];
  // 有些站点把 PNG 直接命名为 .ico 返回，优先兼容
  if (buffer.subarray(0, 8).equals(PNG_SIG)) {
    return [{ type: 'buffer', data: buffer }];
  }

  const reserved = buffer.readUInt16LE(0);
  const type = buffer.readUInt16LE(2);
  const count = buffer.readUInt16LE(4);
  if (reserved !== 0 || type !== 1 || count < 1 || count > 64) return [];
  if (6 + count * 16 > buffer.length) return [];

  const entries = [];
  for (let i = 0; i < count; i++) {
    const off = 6 + i * 16;
    const width = buffer[off] || 256;
    const height = buffer[off + 1] || 256;
    const bpp = buffer.readUInt16LE(off + 6);
    const size = buffer.readUInt32LE(off + 8);
    const imgOffset = buffer.readUInt32LE(off + 12);
    if (size < 16 || imgOffset < 6 + count * 16 || imgOffset + size > buffer.length) continue;

    // 评分：优先 96~256px，兼顾色深；尽量避免 16x16 模糊帧
    const dim = Math.max(width, height);
    const dimScore = dim >= 96 ? 1000 - Math.abs(dim - 128) : dim * 8;
    entries.push({
      width,
      height,
      bpp,
      frame: buffer.subarray(imgOffset, imgOffset + size),
      score: dimScore * 100 + bpp
    });
  }

  entries.sort((a, b) => b.score - a.score);

  const inputs = [];
  for (const e of entries) {
    if (e.frame.length >= 8 && e.frame.subarray(0, 8).equals(PNG_SIG)) {
      inputs.push({ type: 'buffer', data: e.frame });
    } else {
      const dib = decodeIcoBmpDib(e.frame, e.width, e.height);
      if (dib) inputs.push({ type: 'raw', data: dib });
    }
  }
  return inputs;
}

/**
 * 将抓取或存量的站点图标统一优化为最大 96×96 的 WebP（支持 .ico / .png / .jpg / .webp / .bmp）。
 * - SVG 与多帧动图 GIF 原样保留；
 * - 解析失败或压缩后体积未缩小（且非 .ico）时自动安全回退原图，确保零损坏。
 */
export async function optimizeIconBuffer(buffer, ext, { maxDim = 96, quality = 85 } = {}) {
  const lowerExt = String(ext || '').toLowerCase().replace(/^\./, '');
  if (!Buffer.isBuffer(buffer) || buffer.length < 16) {
    return { buffer, ext: lowerExt || 'ico', optimized: false };
  }
  if (lowerExt === 'svg') {
    return { buffer, ext: 'svg', optimized: false };
  }

  const encode = async (sharpInstance) =>
    sharpInstance
      .rotate()
      .resize({ width: maxDim, height: maxDim, fit: 'inside', withoutEnlargement: true })
      .webp({ quality, alphaQuality: 90, effort: 4 })
      .toBuffer();

  try {
    if (lowerExt === 'ico') {
      const inputs = extractBestIcoSharpInputs(buffer);
      for (const item of inputs) {
        try {
          const instance =
            item.type === 'raw'
              ? sharp(item.data.raw, {
                  raw: { width: item.data.width, height: item.data.height, channels: 4 }
                })
              : sharp(item.data, { failOn: 'none', limitInputPixels: MAX_ICON_PIXELS });
          const webpBuf = await encode(instance);
          if (webpBuf && webpBuf.length > 0) {
            return { buffer: webpBuf, ext: 'webp', optimized: true };
          }
        } catch {
          // 尝试下一帧
        }
      }
      // 某些站点返回 Content-Type: image/x-icon，但实际文件体是 JPG/WebP/PNG
      try {
        const webpBuf = await encode(sharp(buffer, { failOn: 'error', limitInputPixels: MAX_ICON_PIXELS }));
        if (webpBuf && webpBuf.length > 0) {
          return { buffer: webpBuf, ext: 'webp', optimized: true };
        }
      } catch {
        // 无法转码的极端 ICO 原样保留
      }
      return { buffer, ext: 'ico', optimized: false };
    }

    const meta = await sharp(buffer, { failOn: 'none', limitInputPixels: MAX_ICON_PIXELS }).metadata();
    // 多帧 GIF 动图原样保留
    if (lowerExt === 'gif' && (meta.pages || 1) > 1) {
      return { buffer, ext: 'gif', optimized: false };
    }
    if (!meta.width || !meta.height) {
      return { buffer, ext: lowerExt, optimized: false };
    }

    const needsResize = Math.max(meta.width, meta.height) > maxDim;
    const webpBuf = await encode(sharp(buffer, { failOn: 'none', limitInputPixels: MAX_ICON_PIXELS }));
    // 已是小尺寸 WebP 且未缩小则保留原文件
    if (lowerExt === 'webp' && !needsResize && webpBuf.length >= buffer.length) {
      return { buffer, ext: 'webp', optimized: false };
    }
    if (!needsResize && webpBuf.length >= buffer.length * 0.95 && lowerExt !== 'bmp') {
      return { buffer, ext: lowerExt, optimized: false };
    }
    return { buffer: webpBuf, ext: 'webp', optimized: true };
  } catch {
    return { buffer, ext: lowerExt, optimized: false };
  }
}
