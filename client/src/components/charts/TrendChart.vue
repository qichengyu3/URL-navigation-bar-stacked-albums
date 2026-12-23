<template>
  <div ref="wrap" class="trend-chart" @mouseleave="hideTip">
    <svg
      v-if="width > 0"
      :width="width"
      :height="height"
      @mousemove="onMove"
    >
      <!-- 网格与纵轴刻度 -->
      <g>
        <line
          v-for="g in gridLines"
          :key="g.value"
          :x1="padL"
          :x2="width - padR"
          :y1="g.y"
          :y2="g.y"
          stroke="rgba(148,163,184,0.15)"
          stroke-width="1"
          :stroke-dasharray="g.value === 0 ? '' : '4 4'"
        />
        <text
          v-for="g in gridLines"
          :key="`t-${g.value}`"
          :x="padL - 8"
          :y="g.y + 4"
          text-anchor="end"
          font-size="11"
          fill="#8b9cbc"
        >{{ formatNumber(g.value) }}</text>
      </g>

      <!-- 访问量 PV：面积 -->
      <path v-if="showPv && areaPath" :d="areaPath" :fill="PV_COLOR" fill-opacity="0.12" />
      <path v-if="showPv && linePath" :d="linePath" fill="none" :stroke="PV_COLOR" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
      <!-- 独立访客 UV：虚线 -->
      <path v-if="showUv && uvLinePath" :d="uvLinePath" fill="none" :stroke="UV_COLOR" stroke-width="2" stroke-dasharray="6 4" stroke-linejoin="round" stroke-linecap="round" />

      <!-- 数据点 -->
      <template v-for="(p, i) in points" :key="i">
        <circle
          v-if="showPv && (points.length <= 45 || hoverIndex === i)"
          :cx="xAt(i)"
          :cy="yAt(p.pv)"
          r="3.5"
          :fill="hoverIndex === i ? PV_COLOR : '#0a0f1c'"
          :stroke="PV_COLOR"
          stroke-width="2"
        />
        <circle
          v-if="showUv && (points.length <= 45 || hoverIndex === i)"
          :cx="xAt(i)"
          :cy="yAt(p.uv)"
          r="3"
          :fill="hoverIndex === i ? UV_COLOR : '#0a0f1c'"
          :stroke="UV_COLOR"
          stroke-width="2"
        />
      </template>

      <!-- 悬停指示线 -->
      <line
        v-if="hoverIndex >= 0"
        :x1="xAt(hoverIndex)"
        :x2="xAt(hoverIndex)"
        :y1="padT"
        :y2="height - padB"
        stroke="#22d3ee"
        stroke-width="1"
      />

      <!-- 横轴标签 -->
      <text
        v-for="i in labelIndexes"
        :key="`x-${i}`"
        :x="xAt(i)"
        :y="height - padB + 16"
        text-anchor="middle"
        font-size="11"
        fill="#94a3b8"
      >{{ points[i].label }}</text>
    </svg>

    <!-- 悬浮提示 -->
    <div
      v-if="hoverIndex >= 0"
      class="trend-tip"
      :style="tipStyle"
    >
      <div class="trend-tip-title">{{ points[hoverIndex].label }}</div>
      <div class="trend-tip-row"><span class="trend-dot" :style="{ background: PV_COLOR }"></span>访问量 <b>{{ formatNumber(points[hoverIndex].pv) }}</b></div>
      <div class="trend-tip-row"><span class="trend-dot" :style="{ background: UV_COLOR }"></span>独立访客 <b>{{ formatNumber(points[hoverIndex].uv) }}</b></div>
    </div>

    <div v-if="!hasData" class="trend-empty">该时间范围内暂无访问数据</div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'

const props = defineProps({
  points: { type: Array, default: () => [] }, // [{ key, label, pv, uv }]
  showPv: { type: Boolean, default: true },
  showUv: { type: Boolean, default: true }
})

const PV_COLOR = '#22d3ee'
const UV_COLOR = '#34d399'

const wrap = ref(null)
const width = ref(0)
const height = 280
const padL = 44
const padR = 16
const padT = 16
const padB = 32
const hoverIndex = ref(-1)

const hasData = computed(() => props.points.some((p) => p.pv > 0 || p.uv > 0))

const maxValue = computed(() => {
  let max = 0
  for (const p of props.points) {
    if (props.showPv) max = Math.max(max, p.pv)
    if (props.showUv) max = Math.max(max, p.uv)
  }
  return max
})

