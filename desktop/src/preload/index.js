import { contextBridge, ipcRenderer } from 'electron'

// 通过 contextBridge 安全地暴露主进程能力给渲染进程
contextBridge.exposeInMainWorld('desktop', {
  fetchMeta: (url) => ipcRenderer.invoke('fetch-page-meta', url),
  readClipboard: () => ipcRenderer.invoke('read-clipboard'),
  getSettings: () => ipcRenderer.invoke('get-settings'),
  setShortcut: (shortcut) => ipcRenderer.invoke('set-shortcut', shortcut),
  setAutoLaunch: (enable) => ipcRenderer.invoke('set-auto-launch', enable),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  onFocusAdd: (cb) => ipcRenderer.on('focus-add', () => cb())
})
