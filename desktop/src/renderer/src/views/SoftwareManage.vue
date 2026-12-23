<template>
  <div>
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
      <div>
        <h1 class="text-xl sm:text-2xl font-bold text-slate-800">软件下载</h1>
        <p class="mt-1 text-xs text-slate-400">前台「专业软件下载」页面的软件分类与夸克网盘链接（每款软件可挂多个版本链接）</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <el-button size="small" @click="openCategoryDialog()">新增分类</el-button>
        <el-button type="primary" size="small" @click="openDialog()">添加软件</el-button>
      </div>
    </div>

    <!-- 分类管理 -->
    <div class="bg-white rounded-xl shadow-sm border border-slate-100 mb-4">
      <div class="p-4 border-b border-slate-100 flex items-center justify-between gap-2">
        <span class="text-sm font-semibold text-slate-700">软件分类（{{ categories.length }}）</span>
        <span class="text-xs text-slate-400">前台按这里的顺序分组展示，分类说明会显示在标题下方</span>
      </div>
      <div v-if="categories.length" class="p-4 flex flex-wrap gap-2">
        <div v-for="cat in categories" :key="cat.id" class="soft-cat-pill">
          <span class="font-medium">{{ cat.name }}</span>
          <span class="text-xs opacity-60">（{{ cat.count }}）</span>
          <button type="button" class="ml-1 hover:underline" @click="openCategoryDialog(cat)">编辑</button>
          <button type="button" class="ml-1 hover:underline text-rose-500" @click="handleDeleteCategory(cat)">删除</button>
        </div>
      </div>
      <div v-else class="p-4 text-sm text-slate-400">
        还没有分类，先点「新增分类」（例如：常用软件 / Adobe / CAD制图），再添加软件。
      </div>
    </div>

    <!-- 软件列表 -->
    <div class="bg-white rounded-xl shadow-sm border border-slate-100 mb-4 overflow-x-auto">
      <div class="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center gap-3">
        <div class="w-full sm:w-72 sm:flex-none">
          <el-input v-model="keyword" placeholder="搜索软件名称 / 说明 / 链接" clearable>
            <template #prefix>
              <svg class="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </template>
          </el-input>
        </div>

        <div class="w-full sm:w-48 sm:flex-none">
          <el-select v-model="filterCategory" popper-class="admin-tech" placeholder="筛选分类" clearable>
            <el-option v-for="cat in categories" :key="cat.id" :label="cat.name" :value="cat.id" />
            <el-option label="未分类" :value="0" />
          </el-select>
        </div>

        <span v-if="keyword.trim() || filterCategory !== null && filterCategory !== undefined && filterCategory !== ''" class="text-xs text-slate-400 flex-none whitespace-nowrap">
          匹配 {{ filteredItems.length }} / {{ items.length }} 个软件
        </span>

        <template v-if="selectedIds.length > 0">
          <el-divider direction="vertical" class="hidden sm:block" />
          <span class="text-sm text-slate-500">已选择 {{ selectedIds.length }} 项</span>
          <div class="flex flex-wrap gap-2">
            <el-button size="small" type="danger" @click="handleBatchDelete">批量删除</el-button>
            <el-button size="small" @click="selectedIds = []">取消</el-button>
          </div>
        </template>
      </div>

      <el-table
        ref="tableRef"
        :data="filteredItems"
        :empty-text="keyword.trim() || hasCategoryFilter ? '没有匹配的软件' : '暂无软件，点击右上角「添加软件」'"
        row-key="id"
        stripe
        draggable
        @selection-change="handleSelectionChange"
        @row-dragstart="handleDragStart"
        @row-dragend="handleDragEnd"
      >
        <el-table-column type="selection" width="45" />
        <el-table-column width="40" align="center">
          <template #default>
            <svg class="w-4 h-4 text-slate-400 cursor-move" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 8h16M4 16h16" />
            </svg>
          </template>
        </el-table-column>
        <el-table-column label="图标" width="64">
          <template #default="{ row }">
            <div class="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center overflow-hidden">
              <img
                v-if="row.icon"
                :src="getIconUrl(row.icon)"
                :alt="row.name"
                class="w-7 h-7 object-contain"
                @error="handleImageError"
              />
              <span v-else class="text-sm font-semibold text-slate-500">{{ (row.name || '?').slice(0, 1).toUpperCase() }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="name" label="软件名称" min-width="130">
          <template #default="{ row }">
            <span :class="row.hidden ? 'text-slate-400' : ''">{{ row.name }}</span>
            <span v-if="row.hidden" class="ml-1.5 align-middle text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">已隐藏</span>
          </template>
        </el-table-column>
        <el-table-column label="分类" width="100">
          <template #default="{ row }">
            {{ row.category?.name || '未分类' }}
          </template>
        </el-table-column>
        <el-table-column label="夸克网盘链接" min-width="230">
          <template #default="{ row }">
            <div v-if="row.links && row.links.length" class="space-y-1 py-1">
              <div v-for="(link, i) in row.links" :key="link.id || i" class="flex items-center gap-1.5 text-xs leading-5">
                <span v-if="link.version" class="flex-none px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">{{ link.version }}</span>
                <a :href="link.url" target="_blank" rel="noopener noreferrer" class="text-primary hover:underline truncate">{{ link.url }}</a>
              </div>
            </div>
            <span v-else class="text-xs text-slate-400">暂无链接</span>
          </template>
        </el-table-column>
        <el-table-column prop="clickCount" label="点击" width="60" />
        <el-table-column label="前台展示" width="88" align="center">
          <template #default="{ row }">
            <el-switch
              :model-value="!row.hidden"
              :loading="hiddenLoadingId === row.id"
              @change="(val) => toggleHidden(row, val)"
            />
          </template>
        </el-table-column>
        <el-table-column label="操作" width="140" fixed="right">
          <template #default="{ row }">
            <div class="whitespace-nowrap">
              <el-button size="small" @click="openDialog(row)">编辑</el-button>
              <el-button size="small" type="danger" @click="handleDelete(row)">删除</el-button>
            </div>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <!-- 添加 / 编辑软件 -->
    <el-dialog
      v-model="dialogVisible"
      :title="isEdit ? '编辑软件' : '添加软件'"
      width="90vw sm:w-[640px]"
      class="!max-w-full sm:!max-w-[640px]"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="84px">
        <el-form-item label="软件名称" prop="name">
          <el-input v-model="form.name" placeholder="例如：Photoshop" maxlength="80" />
        </el-form-item>

        <el-form-item label="所属分类" prop="categoryId">
          <el-select v-model="form.categoryId" popper-class="admin-tech" placeholder="请选择分类" class="w-full">
            <el-option v-for="cat in categories" :key="cat.id" :label="cat.name" :value="cat.id" />
          </el-select>
        </el-form-item>

        <el-form-item label="软件说明" prop="description">
          <el-input
            v-model="form.description"
            type="textarea"
            :rows="3"
            maxlength="2000"
            placeholder="可选：版本、安装/激活说明等，显示在详情页（以及方块按钮的悬停提示）"
          />
        </el-form-item>

        <el-form-item label="图标">
          <div class="flex items-center gap-4">
            <div class="w-16 h-16 rounded-xl bg-slate-100 flex items-center justify-center overflow-hidden border border-slate-200">
              <img v-if="form.icon" :src="getIconUrl(form.icon)" alt="icon preview" class="w-10 h-10 object-contain" @error="handleImageError" />
              <svg v-else class="w-8 h-8 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </div>
            <el-upload :show-file-list="false" :before-upload="handleUpload" accept="image/png,image/jpeg,image/svg+xml,image/webp">
              <el-button>上传图标</el-button>
            </el-upload>
            <el-button v-if="form.icon" size="small" text type="danger" @click="form.icon = ''">清除</el-button>
            <span class="text-xs text-slate-400">PNG / JPG / SVG / WebP，最大 200KB；不传则显示名称首字</span>
          </div>
        </el-form-item>

        <el-form-item label="排序" prop="sortOrder">
          <el-input-number v-model="form.sortOrder" :min="0" :max="99999" />
          <span class="ml-2 text-xs text-slate-400">数字越小越靠前，可拖拽表格行排序</span>
        </el-form-item>

        <el-form-item label="前台展示">
          <el-switch :model-value="!form.hidden" @change="(val) => (form.hidden = !val)" />
          <span class="ml-2 text-xs text-slate-400">关闭后前台列表与详情页都不展示，数据保留</span>
        </el-form-item>

        <el-form-item label="夸克网盘">
          <div class="w-full space-y-2">
            <div v-for="(link, idx) in form.links" :key="idx" class="flex items-start gap-2">
              <el-input v-model="link.version" placeholder="版本/备注（可空）" class="!w-32 flex-none" maxlength="80" />
              <el-input v-model="link.url" placeholder="https://pan.quark.cn/s/..." />
              <el-button text type="danger" class="!px-2" title="删除这条链接" @click="form.links.splice(idx, 1)">删除</el-button>
            </div>
            <el-button size="small" @click="form.links.push({ version: '', url: '' })">+ 添加版本链接</el-button>
            <p class="text-xs text-slate-400 leading-relaxed">
              目前仅支持夸克网盘分享链接（pan.quark.cn/s/...），有提取码请把 ?pwd=xxxx 一起写进链接。
            </p>
          </div>
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="loading" @click="handleSubmit">确定</el-button>
      </template>
    </el-dialog>

    <!-- 新增 / 编辑分类 -->
    <el-dialog
      v-model="categoryDialogVisible"
      :title="categoryEditId ? '编辑分类' : '新增分类'"
      width="90vw sm:w-[500px]"
      class="!max-w-full sm:!max-w-[500px]"
    >
      <el-form ref="categoryFormRef" :model="categoryForm" :rules="categoryRules" label-width="80px">
        <el-form-item label="分类名称" prop="name">
          <el-input v-model="categoryForm.name" placeholder="例如：Adobe / CAD制图" maxlength="40" />
        </el-form-item>
        <el-form-item label="分类说明" prop="desc">
          <el-input v-model="categoryForm.desc" type="textarea" :rows="2" maxlength="500" placeholder="可选，显示在分类标题下方" />
        </el-form-item>
        <el-form-item label="排序" prop="sortOrder">
          <el-input-number v-model="categoryForm.sortOrder" :min="0" :max="99999" />
          <span class="ml-2 text-xs text-slate-400">数字越小越靠前</span>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="categoryDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="categorySaving" @click="handleSubmitCategory">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { softwareApi } from '../api/software'
import { getImageUrl } from '../composables/useSettings'

const categories = ref([])
const items = ref([])
const keyword = ref('')
const filterCategory = ref(null)
const selectedIds = ref([])
const tableRef = ref(null)

const dialogVisible = ref(false)
const loading = ref(false)
const isEdit = ref(false)
const editingId = ref(null)
const formRef = ref(null)
const hiddenLoadingId = ref(null)

const categoryDialogVisible = ref(false)
const categorySaving = ref(false)
const categoryEditId = ref(null)
const categoryFormRef = ref(null)

const form = ref({
  name: '',
  categoryId: null,
  description: '',
  icon: '',
  sortOrder: 0,
  hidden: false,
  links: []
})

const categoryForm = ref({ name: '', desc: '', sortOrder: 0 })

const rules = {
  name: [{ required: true, message: '请输入软件名称', trigger: 'blur' }],
  categoryId: [{ required: true, message: '请选择所属分类', trigger: 'change' }]
}

const categoryRules = {
  name: [{ required: true, message: '请输入分类名称', trigger: 'blur' }]
}

const hasCategoryFilter = computed(() => filterCategory.value !== null && filterCategory.value !== undefined && filterCategory.value !== '')

const filteredItems = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  return items.value.filter((item) => {
    if (hasCategoryFilter.value) {
      if (filterCategory.value === 0) {
        if (item.categoryId != null) return false
      } else if (item.categoryId !== filterCategory.value) {
        return false
      }
    }
    if (!kw) return true
    const linksText = (item.links || []).map((l) => `${l.version || ''} ${l.url}`).join(' ')
    return [item.name, item.description, linksText].some((v) => String(v || '').toLowerCase().includes(kw))
  })
})

