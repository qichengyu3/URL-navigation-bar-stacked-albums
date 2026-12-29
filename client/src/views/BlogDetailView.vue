<template>
  <div class="blog-page min-h-screen">
    <!-- 阅读进度条 -->
    <div class="reading-progress" :style="{ width: progress + '%' }"></div>

    <header class="blog-topbar">
      <div class="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
        <div class="flex items-center gap-1.5 min-w-0 text-sm">
          <router-link to="/" class="blog-nav-btn" title="返回首页">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
            </svg>
            <span class="hidden sm:inline">首页</span>
          </router-link>
          <span class="sep">/</span>
          <router-link to="/blog" class="blog-nav-btn">博客</router-link>
          <span class="sep">/</span>
          <span class="topbar-title">{{ post?.title || '文章' }}</span>
        </div>
        <button class="blog-icon-btn theme-toggle flex-shrink-0" :title="isDark ? '切换到亮色模式' : '切换到暗色模式'" @click="toggleTheme">
          <svg v-if="isDark" class="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
            <path d="M12 3a1 1 0 011 1v1a1 1 0 11-2 0V4a1 1 0 011-1zM12 19a1 1 0 011 1v1a1 1 0 11-2 0v-1a1 1 0 011-1zM21 12a1 1 0 01-1 1h-1a1 1 0 110-2h1a1 1 0 011 1zM5 12a1 1 0 01-1 1H3a1 1 0 110-2h1a1 1 0 011 1zM18.36 5.64a1 1 0 010 1.41l-.7.7a1 1 0 11-1.42-1.42l.7-.7a1 1 0 011.42 0zM7.76 16.24a1 1 0 010 1.42l-.7.7a1 1 0 01-1.42-1.42l.7-.7a1 1 0 011.42 0z" />
            <circle cx="12" cy="12" r="4" />
          </svg>
          <svg v-else class="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
            <path d="M21.752 15.002A9.718 9.718 0 0118 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 003 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 009.002-5.998z" />
          </svg>
        </button>
      </div>
    </header>

    <main class="blog-container relative z-10 pt-6 sm:pt-8 pb-16">
      <!-- 加载骨架（扫光占位） -->
      <div v-if="loading" class="detail-layout">
        <div class="article-card">
          <div class="h-44 sm:h-64 sk"></div>
          <div class="article-inner">
            <div class="h-4 w-24 rounded sk mb-5"></div>
            <div class="h-8 w-11/12 rounded sk mb-3"></div>
            <div class="h-4 w-1/2 rounded sk mb-8"></div>
            <div class="space-y-3">
              <div v-for="i in 9" :key="i" class="h-4 rounded sk" :class="i === 4 ? 'w-3/5' : i === 9 ? 'w-2/3' : 'w-full'"></div>
            </div>
          </div>
        </div>
        <aside class="detail-aside">
          <div class="toc-card h-64 sk"></div>
        </aside>
      </div>

      <!-- 404 -->
      <div v-else-if="notFound" class="article-card text-center py-20 px-6 detail-narrow mx-auto">
        <div class="w-16 h-16 mx-auto rounded-2xl bg-blue-50 dark:bg-slate-800 flex items-center justify-center mb-5">
          <svg class="w-8 h-8 text-blue-400" fill="none" stroke="currentColor" stroke-width="1.6" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <h1 class="text-xl font-bold text-slate-800 dark:text-slate-100">文章不存在或尚未发布</h1>
        <p class="mt-2 text-sm text-slate-500 dark:text-slate-400">可能已被删除、改为草稿，或者链接有误</p>
        <div class="mt-6 flex items-center justify-center gap-3">
          <router-link to="/blog" class="blog-cta">返回博客</router-link>
          <router-link to="/" class="blog-cta blog-cta-ghost">回到首页</router-link>
        </div>
      </div>

      <!-- 文章详情：左侧正文卡片 + 右侧目录 / 文章信息 -->
      <div v-else-if="post" class="detail-layout detail-enter">
        <div class="min-w-0">
          <article class="article-card">
            <!-- 封面：卡片顶部通栏 -->
            <div v-if="post.cover" class="article-cover-wrap">
              <img :src="imgUrl(post.cover, 320)" alt="" aria-hidden="true" class="article-cover-bg" />
              <img :src="imgUrl(post.cover, 1400)" :alt="post.title" class="article-cover" decoding="async" fetchpriority="high" />
            </div>

            <div class="article-inner">
              <!-- 标题区 -->
              <header class="article-header">
                <div class="flex flex-wrap items-center gap-2 mb-3.5">
                  <router-link to="/blog" class="back-link">← 全部文章</router-link>
                  <span v-if="post.category" class="blog-badge">{{ post.category.name }}</span>
                  <span v-if="post.pinned" class="blog-pin">置顶</span>
                </div>

                <h1 class="article-title">{{ post.title }}</h1>

                <div class="article-meta">
                  <span class="meta-item">
                    <svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
                    {{ fmtDate(post.publishedAt) }}
                  </span>
                  <span class="meta-item">
                    <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.2 2" /></svg>
                    {{ post.readingTime || 1 }} 分钟阅读
                  </span>
                  <span class="meta-item">
                    <svg viewBox="0 0 24 24"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.6" /></svg>
                    {{ post.viewCount || 0 }} 次阅读
                  </span>
                  <span v-if="post.wordCount" class="meta-item">
                    <svg viewBox="0 0 24 24"><path d="M5 6h14M5 12h14M5 18h9" /></svg>
                    {{ post.wordCount }} 字
                  </span>
                </div>
              </header>

              <!-- 手机端 B 站视频入口（桌面端在右侧栏显示预览卡片） -->
              <a
                v-if="post.bilibiliUrl"
                :href="post.bilibiliUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="bili-mobile"
              >
                <span class="bili-mobile-icon">
                  <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
                </span>
                <span class="bili-mobile-text">
                  <b>哔哩哔哩{{ post.bilibiliTitle ? '：' + post.bilibiliTitle : '视频' }}</b>
                  <i>点击前往 B 站观看 →</i>
                </span>
              </a>

              <!-- 正文：经 marked 渲染 + DOMPurify 消毒 -->
              <div class="md-body article-body" v-html="rendered.html"></div>

              <!-- 标签 -->
              <footer v-if="post.tags && post.tags.length" class="article-tags">
                <span class="text-xs text-slate-400 mr-1">标签</span>
                <router-link
                  v-for="t in post.tags"
                  :key="t"
                  :to="{ path: '/blog', query: { tag: t } }"
                  class="article-tag"
                ># {{ t }}</router-link>
              </footer>
            </div>
          </article>

          <!-- 上一篇 / 下一篇 -->
          <nav v-if="prev || next" class="post-nav">
            <router-link v-if="prev" :to="`/blog/${prev.slug}`" class="pn-card">
              <span class="pn-label">
                <svg viewBox="0 0 24 24"><path d="M15 19l-7-7 7-7" /></svg> 上一篇
              </span>
              <span class="pn-title">{{ prev.title }}</span>
            </router-link>
            <router-link v-if="next" :to="`/blog/${next.slug}`" class="pn-card pn-next">
              <span class="pn-label">
                下一篇 <svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" /></svg>
              </span>
              <span class="pn-title">{{ next.title }}</span>
            </router-link>
          </nav>

          <!-- 相关文章推荐：按分类 / 标签匹配 -->
          <section v-if="related.length" class="related-section">
            <div class="related-head">
              <span class="related-title">相关文章</span>
              <span class="related-sub">按分类与标签推荐</span>
            </div>
            <div class="related-grid">
              <router-link
                v-for="r in related"
                :key="r.id"
                :to="`/blog/${r.slug}`"
                class="related-card"
              >
                <div
                  class="related-cover"
                  :style="{ background: r.cover ? undefined : coverGradient(r.category?.color, r.id) }"
                >
                  <img v-if="r.cover" :src="imgUrl(r.cover, 480)" :alt="r.title" loading="lazy" decoding="async" />
                  <span v-else class="related-letter">{{ (r.category?.name || '博').slice(0, 1) }}</span>
                </div>
                <div class="related-body">
                  <span v-if="r.category" class="related-cat">{{ r.category.name }}</span>
                  <p class="related-name">{{ r.title }}</p>
                  <p class="related-meta">{{ fmtDate(r.publishedAt) }} · {{ r.readingTime || 1 }} 分钟</p>
                </div>
              </router-link>
            </div>
          </section>

          <div class="mt-7 text-center">
            <router-link to="/blog" class="blog-cta blog-cta-ghost">查看全部文章</router-link>
          </div>
        </div>

        <!-- 右侧栏：GitHub 地址 + B 站视频预览 + 目录 + 文章信息 -->
        <aside class="detail-aside">
          <a
            v-if="githubRepo"
            :href="githubRepo.url"
            target="_blank"
            rel="noopener noreferrer"
            class="github-card"
            :title="`在 GitHub 查看 ${githubRepo.name}`"
          >
            <span class="github-card-icon">
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.71.08-.71 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.23-1.28-5.23-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11 11 0 0 1 5.8 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.43-2.69 5.41-5.25 5.69.41.36.78 1.06.78 2.14 0 1.55-.01 2.8-.01 3.18 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z" />
              </svg>
            </span>
            <span class="github-card-text">
              <span class="github-card-title">GitHub 开源地址</span>
              <span class="github-card-repo">{{ githubRepo.name }}</span>
            </span>
            <svg class="github-card-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" d="M7 17L17 7M17 7H8M17 7v9" />
            </svg>
          </a>

          <a
            v-if="post.bilibiliUrl"
            :href="post.bilibiliUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="bili-card"
            :title="post.bilibiliTitle || '在哔哩哔哩观看视频'"
          >
            <div class="bili-thumb" :class="{ 'is-empty': !post.bilibiliCover }">
              <img
                v-if="post.bilibiliCover"
                :src="post.bilibiliCover"
                :alt="post.bilibiliTitle || '哔哩哔哩视频预览'"
                loading="lazy"
                referrerpolicy="no-referrer"
              />
              <span class="bili-shade"></span>
              <span class="bili-badge">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="13" rx="3" /><path d="M8 3l3 3M16 3l-3 3M9 11v3M15 11v3" /></svg>
                哔哩哔哩
              </span>
              <span class="bili-go">去 B 站观看 →</span>
              <span class="bili-play">
                <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
              </span>
              <p class="bili-title">{{ post.bilibiliTitle || '在哔哩哔哩观看本期视频' }}</p>
            </div>
          </a>

          <div class="toc-card">
            <div class="toc-head">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />
              </svg>
              <span>目录</span>
              <span v-if="rendered.toc.length" class="toc-count">{{ rendered.toc.length }}</span>
            </div>
            <nav v-if="rendered.toc.length" class="toc-nav">
              <button
                v-for="h in rendered.toc"
                :key="h.id"
                type="button"
                class="toc-link"
                :class="['toc-l' + h.level, { 'is-active': activeId === h.id }]"
                :title="h.text"
                @click="scrollToHeading(h.id)"
              >{{ h.text }}</button>
            </nav>
            <p v-else class="toc-empty">本文没有小标题</p>
          </div>

          <div class="side-meta-card">
            <div class="side-meta-title">文章信息</div>
            <div class="side-meta-row"><span>发布日期</span><b>{{ fmtDate(post.publishedAt) }}</b></div>
            <div class="side-meta-row"><span>字数</span><b>{{ post.wordCount || 0 }} 字</b></div>
            <div class="side-meta-row"><span>预计阅读</span><b>{{ post.readingTime || 1 }} 分钟</b></div>
            <div class="side-meta-row"><span>阅读量</span><b>{{ post.viewCount || 0 }}</b></div>
          </div>
        </aside>
      </div>

      <!-- 加载失败 -->
      <div v-else class="article-card text-center py-16 px-6 detail-narrow mx-auto">
        <p class="text-slate-500 dark:text-slate-400">{{ error || '文章加载失败' }}</p>
        <button class="blog-cta mt-5" @click="loadPost">重新加载</button>
      </div>
    </main>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { blogApi, coverGradient } from '../api/blog'
