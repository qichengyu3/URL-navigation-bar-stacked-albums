<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { categoryApi } from '../api/categories'
import { siteApi } from '../api/sites'
import { normalizeUrl, isValidHttpUrl } from '../utils/url'
import { toast } from '../toast'

const url = ref('')
const title = ref('')
const description = ref('')
const categoryId = ref(null)
const categories = ref([])
const catSearch = ref('')
const saving = ref(false)
const metaFetching = ref(false)
// 标题/简介是否由自动抓取填入：用户手动改过后就不再被自动覆盖
const titleAuto = ref(false)
const descAuto = ref(false)

const urlInput = ref(null)
let metaDebounce = null
let metaSeq = 0

// 彩色圆点色板（一级分类按序分配，子级继承父级颜色）
const DOT_COLORS = [
  '#165dff', '#00b42a', '#722ed1', '#ff7d00',
  '#f53f3f', '#0fc6c2', '#3491fa', '#f7ba1e'
]

const colorMap = computed(() => {
  const map = {}
  categories.value.forEach((n, i) => {
    const color = DOT_COLORS[i % DOT_COLORS.length]
    map[n.id] = color
    ;(n.children || []).forEach((c) => { map[c.id] = color })
  })
  return map
})
const dotColor = (id) => colorMap.value[id] || '#cbd5e1'

// 是否存在二级分类（决定要不要拆分「常用」分组）
const hasChildren = computed(() => categories.value.some((n) => (n.children || []).length))

// 常用：一级分类
const commonCategories = computed(() => {
  const kw = catSearch.value.trim().toLowerCase()
  return categories.value.filter((n) => !kw || n.name.toLowerCase().includes(kw))
})

// 全部分类：完整树，支持搜索过滤（一级命中或子级命中则保留）
const allTree = computed(() => {
  const kw = catSearch.value.trim().toLowerCase()
  return categories.value
    .map((n) => {
      const children = (n.children || []).filter((c) => !kw || c.name.toLowerCase().includes(kw))
      const selfMatch = !kw || n.name.toLowerCase().includes(kw)
      return { ...n, children, selfMatch }
    })
    .filter((n) => n.selfMatch || n.children.length)
})

// favicon：从网址解析域名取 /favicon.ico
const faviconError = ref(false)
const faviconUrl = computed(() => {
  const u = normalizeUrl(url.value)
  if (!isValidHttpUrl(u)) return ''
  try { return new URL(u).origin + '/favicon.ico' } catch { return '' }
})
watch(url, () => { faviconError.value = false })

function onTitleInput() {
  titleAuto.value = false
}

function onDescInput() {
  descAuto.value = false
}

/**
 * 输入网址后自动抓取网站名称与简介并填入标题/简介输入框。
 * 只覆盖空的字段，或上一次由自动抓取填入、用户还没手动改过的字段。
 */
async function autoFetchMeta() {
  const u = normalizeUrl(url.value)
  if (!isValidHttpUrl(u)) return
  const wantTitle = !title.value.trim() || titleAuto.value
  const wantDesc = !description.value.trim() || descAuto.value
  if (!wantTitle && !wantDesc) return
  const seq = ++metaSeq
  metaFetching.value = true
  try {
    if (window.desktop && window.desktop.fetchMeta) {
      const res = await window.desktop.fetchMeta(u)
      if (seq !== metaSeq) return // 网址已变，丢弃过期结果
      const t = String(res?.title || '').trim()
      const d = String(res?.description || '').trim()
      if (t && (!title.value.trim() || titleAuto.value)) {
        title.value = t
        titleAuto.value = true
      }
      if (d && (!description.value.trim() || descAuto.value)) {
        description.value = d
        descAuto.value = true
      }
    }
  } catch {
    /* 抓不到就留空，用户可手动填写 */
  } finally {
    if (seq === metaSeq) metaFetching.value = false
  }
}

function onUrlInput() {
  clearTimeout(metaDebounce)
  metaDebounce = setTimeout(autoFetchMeta, 600)
}

