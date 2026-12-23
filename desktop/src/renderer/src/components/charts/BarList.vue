<template>
  <div class="space-y-2.5">
    <div
      v-for="(item, index) in items"
      :key="item.key ?? item.name"
      class="bar-row"
    >
      <div class="flex items-center justify-between gap-3 text-sm">
        <span class="truncate text-slate-700" :title="item.name">{{ item.name }}</span>
        <span class="flex-none text-slate-800 font-semibold tabular-nums">{{ formatNumber(item.pv) }}</span>
      </div>
      <div class="mt-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
        <div
          class="h-full rounded-full transition-all duration-500"
          :style="{ width: `${Math.max(item.share || 0, item.pv > 0 ? 2 : 0)}%`, background: color }"
        ></div>
      </div>
      <div class="mt-0.5 flex justify-between text-xs text-slate-400">
        <span>{{ index + 1 }}</span>
        <span>占比 {{ item.share || 0 }}% · 访客 {{ formatNumber(item.uv) }}</span>
      </div>
    </div>
    <div v-if="!items.length" class="text-center py-8 text-sm text-slate-400">{{ emptyText }}</div>
  </div>
</template>

<script setup>
defineProps({
  items: { type: Array, default: () => [] }, // [{ name, pv, uv, share }]
  color: { type: String, default: '#3b82f6' },
  emptyText: { type: String, default: '暂无数据' }
})

function formatNumber(v) {
  return Number(v || 0).toLocaleString('zh-CN')
}
</script>