import { renderMarkdownWithToc } from '../utils/markdown'
import { useSettings } from '../composables/useSettings'
import { setSeo, SITE_URL } from '../utils/seo'
import { imgUrl } from '../utils/image'
import { fmtDate } from '../utils/format'
import { useTheme } from '../composables/useTheme'
import { readCache, writeCache } from '../utils/swr'
import '../assets/markdown.css'

const route = useRoute()
const { settings } = useSettings()

const post = ref(null)
const prev = ref(null)
const next = ref(null)
const related = ref([])
const loading = ref(true)
const notFound = ref(false)
const error = ref('')
const progress = ref(0)
const { isDark, toggleTheme, applySavedTheme } = useTheme()
const activeId = ref('')

/** 渲染 Markdown，同时给 h1~h3 补上锚点 id 并生成目录 */
/** 正文里出现的第一条 GitHub 仓库地址，作为右侧顶部入口（发布文章时在正文写仓库链接即可自动识别） */
const githubRepo = computed(() => {
  const text = post.value?.content || ''
  const m = text.match(/https?:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)/i)
  if (!m) return null
  const owner = m[1]
  const repo = m[2].replace(/\.git$/i, '').replace(/[).,;:!?]+$/, '')
  if (!owner || !repo || /^(releases|issues|pull|sponsors)$/i.test(repo)) return null
  return { url: `https://github.com/${owner}/${repo}`, name: `${owner}/${repo}` }
})

