import { ref, reactive, watch } from 'vue'
import { useSettings } from './useSettings'

/* 默认曲目为空：仅当后台「设置 → 背景音乐」配置了 music.url 时才显示并按需加载 */
const DEFAULT_SONG = {
  title: '',
  src: ''
}

/* 后台可改的曲目信息：响应式，改名/换链接后播放器 UI 实时更新 */
export const SONG = reactive({ ...DEFAULT_SONG })

/* ---- 模块级单例 ----
   整个应用只创建一个 Audio 实例（挂在模块作用域，不随组件卸载销毁），
   这样从相册列表跳到相册详情时播放不会中断，进度也接着走。 */
let audio = null

const playing = ref(false)
const cur = ref(0)
const dur = ref(0)
const audioErr = ref(false)
const ready = ref(false)

// 直接监听复用全局 settings，避免全站冷启动时单独发起重复 /api/settings 请求
const { settings } = useSettings({ autoLoad: false })

function syncSongFromSettings() {
  const title = String(settings['music.title'] || '').trim()
  const url = String(settings['music.url'] || '').trim()
  SONG.title = title
  if (url !== SONG.src) {
    SONG.src = url
    audioErr.value = false
    if (audio) {
      if (!url) {
        audio.pause()
        audio.removeAttribute('src')
        audio.load()
        cur.value = 0
        dur.value = 0
        ready.value = false
      } else {
        const wasPlaying = !audio.paused
        audio.src = url
        if (wasPlaying) {
          audio.load()
          audio.play().catch(() => {})
        }
      }
    }
  }
}

watch(
  () => [settings['music.title'], settings['music.url']],
  syncSongFromSettings,
  { immediate: true }
)

/** 保留导出签名以兼容旧调用方（配置已由 useSettings 自动同步） */
export function loadSongConfig() {
  syncSongFromSettings()
  return Promise.resolve()
}

function ensureAudio() {
  if (audio) return audio
  const a = new Audio()
  a.src = SONG.src
  a.preload = 'none'
  a.loop = true
  a.addEventListener('timeupdate', () => {
    cur.value = a.currentTime
  })
  a.addEventListener('loadedmetadata', () => {
    if (isFinite(a.duration)) dur.value = a.duration
  })
  a.addEventListener('durationchange', () => {
    if (isFinite(a.duration)) dur.value = a.duration
  })
  a.addEventListener('canplay', () => {
    ready.value = true
  })
  a.addEventListener('play', () => {
    playing.value = true
    audioErr.value = false
  })
  a.addEventListener('pause', () => {
    playing.value = false
  })
  a.addEventListener('ended', () => {
    playing.value = false
  })
  a.addEventListener('error', () => {
    audioErr.value = true
    playing.value = false
  })
  audio = a
  return a
}

export function fmt(t) {
  if (!t || !isFinite(t)) return '0:00'
  const m = Math.floor(t / 60)
  const s = Math.floor(t % 60)
  return m + ':' + (s < 10 ? '0' : '') + s
}

export function useMusic() {
  // 懒创建 + preload="none"：未配置曲目不创建；仅当用户主动点击播放时才加载音频
  function play() {
    if (!SONG.src) return
    const a = ensureAudio()
    if (a.src !== SONG.src) a.src = SONG.src
    const p = a.play()
    if (p && p.catch) p.catch(() => {})
  }
  function pause() {
    if (audio) audio.pause()
  }
  function toggle() {
    if (!SONG.src) return
    if (!audio) return play()
    audio.paused ? play() : pause()
  }
  function seek(t) {
    if (!audio || !isFinite(t)) return
    audio.currentTime = Math.max(0, Math.min(t, dur.value || t))
  }
  function seekBy(ratio) {
    if (dur.value) seek(dur.value * ratio)
  }

  return { SONG, playing, cur, dur, audioErr, ready, play, pause, toggle, seek, seekBy }
}
