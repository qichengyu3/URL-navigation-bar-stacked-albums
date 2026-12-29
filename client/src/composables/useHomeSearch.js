import { ref, computed, watch, onUnmounted } from 'vue'

/** 站内搜索、300ms 防抖、搜索历史持久化与热门词/建议词计算 */
export function useHomeSearch(sites, settings) {
  const searchQuery = ref('')
  const debouncedSearchQuery = ref('')
  const searchHistory = ref([])
  let debounceTimer = null

  watch(searchQuery, (val) => {
    clearTimeout(debounceTimer)
    debounceTimer = setTimeout(() => {
      debouncedSearchQuery.value = val
    }, 300)
  })

  function loadSearchHistory() {
    try {
      const parsed = JSON.parse(localStorage.getItem('searchHistory') || '[]')
      searchHistory.value = Array.isArray(parsed)
        ? parsed.filter((v) => typeof v === 'string' && v.trim())
        : []
    } catch {
      searchHistory.value = []
      try { localStorage.removeItem('searchHistory') } catch {}
    }
  }

  function saveSearchHistory(q) {
    const keyword = String(q || '').trim()
    if (!keyword) return
    searchHistory.value = [keyword, ...searchHistory.value.filter((v) => v !== keyword)].slice(0, 10)
    try { localStorage.setItem('searchHistory', JSON.stringify(searchHistory.value)) } catch {}
  }

  function removeSearchHistory(index) {
    searchHistory.value.splice(index, 1)
    try { localStorage.setItem('searchHistory', JSON.stringify(searchHistory.value)) } catch {}
  }

  function clearSearchHistory() {
    searchHistory.value = []
    try { localStorage.removeItem('searchHistory') } catch {}
  }

  function matchSiteTitle(site, keyword) {
    if (!keyword) return true
    return String(site?.title || '').toLowerCase().includes(keyword)
  }

  const hotSearches = computed(() => {
    if (settings.hotSearches) {
      const list = String(settings.hotSearches)
        .split(/[,，\n]/)
        .map((s) => s.trim())
        .filter(Boolean)
      if (list.length) return list
    }
    return [...sites.value]
      .sort((a, b) => (b.clickCount || 0) - (a.clickCount || 0))
      .slice(0, 8)
      .map((s) => s.title)
      .filter(Boolean)
  })

  const isSearchPending = computed(
    () => searchQuery.value.trim() !== debouncedSearchQuery.value.trim()
  )

  const searchResults = computed(() => {
    const kw = debouncedSearchQuery.value.trim().toLowerCase()
    return kw ? sites.value.filter((s) => matchSiteTitle(s, kw)) : []
  })

  const searchSuggestions = computed(() => {
    const kw = debouncedSearchQuery.value.trim().toLowerCase()
    if (!kw || searchResults.value.length > 0) return []
    return sites.value
      .filter((s) => {
        const t = String(s.title || '').toLowerCase()
        for (let i = 0; i < kw.length - 1; i++) {
          if (t.includes(kw.slice(i, i + 2))) return true
        }
        return t.includes(kw[0])
      })
      .slice(0, 6)
  })

  loadSearchHistory()

  onUnmounted(() => {
    clearTimeout(debounceTimer)
  })

  return {
    searchQuery,
    searchHistory,
    hotSearches,
    isSearchPending,
    searchResults,
    searchSuggestions,
    matchSiteTitle,
    saveSearchHistory,
    removeSearchHistory,
    clearSearchHistory
  }
}