const rendered = computed(() => renderMarkdownWithToc(post.value?.content || ''))

let headingEls = []
function refreshHeadings() {
  headingEls = Array.from(document.querySelectorAll('.article-body h1[id], .article-body h2[id], .article-body h3[id]'))
}

function onScroll() {
  const doc = document.documentElement
  const max = doc.scrollHeight - window.innerHeight
  progress.value = max > 0 ? Math.min(100, Math.max(0, (window.scrollY / max) * 100)) : 0

  if (!headingEls.length) return
  const offset = 110
  let cur = headingEls[0].id
  for (const h of headingEls) {
    if (h.getBoundingClientRect().top <= offset) cur = h.id
    else break
  }
  if (window.innerHeight + window.scrollY >= doc.scrollHeight - 4) {
    cur = headingEls[headingEls.length - 1].id
  }
  activeId.value = cur
}

function scrollToHeading(id) {
  const el = document.getElementById(id)
  if (!el) return
  el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  activeId.value = id
}

/** 文章页 SEO：标题、摘要、封面、发布时间、分类标签、BlogPosting + 面包屑结构化数据 */
function applyArticleSeo() {
  const siteName = settings.siteName || 'TabHub 导航'
  const p = post.value
  if (!p) {
    setSeo({
      title: error.value ? `文章加载失败 - ${siteName}` : `文章不存在 - ${siteName}`,
      description: error.value || '文章不存在或已被隐藏',
      canonical: '',
      robots: 'noindex,follow',
      type: 'website',
      siteName
    })
    return
  }
  const canonical = `${SITE_URL}/blog/${encodeURIComponent(p.slug)}`
  const rawCover = p.cover || ''
  const cover = rawCover && !/^https?:\/\//i.test(rawCover)
    ? `${SITE_URL}${rawCover.startsWith('/') ? '' : '/'}${rawCover}`
    : rawCover
  let publishedISO = ''
  if (p.publishedAt) {
    const d = new Date(p.publishedAt)
    if (!Number.isNaN(d.getTime())) publishedISO = d.toISOString()
  }
  const summary = p.summary || ''
  const tags = Array.isArray(p.tags) ? p.tags : []
  setSeo({
    title: `${p.title} - ${siteName}`,
    description: summary,
    canonical,
    robots: 'index,follow',
    image: cover,
    type: 'article',
    siteName,
    publishedTime: publishedISO,
    modifiedTime: publishedISO,
    section: p.category?.name || '',
    tags,
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'BlogPosting',
        headline: p.title.slice(0, 110),
        description: summary,
        image: cover ? [cover] : undefined,
        datePublished: publishedISO,
        dateModified: publishedISO,
        author: { '@type': 'Organization', name: siteName, url: `${SITE_URL}/` },
        publisher: { '@type': 'Organization', name: siteName, url: `${SITE_URL}/` },
        mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
        url: canonical,
        articleSection: p.category?.name || undefined,
        keywords: tags.length ? tags.join(',') : undefined,
        wordCount: p.wordCount || undefined,
        inLanguage: 'zh-CN'
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: '首页', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: '博客', item: `${SITE_URL}/blog` },
          { '@type': 'ListItem', position: 3, name: p.title, item: canonical }
        ]
      }
    ]
  })
}

