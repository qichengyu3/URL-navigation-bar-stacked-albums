<template>
  <div class="space-y-6">
    <!-- 标题栏 -->
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-slate-800">博客管理</h1>
        <p class="text-sm text-slate-500 mt-1">管理前台博客文章：支持分类、标签、封面图、摘要与草稿；前台首页会在公告上方展示最新 8 篇</p>
      </div>
      <div class="flex flex-wrap items-center gap-2.5">
        <el-button :loading="loading" @click="refreshAll">刷新</el-button>
        <el-button @click="openCategoryDialog">分类管理</el-button>
        <el-button :loading="pushing" @click="pushBaidu">推送到百度</el-button>
        <el-button type="primary" @click="goCreate">写文章</el-button>
      </div>
    </div>

    <!-- 统计卡 -->
    <div class="grid grid-cols-2 xl:grid-cols-4 gap-4">
      <div v-for="card in statCards" :key="card.label" class="kpi-card p-5 rounded-xl">
        <p class="text-sm text-slate-500">{{ card.label }}</p>
        <p class="text-3xl font-bold text-slate-800 mt-1 tabular-nums">{{ fmt(card.value) }}</p>
        <p class="text-xs text-slate-400 mt-1.5">{{ card.sub }}</p>
      </div>
    </div>

    <!-- 筛选栏 -->
    <div class="bg-white rounded-xl p-4 shadow-sm border border-slate-100 flex flex-wrap items-center gap-3">
      <div class="quick-tabs">
        <button
          v-for="s in STATUS_TABS"
          :key="s.key"
          :class="['quick-tab', statusFilter === s.key ? 'quick-tab-active' : '']"
          @click="setStatus(s.key)"
        >{{ s.label }}</button>
      </div>
      <el-select
        popper-class="admin-tech"
        v-model="categoryFilter"
        clearable
        placeholder="全部分类"
        class="!w-[150px]"
        @change="onFilterChange"
      >
        <el-option label="未分类" value="none" />
        <el-option v-for="c in categories" :key="c.id" :label="c.name" :value="String(c.id)" />
      </el-select>
      <el-input
        v-model="keyword"
        clearable
        placeholder="搜索标题 / 摘要 / 标签"
        class="!w-[240px]"
        @keyup.enter="onFilterChange"
        @clear="onFilterChange"
      >
        <template #prefix>
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-4.35-4.35M17 10.5a6.5 6.5 0 11-13 0 6.5 6.5 0 0113 0z" />
          </svg>
        </template>
      </el-input>
      <span class="text-xs text-slate-400 ml-auto">共 {{ total }} 篇</span>
    </div>

    <!-- 文章列表 -->
    <div class="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden">
      <!-- 首次加载骨架 -->
      <div v-if="loading && !items.length" class="p-6 space-y-4">
        <div v-for="i in 4" :key="i" class="flex items-center gap-4">
          <div class="w-24 h-14 rounded-lg bg-slate-100"></div>
          <div class="flex-1 space-y-2">
            <div class="h-4 w-1/2 rounded bg-slate-100"></div>
            <div class="h-3 w-1/3 rounded bg-slate-100/70"></div>
          </div>
        </div>
      </div>

      <!-- 空状态 -->
      <div v-else-if="!items.length" class="py-16 text-center">
        <div class="w-14 h-14 mx-auto rounded-2xl bg-primary-50 flex items-center justify-center mb-4">
          <svg class="w-7 h-7 text-primary" fill="none" stroke="currentColor" stroke-width="1.6" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6h4.75" />
          </svg>
        </div>
        <p class="text-slate-600 font-medium">{{ hasFilter ? '没有符合条件的文章' : '还没有文章' }}</p>
        <p class="text-sm text-slate-400 mt-1.5">{{ hasFilter ? '试试清除筛选条件' : '点击「写文章」发布第一篇博客' }}</p>
        <el-button v-if="hasFilter" class="mt-4" @click="resetFilter">清除筛选</el-button>
        <el-button v-else type="primary" class="mt-4" @click="goCreate">写第一篇文章</el-button>
      </div>

      <!-- 列表行 -->
      <template v-else>
        <div
          v-for="item in items"
          :key="item.id"
          class="post-row flex items-center gap-4 px-5 py-4 border-b border-slate-100 last:border-b-0"
        >
          <div
            class="post-thumb"
            :style="{ background: item.cover ? undefined : coverGradient(item.category?.color, item.id) }"
          >
            <img v-if="item.cover" :src="imgUrl(item.cover, 320)" :alt="item.title" loading="lazy" decoding="async" />
            <span v-else>{{ (item.category?.name || '博').slice(0, 1) }}</span>
          </div>

          <div class="flex-1 min-w-0">
            <div class="flex items-center gap-2 min-w-0">
              <span v-if="item.pinned" class="pill pill-red">置顶</span>
              <span class="pill" :class="item.status === 'published' ? 'pill-green' : 'pill-gray'">
                {{ item.status === 'published' ? '已发布' : '草稿' }}
              </span>
              <span v-if="item.noindex" class="pill pill-gray">已隐藏</span>
              <span v-if="item.category" class="pill pill-cat">{{ item.category.name }}</span>
              <router-link
                :to="`/admin/blog/edit/${item.id}`"
                class="post-title truncate"
                :title="item.title"
              >{{ item.title }}</router-link>
            </div>
            <div class="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
              <span>更新于 {{ fmtDateTime(item.updatedAt) }}</span>
              <span v-if="item.status === 'published'">发布于 {{ fmtDateTime(item.publishedAt) }}</span>
              <span>{{ fmt(item.viewCount) }} 阅读</span>
              <span>{{ fmt(item.wordCount) }} 字 · {{ item.readingTime || 1 }} 分钟</span>
              <span class="mono hidden xl:inline">/blog/{{ item.slug }}</span>
            </div>
          </div>

          <div class="flex items-center gap-1.5 flex-shrink-0">
            <button class="row-btn" @click="goEdit(item)">编辑</button>
            <button v-if="item.status === 'published'" class="row-btn" @click="viewPost(item)">查看</button>
            <button
              class="row-btn"
              :class="item.status === 'published' ? '' : 'row-btn-primary'"
              @click="togglePublish(item)"
            >{{ item.status === 'published' ? '转草稿' : '发布' }}</button>
            <button class="row-btn row-btn-danger" @click="removePost(item)">删除</button>
          </div>
        </div>

        <div v-if="totalPages > 1" class="flex justify-center py-4 border-t border-slate-100">
          <el-pagination
            background
            layout="prev, pager, next"
            :total="total"
            :page-size="pageSize"
            :current-page="page"
            @current-change="onPageChange"
          />
        </div>
      </template>
    </div>

    <!-- 分类管理弹窗 -->
    <el-dialog v-model="catDialog" title="文章分类" width="580px" append-to-body>
      <p class="text-xs text-slate-500 mb-4">
        分类只用于博客文章，和「分类管理」里的站点分类互不影响。删除分类不会删除文章，只会让文章变为「未分类」。
      </p>

      <!-- 新增分类 -->
      <div class="cat-add-row">
        <el-input
          v-model="newCat.name"
          maxlength="40"
          placeholder="新分类名称，如：技术笔记"
          class="flex-1"
          @keyup.enter="addCategory"
        />
        <div class="flex items-center gap-1.5">
          <button
            v-for="(c, key) in BLOG_COLORS"
            :key="key"
            type="button"
            class="color-dot"
            :class="{ 'is-active': newCat.color === key }"
            :style="{ background: c.gradient }"
            :title="c.label"
            @click="newCat.color = key"
          ></button>
        </div>
        <el-button type="primary" :loading="catSaving" @click="addCategory">新增</el-button>
      </div>

      <!-- 分类列表 -->
      <div v-if="!categories.length" class="text-center py-10 text-sm text-slate-400">
        还没有分类，先在上方添加一个吧
      </div>
      <div v-else class="cat-list">
        <div v-for="c in categories" :key="c.id" class="cat-row">
          <template v-if="editingCat && editingCat.id === c.id">
            <el-input v-model="editingCat.name" maxlength="40" class="!w-[150px]" @keyup.enter="saveEditCat" />
            <div class="flex items-center gap-1">
              <button
                v-for="(col, key) in BLOG_COLORS"
                :key="key"
                type="button"
                class="color-dot color-dot-sm"
                :class="{ 'is-active': editingCat.color === key }"
                :style="{ background: col.gradient }"
                :title="col.label"
                @click="editingCat.color = key"
              ></button>
            </div>
            <el-input v-model.number="editingCat.sortOrder" type="number" class="!w-[70px]" placeholder="排序" />
            <div class="ml-auto flex items-center gap-1.5">
              <el-button size="small" @click="editingCat = null">取消</el-button>
              <el-button size="small" type="primary" :loading="catSaving" @click="saveEditCat">保存</el-button>
            </div>
          </template>
          <template v-else>
            <span class="cat-dot" :style="{ background: BLOG_COLORS[c.color]?.gradient || BLOG_COLORS.blue.gradient }"></span>
            <span class="flex-1 min-w-0">
              <span class="text-sm font-medium text-slate-800">{{ c.name }}</span>
              <span class="ml-2 text-xs text-slate-400 mono">/{{ c.slug }}</span>
            </span>
            <span class="text-xs text-slate-400 whitespace-nowrap">{{ c.publishedCount || 0 }} 已发布 / {{ c.postCount || 0 }} 篇</span>
            <button class="row-btn" @click="startEditCat(c)">编辑</button>
            <button class="row-btn row-btn-danger" @click="removeCategory(c)">删除</button>
          </template>
        </div>
      </div>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { blogApi, BLOG_COLORS, coverGradient } from '../api/blog'
