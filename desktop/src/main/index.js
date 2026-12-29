import { app, BrowserWindow, Tray, Menu, globalShortcut, ipcMain, clipboard, nativeImage, screen, shell } from 'electron'
import { join } from 'path'
import { readFileSync, writeFileSync, existsSync } from 'fs'
import { fetchPageMeta } from './fetchTitle'

// 开启 GPU 硬件加速，保证滚动 / 毛玻璃 / 动画流畅（软件渲染会导致长列表滚动卡顿）。
// 仅禁用 GPU 进程沙箱：这是规避部分环境（远程桌面/虚拟机/GPU 驱动异常）下
// GPU 子进程崩溃白屏的关键开关，且不影响硬件加速本身。
app.commandLine.appendSwitch('disable-gpu-sandbox')
// 固定 AppUserModelID，保证任务栏分组与图标正确（与 electron-builder appId 一致）
app.setAppUserModelId('com.tabhub.xiangqu')

// 窗口/任务栏图标：Windows 任务栏需要多尺寸 ICO 才会正确显示，打包后放在 resources/icon.ico
const APP_ICON = app.isPackaged
  ? join(process.resourcesPath, 'icon.ico')
  : join(__dirname, '../../build/icon.ico')

let mainWindow = null
let tray = null
let isQuitting = false
let saveTimer = null

const isDev = !!process.env.ELECTRON_RENDERER_URL

// 托盘图标（base64 内联，不依赖打包后的文件路径）
const TRAY_ICON_B64 =
  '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'

// ------- 设置持久化（userData/settings.json）-------
function settingsPath() {
  return join(app.getPath('userData'), 'settings.json')
}

function loadSettings() {
  try {
    if (existsSync(settingsPath())) {
      return JSON.parse(readFileSync(settingsPath(), 'utf8'))
    }
  } catch (e) {}
  return {}
}

function saveSettings(data) {
  try {
    writeFileSync(settingsPath(), JSON.stringify(data, null, 2))
  } catch (e) {
    console.error('save settings failed', e)
  }
}

// ------- 窗口 -------
const DEFAULT_WINDOW = { width: 1083, height: 703 } // 后台默认窗口：约 1083×703
const BOUNDS_VERSION = 2 // 窗口尺寸偏好版本：升级后首次启动按新的默认尺寸

// 判断记录的窗口坐标是否仍落在某个显示器可视区域内（防止拔掉外接屏后窗口跑到屏幕外）
function isVisibleOnSomeDisplay(b) {
  if (!b || !Number.isFinite(b.x) || !Number.isFinite(b.y)) return false
  return screen.getAllDisplays().some((d) => {
    const a = d.workArea
    return (
      b.x < a.x + a.width - 40 &&
      b.x + b.width > a.x + 40 &&
      b.y < a.y + a.height - 40 &&
      b.y + b.height > a.y + 40
    )
  })
}

function saveWindowState() {
  if (!mainWindow || mainWindow.isDestroyed()) return
  const s = loadSettings()
  const isMax = mainWindow.isMaximized()
  const nb = mainWindow.getNormalBounds()
  s.isMaximized = isMax
  s.bounds = { x: nb.x, y: nb.y, width: nb.width, height: nb.height }
  s.boundsVersion = BOUNDS_VERSION
  saveSettings(s)
}

function scheduleSaveWindowState() {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(saveWindowState, 400)
}

function createWindow() {
  const s = loadSettings()
  const b = s.boundsVersion === BOUNDS_VERSION && isVisibleOnSomeDisplay(s.bounds) ? s.bounds : DEFAULT_WINDOW

  mainWindow = new BrowserWindow({
    width: b.width,
    height: b.height,
    ...(Number.isFinite(b.x) ? { x: b.x } : {}),
    ...(Number.isFinite(b.y) ? { y: b.y } : {}),
    minWidth: 880,
    minHeight: 540,
    show: false,
    title: 'TabHub - 管理后台',
    backgroundColor: '#f2f3f5',
    autoHideMenuBar: true,
    icon: APP_ICON,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  })

  // Windows 显式再设置一次窗口图标，确保任务栏按钮使用新图标
  if (typeof mainWindow.setIcon === 'function') mainWindow.setIcon(APP_ICON)
  // Windows 任务栏按 AppUserModelID 解析图标：便携版没有开始菜单快捷方式，
  // 必须通过 setAppDetails 声明 relaunch 图标/名称，否则任务栏会显示 Electron 默认原子图标
  if (process.platform === 'win32' && typeof mainWindow.setAppDetails === 'function') {
    try {
      mainWindow.setAppDetails({
        appId: 'com.tabhub.xiangqu',
        appIconPath: process.execPath,
        appIconIndex: 0,
        relaunchCommand: `"${app.getPath('exe')}"`,
        relaunchDisplayName: 'TabHub'
      })
    } catch (e) {
      console.error('setAppDetails failed:', e)
    }
  }

  if (s.isMaximized) mainWindow.maximize()

  mainWindow.once('ready-to-show', () => {
    // 开机自启（--hidden）时只创建托盘，不显示主窗口
    if (!startHidden) mainWindow.show()
  })

  if (isDev) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  // 外链（查看前台、文章预览等）一律用系统默认浏览器打开，不在应用内跳走
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  mainWindow.webContents.on('will-navigate', (e, url) => {
    const current = mainWindow.webContents.getURL()
    if (url !== current && /^https?:\/\//i.test(url)) {
      // 开发模式下允许 dev server 内部导航
      if (isDev && process.env.ELECTRON_RENDERER_URL && url.startsWith(process.env.ELECTRON_RENDERER_URL)) return
      e.preventDefault()
      shell.openExternal(url)
    }
  })

  // 拖动/缩放时记录窗口状态，下次启动还原
  mainWindow.on('resize', scheduleSaveWindowState)
  mainWindow.on('move', scheduleSaveWindowState)

  // 点关闭 = 隐藏到托盘（常驻），真正退出走托盘菜单
  mainWindow.on('close', (e) => {
    saveWindowState()
    if (!isQuitting) {
      e.preventDefault()
      mainWindow.hide()
    }
  })
}