async function loadPost() {
  const slug = String(route.params.slug || '').trim()
  loading.value = true
  notFound.value = false
  error.value = ''
  progress.value = 0
  activeId.value = ''
  post.value = null
  prev.value = null
  next.value = null
  related.value = []

  // 读过这篇文章：先用 5 分钟内的缓存立即渲染，再后台刷新阅读量等最新数据
  const cacheKey = 'blog:post:' + slug
  const cached = readCache(cacheKey, 5 * 60 * 1000)
  let shownFromCache = false
  if (cached && cached.post) {
    post.value = cached.post
    prev.value = cached.prev || null
    next.value = cached.next || null
    related.value = Array.isArray(cached.related) ? cached.related : []
    loading.value = false
    shownFromCache = true
    await nextTick()
    refreshHeadings()
    onScroll()
    applyArticleSeo()
    window.scrollTo({ top: 0 })
  }

  try {
    const { data } = await blogApi.getPost(slug)
    post.value = data?.post || null
    prev.value = data?.prev || null
    next.value = data?.next || null
    related.value = Array.isArray(data?.related) ? data.related : []
    if (!post.value) {
      notFound.value = true
    } else {
      writeCache(cacheKey, {
        post: data.post,
        prev: data.prev || null,
        next: data.next || null,
        related: related.value
      })
    }
  } catch (e) {
    const status = e?.response?.status
    if (shownFromCache) {
      // 保留缓存内容，不打断阅读
    } else if (status === 404 || status === 400) {
      notFound.value = true
    } else {
      error.value = '文章加载失败，请稍后重试'
    }
  } finally {
    loading.value = false
    await nextTick()
    refreshHeadings()
    onScroll()
    if (!shownFromCache) window.scrollTo({ top: 0 })
    applyArticleSeo()
  }
}

watch(() => route.params.slug, (slug, old) => {
  if (slug && slug !== old) loadPost()
})

onMounted(() => {
  applySavedTheme()
  loadPost()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll)
})

onUnmounted(() => {
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', onScroll)
})
</script>