import { imgUrl } from '../utils/image'
import { fmt, fmtDateTime } from '../utils/format'
import { getServer } from '../api/server'

const router = useRouter()

const STATUS_TABS = [
  { key: '', label: '全部' },
  { key: 'published', label: '已发布' },
  { key: 'draft', label: '草稿' }
]

const items = ref([])
const categories = ref([])
const stats = ref({ total: 0, published: 0, draft: 0, views: 0 })
const total = ref(0)
const page = ref(1)
const pageSize = 10
const totalPages = ref(1)
const loading = ref(false)
const pushing = ref(false)
const statusFilter = ref('')
const categoryFilter = ref('')
const keyword = ref('')

const statCards = computed(() => [
  { label: '全部文章', value: stats.value.total, sub: `已发布 ${stats.value.published} · 草稿 ${stats.value.draft}` },
  { label: '已发布', value: stats.value.published, sub: '前台 /blog 与首页卡片可见' },
  { label: '草稿', value: stats.value.draft, sub: '仅后台可见' },
  { label: '总阅读量', value: stats.value.views, sub: '所有文章累计阅读次数' }
])

const hasFilter = computed(() => !!(statusFilter.value || categoryFilter.value || keyword.value.trim()))

async function loadPosts() {
  loading.value = true
  try {
    const params = { page: page.value, pageSize }
    if (statusFilter.value) params.status = statusFilter.value
    if (categoryFilter.value) params.categoryId = categoryFilter.value
    if (keyword.value.trim()) params.search = keyword.value.trim()
    const { data } = await blogApi.adminListPosts(params)
    items.value = data?.items || []
    total.value = data?.total || 0
    totalPages.value = data?.totalPages || 1
    if (data?.stats) stats.value = data.stats
    if (page.value > 1 && items.value.length === 0 && total.value > 0) {
      page.value = Math.max(1, Math.ceil(total.value / pageSize))
      await loadPosts()
    }
  } catch (e) {
    ElMessage.error(e?.response?.data?.error || '加载文章列表失败')
  } finally {
    loading.value = false
  }
}

