<template>
  <div class="space-y-6">
    <!-- 标题栏 -->
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-slate-800">访问日志</h1>
        <p class="text-sm text-slate-500 mt-1">
          逐条记录前台页面的访问明细（IP、归属地精确到省、设备、浏览器、语言），仅管理员可见，保留近 2 年
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <span v-if="autoRefresh" class="realtime-chip" title="每 20 秒自动刷新当前页数据">
          <span class="realtime-dot"></span>
          自动刷新中
        </span>
        <label class="flex items-center gap-2 text-sm text-slate-600">
          <el-switch v-model="autoRefresh" size="small" />
          自动刷新
        </label>
        <el-button :loading="loading" @click="load()">刷新</el-button>
      </div>
    </div>

    <!-- 筛选栏 -->
    <div class="bg-white rounded-xl p-4 shadow-sm border border-slate-100 flex flex-wrap items-center gap-3">
      <div class="quick-tabs">
        <button
          v-for="q in QUICK_RANGES"
          :key="q.key"
          :class="['quick-tab', activeQuick === q.key ? 'quick-tab-active' : '']"
          @click="selectQuick(q.key)"
        >{{ q.label }}</button>
      </div>
      <el-date-picker
        popper-class="admin-tech"
        v-model="customRange"
        type="daterange"
        value-format="YYYY-MM-DD"
        range-separator="至"
        start-placeholder="开始日期"
        end-placeholder="结束日期"
        :clearable="false"
        :disabled-date="isFutureDate"
        class="!w-[250px]"
        @change="onCustomRange"
      />
      <el-select
        popper-class="admin-tech"
        v-model="device"
        clearable
        placeholder="全部设备"
        class="!w-[120px]"
        @change="onFilterChange"
      >
        <el-option label="电脑端" value="desktop" />
        <el-option label="手机端" value="mobile" />
        <el-option label="平板" value="tablet" />
      </el-select>
      <el-input
        v-model="keyword"
        clearable
        placeholder="搜索 IP / 地区 / 运营商 / 页面 / 浏览器"
        class="!w-[300px]"
        @keyup.enter="onFilterChange"
        @clear="onFilterChange"
      >
        <template #prefix>
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-4.35-4.35M17 10.5a6.5 6.5 0 11-13 0 6.5 6.5 0 0113 0z" />
          </svg>
        </template>
      </el-input>
      <label class="flex items-center gap-2 text-sm text-slate-600 ml-auto">
        <el-switch v-model="includeAdmin" size="small" @change="onFilterChange" />
        包含管理员访问
      </label>
    </div>

    <!-- 汇总 -->
    <div class="grid grid-cols-2 xl:grid-cols-5 gap-4">
      <div v-for="card in summaryCards" :key="card.label" class="kpi-card p-5 rounded-xl">
        <p class="text-sm text-slate-500">{{ card.label }}</p>
        <p class="text-3xl font-bold text-slate-800 mt-1 tabular-nums">{{ card.text }}</p>
        <p class="text-xs text-slate-400 mt-1.5">{{ card.sub }}</p>
      </div>
    </div>

    <!-- 日志明细 -->
    <div class="bg-white rounded-xl shadow-sm border border-slate-100">
      <div class="px-5 pt-4 pb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 class="text-lg font-semibold text-slate-800">访问明细</h2>
        <span class="text-xs text-slate-400">
          {{ range.start }} 至 {{ range.end }} · 共 {{ fmt(total) }} 条 · 按时间倒序
        </span>
      </div>

      <div v-if="error" class="mx-5 mb-4 notice notice-warn">{{ error }}</div>

      <div v-if="items.length" class="overflow-x-auto">
        <table class="w-full text-sm period-table log-table">
          <thead>
            <tr>
              <th class="text-left">时间</th>
              <th class="text-left">IP 地址</th>
              <th class="text-left">国家 / 地区</th>
              <th class="text-left">设备</th>
              <th class="text-left">浏览器</th>
              <th class="text-left">语言</th>
              <th class="text-left">访问页面</th>
              <th class="text-left">停留时长</th>
              <th class="text-left">来源</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in items" :key="item.id">
              <td class="whitespace-nowrap">
                <div class="flex items-center gap-2">
                  <span class="font-medium text-slate-800 tabular-nums">{{ formatTime(item.time) }}</span>
                  <span v-if="item.isAdmin" class="tag-pill tag-admin">管理员</span>
                </div>
                <div class="text-xs text-slate-400">{{ weekLabel(item.day) }} · {{ pad(item.hour) }} 时</div>
              </td>
              <td class="whitespace-nowrap">
                <button
                  v-if="item.ip"
                  class="ip-btn mono"
                  title="点击复制 IP"
                  @click="copyIp(item.ip)"
                >{{ item.ip }}</button>
                <span v-else class="text-slate-400">—</span>
              </td>
              <td class="whitespace-nowrap">
                <div class="text-slate-700">{{ placeText(item) }}</div>
                <div class="text-xs text-slate-400">{{ placeSub(item) }}</div>
              </td>
              <td class="whitespace-nowrap">
                <div class="flex items-center gap-2">
                  <svg class="w-4 h-4 text-slate-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" :d="DEVICE_ICON[item.device] || DEVICE_ICON.desktop" />
                  </svg>
                  <span class="text-slate-700">{{ DEVICE_NAME[item.device] || '其他' }}</span>
                </div>
                <div class="text-xs text-slate-400">{{ item.platform || '未知系统' }}</div>
              </td>
              <td class="whitespace-nowrap text-slate-700">{{ item.browser || '未知' }}</td>
              <td class="whitespace-nowrap">
                <span v-if="item.language" class="tag-pill">{{ item.language }}</span>
                <span v-else class="text-slate-400">—</span>
              </td>
              <td class="whitespace-nowrap">
                <span class="path-chip mono" :title="item.path">{{ item.path }}</span>
              </td>
              <td class="whitespace-nowrap">
                <span v-if="item.durationMs > 0" class="text-slate-700 tabular-nums">{{ formatDuration(item.durationMs) }}</span>
                <span v-else class="text-slate-400" title="尚未回传停留时长">—</span>
              </td>
              <td class="whitespace-nowrap">
                <div class="text-slate-600">{{ item.referrerHost || '直接访问' }}</div>
                <div class="text-xs text-slate-400">{{ REF_TYPE_NAME[item.referrerType] || '' }}</div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-else-if="loading" class="py-20 text-center text-slate-400">正在加载访问日志…</div>
      <div v-else class="py-20 text-center">
        <p class="text-slate-400">该时间范围内没有访问记录</p>
        <p class="text-xs text-slate-400 mt-1">新访客打开一次前台页面后，这里就会出现记录</p>
      </div>

      <!-- 分页 -->
      <div v-if="total > 0" class="px-5 py-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100">
        <span class="text-xs text-slate-400">第 {{ page }} / {{ totalPages }} 页 · 每页 {{ pageSize }} 条</span>
        <el-pagination
          background
          layout="prev, pager, next"
          :total="total"
          :page-size="pageSize"
          :current-page="page"
          @current-change="onPageChange"
        />
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { statsApi } from '../api/stats'
import { fmt, fmtDuration as formatDuration, fmtShortDateTime } from '../utils/format'
import { pad2 as pad, toDayKey as keyOf, shiftDayKey, todayKey, weekdayLabel as weekLabel } from '../utils/date'

