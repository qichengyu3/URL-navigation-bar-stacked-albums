<template>
  <!-- 手机端：直接显示全站点击前 10，简洁两列 -->
  <div v-if="popularSites.length > 0" class="mb-8 sm:hidden">
    <div class="flex items-center gap-2 mb-3">
      <h2 class="text-base font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
        <svg class="w-4 h-4 text-orange-500" fill="currentColor" viewBox="0 0 24 24">
          <path d="M12 2c.5 3 2.5 4.5 4 6.5 1.5 2 2 4 2 6a8 8 0 11-16 0c0-2.5 1-4.5 2.5-6C6 8.5 7.5 7.5 8 5c1 1.5 1.5 3 4 3 1 0 1.5-2 0-6z" />
        </svg>
        热门推荐
      </h2>
      <span class="text-xs text-slate-400 dark:text-slate-500">点击量前 10</span>
    </div>
    <div class="grid grid-cols-2 gap-2.5">
      <div
        v-for="(site, index) in popularSites.slice(0, 10)"
        :key="site.id"
        @click="$emit('open-site', site)"
        class="hot-mobile-item"
        :title="site.title"
      >
        <span :class="['hot-mobile-rank', index < 3 ? 'hot-mobile-rank-' + (index + 1) : '']">{{ index + 1 }}</span>
        <div class="w-8 h-8 flex-shrink-0 rounded-lg hot-card-icon flex items-center justify-center overflow-hidden">
          <img
            v-if="site.icon && String(site.icon).trim() && !failedIcons.has(site.id)"
            :src="getSiteIconUrl(site.icon)"
            :alt="site.title"
            width="20"
            height="20"
            loading="lazy"
            decoding="async"
            class="w-5 h-5 object-contain"
            @error="$emit('icon-error', site.id)"
          />
          <span
            v-else
            class="w-full h-full flex items-center justify-center text-xs font-semibold text-white select-none"
            :style="{ backgroundColor: siteAvatarColor(site) }"
          >{{ siteInitial(site) }}</span>
        </div>
        <div class="flex-1 min-w-0">
          <div class="hot-mobile-name">{{ site.title }}</div>
        </div>
      </div>
    </div>
  </div>

  <!-- 热门推荐（桌面端）：五列分类排行，只在"全部网站"视图出现 -->
  <div v-if="hotCategories.length >= minCategoriesShown" class="mb-8 hidden sm:block">
    <div class="flex items-baseline gap-2 mb-4">
      <h2 class="text-lg font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
        <svg class="w-4 h-4 text-orange-500" fill="currentColor" viewBox="0 0 24 24">
          <path d="M12 2c.5 3 2.5 4.5 4 6.5 1.5 2 2 4 2 6a8 8 0 11-16 0c0-2.5 1-4.5 2.5-6C6 8.5 7.5 7.5 8 5c1 1.5 1.5 3 4 3 1 0 1.5-2 0-6z" />
        </svg>
        热门推荐
      </h2>
      <span class="text-sm text-slate-400 dark:text-slate-500">按分类总点击量排名 · 每列展示该分类前五</span>
    </div>
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
      <div
        v-for="(col, ci) in hotCategories"
        :key="col.category.id"
        class="hot-col"
      >
        <div class="hot-col-head">
          <span :class="['hot-col-rank', ci < 3 ? 'hot-rank-' + (ci + 1) : 'hot-col-rank-plain']">{{ ci + 1 }}</span>
          <span class="hot-col-name">{{ col.category.name }}</span>
          <span class="hot-clicks">
            <svg class="w-3 h-3 flex-none" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 2c.5 3 2.5 4.5 4 6.5 1.5 2 2 4 2 6a8 8 0 11-16 0c0-2.5 1-4.5 2.5-6C6 8.5 7.5 7.5 8 5c1 1.5 1.5 3 4 3 1 0 1.5-2 0-6z" />
            </svg>
            <span class="tabular-nums font-semibold">{{ col.total }}</span>
          </span>
        </div>

        <div
          v-for="site in col.sites"
          :key="site.id"
          @click="$emit('open-site', site)"
          class="hot-col-site"
          :title="`${site.title} · ${site.clickCount} 次点击`"
        >
          <div class="w-7 h-7 flex-shrink-0 rounded-lg hot-card-icon flex items-center justify-center overflow-hidden">
            <img
              v-if="site.icon && String(site.icon).trim() && !failedIcons.has(site.id)"
              :src="getSiteIconUrl(site.icon)"
              :alt="site.title"
              width="20"
              height="20"
              loading="lazy"
              decoding="async"
              class="w-5 h-5 object-contain card-icon"
              @error="$emit('icon-error', site.id)"
            />
            <span
              v-else
              class="w-full h-full flex items-center justify-center text-[11px] font-semibold text-white select-none"
              :style="{ backgroundColor: siteAvatarColor(site) }"
            >{{ siteInitial(site) }}</span>
          </div>
          <span class="hot-col-site-name">{{ site.title }}</span>
          <span class="hot-clicks hot-col-site-clicks">
            <svg class="w-3 h-3 flex-none" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 2c.5 3 2.5 4.5 4 6.5 1.5 2 2 4 2 6a8 8 0 11-16 0c0-2.5 1-4.5 2.5-6C6 8.5 7.5 7.5 8 5c1 1.5 1.5 3 4 3 1 0 1.5-2 0-6z" />
            </svg>
            <span class="tabular-nums">{{ site.clickCount }}</span>
          </span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { getSiteIconUrl, siteInitial, siteAvatarColor } from '../../utils/siteHelpers'