async function save() {
  if (!url.value.trim()) return toast('请填写网址', 'error')
  const u = normalizeUrl(url.value)
  if (!isValidHttpUrl(u)) return toast('网址格式不正确', 'error')
  if (!title.value.trim()) return toast('请填写标题', 'error')
  if (categoryId.value == null) return toast('请选择一个分类', 'error')

  saving.value = true
  try {
    await siteApi.create({
      url: u,
      title: title.value.trim(),
      description: description.value.trim(),
      categoryIds: [categoryId.value]
    })
    const catName = findName(categoryId.value)
    toast(`已保存到「${catName}」`)
    url.value = ''
    title.value = ''
    description.value = ''
    titleAuto.value = false
    descAuto.value = false
    urlInput.value?.focus()
  } catch (e) {
    toast(e.message || '保存失败', 'error')
  } finally {
    saving.value = false
  }
}

function findName(id, nodes = categories.value) {
  for (const n of nodes) {
    if (n.id === id) return n.name
    if (n.children) {
      const r = findName(id, n.children)
      if (r) return r
    }
  }
  return ''
}

function onKeydown(e) {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault()
    save()
  }
}

onMounted(async () => {
  try {
    if (window.desktop && window.desktop.readClipboard) {
      const text = await window.desktop.readClipboard()
      const t = text.trim()
      // 剪贴板里是普通文字（如单个单词）时不当成网址自动填入
      const looksLikeUrl = /^https?:\/\//i.test(t) || /^[\w-]+(\.[\w-]+)+([/?#].*)?$/i.test(t)
      if (looksLikeUrl && isValidHttpUrl(t)) {
        url.value = t
        autoFetchMeta()
      }
    }
  } catch {
    /* ignore */
  }

  try {
    const res = await categoryApi.getTree()
    categories.value = Array.isArray(res.data) ? res.data : []
  } catch (e) {
    toast(e.message || '加载分类失败', 'error')
  }

  setTimeout(() => urlInput.value?.focus(), 100)
})
</script>

<template>
  <div class="add-view" @keydown="onKeydown">
    <header class="view-head">
      <h2>添加网址</h2>
      <p>复制链接后打开本软件会自动填入，选好分类点保存即可</p>
    </header>

    <div class="workspace">
      <!-- 左：链接信息输入面板 -->
      <section class="panel">
        <div class="panel-head">
          <span class="panel-title">链接信息</span>
        </div>

        <div class="field-group">
          <label>网址 <span class="field-hint">必填</span></label>
          <div class="url-wrap">
            <span class="url-icon">
              <img v-if="faviconUrl && !faviconError" :src="faviconUrl" alt="" @error="faviconError = true" />
              <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="10" />
                <path d="M2 12h20M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z" />
              </svg>
            </span>
            <input
              ref="urlInput"
              v-model="url"
              class="url-input"
              type="text"
              placeholder="输入网址或域名，如 example.com（自动补 https://）"
              @input="onUrlInput"
            />
            <span v-if="metaFetching" class="spinner"></span>
          </div>
        </div>

        <div class="field-group">
          <label>标题 <span class="field-hint">自动抓取，可手动修改</span></label>
          <input
            v-model="title"
            class="field"
            type="text"
            placeholder="自动抓取网站名称，可手动修改"
            @input="onTitleInput"
          />
          <span v-if="metaFetching" class="fetching">正在抓取网站名称和简介…</span>
        </div>

        <div class="field-group">
          <label>简介（可选）<span class="field-hint">自动抓取，可手动修改</span></label>
          <textarea
            v-model="description"
            class="field"
            placeholder="自动抓取网站简介，可手动修改"
            @input="onDescInput"
          ></textarea>
        </div>
      </section>

      <!-- 右：分类面板 -->
      <section class="panel">
        <div class="panel-head">
          <span class="panel-title">选择分类</span>
        </div>

        <div class="cat-search-wrap">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="11" cy="11" r="8" />
            <path d="M21 21l-4.35-4.35" />
          </svg>
          <input v-model="catSearch" class="cat-search" type="text" placeholder="搜索分类…" />
        </div>

        <div class="cat-scroll">
          <div v-if="hasChildren && commonCategories.length" class="cat-group">
            <div class="group-label">常用</div>
            <div class="chips">
              <span
                v-for="c in commonCategories"
                :key="c.id"
                class="chip"
                :class="{ active: categoryId === c.id }"
                @click="categoryId = c.id"
              >
                <span class="dot" :style="{ background: dotColor(c.id) }"></span>{{ c.name }}
              </span>
            </div>
          </div>

          <div class="cat-group">
            <div class="group-label">全部分类</div>
            <div v-if="allTree.length === 0" class="empty">没有匹配的分类</div>
            <div v-else class="tree">
              <template v-for="n in allTree" :key="n.id">
                <button class="tree-row" :class="{ active: categoryId === n.id }" @click="categoryId = n.id">
                  <span class="dot" :style="{ background: dotColor(n.id) }"></span>
                  <span class="tree-name">{{ n.name }}</span>
                  <span class="tree-count">{{ n._count?.sites ?? 0 }}</span>
                </button>
                <div v-if="n.children.length" class="tree-children">
                  <button
                    v-for="c in n.children"
                    :key="c.id"
                    class="tree-row child"
                    :class="{ active: categoryId === c.id }"
                    @click="categoryId = c.id"
                  >
                    <span class="dot small" :style="{ background: dotColor(c.id) }"></span>
                    <span class="tree-name">{{ c.name }}</span>
                    <span class="tree-count">{{ c._count?.sites ?? 0 }}</span>
                  </button>
                </div>
              </template>
            </div>
          </div>
        </div>
      </section>
    </div>

    <!-- 底部操作区 -->
    <footer class="footer-bar">
      <div class="selected-hint">
        <template v-if="categoryId != null">已选：<b>{{ findName(categoryId) || '—' }}</b></template>
        <template v-else>请选择分类</template>
      </div>
      <div class="footer-actions">
        <span class="shortcut-hint">Ctrl + Enter 保存</span>
        <button class="save-btn" :disabled="saving" @click="save">
          {{ saving ? '保存中…' : '保存' }}
        </button>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.add-view {
  max-width: 1080px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.view-head h2 {
  font-size: 19px;
  font-weight: 600;
  color: var(--text);
}
.view-head p {
  font-size: 13px;
  color: var(--text-3);
  margin-top: 2px;
}

/* 双栏工作台 */
.workspace {
  display: grid;
  grid-template-columns: minmax(280px, 0.92fr) minmax(300px, 1.08fr);
  gap: 14px;
}

/* 玻璃面板 */
.panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
  max-height: calc(100vh - 240px);
  background: #ffffff;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
  padding: 18px;
  box-shadow: 0 1px 2px rgba(29, 33, 41, 0.04);
}

