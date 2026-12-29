<template>
  <div v-if="posts.length > 0" class="mb-4">
    <div class="mb-2.5 flex items-center justify-between">
      <div class="flex items-center gap-2">
        <span class="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-indigo-500 text-white shadow-sm">
          <svg class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
          </svg>
        </span>
        <span class="text-sm font-semibold text-slate-700 dark:text-slate-200">最新文章</span>
      </div>
      <router-link to="/blog" class="text-xs text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 transition-colors">
        查看全部 →
      </router-link>
    </div>

    <div class="blog-mini-strip" :class="{ 'is-end': blogStripEnd }">
      <div ref="blogStripRef" class="blog-mini-grid" @scroll.passive="onBlogStripScroll">
        <router-link
          v-for="(post, index) in posts"
          :key="post.id"
          :to="`/blog/${post.slug}`"
          class="blog-mini-card group"
          :class="{ 'is-top': index < 3 }"
        >
          <div
            class="blog-mini-cover"
            :style="{ background: post.cover && post.cover.trim() ? undefined : coverGradient(post.category?.color, post.id) }"
          >
            <img
              v-if="post.cover && post.cover.trim()"
              :src="imgUrl(post.cover.trim(), 320)"
              :srcset="imgSrcset(post.cover.trim(), [320, 640])"
              sizes="(max-width: 639px) 28vw, (max-width: 1023px) 18vw, 13vw"
              width="320"
              height="180"
              :alt="post.title"
              loading="lazy"
              decoding="async"
            />
            <span v-else class="blog-mini-letter">{{ (post.category?.name || '博').slice(0, 1) }}</span>
            <span v-if="post.category" class="blog-mini-cat">{{ post.category.name }}</span>
            <span v-if="post.pinned" class="blog-mini-pin">置顶</span>
            <span v-if="index < 3" class="blog-mini-rank" :class="'rank-' + (index + 1)">TOP{{ index + 1 }}</span>
          </div>
          <div class="blog-mini-body">
            <p class="blog-mini-title">{{ post.title }}</p>
            <p class="blog-mini-meta">{{ fmtBlogDate(post.publishedAt) }}<span class="blog-mini-time"> · {{ post.readingTime || 1 }} 分钟</span></p>
          </div>
        </router-link>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, watch, nextTick, onMounted } from 'vue'
import { coverGradient } from '../../api/blog'
import { imgUrl, imgSrcset } from '../../utils/image'

const props = defineProps({
  posts: {
    type: Array,
    required: true
  }
})

const blogStripRef = ref(null)
const blogStripEnd = ref(false)

function onBlogStripScroll() {
  const el = blogStripRef.value
  if (!el) return
  blogStripEnd.value = el.scrollWidth <= el.clientWidth + 4 || el.scrollLeft + el.clientWidth >= el.scrollWidth - 4
}

function fmtBlogDate(v) {
  if (!v) return ''
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return ''
  const now = new Date()
  const md = `${d.getMonth() + 1} 月 ${d.getDate()} 日`
  return d.getFullYear() === now.getFullYear() ? md : `${d.getFullYear()} 年 ${md}`
}

watch(
  () => props.posts.length,
  () => nextTick(onBlogStripScroll)
)

onMounted(() => {
  nextTick(onBlogStripScroll)
})
</script>

<style scoped>
.blog-mini-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

@media (min-width: 640px) {
  .blog-mini-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
}

@media (min-width: 768px) {
  .blog-mini-grid { grid-template-columns: repeat(6, minmax(0, 1fr)); }
}

@media (min-width: 1024px) {
  .blog-mini-grid { grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 8px; }
}

