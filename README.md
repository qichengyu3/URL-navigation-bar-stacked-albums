# TabHub 导航

## 📝 更新记录

完整更新记录见 [CHANGELOG.md](CHANGELOG.md)，带附件下载的版本见 [GitHub Releases](https://github.com/qichengyu3/URL-navigation-bar-stacked-albums/releases)。

## 版本说明

| 版本 | 日期 | 说明 |
| --- | --- | --- |
| v2.1.2（最新） | 2026-12-29 | 备份增强：备份格式升级到 v2.1，全量备份新增**访问日志（VisitLog）与操作审计日志（AuditLog）**，仍使用 AES-256-GCM 整体加密；后台备份列表与恢复确认显示访问日志 / 审计条数，旧版备份恢复时保留现有日志。下载：[v2.1.2 Release](https://github.com/qichengyu3/URL-navigation-bar-stacked-albums/releases/tag/v2.1.2) |
| v2.1.1 | 2026-12-29 | 图片瘦身与首页提速：站点图标 / Logo / 软件图标统一转为 96×96 WebP，新增 ICO 转码与 `optimize:icons` 批量脚本；Banner 与文章小卡改为响应式 `srcset`；首页分类区块渐进挂载、移除首页无条件预取、SW 预缓存由 69 个降至 36 个；补齐图片宽高与空 `src` 兜底。移动端 Lighthouse 性能 92 → 97，首页传输量 1577KB → 341KB。下载：[v2.1.1 Release](https://github.com/qichengyu3/URL-navigation-bar-stacked-albums/releases/tag/v2.1.1) |
| v2.1.0 | 2026-12-29 | 安全加固与性能优化：登录 / 改密限流、统一令牌吊销校验、SSRF 与 SVG 防护、图片解压炸弹限制；新增后台「操作审计」页、首页聚合接口 `/api/home/bootstrap` 与独立备份加密密钥；备份 v2.0 完整覆盖相册 / 专业软件 / 站点设置 / 点击明细，导入恢复加锁并支持 60 秒事务；首页组件化拆分、统计 SQL 下推与索引、恢复 HTTP 304 缓存与资源预压缩；电脑端默认进入「添加网址」页并修复开机自启。下载：[v2.1.0 Release](https://github.com/qichengyu3/URL-navigation-bar-stacked-albums/releases/tag/v2.1.0) |
| v2.0.0 | 2026-12-23 | 在网址导航基础上新增博客（分类标签 / 封面 / B 站视频卡片 / 自动保存 / 定时发布）、访问统计与 Excel 导出、专业软件下载（分类方块 + 夸克网盘多版本弹窗）、Electron 电脑端、SEO 爬虫直出与 sitemap、首页骨架屏 / 暗色模式 / PWA |
| v1.0.0 | 2026-10-19 | 首个开源版本：网址导航、相册（腾讯云 COS 可选托管）、管理后台（站点 / 分类增删改查、拖拽排序、批量导入导出、站点设置）、COS 密钥 AES-256-GCM 加密入库、一键备份恢复与 Docker Compose 部署 |

一个干净、顺手的个人网址导航站，同时带博客、相册、访问统计与完整管理后台。Vue 3 + Express + Prisma + SQLite，单机即可跑起来，也支持对象存储托管相册。

> 开箱自带演示分类与站点数据（全部是公开网站），登录后台就能改成自己的收藏。

![首页预览](docs/screenshots/home-overview.jpg)

## 🖼 界面预览

| 电脑端首页 | 手机端首页 |
|---|---|
| ![电脑端首页](docs/screenshots/home-overview.jpg) | ![手机端首页](docs/screenshots/home-mobile.png) |

| 后台概览 | 后台网站管理 |
|---|---|
| ![后台概览](docs/screenshots/admin-dashboard.png) | ![后台网站管理](docs/screenshots/admin-sites.png) |

| 后台登录 | 手机端后台 |
|---|---|
| ![后台登录](docs/screenshots/admin-login.png) | ![手机端后台](docs/screenshots/admin-mobile.png) |

## ✨ 功能

**前台**

- 分类侧边栏 + 站点卡片，液态玻璃页眉，暗色模式，电脑端一行最多 7 列
- 多引擎搜索框、站内搜索联想、搜索历史与热门搜索
- 热门推荐：按一级分类总点击量自动排出 5 列，每列展示该分类点击前 5
- 公告条、站点 Logo 与名称、背景音乐均可在后台自定义
- 首页首屏骨架屏，Banner 右侧配新闻 / 图库入口卡片
- 博客模块：分类、标签、置顶、封面、B 站视频卡片、相关文章、阅读量
- 专业软件下载：按分类分组的正方形方块，点开弹窗展示各版本夸克网盘链接，支持一键复制或直达；支持官方图标 / 渐变字母占位
- 相册模块：散落式照片墙（桌面）/ 竖排卡片（手机），灯箱支持旋转、缩放、左右切换；缩略图 + 大图双尺寸
- 完整移动端适配（抽屉式分类、防止横向溢出）
- PWA 支持（可安装、离线缓存）

**后台（/admin）**

- JWT 登录鉴权，登录与上传接口都有独立限流
- 概览：站点 / 分类 / 点击 / 访问量卡片、每日访问量排行、今日点击排行（网站按钮 / 文章两列，每天 0 点重置）、近 7 天访问趋势与时段分布
- 访问统计：PV / UV、趋势图、来源 / 设备 / 浏览器 / 系统分布、站点点击排行、文章访问统计、Excel 报表导出
- 访问日志：按时间 / 设备 / 关键词筛选，查看单条访问详情
- 博客管理：Markdown 编辑、自动保存、分类与标签、定时发布、隐藏（不收录）、百度收录推送
- 分类与站点管理：增删改查、拖拽排序、批量操作、JSON 批量导入导出
- 软件下载管理：软件分类、软件条目、多版本网盘链接、图标上传、隐藏与排序
- 今日点击排行：网站按钮 / 文章 / 专业软件三列，每天 0 点重置
- 自动抓取站点 favicon 并转存本地（带 SSRF 防护）
- 一键备份 / 恢复，服务端保留最近若干份
- 站点设置：名称、副标题、公告、热门搜索、Logo、背景音乐、统计开关

**SEO 与直出**

- 服务端对首页、博客列表、文章详情、相册、相册详情给爬虫直出完整 HTML（含 JSON-LD、canonical、Open Graph）
- `/sitemap.xml`、`/robots.txt` 自动生成，可选自动推送百度普通收录

**对象存储（可选）**

- 相册图片可托管到腾讯云 COS，SecretId / SecretKey 经 AES-256-GCM 加密后入库
- 上传自动转 WebP，并生成 1600px 主图 + 800px 缩略图
- 删库不删文件：删除相册只删数据库记录，对象存储里的原图保留

## 🛠 技术栈

| 层级 | 技术 |
|------|------|
| 前端 | Vue 3、Vite、Vue Router、Pinia、Tailwind CSS、Element Plus |
| 后端 | Express 4（ESM） |
| 数据库 | SQLite + Prisma |
| 图片处理 | sharp（WebP 转码 / 缩略图） |
| 对象存储 | 腾讯云 COS（可选） |
| 部署 | Nginx 反代 / Docker Compose |

## 📁 目录结构

```
.
├── client/                 前端（Vue 3 + Vite）
│   ├── src/
│   │   ├── views/          首页、博客、相册、详情、后台
│   │   ├── components/     音乐播放器、图表、通用组件
│   │   ├── composables/    主题、设置、音乐播放单例等
│   │   ├── utils/          日期 / 格式化 / Markdown 渲染 / SEO
│   │   └── api/            接口封装（baseURL 为相对路径 /api）
│   └── vite.config.js      开发代理、Element Plus 按需引入
├── server/                 后端（Express + Prisma）
│   ├── prisma/
│   │   ├── schema.prisma   数据模型
│   │   ├── seed.js         初始化脚本（演示分类 / 站点 + 管理员）
│   │   └── migrations/     数据库迁移
│   ├── src/
│   │   ├── routes/         auth / sites / categories / albums / cos / settings / blog / stats / seo …
│   │   ├── services/       COS、图标抓取、备份、百度推送、sitemap、SSR 渲染 …
│   │   ├── middlewares/    鉴权、限流、签名、图片优化
│   │   └── utils/          加密、图片处理、HTML 消毒
│   └── scripts/            改密码、图标迁移、缩略图回填
├── desktop/                电脑端（Electron + Vue 3 管理后台客户端）
│   ├── src/main|preload|renderer
│   └── build/              应用图标与托盘图标
├── deploy/                 Nginx 示例、生产 env 模板、打包脚本
└── docs/                   部署说明、安全审查记录、界面截图
```

## 💻 电脑端（可选）

仓库的 `desktop/` 目录是配套的 Windows 桌面客户端（Electron + Vue 3），界面与网站后台一致，登录时可填写自己的服务器地址。开发与打包方式见 [desktop/README.md](desktop/README.md)。

## 🚀 快速开始

需要 Node.js 18+（推荐 20）。

```bash
# 1. 后端
cd server
npm install
cp .env.example .env
npx prisma db push            # 建表（生成 prisma/dev.db）
npm run db:seed               # 写入演示分类 / 站点 + 管理员
npm run dev                   # http://localhost:3001

# 2. 前端（另开一个终端）
cd client
npm install
npm run dev                   # http://localhost:5173
```

默认管理员：**`admin` / `admin123`**（可在 `server/.env` 里用 `ADMIN_USERNAME` / `ADMIN_PASSWORD` 覆盖）。第一次登录后请立刻改密码：

```bash
cd server
npm run set-password -- '你的新密码'
```

### 环境变量

**后端**（`server/.env`，参考 `server/.env.example`）：

| 变量 | 说明 |
|---|---|
| `JWT_SECRET` | token 签名密钥；生产必填，`openssl rand -hex 32` |
| `PORT` | 服务端口，默认 3001 |
| `CORS_ORIGIN` | 允许的来源，多个用逗号分隔；开发用 `*` |
| `TRUST_PROXY` | 位于反向代理后必须设为 `1`，否则限流拿不到真实 IP |
| `SITE_URL` | 站点对外地址，sitemap / canonical / 百度推送用 |
| `API_SIGN_SECRET` | 公开接口请求签名密钥；不填时开发环境用内置默认值，生产务必修改 |
| `BAIDU_PUSH_TOKEN` | 百度普通收录 API token（可选） |
| `STATS_TZ` | 访问统计时区，默认 `Asia/Shanghai` |
| `COS_ENC_KEY` | 解密 COS 密钥的主密钥；不填则自动生成到 `server/data/.cos-secret` |

**前端**（`client/.env.production` 或 `client/.env.development`，参考 `client/.env.example`）：

| 变量 | 说明 |
|---|---|
| `VITE_API_SIGN_SECRET` | 公开接口签名密钥，必须与后端 `API_SIGN_SECRET` 一致；生产构建缺失会直接报错 |

## 📦 构建与部署

```bash
cd client && npm run build     # 产物在 client/dist
# 后端部署到服务器后：
cd server && npx prisma db push && npm start
```

- Nginx 反代示例见 `deploy/nginx.conf.example`
- 生产环境变量模板见 `deploy/env.production.example`
- Docker 部署见 `docs/DOCKER.md`，手动部署见 `docs/DEPLOY.md`
- 一键打包脚本：`bash deploy/package-deploy.sh`

## 🖼 相册与对象存储

后台「相册」可创建多个相册并批量上传照片。未配置 COS 时图片保存在 `server/uploads/`；在「系统设置 → 对象存储」填入腾讯云 COS 的 Bucket、Region、SecretId、SecretKey 后，新上传的图片会自动走 COS。

## 🔒 安全说明

- 所有公开读接口支持请求签名 + 响应加密（`API_SIGN_SECRET`），登录用户直接放行
- 站点图标抓取、B 站信息抓取等外部请求有 SSRF 防护（禁止内网 / 回环 / 保留地址）
- 上传接口按文件头识别真实类型，SVG 额外做内容校验，文件名完全由服务端生成
- HTML 直出与 Markdown 渲染均经过消毒处理
- 登录、上传、点击上报均有独立限流

详细记录见 `docs/SECURITY-REVIEW-albums.md` 与 `docs/SECURITY-REVIEW-cos.md`。

## License

[MIT](LICENSE)