defineProps({
  popularSites: {
    type: Array,
    required: true
  },
  hotCategories: {
    type: Array,
    required: true
  },
  minCategoriesShown: {
    type: Number,
    default: 3
  },
  failedIcons: {
    type: Set,
    required: true
  }
})

defineEmits(['open-site', 'icon-error'])
</script>

<style scoped>
.hot-card-icon {
  background: #dbeafe;
  box-shadow: inset 0 0 0 1px rgba(59, 130, 246, 0.25);
}

.hot-clicks {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 11px;
  line-height: 1.25;
  color: #3b82f6;
  white-space: nowrap;
  min-width: 0;
}

.hot-rank-1 { background: linear-gradient(135deg, #fcd34d, #f59e0b); }
.hot-rank-2 { background: linear-gradient(135deg, #e2e8f0, #94a3b8); }
.hot-rank-3 { background: linear-gradient(135deg, #fdba74, #ea580c); }

.dark .hot-card-icon {
  background: rgba(30, 64, 175, 0.4);
  box-shadow: inset 0 0 0 1px rgba(96, 165, 250, 0.3);
}

.dark .hot-clicks {
  color: #93c5fd;
}

.hot-col {
  position: relative;
  overflow: hidden;
  background: linear-gradient(140deg, #eff6ff 0%, #ffffff 62%);
  border: 1px solid rgba(59, 130, 246, 0.35);
  border-radius: 14px;
  padding: 10px;
  transition: border-color 0.25s ease, box-shadow 0.25s ease;
}

.hot-col::before {
  content: '';
  position: absolute;
  inset: 1px 1px auto 1px;
  height: 2.5px;
  border-radius: 13px 13px 0 0;
  background: linear-gradient(90deg, #93c5fd, #3b82f6 55%, #6366f1);
  opacity: 0.9;
  pointer-events: none;
}

.hot-col-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 2px 4px 8px;
  border-bottom: 1px dashed rgba(59, 130, 246, 0.3);
  margin-bottom: 6px;
}

.hot-col-rank {
  width: 20px;
  height: 20px;
  border-radius: 999px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 700;
  color: #fff;
  flex-shrink: 0;
}

.hot-col-rank-plain {
  background: #dbeafe;
  color: #1d4ed8;
}

.hot-col-name {
  font-size: 14px;
  font-weight: 600;
  color: #1e293b;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.hot-col-head .hot-clicks {
  margin-left: auto;
}

.hot-col-site {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px;
  border-radius: 10px;
  cursor: pointer;
  transition: background 0.2s ease;
}

.hot-col-site:hover {
  background: rgba(59, 130, 246, 0.08);
}

.hot-col-site-name {
  flex: 1;
  min-width: 0;
  font-size: 12.5px;
  font-weight: 500;
  color: #334155;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: color 0.2s ease;
}

.hot-col-site:hover .hot-col-site-name {
  color: #2563eb;
}

.hot-col-site-clicks {
  flex-shrink: 0;
}

.dark .hot-col {
  background: linear-gradient(140deg, rgba(30, 58, 138, 0.35) 0%, rgba(30, 41, 59, 0.88) 62%);
  border-color: rgba(96, 165, 250, 0.3);
}

.dark .hot-col::before {
  opacity: 0.75;
}

.dark .hot-col-name {
  color: #e2e8f0;
}

.dark .hot-col-site-name {
  color: #cbd5e1;
}

.dark .hot-col-site:hover {
  background: rgba(96, 165, 250, 0.12);
}

.dark .hot-col-site:hover .hot-col-site-name {
  color: #93c5fd;
}

.dark .hot-col-rank-plain {
  background: rgba(96, 165, 250, 0.25);
  color: #93c5fd;
}

.hot-mobile-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px;
  border-radius: 12px;
  background: #fff;
  border: 1px solid rgba(59, 130, 246, 0.18);
  cursor: pointer;
  transition: background 0.2s ease, border-color 0.2s ease;
}

.hot-mobile-item:active {
  background: rgba(59, 130, 246, 0.08);
}

.hot-mobile-rank {
  width: 20px;
  height: 20px;
  flex-shrink: 0;
  border-radius: 999px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 700;
  background: #dbeafe;
  color: #1d4ed8;
}

.hot-mobile-rank-1 { background: linear-gradient(135deg, #fcd34d, #f59e0b); color: #fff; }
.hot-mobile-rank-2 { background: linear-gradient(135deg, #e2e8f0, #94a3b8); color: #fff; }
.hot-mobile-rank-3 { background: linear-gradient(135deg, #fdba74, #ea580c); color: #fff; }

.hot-mobile-name {
  font-size: 13px;
  font-weight: 600;
  color: #1e293b;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dark .hot-mobile-item {
  background: rgba(30, 41, 59, 0.8);
  border-color: rgba(96, 165, 250, 0.25);
}

.dark .hot-mobile-item:active {
  background: rgba(96, 165, 250, 0.12);
}

.dark .hot-mobile-name {
  color: #e2e8f0;
}

.dark .hot-mobile-rank {
  background: rgba(96, 165, 250, 0.25);
  color: #93c5fd;
}

.card-icon {
  transition: transform 0.25s ease;
}
</style>