@media (max-width: 639px) {
  .blog-mini-strip { position: relative; }
  .blog-mini-grid {
    display: flex;
    gap: 8px;
    overflow-x: auto;
    overflow-y: hidden;
    -webkit-overflow-scrolling: touch;
    scroll-snap-type: x proximity;
    scroll-padding-left: 2px;
    padding: 2px 2px 5px;
    margin: -2px -2px -5px;
    scrollbar-width: none;
    -webkit-mask-image: linear-gradient(90deg, #000 calc(100% - 26px), transparent);
    mask-image: linear-gradient(90deg, #000 calc(100% - 26px), transparent);
  }
  .blog-mini-strip.is-end .blog-mini-grid {
    -webkit-mask-image: none;
    mask-image: none;
  }
  .blog-mini-grid::-webkit-scrollbar { display: none; }
  .blog-mini-grid > * {
    flex: 0 0 28%;
    scroll-snap-align: start;
  }
  .blog-mini-grid .blog-mini-time { display: none; }
  .blog-mini-grid .blog-mini-title {
    font-size: 10px;
    line-height: 1.4;
    word-break: break-all;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .blog-mini-grid .blog-mini-meta { font-size: 9px; }
  .blog-mini-grid .blog-mini-body { padding: 5px 6px 6px; gap: 2px; }
  .blog-mini-strip::after {
    content: '';
    position: absolute;
    top: 0;
    right: 0;
    bottom: 4px;
    width: 26px;
    pointer-events: none;
    border-radius: 0 10px 10px 0;
    background: linear-gradient(90deg, rgba(248, 250, 252, 0), rgba(248, 250, 252, 0.9));
    transition: opacity 0.2s;
  }
  .dark .blog-mini-strip::after {
    background: linear-gradient(90deg, rgba(15, 23, 42, 0), rgba(15, 23, 42, 0.9));
  }
  .blog-mini-strip.is-end::after { opacity: 0; }
}

.blog-mini-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.86);
  border: 1px solid rgba(226, 232, 240, 0.9);
  box-shadow: 0 1px 6px rgba(15, 23, 42, 0.05);
  transition: transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease;
}

.blog-mini-card:hover {
  transform: translateY(-2px);
  border-color: rgba(96, 165, 250, 0.55);
  box-shadow: 0 8px 18px rgba(37, 99, 235, 0.13);
}

.dark .blog-mini-card {
  background: rgba(30, 41, 59, 0.72);
  border-color: rgba(71, 85, 105, 0.55);
  box-shadow: 0 1px 8px rgba(0, 0, 0, 0.28);
}

.dark .blog-mini-card:hover {
  border-color: rgba(96, 165, 250, 0.5);
  box-shadow: 0 8px 18px rgba(0, 0, 0, 0.4);
}

.blog-mini-rank { display: none; }

@media (min-width: 1024px) {
  .blog-mini-card.is-top {
    border-color: rgba(59, 130, 246, 0.38);
    background: linear-gradient(140deg, #eff6ff 0%, #ffffff 62%);
    box-shadow: 0 4px 14px rgba(59, 130, 246, 0.14);
    animation: blog-mini-sway 2.4s ease-in-out infinite;
    transform-origin: 50% 80%;
    will-change: transform;
  }
  .blog-mini-grid > .blog-mini-card.is-top:nth-child(2) { animation-delay: 0.35s; }
  .blog-mini-grid > .blog-mini-card.is-top:nth-child(3) { animation-delay: 0.7s; }
  .blog-mini-card.is-top:hover {
    border-color: rgba(59, 130, 246, 0.65);
    box-shadow: 0 10px 22px rgba(59, 130, 246, 0.22);
    animation-play-state: paused;
  }
  .dark .blog-mini-card.is-top {
    background: linear-gradient(140deg, rgba(30, 58, 138, 0.4) 0%, rgba(30, 41, 59, 0.88) 62%);
    border-color: rgba(96, 165, 250, 0.35);
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.3);
  }
  .dark .blog-mini-card.is-top:hover {
    border-color: rgba(96, 165, 250, 0.65);
    box-shadow: 0 10px 22px rgba(0, 0, 0, 0.45);
  }
  .blog-mini-rank {
    display: inline-flex;
    align-items: center;
    position: absolute;
    left: 5px;
    bottom: 5px;
    padding: 1px 5px;
    border-radius: 999px;
    font-size: 8.5px;
    font-weight: 800;
    line-height: 1.4;
    letter-spacing: 0.2px;
    color: #fff;
    box-shadow: 0 2px 6px rgba(15, 23, 42, 0.3);
  }
  .blog-mini-rank.rank-1 { background: linear-gradient(135deg, #3b82f6, #1d4ed8); }
  .blog-mini-rank.rank-2 { background: linear-gradient(135deg, #60a5fa, #3b82f6); }
  .blog-mini-rank.rank-3 { background: linear-gradient(135deg, #93c5fd, #60a5fa); }
}

.blog-mini-cover {
  position: relative;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}

.blog-mini-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.4s ease;
}

.blog-mini-card:hover .blog-mini-cover img {
  transform: scale(1.06);
}

.blog-mini-letter {
  font-size: 16px;
  font-weight: 800;
  color: rgba(255, 255, 255, 0.9);
  text-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
}

.blog-mini-cat {
  position: absolute;
  left: 5px;
  top: 5px;
  max-width: calc(100% - 40px);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 1px 5px;
  border-radius: 999px;
  font-size: 9px;
  font-weight: 600;
  line-height: 1.5;
  color: #fff;
  background: rgba(15, 23, 42, 0.46);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
}

.blog-mini-pin {
  position: absolute;
  right: 5px;
  top: 5px;
  padding: 1px 5px;
  border-radius: 999px;
  font-size: 9px;
  font-weight: 600;
  line-height: 1.5;
  color: #fff;
  background: rgba(239, 68, 68, 0.86);
}

.blog-mini-body {
  padding: 6px 7px 7px;
  display: flex;
  flex-direction: column;
  gap: 3px;
  flex: 1;
}

.blog-mini-title {
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.4;
  color: #1e293b;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  transition: color 0.2s;
}

.blog-mini-card:hover .blog-mini-title {
  color: #2563eb;
}

.dark .blog-mini-title {
  color: #e2e8f0;
}

.dark .blog-mini-card:hover .blog-mini-title {
  color: #93c5fd;
}

.blog-mini-meta {
  margin-top: auto;
  font-size: 10px;
  line-height: 1.3;
  color: #94a3b8;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.dark .blog-mini-meta {
  color: #64748b;
}

@keyframes blog-mini-sway {
  0%, 100% { transform: translateX(0) rotate(0deg); }
  25% { transform: translateX(-3px) rotate(-1.1deg); }
  50% { transform: translateX(3px) rotate(1.1deg); }
  75% { transform: translateX(-2px) rotate(-0.7deg); }
}

@media (prefers-reduced-motion: reduce) {
  .blog-mini-card.is-top { animation: none !important; }
}
</style>
