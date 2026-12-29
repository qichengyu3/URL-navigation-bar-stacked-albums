import { ref, computed, watch, onUnmounted } from 'vue'

const ANN_DURATION = 600
const ANN_INTERVAL_MS = 4200

/**
 * 公告栏解析与无缝循环轮播逻辑
 */
export function useAnnouncements(settingsSource) {
  const announcements = ref([])
  // 公告轮播轨道：真实项前后各克隆一条（位置 0 为最后一条，n+1 为第一条），实现向左无缝循环
  const annIndex = ref(1)
  const annAnimating = ref(true)
  const annPaused = ref(false)

  let announcementTimer = null
  let announcementSnapTimer = null

  const annSlides = computed(() => {
    const list = announcements.value
    if (!list.length) return []
    if (list.length === 1) return list
    return [list[list.length - 1], ...list, list[0]]
  })

  const currentAnnouncement = computed(() => {
    const n = announcements.value.length
    if (n <= 1) return 0
    return (((annIndex.value - 1) % n) + n) % n
  })

  function stopAnnouncementTimer() {
    if (announcementTimer) {
      clearInterval(announcementTimer)
      announcementTimer = null
    }
    if (announcementSnapTimer) {
      clearTimeout(announcementSnapTimer)
      announcementSnapTimer = null
    }
  }

  function startAnnouncementTimer() {
    stopAnnouncementTimer()
    if (announcements.value.length > 1) {
      announcementTimer = setInterval(() => {
        if (!annPaused.value) moveAnnouncement(1)
      }, ANN_INTERVAL_MS)
    }
  }

  function jumpAnnouncement(pos) {
    clearTimeout(announcementSnapTimer)
    announcementSnapTimer = null
    annAnimating.value = false
    annIndex.value = pos
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        annAnimating.value = true
      })
    )
  }

  function moveAnnouncement(step) {
    const n = announcements.value.length
    if (n <= 1) return
    const next = annIndex.value + step
    if (next < 0 || next > n + 1) return
    annAnimating.value = true
    annIndex.value = next
    clearTimeout(announcementSnapTimer)
    announcementSnapTimer = setTimeout(() => {
      const pos = annIndex.value
      if (pos === n + 1) jumpAnnouncement(1)
      else if (pos === 0) jumpAnnouncement(n)
    }, ANN_DURATION + 180)
  }

  function onAnnTransitionEnd(e) {
    if (e.propertyName !== 'transform') return
    const n = announcements.value.length
    if (n <= 1) return
    const pos = annIndex.value
    if (pos === n + 1) jumpAnnouncement(1)
    else if (pos === 0) jumpAnnouncement(n)
  }

  function prevAnnouncement() {
    moveAnnouncement(-1)
    startAnnouncementTimer()
  }

  function nextAnnouncement() {
    moveAnnouncement(1)
    startAnnouncementTimer()
  }

  function pauseAnnouncement() {
    annPaused.value = true
  }

  function resumeAnnouncement() {
    annPaused.value = false
  }

  function getAnnouncementHref(item) {
    const raw = typeof item?.url === 'string' ? item.url.trim() : ''
    if (!raw) return ''
    if (raw.startsWith('/') && !raw.startsWith('//')) return raw
    if (/^https?:\/\//i.test(raw)) return raw
    return ''
  }

  function isExternalAnnouncementUrl(href) {
    return /^https?:\/\//i.test(href)
  }

  function parseAnnouncements(raw) {
    if (raw) {
      try {
        const parsed = JSON.parse(raw)
        announcements.value = Array.isArray(parsed) ? parsed : []
      } catch {
        announcements.value = []
      }
    } else {
      announcements.value = []
    }
    annPaused.value = false
    annAnimating.value = true
    annIndex.value = announcements.value.length > 1 ? 1 : 0
    startAnnouncementTimer()
  }

  const getRaw = typeof settingsSource === 'function'
    ? () => settingsSource()?.announcements
    : () => settingsSource?.announcements

  watch(getRaw, (raw) => parseAnnouncements(raw), { immediate: true })

  onUnmounted(() => {
    stopAnnouncementTimer()
  })

  return {
    announcements,
    annSlides,
    annIndex,
    annAnimating,
    currentAnnouncement,
    prevAnnouncement,
    nextAnnouncement,
    pauseAnnouncement,
    resumeAnnouncement,
    onAnnTransitionEnd,
    getAnnouncementHref,
    isExternalAnnouncementUrl
  }
}