async function loadCategories() {
  try {
    const { data } = await blogApi.adminListCategories()
    categories.value = Array.isArray(data) ? data : []
  } catch (e) {
    categories.value = []
  }
}

function refreshAll() {
  loadPosts()
  loadCategories()
}

function setStatus(key) {
  statusFilter.value = key
  page.value = 1
  loadPosts()
}

function onFilterChange() {
  page.value = 1
  loadPosts()
}

function onPageChange(p) {
  page.value = p
  loadPosts()
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function resetFilter() {
  statusFilter.value = ''
  categoryFilter.value = ''
  keyword.value = ''
  page.value = 1
  loadPosts()
}

/** 手动把 sitemap 中全部可收录 URL 推送给百度普通收录 API（会消耗当天配额） */
async function pushBaidu() {
  try {
    await ElMessageBox.confirm(
      '将把首页、博客列表、最新文章等前 10 个 URL 推送给百度普通收录 API（新站每日配额约 10 条），确定继续？',
      '推送到百度',
      { type: 'warning', confirmButtonText: '推送', cancelButtonText: '取消' }
    )
  } catch {
    return
  }
  pushing.value = true
  try {
    const { data } = await blogApi.adminPushBaidu()
    if (data?.skipped) {
      ElMessage.warning(data.reason || '未配置百度推送 token')
    } else if (data?.ok) {
      const r = data.result || {}
      const okCount = typeof r.success === 'number' ? r.success : (data.sent ?? 0)
      ElMessage.success(`已推送 ${okCount} 条${r.remain !== undefined ? `，今日剩余配额 ${r.remain}` : ''}`)
    } else {
      ElMessage.error(data?.error || '推送失败')
    }
  } catch (e) {
    ElMessage.error(e?.response?.data?.error || '推送失败')
  } finally {
    pushing.value = false
  }
}

function goCreate() {
  router.push('/admin/blog/edit')
}

function goEdit(item) {
  router.push(`/admin/blog/edit/${item.id}`)
}

function viewPost(item) {
  window.open(`${getServer()}/blog/${item.slug}`, '_blank', 'noopener')
}

async function togglePublish(item) {
  const next = item.status === 'published' ? 'draft' : 'published'
  if (next === 'draft') {
    try {
      await ElMessageBox.confirm(`「${item.title}」将转为草稿并从前台隐藏，确定吗？`, '转为草稿', {
        confirmButtonText: '转为草稿', cancelButtonText: '取消', type: 'warning'
      })
    } catch { return }
  }
  try {
    const { data } = await blogApi.adminUpdatePost(item.id, { status: next })
    ElMessage.success(next === 'published' ? '已发布' : '已转为草稿')
    if (next === 'published' && data?.baiduPush && !data.baiduPush.skipped) {
      if (data.baiduPush.ok) {
        const r = data.baiduPush.result || {}
        ElMessage.success(`已自动提交百度收录${r.remain !== undefined ? `，今日剩余配额 ${r.remain}` : ''}`)
      } else {
        ElMessage.warning(`百度自动推送未成功：${data.baiduPush.error || '未知错误'}（稍后可点「推送到百度」重试）`)
      }
    }
    loadPosts()
  } catch (e) {
    ElMessage.error(e?.response?.data?.error || '操作失败')
  }
}

async function removePost(item) {
  try {
    await ElMessageBox.confirm(`确定删除文章「${item.title}」吗？删除后不可恢复。`, '删除文章', {
      confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning', confirmButtonClass: 'el-button--danger'
    })
  } catch { return }
  try {
    await blogApi.adminDeletePost(item.id)
    ElMessage.success('文章已删除')
    loadPosts()
  } catch (e) {
    ElMessage.error(e?.response?.data?.error || '删除失败')
  }
}

/* ---------------- 分类管理 ---------------- */

const catDialog = ref(false)
const catSaving = ref(false)
const newCat = ref({ name: '', color: 'blue' })
const editingCat = ref(null)

function openCategoryDialog() {
  newCat.value = { name: '', color: 'blue' }
  editingCat.value = null
  catDialog.value = true
  loadCategories()
}

async function addCategory() {
  const name = newCat.value.name.trim()
  if (!name) {
    ElMessage.warning('请输入分类名称')
    return
  }
  catSaving.value = true
  try {
    await blogApi.adminCreateCategory({ name, color: newCat.value.color })
    newCat.value = { name: '', color: newCat.value.color }
    ElMessage.success('分类已添加')
    await Promise.all([loadCategories(), loadPosts()])
  } catch (e) {
    ElMessage.error(e?.response?.data?.error || '添加失败')
  } finally {
    catSaving.value = false
  }
}

function startEditCat(c) {
  editingCat.value = { id: c.id, name: c.name, color: c.color, sortOrder: c.sortOrder }
}

async function saveEditCat() {
  if (!editingCat.value) return
  const { id, name, color, sortOrder } = editingCat.value
  if (!name.trim()) {
    ElMessage.warning('分类名称不能为空')
    return
  }
  catSaving.value = true
  try {
    await blogApi.adminUpdateCategory(id, { name: name.trim(), color, sortOrder: Number(sortOrder) || 0 })
    editingCat.value = null
    ElMessage.success('分类已更新')
    await Promise.all([loadCategories(), loadPosts()])
  } catch (e) {
    ElMessage.error(e?.response?.data?.error || '保存失败')
  } finally {
    catSaving.value = false
  }
}

async function removeCategory(c) {
  try {
    await ElMessageBox.confirm(
      `确定删除分类「${c.name}」吗？该分类下 ${c.postCount || 0} 篇文章不会被删除，将变为「未分类」。`,
      '删除分类',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' }
    )
  } catch { return }
  try {
    await blogApi.adminDeleteCategory(c.id)
    ElMessage.success('分类已删除')
    if (categoryFilter.value === String(c.id)) categoryFilter.value = ''
    await Promise.all([loadCategories(), loadPosts()])
  } catch (e) {
    ElMessage.error(e?.response?.data?.error || '删除失败')
  }
}

onMounted(() => {
  refreshAll()
})
</script>

<style scoped>
.kpi-card {
  background: #ffffff;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
  box-shadow: 0 1px 2px rgba(29, 33, 41, 0.04);
}
.quick-tabs {
  display: inline-flex;
  gap: 2px;
  padding: 3px;
  border-radius: 4px;
  background: #f2f3f5;
}
.quick-tab {
  padding: 6px 14px;
  border-radius: 3px;
  font-size: 13px;
  color: #4e5969;
  transition: all 0.15s;
}
.quick-tab:hover { color: #1d2129; }
.quick-tab-active {
  background: #ffffff;
  color: #165dff;
  font-weight: 600;
  box-shadow: 0 1px 3px rgba(29, 33, 41, 0.1);
}

.post-row { transition: background 0.15s; }
.post-row:hover { background: #f7f8fa; }
.post-thumb {
  width: 96px;
  height: 58px;
  border-radius: 6px;
  overflow: hidden;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: rgba(255, 255, 255, 0.94);
  font-weight: 700;
  font-size: 20px;
}
.post-thumb img { width: 100%; height: 100%; object-fit: cover; }
.post-title {
  font-size: 14.5px;
  font-weight: 600;
  color: #1d2129;
  min-width: 0;
  transition: color 0.15s;
}
.post-title:hover { color: #165dff; }

.pill {
  display: inline-flex;
  align-items: center;
  padding: 1px 8px;
  border-radius: 3px;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.6;
  white-space: nowrap;
  flex-shrink: 0;
}
.pill-green { color: #009a29; background: #e8ffea; border: 1px solid #aff0b5; }
.pill-gray { color: #86909c; background: #f2f3f5; border: 1px solid #e5e6eb; }
.pill-red { color: #f53f3f; background: #ffece8; border: 1px solid #fdcdc5; }
.pill-cat { color: #165dff; background: #e8f3ff; border: 1px solid #bedaff; }

.row-btn {
  padding: 5px 11px;
  border-radius: 4px;
  font-size: 12.5px;
  color: #4e5969;
  background: #f7f8fa;
  border: 1px solid #e5e6eb;
  transition: all 0.15s;
  white-space: nowrap;
}
.row-btn:hover { color: #165dff; background: #e8f3ff; border-color: #bedaff; }
.row-btn-primary { color: #009a29; background: #e8ffea; border-color: #aff0b5; }
.row-btn-primary:hover { color: #007a20; background: #d4f7d9; border-color: #7be08a; }
.row-btn-danger:hover { color: #f53f3f; background: #ffece8; border-color: #fdcdc5; }

.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }

.cat-add-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding: 12px;
  border-radius: 6px;
  background: #f7f8fa;
  border: 1px solid #e5e6eb;
  margin-bottom: 14px;
}
.color-dot {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 2px solid transparent;
  opacity: 0.78;
  transition: all 0.15s;
}
.color-dot:hover { opacity: 1; transform: scale(1.1); }
.color-dot.is-active { opacity: 1; border-color: #ffffff; box-shadow: 0 0 0 2px #165dff; }
.color-dot-sm { width: 16px; height: 16px; }
.cat-list { max-height: 360px; overflow-y: auto; }
.cat-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 4px;
  border-bottom: 1px solid #f2f3f5;
}
.cat-row:last-child { border-bottom: none; }
.cat-dot { width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0; }
</style>

