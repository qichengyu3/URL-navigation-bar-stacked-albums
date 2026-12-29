<template>
  <div
    v-if="announcements.length > 0"
    class="relative overflow-hidden bg-gradient-to-r from-blue-50/80 via-sky-50/60 to-blue-50/80 dark:from-slate-800/90 dark:via-slate-800/80 dark:to-slate-800/90 rounded-lg mb-4 border border-primary-100/50 dark:border-slate-600/50"
  >
    <div class="flex items-center gap-2 px-4 py-2.5">
      <span class="flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 whitespace-nowrap flex-shrink-0">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" />
        </svg>
        <span class="hidden sm:inline">公告</span>
      </span>

      <!-- 公告轮播：首尾克隆实现向左无缝循环滑动，鼠标悬停时暂停 -->
      <div class="flex-1 overflow-hidden" @mouseenter="$emit('pause')" @mouseleave="$emit('resume')">
        <div
          class="ann-track flex"
          :class="{ 'is-anim': annAnimating }"
          :style="{ transform: `translateX(-${annIndex * 100}%)` }"
          @transitionend="$emit('transition-end', $event)"
        >
          <div
            v-for="(item, index) in annSlides"
            :key="index"
            class="w-full flex-shrink-0 flex items-center gap-2"
          >
            <a
              v-if="getAnnouncementHref(item)"
              :href="getAnnouncementHref(item)"
              :target="isExternalAnnouncementUrl(getAnnouncementHref(item)) ? '_blank' : undefined"
              :rel="isExternalAnnouncementUrl(getAnnouncementHref(item)) ? 'noopener noreferrer' : undefined"
              class="text-sm text-slate-600 dark:text-slate-300 hover:text-primary dark:hover:text-primary-300 hover:underline truncate transition-colors"
            >
              {{ item.text }}
            </a>
            <span v-else class="text-sm text-slate-600 dark:text-slate-300 truncate">{{ item.text }}</span>
          </div>
        </div>
      </div>

      <!-- 手机端隐藏箭头/圆点，整行留给文字；桌面端保留手动切换 -->
      <div v-if="announcements.length > 1" class="hidden sm:flex items-center gap-1.5 flex-shrink-0">
        <button
          @click="$emit('prev')"
          class="w-6 h-6 flex items-center justify-center rounded-full hover:bg-white/50 dark:hover:bg-slate-700/60 transition-colors text-slate-400 hover:text-primary dark:text-slate-500 dark:hover:text-primary-300"
          aria-label="上一条公告"
        >
          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <div class="flex gap-1">
          <span
            v-for="(_, index) in announcements"
            :key="index"
            class="w-1.5 h-1.5 rounded-full transition-all duration-300"
            :class="index === currentAnnouncement ? 'bg-primary w-3 dark:bg-primary-300' : 'bg-slate-300 dark:bg-slate-600'"
          ></span>
        </div>
        <button
          @click="$emit('next')"
          class="w-6 h-6 flex items-center justify-center rounded-full hover:bg-white/50 dark:hover:bg-slate-700/60 transition-colors text-slate-400 hover:text-primary dark:text-slate-500 dark:hover:text-primary-300"
          aria-label="下一条公告"
        >
          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
defineProps({
  announcements: {
    type: Array,
    required: true
  },
  annSlides: {
    type: Array,
    required: true
  },
  annIndex: {
    type: Number,
    required: true
  },
  annAnimating: {
    type: Boolean,
    required: true
  },
  currentAnnouncement: {
    type: Number,
    required: true
  },
  getAnnouncementHref: {
    type: Function,
    required: true
  },
  isExternalAnnouncementUrl: {
    type: Function,
    required: true
  }
})

defineEmits(['prev', 'next', 'pause', 'resume', 'transition-end'])
</script>

<style scoped>
.ann-track {
  will-change: transform;
}

.ann-track.is-anim {
  transition: transform 0.6s cubic-bezier(0.22, 0.61, 0.36, 1);
}
</style>