const DEVICE_NAME = { desktop: '电脑端', mobile: '手机端', tablet: '平板' }
const DEVICE_ICON = {
  desktop: 'M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z',
  mobile: 'M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z',
  tablet: 'M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2zM12 17h.01'
}
const REF_TYPE_NAME = { direct: '直接访问', search: '搜索引擎', internal: '站内跳转', external: '外部链接' }
const QUICK_RANGES = [
  { key: 'today', label: '今日' },
  { key: 'yesterday', label: '昨日' },
  { key: '7d', label: '近 7 天' },
  { key: '30d', label: '近 30 天' }
]

const route = useRoute()

const activeQuick = ref('today')
const customRange = ref([todayKey(), todayKey()])
const range = ref({ start: todayKey(), end: todayKey() })
const device = ref('')
const keyword = ref('')
const includeAdmin = ref(false)
const autoRefresh = ref(true)

const page = ref(1)
const pageSize = 20
const total = ref(0)
const items = ref([])
const summary = ref({ pv: 0, uv: 0, ipCount: 0, provinceCount: 0, avgDurationMs: 0 })
const loading = ref(false)
const error = ref('')

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)))
const summaryCards = computed(() => [
  { label: '访问量 PV', text: fmt(summary.value.pv), sub: summary.value.rangeLabel || `${range.value.start} ~ ${range.value.end}` },
  { label: '独立访客 UV', text: fmt(summary.value.uv), sub: '按 IP + UA 指纹去重' },
  { label: '独立 IP', text: fmt(summary.value.ipCount), sub: '有 IP 记录的访问' },
  { label: '覆盖地区', text: fmt(summary.value.provinceCount), sub: '国家 / 省份去重数' },
  { label: '平均停留', text: summary.value.avgDurationMs > 0 ? formatDuration(summary.value.avgDurationMs) : '—', sub: '仅统计已回传时长的访问' }
])

// 访问日志时间带秒，且空值用破折号占位
const formatTime = (value) => fmtShortDateTime(value, { seconds: true, fallback: '—' })

