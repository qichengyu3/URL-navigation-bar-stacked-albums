from PIL import Image, ImageDraw
import base64, io

def make_icon(size, arm_ratio=0.13, lw_ratio=0.10):
    img = Image.new('RGBA', (size, size), (0,0,0,0))
    d = ImageDraw.Draw(img)
    r = int(size * 0.24)
    # 浅蓝渐变近似：顶部 #60a5fa 到底部 #2563eb
    for y in range(size):
        t = y / size
        c = (int(96 + (37-96)*t), int(165 + (99-165)*t), int(250 + (235-250)*t), 255)
        d.line([(0,y),(size,y)], fill=c)
    # 白色加号（圆头）
    m = size // 2
    arm = int(size * arm_ratio)
    lw = max(2, int(size * lw_ratio))
    d.rounded_rectangle([m-arm, m-lw, m+arm, m+lw], radius=lw//2, fill=(255,255,255,255))
    d.rounded_rectangle([m-lw, m-arm, m+lw, m+arm], radius=lw//2, fill=(255,255,255,255))
    return img

# 应用图标 256
make_icon(256).save('build/icon.png')
# 托盘 32
make_icon(32, arm_ratio=0.16, lw_ratio=0.13).save('build/tray.png')
# 托盘 16（Windows 标准）
make_icon(16, arm_ratio=0.16, lw_ratio=0.15).save('build/tray16.png')

# 输出 tray 32 的 base64
buf = io.BytesIO()
make_icon(32, arm_ratio=0.16, lw_ratio=0.13).save(buf, format='PNG')
b64 = base64.b64encode(buf.getvalue()).decode()
open('build/tray_b64.txt','w').write(b64)
print("icons generated, tray32 b64 len =", len(b64))
