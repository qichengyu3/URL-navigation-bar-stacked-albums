<template>
  <div class="space-y-6">
    <!-- 标题栏 -->
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-slate-800">操作审计</h1>
        <p class="text-sm text-slate-500 mt-1">
          记录管理员登录、修改密码、系统设置变更、备份/恢复与全量导入等敏感操作轨迹，便于合规留痕与安全排查
        </p>
      </div>
      <div class="flex items-center gap-2">
        <el-button :loading="loading" @click="load()">刷新</el-button>
      </div>
    </div>

    <!-- 筛选栏 -->
    <div class="bg-white rounded-xl p-4 shadow-sm border border-slate-100 flex flex-wrap items-center gap-3">
      <el-select
        v-model="actionFilter"
        popper-class="admin-tech"
        clearable
        placeholder="全部操作类型"
        class="!w-[200px]"
        @change="onFilterChange"
      >
        <el-option
          v-for="opt in ACTION_OPTIONS"
          :key="opt.value"
          :label="opt.label"
          :value="opt.value"
        />
      </el-select>

      <span class="text-xs text-slate-400 ml-auto">
        共 {{ total }} 条记录 · 按时间倒序
      </span>
    </div>

    <!-- 审计表格 -->
    <div class="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden">
      <div v-if="error" class="p-4 text-sm text-amber-600 bg-amber-50 border-b border-amber-100">
        {{ error }}
      </div>

      <el-table
        v-loading="loading"
        :data="items"
        stripe
        empty-text="暂无操作审计记录"
      >
        <el-table-column label="时间" width="175">
          <template #default="{ row }">
            <span class="tabular-nums text-xs text-slate-600">{{ fmtDateTime(row.createdAt) }}</span>
          </template>
        </el-table-column>

        <el-table-column label="操作人" width="120">
          <template #default="{ row }">
            <span class="font-medium text-slate-700">{{ row.username || 'system' }}</span>
          </template>
        </el-table-column>

        <el-table-column label="操作类型" width="155">
          <template #default="{ row }">
            <span
              class="audit-pill"
              :class="actionTone(row.action)"
              :title="row.action"
            >{{ actionLabel(row.action) }}</span>
          </template>
        </el-table-column>

        <el-table-column label="操作对象" min-width="150">
          <template #default="{ row }">
            <span class="font-mono text-xs text-slate-600 break-all">{{ row.target || '-' }}</span>
          </template>
        </el-table-column>

        <el-table-column label="详情" min-width="220">
          <template #default="{ row }">
            <span class="text-xs text-slate-600 break-all">{{ row.detail || '-' }}</span>
          </template>
        </el-table-column>

        <el-table-column label="来源 IP" width="145">
          <template #default="{ row }">
            <span class="font-mono text-xs text-slate-500">{{ row.ip || '-' }}</span>
          </template>
        </el-table-column>
      </el-table>

      <div v-if="total > 0" class="px-5 py-4 flex justify-end border-t border-slate-100">
        <el-pagination
          v-model:current-page="page"
          v-model:page-size="pageSize"
          :total="total"
          :page-sizes="[20, 50, 100]"
          layout="total, sizes, prev, pager, next"
          background
          @current-change="load"
          @size-change="onPageSizeChange"
        />
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { statsApi } from '../api/stats'
import { fmtDateTime } from '../utils/format'

const ACTION_META = {
  'auth.login': { label: '管理员登录', tone: 'pill-blue' },
  'auth.change_password': { label: '修改密码', tone: 'pill-danger' },
  'backup.create': { label: '创建备份', tone: 'pill-green' },
  'backup.restore': { label: '恢复备份', tone: 'pill-warn' },
  'backup.delete': { label: '删除备份', tone: 'pill-danger' },
  'cos.update_config': { label: '更新对象存储', tone: 'pill-warn' },
  'settings.save': { label: '保存系统设置', tone: 'pill-blue' },
  'settings.delete': { label: '删除系统设置', tone: 'pill-warn' },
  'sites.import': { label: '导入全量数据', tone: 'pill-warn' }
}

const ACTION_OPTIONS = Object.entries(ACTION_META).map(([value, meta]) => ({
  value,
  label: meta.label
}))

const items = ref([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(20)
const actionFilter = ref('')
const loading = ref(false)
const error = ref('')

function actionLabel(action) {
  return ACTION_META[action]?.label || action || '未知操作'
}

function actionTone(action) {
  return ACTION_META[action]?.tone || 'pill-gray'
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const params = { page: page.value, pageSize: pageSize.value }
    if (actionFilter.value) params.action = actionFilter.value
    const { data } = await statsApi.getAuditLogs(params)
    items.value = Array.isArray(data?.items) ? data.items : []
    total.value = Number(data?.total) || 0
  } catch (err) {
    error.value = err.response?.data?.error || '获取审计日志失败'
  } finally {
    loading.value = false
  }
}

function onFilterChange() {
  page.value = 1
  load()
}

function onPageSizeChange() {
  page.value = 1
  load()
}

onMounted(() => {
  load()
})
</script>

<style scoped>
.audit-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
}
.pill-blue {
  background: rgba(59, 130, 246, 0.14);
  color: #3b82f6;
}
.pill-green {
  background: rgba(16, 185, 129, 0.14);
  color: #10b981;
}
.pill-warn {
  background: rgba(245, 158, 11, 0.16);
  color: #f59e0b;
}
.pill-danger {
  background: rgba(239, 68, 68, 0.16);
  color: #ef4444;
}
.pill-gray {
  background: rgba(148, 163, 184, 0.16);
  color: #94a3b8;
}
</style>