function getIconUrl(icon) {
  if (!icon) return ''
  if (/^(https?:|data:image\/)/i.test(icon)) return icon
  return getImageUrl(icon)
}

function handleImageError(e) {
  e.target.style.display = 'none'
}

function handleSelectionChange(selection) {
  selectedIds.value = selection.map((item) => item.id)
}

async function fetchData() {
  try {
    const res = await softwareApi.getList({ all: 1 })
    const data = res.data || {}
    categories.value = Array.isArray(data.categories) ? data.categories : []
    items.value = Array.isArray(data.items) ? data.items : []
  } catch (err) {
    console.error('Failed to fetch software:', err)
    ElMessage.error(err.response?.data?.error || '加载软件列表失败')
  }
}

/* ---------------- 软件 ---------------- */

function openDialog(row = null) {
  if (row) {
    isEdit.value = true
    editingId.value = row.id
    form.value = {
      name: row.name || '',
      categoryId: row.categoryId ?? null,
      description: row.description || '',
      icon: row.icon || '',
      sortOrder: row.sortOrder ?? 0,
      hidden: !!row.hidden,
      links: (row.links || []).map((l) => ({ version: l.version || '', url: l.url || '' }))
    }
  } else {
    isEdit.value = false
    editingId.value = null
    form.value = {
      name: '',
      categoryId: categories.value.length ? categories.value[0].id : null,
      description: '',
      icon: '',
      sortOrder: items.value.length,
      hidden: false,
      links: [{ version: '', url: '' }]
    }
  }
  dialogVisible.value = true
}