/** 归属地：去掉相邻重复（直辖市 region 与 city 相同） */
function placeText(item) {
  const parts = []
  for (const v of [item.country, item.region, item.city]) {
    if (v && parts[parts.length - 1] !== v) parts.push(v)
  }
  return parts.length ? parts.join(' · ') : '归属地未知'
}

function placeSub(item) {
  if (item.isp) return item.isp
  if (item.country) return ''
  if (/^\d+\./.test(item.ip || '') && item.country === '') return ''
  return ''
}

async function copyIp(ip) {
  try {
    await navigator.clipboard.writeText(ip)
    ElMessage.success('已复制 IP')
  } catch {
    ElMessage.warning('复制失败，请手动选择复制')
  }
}

function isFutureDate(date) {
  const end = new Date()
  end.setHours(23, 59, 59, 999)
  return date.getTime() > end.getTime()
}

function applyRange(start, end) {
  range.value = { start, end }
  customRange.value = [start, end]
}

function selectQuick(key) {
  activeQuick.value = key
  const t = todayKey()
  if (key === 'today') applyRange(t, t)
  else if (key === 'yesterday') { const y = shiftDayKey(t, -1); applyRange(y, y) }
  else if (key === '7d') applyRange(shiftDayKey(t, -6), t)
  else if (key === '30d') applyRange(shiftDayKey(t, -29), t)
  page.value = 1
  load()
}

function onCustomRange(val) {
  if (!val || val.length !== 2) return
  activeQuick.value = 'custom'
  range.value = { start: val[0] <= val[1] ? val[0] : val[1], end: val[0] <= val[1] ? val[1] : val[0] }
  page.value = 1
  load()
}

function onFilterChange() {
  page.value = 1
  load()
}

function onPageChange(p) {
  page.value = p
  load()
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

async function load(silent = false) {
  if (!silent) loading.value = true
  error.value = ''
  try {
    const res = await statsApi.getLogs({
      start: range.value.start,
      end: range.value.end,
      device: device.value || undefined,
      keyword: keyword.value.trim() || undefined,
      includeAdmin: includeAdmin.value ? 1 : 0,
      page: page.value,
      pageSize
    })
    const data = res.data || {}
    items.value = data.items || []
    total.value = data.total || 0
    summary.value = data.summary || { pv: 0, uv: 0, ipCount: 0, provinceCount: 0, avgDurationMs: 0 }
  } catch (err) {
    error.value = err.response?.data?.error || '访问日志加载失败，请稍后重试'
  } finally {
    loading.value = false
  }
}

// 自动刷新：停留在第一页时每 20 秒静默刷新一次，不打断翻页查看
let refreshTimer = null
function startTimer() {
  stopTimer()
  refreshTimer = setInterval(() => {
    if (autoRefresh.value && page.value === 1 && document.visibilityState === 'visible') {
      load(true)
    }
  }, 20000)
}
function stopTimer() {
  if (refreshTimer) clearInterval(refreshTimer)
  refreshTimer = null
}
watch(autoRefresh, (on) => { if (on) startTimer(); else stopTimer() })

onMounted(() => {
  // 支持从首页「每日访问量排行」点进来：/admin/logs?start=YYYY-MM-DD&end=YYYY-MM-DD
  const qs = typeof route.query.start === 'string' ? route.query.start : ''
  const qe = typeof route.query.end === 'string' ? route.query.end : qs
  const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v)
  if (isDay(qs)) {
    activeQuick.value = qs === keyOf(new Date()) ? 'today' : 'custom'
    applyRange(qs, isDay(qe) ? qe : qs)
  }
  if (route.query.device && ['desktop', 'mobile', 'tablet'].includes(String(route.query.device))) {
    device.value = String(route.query.device)
  }
  if (autoRefresh.value) startTimer()
  load()
})

onUnmounted(stopTimer)
</script>

<style scoped>
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
.log-table th,
.log-table td { padding: 12px 14px; vertical-align: middle; }
.ip-btn {
  font-size: 13px;
  color: #165dff;
  background: #e8f3ff;
  border: 1px solid #bedaff;
  border-radius: 4px;
  padding: 2px 8px;
  cursor: pointer;
  transition: all 0.15s;
}
.ip-btn:hover { background: #d4e7ff; border-color: #94bfff; }
.tag-pill {
  display: inline-block;
  font-size: 12px;
  line-height: 1.4;
  padding: 1px 8px;
  border-radius: 999px;
  color: #4e5969;
  background: #f2f3f5;
  border: 1px solid #e5e6eb;
  white-space: nowrap;
}
.tag-admin { color: #ff7d00; background: #fff7e8; border-color: #ffd8a8; }
.path-chip {
  display: inline-block;
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 12px;
  color: #4e5969;
  background: #f7f8fa;
  border: 1px solid #e5e6eb;
  border-radius: 4px;
  padding: 2px 8px;
}
</style>

