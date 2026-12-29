# TabHub 桌面端

TabHub 导航站与博客后台的 Windows 桌面客户端，基于 Electron + Vue 3 构建，界面与网站后台保持一致，通过接口连接你的站点（网页版项目在同仓库的 `client/` 与 `server/`）。

> 免安装版可在 [Releases](https://github.com/your-github3/URL-navigation-bar-stacked-albums/releases) 页面下载 `TabHub-<版本>-x64.exe`。

## 功能

- 与网站后台一致的管理能力：网站、分类、博客文章、相册、软件下载、访问统计、访问日志、系统设置
- 登录页可填写自己的服务器地址（默认 `https://nav.example.com`，首次使用请在登录页改成你的站点地址）
- 系统托盘常驻：关闭窗口最小化到托盘，托盘菜单可快速打开后台或退出
- 记住窗口大小与位置、单实例运行、应用图标与任务栏图标统一
- 支持「快捷添加网站」：输入网址自动抓取标题与简介，可手动修改后再保存

## 开发

需要 Node.js 18+。

```bash
cd desktop
npm install
npm run dev        # 启动 Electron 开发模式
```

在登录页输入你部署好的站点地址与后台账号即可使用（后台账号由 `server` 的 `npm run db:seed` 初始化，默认 `admin / admin123`）。

## 打包

```bash
cd desktop
npm run build          # 只编译（输出到 out/）
npm run pack:win       # 编译并生成免安装目录（release/win-unpacked）
npm run dist:win       # 编译并生成 Windows 安装包（NSIS，输出到 release/）
```

打包产物包含应用图标（`build/icon.ico`），安装包文件名格式为 `TabHub-<版本>-x64.exe`。

## 目录结构

```
desktop/
├── src/
│   ├── main/         Electron 主进程（窗口、托盘、单实例、标题抓取）
│   ├── preload/      预加载脚本（contextBridge 暴露安全接口）
│   └── renderer/     Vue 3 管理界面（与网页后台同套页面）
├── build/            应用图标与托盘图标资源
├── electron.vite.config.mjs
└── package.json      含 electron-builder 打包配置
```

## 安全说明

- 桌面端只保存登录 token 与服务器地址到本地存储，不保存账号密码
- 渲染进程不开启 Node 集成，所有能力通过 preload 白名单暴露
- 若需要对外分发，请提醒使用者填写自己信任的服务器地址