function handleUpload(file) {
  const maxSize = 200 * 1024
  if (file.size > maxSize) {
    ElMessage.error('图片大小不能超过 200KB')
    return false
  }
  const reader = new FileReader()
  reader.onload = (e) => {
    form.value.icon = e.target.result
  }
  reader.readAsDataURL(file)
  return false
}

function isQuarkShareUrl(url) {
  try {
    const u = new URL(String(url).trim())
    const host = u.hostname.toLowerCase()
    return (host === 'pan.quark.cn' || host === 'www.pan.quark.cn') && u.pathname.startsWith('/s/')
  } catch {
    return false
  }
}

async function handleSubmit() {
  if (!formRef.value) return
  try {
    await formRef.value.validate()
  } catch {
    return
  }

  const links = form.value.links
    .map((l) => ({ version: (l.version || '').trim(), url: (l.url || '').trim() }))
    .filter((l) => l.url)

  const badLink = links.find((l) => !isQuarkShareUrl(l.url))
  if (badLink) {
    ElMessage.warning('目前仅支持夸克网盘分享链接（https://pan.quark.cn/s/...）')
    return
  }

  loading.value = true
  try {
    const payload = {
      name: form.value.name.trim(),
      categoryId: form.value.categoryId,
      description: form.value.description || '',
      icon: form.value.icon || '',
      sortOrder: form.value.sortOrder ?? 0,
      hidden: !!form.value.hidden,
      links
    }
    if (isEdit.value) {
      await softwareApi.update(editingId.value, payload)
      ElMessage.success('保存成功')
    } else {
      await softwareApi.create(payload)
      ElMessage.success('添加成功')
    }
    dialogVisible.value = false
    await fetchData()
  } catch (err) {
    ElMessage.error(err.response?.data?.error || '保存失败')
  } finally {
    loading.value = false
  }
}

