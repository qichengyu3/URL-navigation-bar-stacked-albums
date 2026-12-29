<template>
  <div @click="$emit('open', site)" class="site-card cursor-pointer group">
    <div :class="variant === 'large' ? 'flex items-start gap-3' : 'flex items-center gap-2'">
      <div
        :class="[
          variant === 'large' ? 'w-12 h-12 rounded-xl' : 'w-10 h-10 rounded-lg',
          'flex-shrink-0 bg-slate-100 dark:bg-slate-700/60 flex items-center justify-center overflow-hidden'
        ]"
      >
        <img
          v-if="showIcon"
          :src="getSiteIconUrl(site.icon)"
          :alt="site.title"
          :width="variant === 'large' ? 32 : 24"
          :height="variant === 'large' ? 32 : 24"
          loading="lazy"
          decoding="async"
          :class="[variant === 'large' ? 'w-8 h-8' : 'w-6 h-6', 'object-contain card-icon']"
          @error="onImgError"
        />
        <span
          v-else
          :class="[
            variant === 'large' ? 'text-base' : 'text-sm',
            'w-full h-full flex items-center justify-center font-semibold text-white select-none'
          ]"
          :style="{ backgroundColor: siteAvatarColor(site) }"
        >{{ siteInitial(site) }}</span>
      </div>

      <div class="flex-1 min-w-0">
        <h3
          v-if="hasHighlight"
          :class="titleClass"
          v-html="highlightMatch(site.title, highlightQuery)"
        ></h3>
        <h3 v-else :class="titleClass">{{ site.title }}</h3>

        <p
          v-if="site.description && hasHighlight"
          :class="descClass"
          v-html="highlightMatch(site.description, highlightQuery)"
        ></p>
        <p v-else-if="site.description" :class="descClass">{{ site.description }}</p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { getSiteIconUrl, siteInitial, siteAvatarColor, highlightMatch } from '../../utils/siteHelpers'

const props = defineProps({
  site: {
    type: Object,
    required: true
  },
  failed: {
    type: Boolean,
    default: false
  },
  highlightQuery: {
    type: String,
    default: ''
  },
  variant: {
    type: String,
    default: 'compact'
  }
})

const emit = defineEmits(['open', 'icon-error'])

const localFailed = ref(false)
watch(
  () => props.site?.icon,
  () => {
    localFailed.value = false
  }
)

const showIcon = computed(() => Boolean(props.site?.icon && String(props.site.icon).trim()) && !props.failed && !localFailed.value)
const hasHighlight = computed(() => Boolean(props.highlightQuery && props.highlightQuery.trim()))

const titleClass = computed(() =>
  props.variant === 'large'
    ? 'font-semibold text-slate-800 dark:text-slate-100 truncate group-hover:text-primary transition-colors card-title'
    : 'text-[13px] font-semibold text-slate-800 dark:text-slate-100 leading-tight group-hover:text-primary transition-colors card-title whitespace-normal line-clamp-2'
)

const descClass = computed(() =>
  props.variant === 'large'
    ? 'text-sm text-slate-500 dark:text-slate-400 truncate mt-0.5 card-desc'
    : 'text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5 card-desc'
)

function onImgError() {
  localFailed.value = true
  emit('icon-error', props.site.id)
}
</script>

<style scoped>
.site-card {
  padding: 10px;
  background: #fff;
  border-radius: 10px;
  border: 1px solid #e2e8f0;
  transition: border-color 0.25s ease, box-shadow 0.25s ease;
}

@media (min-width: 640px) {
  .site-card {
    padding: 14px;
    border-radius: 12px;
  }
}

.site-card:hover {
  border-color: #93c5fd;
  box-shadow: 0 8px 24px rgba(59, 130, 246, 0.1), 0 2px 6px rgba(0, 0, 0, 0.04);
}

.site-card:hover .card-icon {
  transform: scale(1.08);
}

.site-card:hover .card-title {
  color: #2563eb;
}

.card-icon {
  transition: transform 0.25s ease;
}

.card-title {
  transition: color 0.2s ease;
}

.dark .site-card {
  background: rgba(30, 41, 59, 0.7);
  border-color: rgba(51, 65, 85, 0.6);
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.2);
}

.dark .site-card:hover {
  background: rgba(30, 41, 59, 0.9);
  border-color: rgba(96, 165, 250, 0.4);
  box-shadow: 0 8px 24px rgba(59, 130, 246, 0.12), 0 2px 6px rgba(0, 0, 0, 0.2);
}

.dark .site-card:hover .card-icon {
  filter: drop-shadow(0 2px 6px rgba(96, 165, 250, 0.25));
}

.dark .site-card .card-title {
  color: #f1f5f9;
}

.dark .site-card .card-desc {
  color: #94a3b8;
}
</style>