.panel-head {
  display: flex;
  align-items: center;
  margin-bottom: 14px;
}
.panel-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
  position: relative;
  padding-left: 12px;
}
.panel-title::before {
  content: '';
  position: absolute;
  left: 0;
  top: 50%;
  transform: translateY(-50%);
  width: 4px;
  height: 14px;
  border-radius: 4px;
  background: linear-gradient(180deg, #94bfff, #4080ff);
}

.field-group {
  margin-bottom: 14px;
}
.field-group label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text);
  margin-bottom: 8px;
}
.field-hint {
  font-size: 12px;
  font-weight: 400;
  color: var(--text-3);
}
/* 输入框统一为白底 + 可见边框，避免灰底看起来像禁用态 */
.field-group .field {
  background: #fff;
  border: 1px solid #c9cdd4;
  border-radius: 10px;
  padding: 10px 12px;
  font-size: 14px;
  color: var(--text);
  min-height: 42px;
}
.field-group .field::placeholder {
  color: #a9aeb8;
}
.field-group .field:hover {
  background: #fff;
  border-color: #94bfff;
}
.field-group .field:focus {
  background: #fff;
  border-color: var(--primary);
  box-shadow: 0 0 0 3px rgba(22, 93, 255, 0.12);
}
.field-group textarea.field {
  min-height: 84px;
  line-height: 1.6;
}

/* 网址输入框（favicon + 加载状态） */
.url-wrap {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 0 12px;
  background: #fff;
  border: 1px solid #c9cdd4;
  border-radius: 10px;
  min-height: 42px;
  transition: border-color 0.15s, box-shadow 0.15s, background 0.15s;
}
.url-wrap:hover {
  border-color: #94bfff;
}
.url-wrap:focus-within {
  border-color: var(--primary);
  background: #fff;
  box-shadow: 0 0 0 3px rgba(22, 93, 255, 0.12);
}
.url-icon {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-3);
}
.url-icon img {
  width: 16px;
  height: 16px;
  border-radius: 3px;
  object-fit: contain;
}
.url-icon svg {
  width: 16px;
  height: 16px;
}
.url-input {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  outline: none;
  padding: 10px 0;
  font-size: 15px;
  color: var(--text);
}
.url-input::placeholder {
  color: #a9aeb8;
}
.url-input::placeholder {
  color: #a9aeb8;
}
.spinner {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  border: 2px solid rgba(22, 93, 255, 0.22);
  border-top-color: var(--primary);
  border-radius: 50%;
  animation: spin 0.7s linear infinite;
}
@keyframes spin {
  to { transform: rotate(360deg); }
}