async function handleDelete(row) {
  try {
    await ElMessageBox.confirm(`确定要删除软件「${row.name}」及其全部下载链接吗？`, '确认删除', { type: 'warning' })
    await softwareApi.delete(row.id)
    ElMessage.success('删除成功')
    await fetchData()
  } catch (err) {
    if (err !== 'cancel') ElMessage.error(err.response?.data?.error || '删除失败')
  }
}

async function handleBatchDelete() {
  try {
    await ElMessageBox.confirm(`确定要删除选中的 ${selectedIds.value.length} 个软件吗？`, '确认删除', { type: 'warning' })
    await softwareApi.batchDelete(selectedIds.value)
    ElMessage.success('批量删除成功')
    selectedIds.value = []
    await fetchData()
  } catch (err) {
    if (err !== 'cancel') ElMessage.error(err.response?.data?.error || '批量删除失败')
  }
}

async function toggleHidden(row, visible) {
  if (hiddenLoadingId.value) return
  hiddenLoadingId.value = row.id
  const nextHidden = !visible
  try {
    await softwareApi.update(row.id, { hidden: nextHidden })
    row.hidden = nextHidden
    ElMessage.success(nextHidden ? `已隐藏「${row.name}」，前台不再展示` : `已恢复展示「${row.name}」`)
  } catch (err) {
    ElMessage.error(err.response?.data?.error || '操作失败')
  } finally {
    hiddenLoadingId.value = null
  }
}