<style scoped>
/* ---------------- 页面骨架：容器宽度 1200（与参考站一致，正文区约 888，贴近首页内容区宽度） ---------------- */
.blog-page {
  position: relative;
  background:
    radial-gradient(900px 420px at 85% -5%, rgba(59, 130, 246, 0.08), transparent 60%),
    radial-gradient(700px 360px at -5% 30%, rgba(139, 92, 246, 0.06), transparent 60%),
    #f8fafc;
}
.blog-container {
  width: 100%;
  max-width: 100%;
  margin-left: auto;
  margin-right: auto;
  padding-left: 16px;
  padding-right: 16px;
}
@media (min-width: 640px) {
  /* 详情页在首页内容区 (100vw - 328px)×90% 基础上加宽 20% 后再回调 10% → ×1.069，上限 1900→1710；
     同时用 calc(100vw - 48px) 兜底，大屏两侧至少留 24px 边距，避免贴边 */
  .blog-container {
    width: min(calc((100vw - 328px) * 1.069), calc(100vw - 48px), 1710px);
    max-width: 1710px;
    padding-left: 0;
    padding-right: 0;
  }
}
.reading-progress {
  position: fixed;
  top: 0;
  left: 0;
  height: 3px;
  z-index: 60;
  background: linear-gradient(90deg, #3b82f6, #22d3ee, #8b5cf6);
  box-shadow: 0 0 10px rgba(59, 130, 246, 0.5);
  transition: width 0.1s linear;
  pointer-events: none;
}
.blog-topbar {
  position: sticky;
  top: 0;
  z-index: 20;
  background: rgba(255, 255, 255, 0.82);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border-bottom: 1px solid rgba(226, 232, 240, 0.8);
}
.topbar-inner {
  height: 56px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.topbar-title {
  font-size: 13.5px;
  font-weight: 600;
  color: #1e293b;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sep { color: #cbd5e1; }
.blog-nav-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 9px;
  border-radius: 10px;
  font-size: 13px;
  color: #475569;
  white-space: nowrap;
  transition: background 0.2s, color 0.2s;
}
.blog-icon-btn {
  display: inline-flex;
  align-items: center;
  padding: 8px;
  border-radius: 10px;
  color: #475569;
  transition: background 0.2s, color 0.2s;
}
.blog-nav-btn:hover,
.blog-icon-btn:hover { background: rgba(59, 130, 246, 0.08); color: #2563eb; }

/* ---------------- 两栏布局：正文卡片 + 右侧 280px 目录（与首页侧边栏同宽） ---------------- */
.detail-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 280px;
  gap: 24px;
  align-items: start;
}
@media (max-width: 1023px) {
  .detail-layout { grid-template-columns: minmax(0, 1fr); }
  .detail-aside { display: none; }
}
.detail-narrow { max-width: 720px; }

/* ---------------- 正文卡片（对齐参考站 .article-detail） ---------------- */
.article-card {
  border-radius: 16px;
  overflow: hidden;
  background: rgba(255, 255, 255, 0.94);
  border: 1px solid rgba(226, 232, 240, 0.9);
  box-shadow: 0 6px 30px rgba(15, 23, 42, 0.06);
}
.article-cover-wrap {
  /* 手机端按封面原始比例完整展示 */
  position: relative;
  overflow: hidden;
  background: linear-gradient(135deg, #eef4fb 0%, #e2ecf8 100%);
}
.article-cover-bg {
  display: none;
}
.article-cover {
  display: block;
  width: 100%;
  height: auto;
}
@media (min-width: 640px) {
  /* 桌面端封面盒子保持 16:6（高度是 16:9 的 2/3）：用 padding-top 撑高度，兼容性比 aspect-ratio 更好。
     前景图用 object-fit: contain 按原比例完整居中缩放（绝不裁切封面）；
     左右两侧用同一张图的低清模糊放大版本铺满（超出盒子边缘裁掉），避免出现两块空白。 */
  .article-cover-wrap {
    height: 0;
    padding-top: 37.5%; /* 6 / 16 */
  }
  .article-cover-bg {
    display: block;
    position: absolute;
    left: -10%;
    top: -10%;
    width: 120%;
    height: 120%;
    object-fit: cover;
    filter: blur(26px) saturate(1.18);
    transform: scale(1.06);
    opacity: 0.96;
    pointer-events: none;
  }
  .article-cover {
    position: absolute;
    left: 0;
    top: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
    z-index: 1;
  }
}
.article-inner {
  padding: 32px 26px 36px;
}
@media (min-width: 640px) {
  .article-inner { padding: 36px 44px 44px; }
}
.article-header {
  padding-bottom: 22px;
  margin-bottom: 28px;
  border-bottom: 1px solid rgba(226, 232, 240, 0.9);
}
.back-link {
  font-size: 12.5px;
  color: #64748b;
  margin-right: 4px;
  transition: color 0.15s;
}
.back-link:hover { color: #2563eb; }
.blog-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  color: #2563eb;
  background: rgba(59, 130, 246, 0.12);
  border: 1px solid rgba(59, 130, 246, 0.28);
}
.blog-pin {
  display: inline-flex;
  align-items: center;
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  color: #fff;
  background: linear-gradient(135deg, #ef4444, #f97316);
}
.article-title {
  font-size: 24px;
  font-weight: 700;
  line-height: 1.4;
  color: #0f172a;
  letter-spacing: -0.01em;
  word-break: break-word;
}
@media (min-width: 640px) {
  .article-title { font-size: 30px; }
}
.article-meta {
  margin-top: 14px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 18px;
  font-size: 13px;
  color: #64748b;
}
.meta-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
}
.meta-item svg {
  width: 15px;
  height: 15px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
  opacity: 0.85;
}
.article-body {
  font-size: 16px;
  line-height: 1.9;
}
.article-tags {
  margin-top: 34px;
  padding-top: 20px;
  border-top: 1px solid rgba(226, 232, 240, 0.9);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.article-tag {
  display: inline-flex;
  align-items: center;
  padding: 4px 11px;
  border-radius: 999px;
  font-size: 12.5px;
  color: #475569;
  background: rgba(148, 163, 184, 0.12);
  transition: all 0.2s;
}
.article-tag:hover { color: #2563eb; background: rgba(59, 130, 246, 0.14); }

/* ---------------- 右侧：目录 + 文章信息 ---------------- */
.detail-aside {
  display: flex;
  flex-direction: column;
  gap: 14px;
  position: sticky;
  top: 76px;
  align-self: start;
  min-width: 0;
}

/* ---------------- 右侧顶部：GitHub 仓库地址卡片 ---------------- */
.github-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 11px 12px;
  border-radius: 12px;
  background: #fff;
  border: 1px solid #e2e8f0;
  box-shadow: 0 2px 10px rgba(15, 23, 42, 0.05);
  text-decoration: none;
  color: #1e293b;
  transition: transform 0.18s, border-color 0.18s, box-shadow 0.18s;
}
.github-card:hover {
  transform: translateY(-2px);
  border-color: #94a3b8;
  box-shadow: 0 8px 20px rgba(15, 23, 42, 0.12);
}
.github-card-icon {
  width: 34px;
  height: 34px;
  flex-shrink: 0;
  border-radius: 10px;
  background: #0f172a;
  color: #fff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.github-card-icon svg { width: 20px; height: 20px; }
.github-card-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.github-card-title { font-size: 12px; color: #64748b; }
.github-card-repo {
  font-size: 13px;
  font-weight: 600;
  color: #0f172a;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.github-card-arrow { width: 15px; height: 15px; flex-shrink: 0; color: #94a3b8; }
.dark .github-card {
  background: #111827;
  border-color: rgba(148, 163, 184, 0.2);
  box-shadow: none;
}
.dark .github-card:hover { border-color: rgba(148, 163, 184, 0.5); }
.dark .github-card-icon { background: #f8fafc; color: #0f172a; }
.dark .github-card-title { color: #94a3b8; }
.dark .github-card-repo { color: #e2e8f0; }

/* ---------------- 右侧：B 站视频预览卡片（纯封面 + 浮层，两种主题下都清晰） ---------------- */
.bili-card {
  display: block;
  border-radius: 12px;
  overflow: hidden;
  background: #0f111b;
  border: 1px solid rgba(251, 114, 153, 0.32);
  box-shadow: 0 4px 16px rgba(15, 23, 42, 0.12);
  text-decoration: none;
  color: #fff;
  transition: transform 0.2s, box-shadow 0.2s, border-color 0.2s;
}
.bili-card:hover {
  transform: translateY(-2px);
  border-color: rgba(251, 114, 153, 0.85);
  box-shadow: 0 8px 22px rgba(251, 114, 153, 0.22);
}
.bili-thumb {
  position: relative;
  aspect-ratio: 16 / 9;
  background: linear-gradient(135deg, #fb7299 0%, #7a5cff 55%, #23ade5 100%);
  overflow: hidden;
}
.bili-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.35s ease;
}
.bili-card:hover .bili-thumb img { transform: scale(1.04); }
.bili-thumb.is-empty::after {
  content: "bilibili";
  position: absolute;
  inset: 0;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 26px;
  font-weight: 800;
  letter-spacing: 1px;
  color: rgba(255, 255, 255, 0.92);
}
.bili-shade {
  position: absolute;
  inset: 0;
  z-index: 1;
  background: linear-gradient(
    to top,
    rgba(8, 10, 18, 0.82) 0%,
    rgba(8, 10, 18, 0.32) 34%,
    rgba(8, 10, 18, 0) 60%
  );
  pointer-events: none;
}
.bili-play {
  position: absolute;
  left: 50%;
  top: 50%;
  z-index: 2;
  transform: translate(-50%, -50%);
  width: 38px;
  height: 38px;
  border-radius: 50%;
  background: rgba(15, 17, 27, 0.55);
  -webkit-backdrop-filter: blur(4px);
  backdrop-filter: blur(4px);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.2s, background 0.2s;
}
.bili-play svg { width: 16px; height: 16px; margin-left: 2px; }
.bili-card:hover .bili-play { transform: translate(-50%, -50%) scale(1.1); background: #fb7299; }
.bili-badge {
  position: absolute;
  left: 8px;
  top: 8px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(15, 17, 27, 0.52);
  -webkit-backdrop-filter: blur(6px);
  backdrop-filter: blur(6px);
  color: #fff;
  font-size: 10px;
  font-weight: 600;
  line-height: 1.5;
}
.bili-badge svg { width: 11px; height: 11px; }
.bili-go {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 2;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(251, 114, 153, 0.92);
  color: #fff;
  font-size: 10px;
  font-weight: 600;
  line-height: 1.5;
  white-space: nowrap;
  transition: background 0.2s;
}
.bili-card:hover .bili-go { background: #fb7299; }
.bili-title {
  position: absolute;
  left: 10px;
  right: 10px;
  bottom: 8px;
  z-index: 2;
  margin: 0;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.4;
  color: #fff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.55);
}

/* 手机端紧凑入口：桌面隐藏，窄屏显示（窄屏右侧栏整体隐藏） */
.bili-mobile { display: none; }
@media (max-width: 1023px) {
  .bili-mobile {
    display: flex;
    align-items: center;
    gap: 12px;
    margin: 0 0 22px;
    padding: 12px 14px;
    border-radius: 12px;
    background: linear-gradient(135deg, rgba(251, 114, 153, 0.12), rgba(35, 173, 229, 0.12));
    border: 1px solid rgba(251, 114, 153, 0.35);
    text-decoration: none;
  }
  .bili-mobile-icon {
    flex: none;
    width: 38px;
    height: 38px;
    border-radius: 10px;
    background: linear-gradient(135deg, #fb7299, #23ade5);
    color: #fff;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .bili-mobile-icon svg { width: 18px; height: 18px; margin-left: 2px; }
  .bili-mobile-text { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .bili-mobile-text b {
    font-size: 13px;
    font-weight: 600;
    color: #1e293b;
    line-height: 1.45;
    display: -webkit-box;
    -webkit-line-clamp: 1;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .bili-mobile-text i { font-style: normal; font-size: 12px; color: #fb7299; font-weight: 600; }
}
.toc-card,
.side-meta-card {
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.92);
  border: 1px solid rgba(226, 232, 240, 0.9);
  box-shadow: 0 4px 20px rgba(15, 23, 42, 0.05);
  padding: 14px 12px;
}
.toc-head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 6px 10px;
  margin-bottom: 8px;
  border-bottom: 1px solid rgba(226, 232, 240, 0.9);
  font-size: 13.5px;
  font-weight: 700;
  color: #1e293b;
}
.toc-count {
  margin-left: auto;
  font-size: 11px;
  font-weight: 500;
  color: #94a3b8;
  font-variant-numeric: tabular-nums;
}
.toc-nav {
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-height: calc(100vh - 320px);
  min-height: 40px;
  overflow-y: auto;
  scrollbar-width: thin;
}
.toc-link {
  display: block;
  width: 100%;
  text-align: left;
  padding: 6px 10px;
  border-radius: 8px;
  font-size: 13px;
  line-height: 1.5;
  color: #64748b;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: all 0.15s;
}
.toc-link:hover { color: #2563eb; background: rgba(59, 130, 246, 0.07); }
.toc-link.is-active {
  color: #2563eb;
  background: rgba(59, 130, 246, 0.1);
  font-weight: 600;
}
.toc-l1 { font-weight: 600; }
.toc-l3 { padding-left: 22px; font-size: 12.5px; }
.toc-empty { padding: 8px 6px 4px; font-size: 12.5px; color: #94a3b8; }

.side-meta-card { padding: 12px 14px; }
.side-meta-title {
  font-size: 13px;
  font-weight: 700;
  color: #1e293b;
  padding-bottom: 8px;
  margin-bottom: 6px;
  border-bottom: 1px solid rgba(226, 232, 240, 0.9);
}
.side-meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 5px 0;
  font-size: 12.5px;
  color: #64748b;
}
.side-meta-row b {
  color: #334155;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
@media (max-width: 1023px) {
  /* 放在 .detail-aside 之后提高优先级，窄屏隐藏右侧栏（单栏阅读） */
  .detail-layout .detail-aside { display: none; }
}
@media (max-width: 1023px) {
  /* 放在 .detail-aside 之后提高优先级，窄屏隐藏右侧栏（单栏阅读） */
  .detail-layout .detail-aside { display: none; }
}

/* ---------------- 上一篇 / 下一篇 ---------------- */
.post-nav {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-top: 20px;
}
@media (max-width: 639px) {
  .post-nav { grid-template-columns: 1fr; }
}
.pn-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 14px 18px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.88);
  border: 1px solid rgba(226, 232, 240, 0.9);
  transition: all 0.2s;
  min-width: 0;
}
.pn-card:hover {
  border-color: rgba(96, 165, 250, 0.6);
  box-shadow: 0 10px 24px rgba(37, 99, 235, 0.1);
  transform: translateY(-2px);
}
.pn-next { align-items: flex-end; text-align: right; }
.pn-label {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 12px;
  color: #94a3b8;
}
.pn-label svg {
  width: 13px;
  height: 13px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.pn-title {
  max-width: 100%;
  font-size: 14px;
  font-weight: 600;
  color: #334155;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.pn-card:hover .pn-title { color: #2563eb; }

.blog-cta {
  display: inline-flex;
  align-items: center;
  padding: 9px 20px;
  border-radius: 10px;
  font-size: 13.5px;
  font-weight: 600;
  color: #fff;
  background: linear-gradient(135deg, #3b82f6, #6366f1);
  box-shadow: 0 6px 18px rgba(59, 130, 246, 0.28);
  transition: all 0.2s;
}
.blog-cta:hover { transform: translateY(-1px); box-shadow: 0 10px 22px rgba(59, 130, 246, 0.35); }
.blog-cta-ghost {
  color: #475569;
  background: rgba(148, 163, 184, 0.14);
  box-shadow: none;
  border: 1px solid rgba(203, 213, 225, 0.7);
}
.blog-cta-ghost:hover { color: #2563eb; box-shadow: none; background: rgba(59, 130, 246, 0.1); }
</style>

<style>
/* 前台暗色主题（html.dark 由主题切换按钮添加；scoped 里不能写 :global(.dark) 前缀，所以统一放这里） */
.dark .blog-page {
  background:
    radial-gradient(900px 420px at 85% -5%, rgba(34, 211, 238, 0.07), transparent 60%),
    radial-gradient(700px 360px at -5% 30%, rgba(139, 92, 246, 0.08), transparent 60%),
    #0f172a;
}
.dark .blog-topbar {
  background: rgba(15, 23, 42, 0.82);
  border-bottom-color: rgba(51, 65, 85, 0.7);
}
.dark .topbar-title { color: #f1f5f9; }
.dark .sep { color: #475569; }
.dark .blog-nav-btn,
.dark .blog-icon-btn { color: #94a3b8; }
.dark .blog-nav-btn:hover,
.dark .blog-icon-btn:hover { background: rgba(148, 163, 184, 0.14); color: #93c5fd; }
.dark .blog-icon-btn.theme-toggle {
  color: #fcd34d;
  background: rgba(251, 191, 36, 0.14);
}
.dark .blog-icon-btn.theme-toggle:hover {
  color: #fde68a;
  background: rgba(251, 191, 36, 0.24);
}
.dark .article-card {
  background: rgba(30, 41, 59, 0.7);
  border-color: rgba(71, 85, 105, 0.5);
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.3);
}
.dark .article-header { border-bottom-color: rgba(71, 85, 105, 0.55); }
.dark .back-link { color: #94a3b8; }
.dark .back-link:hover { color: #93c5fd; }
.dark .blog-badge { color: #93c5fd; background: rgba(59, 130, 246, 0.18); }
.dark .article-title { color: #f1f5f9; }
.dark .article-meta { color: #94a3b8; }
.dark .article-tags { border-top-color: rgba(71, 85, 105, 0.55); }
.dark .article-tag { color: #cbd5e1; background: rgba(148, 163, 184, 0.14); }
.dark .article-tag:hover { color: #93c5fd; background: rgba(59, 130, 246, 0.2); }
.dark .toc-card,
.dark .side-meta-card {
  background: rgba(30, 41, 59, 0.7);
  border-color: rgba(71, 85, 105, 0.5);
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.25);
}
.dark .toc-head,
.dark .side-meta-title { color: #e2e8f0; border-bottom-color: rgba(71, 85, 105, 0.55); }
.dark .toc-link { color: #94a3b8; }
.dark .toc-link:hover { color: #93c5fd; background: rgba(59, 130, 246, 0.14); }
.dark .toc-link.is-active { color: #7dd3fc; background: rgba(34, 211, 238, 0.12); }
.dark .toc-empty { color: #64748b; }
.dark .side-meta-row { color: #94a3b8; }
.dark .side-meta-row b { color: #e2e8f0; }
.dark .pn-card { background: rgba(30, 41, 59, 0.64); border-color: rgba(71, 85, 105, 0.5); }
.dark .pn-card:hover { border-color: rgba(96, 165, 250, 0.5); }
.dark .pn-title { color: #e2e8f0; }
.dark .pn-card:hover .pn-title { color: #93c5fd; }
.dark .blog-cta-ghost { color: #cbd5e1; border-color: rgba(71, 85, 105, 0.6); background: rgba(148, 163, 184, 0.12); }
.dark .bili-mobile .bili-mobile-text b { color: #f1f5f9; }

/* 骨架扫光与正文淡入 */
.sk {
  background: linear-gradient(90deg, rgba(226, 232, 240, 0.72) 25%, rgba(241, 245, 249, 0.96) 50%, rgba(226, 232, 240, 0.72) 75%);
  background-size: 200% 100%;
  animation: sk-shimmer 1.4s ease-in-out infinite;
}
.dark .sk {
  background: linear-gradient(90deg, rgba(51, 65, 85, 0.5) 25%, rgba(71, 85, 105, 0.7) 50%, rgba(51, 65, 85, 0.5) 75%);
  background-size: 200% 100%;
}
@keyframes sk-shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}
.detail-enter {
  animation: detailIn 0.34s cubic-bezier(0.22, 0.61, 0.36, 1) both;
}
@keyframes detailIn {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
}
@media (prefers-reduced-motion: reduce) {
  .detail-enter, .sk { animation: none; }
}

/* ---------------- 相关文章推荐 ---------------- */
.related-section {
  margin-top: 20px;
}
.related-head {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-bottom: 10px;
}
.related-title {
  font-size: 15px;
  font-weight: 700;
  color: #1e293b;
}
.related-sub {
  font-size: 12px;
  color: #94a3b8;
}
.related-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
@media (max-width: 639px) {
  .related-grid { grid-template-columns: 1fr; }
}
.related-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.9);
  border: 1px solid rgba(226, 232, 240, 0.9);
  transition: all 0.2s;
}
.related-card:hover {
  border-color: rgba(96, 165, 250, 0.6);
  box-shadow: 0 10px 24px rgba(37, 99, 235, 0.1);
  transform: translateY(-2px);
}
.related-cover {
  aspect-ratio: 16 / 9;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}
.related-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.4s ease;
}
.related-card:hover .related-cover img {
  transform: scale(1.05);
}
.related-letter {
  font-size: 26px;
  font-weight: 800;
  color: rgba(255, 255, 255, 0.92);
}
.related-body {
  padding: 10px 12px 12px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}
.related-cat {
  align-self: flex-start;
  font-size: 11px;
  font-weight: 600;
  padding: 1px 8px;
  border-radius: 999px;
  color: #2563eb;
  background: rgba(59, 130, 246, 0.1);
}
.related-name {
  font-size: 13.5px;
  font-weight: 600;
  line-height: 1.45;
  color: #1e293b;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.related-card:hover .related-name {
  color: #2563eb;
}
.related-meta {
  font-size: 11.5px;
  color: #94a3b8;
}
.dark .related-title { color: #e2e8f0; }
.dark .related-card {
  background: rgba(30, 41, 59, 0.72);
  border-color: rgba(71, 85, 105, 0.5);
}
.dark .related-name { color: #e2e8f0; }
.dark .related-card:hover .related-name { color: #93c5fd; }
.dark .related-cat { color: #93c5fd; background: rgba(96, 165, 250, 0.16); }
</style>