.fetching {
  display: inline-block;
  font-size: 12px;
  color: var(--primary);
  margin-top: 4px;
}

/* 分类搜索框 */
.cat-search-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  background: rgba(255, 255, 255, 0.5);
  border: 1px solid rgba(255, 255, 255, 0.7);
  border-radius: 12px;
  margin-bottom: 14px;
  flex-shrink: 0;
}
.cat-search-wrap svg {
  width: 15px;
  height: 15px;
  color: var(--text-3);
  flex-shrink: 0;
}
.cat-search {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  outline: none;
  padding: 9px 0;
  font-size: 14px;
  color: var(--text);
}

.cat-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding-right: 2px;
}
.cat-group {
  margin-bottom: 14px;
}
.cat-group:last-child {
  margin-bottom: 0;
}
.group-label {
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 1px;
  color: var(--text-3);
  margin-bottom: 10px;
}

/* 常用分类胶囊 */
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 14px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.8);
  background: rgba(255, 255, 255, 0.5);
  color: var(--text-2);
  cursor: pointer;
  font-size: 13px;
  transition: all 0.15s;
  box-shadow: 0 2px 8px rgba(29, 33, 41, 0.08);
}
.chip:hover {
  transform: translateY(-1px);
  background: rgba(255, 255, 255, 0.78);
}
.chip.active {
  background: linear-gradient(135deg, rgba(22, 93, 255, 0.18), rgba(22, 93, 255, 0.18));
  border-color: rgba(22, 93, 255, 0.45);
  color: var(--primary-strong);
  font-weight: 500;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.6), 0 4px 14px rgba(22, 93, 255, 0.22);
}

/* 圆点 */
.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
  box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.65);
}
.dot.small {
  width: 6px;
  height: 6px;
}

/* 分类树 */
.tree {
  display: flex;
  flex-direction: column;
}
.tree-row {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 8px 10px;
  border-radius: 10px;
  color: var(--text-2);
  text-align: left;
  width: 100%;
  transition: all 0.15s;
}
.tree-row:hover {
  background: rgba(255, 255, 255, 0.5);
}
.tree-row.active {
  background: linear-gradient(135deg, rgba(22, 93, 255, 0.16), rgba(22, 93, 255, 0.16));
  color: var(--primary-strong);
  font-weight: 500;
  box-shadow: inset 0 0 0 1px rgba(22, 93, 255, 0.28);
}
.tree-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tree-count {
  font-size: 11px;
  color: var(--text-3);
  flex-shrink: 0;
}
.tree-children {
  margin-left: 16px;
  padding-left: 12px;
  border-left: 1px solid rgba(22, 93, 255, 0.22);
  display: flex;
  flex-direction: column;
}
.tree-row.child {
  position: relative;
  padding: 7px 10px;
}
.tree-row.child::before {
  content: '';
  position: absolute;
  left: -12px;
  top: 50%;
  width: 12px;
  height: 1px;
  background: rgba(22, 93, 255, 0.22);
}

.empty {
  font-size: 13px;
  color: var(--text-3);
  padding: 20px 0;
  text-align: center;
}

/* 底部操作区 */
.footer-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 18px;
  border-radius: 8px;
  background: #ffffff;
  border: 1px solid #e5e6eb;
  box-shadow: 0 1px 2px rgba(29, 33, 41, 0.04);
}
.footer-actions {
  display: flex;
  align-items: center;
  gap: 14px;
}
.selected-hint {
  font-size: 13px;
  color: var(--text-2);
}
.selected-hint b {
  color: var(--primary-strong);
  font-weight: 600;
}
.shortcut-hint {
  font-size: 12px;
  color: var(--text-3);
}

/* 保存胶囊按钮 */
.save-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 9px 30px;
  border-radius: 4px;
  background: #165dff;
  color: #fff;
  font-weight: 500;
  font-size: 14px;
  border: none;
  box-shadow: none;
  transition: all 0.15s;
}
.save-btn:hover {
  background: #4080ff;
  box-shadow: none;
}
.save-btn:active {
  background: #0e42d2;
}
.save-btn:active {
  transform: translateY(0);
}
.save-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
</style>