let draggedRow = null

function handleDragStart(row) {
  draggedRow = row
}

async function handleDragEnd() {
  if (!draggedRow) return
  if (keyword.value.trim() || hasCategoryFilter.value) {
    ElMessage.info('搜索或筛选状态下不支持拖拽排序，请先清除搜索/筛选')
    draggedRow = null
    await fetchData()
    return
  }
  const order = filteredItems.value.map((item, index) => ({ id: item.id, sortOrder: index }))
  try {
    await softwareApi.batchSort(order)
    ElMessage.success('排序已保存')
  } catch (err) {
    ElMessage.error(err.response?.data?.error || '排序保存失败')
  }
  draggedRow = null
  await fetchData()
}

/* ---------------- 分类 ---------------- */

function openCategoryDialog(cat = null) {
  if (cat) {
    categoryEditId.value = cat.id
    categoryForm.value = { name: cat.name || '', desc: cat.desc || '', sortOrder: cat.sortOrder ?? 0 }
  } else {
    categoryEditId.value = null
    categoryForm.value = { name: '', desc: '', sortOrder: categories.value.length }
  }
  categoryDialogVisible.value = true
}

async function handleSubmitCategory() {
  if (!categoryFormRef.value) return
  try {
    await categoryFormRef.value.validate()
  } catch {
    return
  }
  categorySaving.value = true
  try {
    const payload = {
      name: categoryForm.value.name.trim(),
      desc: categoryForm.value.desc || '',
      sortOrder: categoryForm.value.sortOrder ?? 0
    }
    if (categoryEditId.value) {
      await softwareApi.updateCategory(categoryEditId.value, payload)
      ElMessage.success('分类已保存')
    } else {
      await softwareApi.createCategory(payload)
      ElMessage.success('分类已添加')
    }
    categoryDialogVisible.value = false
    await fetchData()
  } catch (err) {
    ElMessage.error(err.response?.data?.error || '保存失败')
  } finally {
    categorySaving.value = false
  }
}

async function handleDeleteCategory(cat) {
  try {
    await ElMessageBox.confirm(
      `确定要删除分类「${cat.name}」吗？该分类下的 ${cat.count || 0} 个软件会变为「未分类」，不会被删除。`,
      '确认删除',
      { type: 'warning' }
    )
    await softwareApi.deleteCategory(cat.id)
    ElMessage.success('分类已删除')
    if (filterCategory.value === cat.id) filterCategory.value = null
    await fetchData()
  } catch (err) {
    if (err !== 'cancel') ElMessage.error(err.response?.data?.error || '删除失败')
  }
}

onMounted(fetchData)
</script>

<style scoped>
.soft-cat-pill {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 5px 12px;
  border-radius: 999px;
  font-size: 13px;
  color: #334155;
  background: rgba(241, 245, 249, 0.9);
  border: 1px solid rgba(226, 232, 240, 0.9);
}
.soft-cat-pill button {
  font-size: 12px;
  color: #2563eb;
}
:global(body.admin-tech .soft-cat-pill) {
  color: #e2e8f0;
  background: rgba(30, 41, 59, 0.6);
  border-color: rgba(51, 65, 85, 0.8);
}
:global(body.admin-tech .soft-cat-pill button) {
  color: #93c5fd;
}
</style>