function showMainWindow(focusAdd) {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow()
  } else {
    mainWindow.show()
    mainWindow.focus()
  }
  if (focusAdd) {
    mainWindow.webContents.send('focus-add')
  }
}

// ------- 托盘 -------
function createTray() {
  const icon = nativeImage.createFromDataURL('data:image/png;base64,' + TRAY_ICON_B64)
  tray = new Tray(icon)
  tray.setToolTip('TabHub - 导航站与博客管理后台')
  const menu = Menu.buildFromTemplate([
    { label: '打开主界面', click: () => showMainWindow(false) },
    { label: '快速添加网址', click: () => showMainWindow(true) },
    { type: 'separator' },
    { label: '退出', click: () => { isQuitting = true; app.quit() } }
  ])
  tray.setContextMenu(menu)
  tray.on('click', () => showMainWindow(false))
}

// ------- 全局快捷键 -------
let currentShortcut = null

function defaultShortcut() {
  return 'Alt+S'
}

function registerGlobalShortcut(shortcut) {
  try {
    const ok = globalShortcut.register(shortcut, () => showMainWindow(true))
    return ok
  } catch (e) {
    return false
  }
}

// ------- 开机自启动 -------
// 便携版每次运行会解压到临时目录，process.execPath 指向临时路径、重启后失效；
// electron-builder 的 portable 启动器会提供 PORTABLE_EXECUTABLE_FILE，必须注册它。
const AUTO_LAUNCH_ARGS = ['--hidden']
function launchExePath() {
  return process.env.PORTABLE_EXECUTABLE_FILE || app.getPath('exe')
}
function applyAutoLaunch(enable) {
  const opts = {
    openAtLogin: !!enable,
    path: launchExePath(),
    args: AUTO_LAUNCH_ARGS
  }
  if (process.platform === 'darwin') opts.openAsHidden = true
  app.setLoginItemSettings(opts)
}
function isAutoLaunchEnabled() {
  return app.getLoginItemSettings({ path: launchExePath(), args: AUTO_LAUNCH_ARGS }).openAtLogin
}
// 开机自启时带 --hidden 参数：静默启动到托盘，不弹主窗口
const startHidden = process.argv.includes('--hidden')

// ------- IPC -------
ipcMain.handle('fetch-page-meta', async (_e, url) => {
  try {
    return await fetchPageMeta(url)
  } catch (err) {
    return { title: '', description: '', error: err.message || 'fetch failed' }
  }
})

ipcMain.handle('read-clipboard', () => {
  try {
    return clipboard.readText() || ''
  } catch (e) {
    return ''
  }
})

ipcMain.handle('get-settings', () => {
  const s = loadSettings()
  const shortcut = s.shortcut || defaultShortcut()
  return {
    shortcut,
    shortcutRegistered: globalShortcut.isRegistered(shortcut),
    autoLaunch: isAutoLaunchEnabled()
  }
})

ipcMain.handle('set-shortcut', (_e, shortcut) => {
  // 先注册新快捷键，成功后再注销旧的；失败则保留旧快捷键
  const ok = registerGlobalShortcut(shortcut)
  if (ok) {
    if (currentShortcut && currentShortcut !== shortcut) {
      globalShortcut.unregister(currentShortcut)
    }
    currentShortcut = shortcut
    const s = loadSettings()
    s.shortcut = shortcut
    saveSettings(s)
  }
  return { ok }
})

ipcMain.handle('set-auto-launch', (_e, enable) => {
  applyAutoLaunch(enable)
  const on = isAutoLaunchEnabled()
  const s = loadSettings()
  s.autoLaunch = on
  saveSettings(s)
  return on
})

ipcMain.handle('open-external', (_e, url) => {
  const target = String(url || '')
  if (/^https?:\/\//i.test(target)) shell.openExternal(target)
  return true
})

// ------- 生命周期 -------
// 单实例锁：重复启动时不再开第二个进程（每个实例常驻内存约 300MB+），
// 而是唤起并聚焦已有窗口，避免多开造成内存成倍增长和托盘/快捷键重复注册
const gotSingleInstanceLock = app.requestSingleInstanceLock()

if (!gotSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    showMainWindow(false)
  })

  app.whenReady().then(() => {
    const s = loadSettings()
    const shortcut = s.shortcut || defaultShortcut()
    if (registerGlobalShortcut(shortcut)) {
      currentShortcut = shortcut
    }
    // 只在用户明确设置过时同步系统自启项；未设置过则读取当前系统状态并记录
    if (typeof s.autoLaunch === 'boolean') {
      applyAutoLaunch(s.autoLaunch)
    } else {
      s.autoLaunch = isAutoLaunchEnabled()
      saveSettings(s)
    }

    createWindow()
    createTray()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })
}

// Windows 上关窗后保持托盘常驻，不退出
app.on('window-all-closed', () => {
  // 故意留空：常驻托盘
})

app.on('before-quit', () => {
  isQuitting = true
})

app.on('will-quit', () => {
  globalShortcut.unregisterAll()
})