// 纵轴取好看的整数刻度：4 条网格线
const tickStep = computed(() => {
  const max = maxValue.value
  if (max <= 4) return 1
  const rough = max / 4
  const pow = Math.pow(10, Math.floor(Math.log10(rough)))
  const n = rough / pow
  const factor = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10
  return factor * pow
})

const axisMax = computed(() => tickStep.value * 4)

const gridLines = computed(() => {
  const lines = []
  for (let k = 0; k <= 4; k++) {
    const value = k * tickStep.value
    lines.push({ value, y: yFor(value) })
  }
  return lines
})

const plotW = computed(() => Math.max(0, width.value - padL - padR))
const plotH = computed(() => height - padT - padB)

function yFor(value) {
  return padT + plotH.value * (1 - value / (axisMax.value || 1))
}
function xAt(i) {
  const n = props.points.length
  if (n <= 1) return padL + plotW.value / 2
  return padL + (plotW.value * i) / (n - 1)
}
function yAt(value) {
  return yFor(value)
}

function buildPath(key) {
  const n = props.points.length
  if (!n) return ''
  return props.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xAt(i).toFixed(1)},${yAt(p[key]).toFixed(1)}`).join(' ')
}

const linePath = computed(() => buildPath('pv'))
const uvLinePath = computed(() => buildPath('uv'))
const areaPath = computed(() => {
  if (!props.points.length || !linePath.value) return ''
  const bottom = padT + plotH.value
  const last = xAt(props.points.length - 1)
  return `${linePath.value} L${last.toFixed(1)},${bottom} L${xAt(0).toFixed(1)},${bottom} Z`
})

// 点很多时抽稀横轴标签，最多约 10 个
const labelIndexes = computed(() => {
  const n = props.points.length
  if (!n) return []
  const maxLabels = Math.max(2, Math.floor(plotW.value / 72))
  const step = Math.ceil(n / maxLabels)
  const out = []
  for (let i = 0; i < n; i += step) out.push(i)
  if (out[out.length - 1] !== n - 1 && step > 1) {
    if (n - 1 - out[out.length - 1] < step * 0.6) out.pop()
    out.push(n - 1)
  }
  return out
})

const tipStyle = computed(() => {
  if (hoverIndex.value < 0) return {}
  const x = xAt(hoverIndex.value)
  const flip = x > width.value - 170
  return { left: `${x}px`, transform: `translateX(${flip ? 'calc(-100% - 12px)' : '12px'})` }
})

function onMove(event) {
  const rect = wrap.value.getBoundingClientRect()
  const x = event.clientX - rect.left
  const n = props.points.length
  if (!n || plotW.value === 0) {
    hoverIndex.value = -1
    return
  }
  const ratio = Math.min(1, Math.max(0, (x - padL) / plotW.value))
  hoverIndex.value = Math.round(ratio * (n - 1))
}
function hideTip() {
  hoverIndex.value = -1
}

function formatNumber(v) {
  if (v >= 10000) return `${(v / 10000).toFixed(v % 10000 === 0 ? 0 : 1)}万`
  return String(Math.round(v))
}

let observer = null
onMounted(() => {
  observer = new ResizeObserver((entries) => {
    width.value = Math.floor(entries[0].contentRect.width)
  })
  observer.observe(wrap.value)
})
onBeforeUnmount(() => {
  observer?.disconnect()
})
watch(() => props.points, hideTip)
</script>

<style scoped>
.trend-chart {
  position: relative;
  width: 100%;
  height: 280px;
}
.trend-tip {
  position: absolute;
  top: 12px;
  pointer-events: none;
  background: rgba(17, 26, 48, 0.96);
  border: 1px solid rgba(99, 179, 237, 0.25);
  border-radius: 10px;
  box-shadow: 0 8px 24px rgba(2, 6, 18, 0.5);
  padding: 10px 12px;
  font-size: 12px;
  color: #ccd8ea;
  min-width: 128px;
  z-index: 5;
  transition: left 0.05s linear;
}
.trend-tip-title {
  font-weight: 600;
  color: #e7eef9;
  margin-bottom: 4px;
}
.trend-tip-row {
  display: flex;
  align-items: center;
  gap: 6px;
  line-height: 20px;
}
.trend-tip-row b {
  margin-left: auto;
  color: #e7eef9;
}
.trend-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}
.trend-empty {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #94a3b8;
  font-size: 14px;
  pointer-events: none;
}
</style>
