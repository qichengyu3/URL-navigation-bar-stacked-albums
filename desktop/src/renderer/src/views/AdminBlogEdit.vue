<template>
  <div class="editor-page">
    <!-- 顶部操作栏 -->
    <div class="editor-topbar">
      <div class="flex items-center gap-3 min-w-0">
        <button type="button" class="back-btn" @click="goBack">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          <span>文章</span>
        </button>
        <span class="save-state" :class="saving ? 'is-saving' : dirty ? 'is-dirty' : 'is-saved'">
          <span class="save-dot"></span>{{ saveHint }}
        </span>
      </div>
      <div class="flex items-center gap-2 flex-shrink-0">
        <div class="mode-tabs">
          <button
            v-for="m in MODES"
            :key="m.key"
            type="button"
            :class="['mode-tab', mode === m.key ? 'mode-tab-active' : '']"
            @click="mode = m.key"
          >{{ m.label }}</button>
        </div>
        <el-button v-if="form.status === 'published' && form.slug" size="default" @click="viewFront">前台查看</el-button>
        <template v-if="form.status === 'published'">
          <el-button size="default" :loading="saving && savingAs === 'update'" :disabled="saving" @click="save('keep')">更新</el-button>
        </template>
        <template v-else>
          <el-button size="default" :loading="saving && savingAs === 'draft'" :disabled="saving" @click="save('draft')">保存草稿</el-button>
          <el-button type="primary" size="default" :loading="saving && savingAs === 'published'" :disabled="saving" @click="save('published')">
            {{ postId ? '发布' : '发布文章' }}
          </el-button>
        </template>
      </div>
    </div>

    <div v-if="loading" class="editor-loading bg-white rounded-xl border border-slate-100 p-10 text-center text-slate-400 text-sm">
      正在加载文章…
    </div>

    <div v-else class="editor-grid">
      <!-- 左侧：标题 + 工具栏 + 编辑区 -->
      <div class="editor-card">
        <div class="title-wrap">
          <input
            ref="titleRef"
            v-model="form.title"
            class="title-input"
            type="text"
            maxlength="200"
            placeholder="输入文章标题…"
            autocomplete="off"
          />
        </div>

        <!-- 工具栏 -->
        <div class="editor-toolbar">
          <div class="tb-group">
            <button type="button" class="tb-btn tb-text" title="二级标题" @mousedown.prevent @click="toggleLinePrefix('## ', true)">H2</button>
            <button type="button" class="tb-btn tb-text" title="三级标题" @mousedown.prevent @click="toggleLinePrefix('### ', true)">H3</button>
          </div>
          <span class="tb-sep"></span>
          <div class="tb-group">
            <button type="button" class="tb-btn" title="加粗 (Ctrl+B)" @mousedown.prevent @click="applyInsert('**', '**', '加粗文字')">
              <svg viewBox="0 0 24 24"><path d="M7 5h6a3.5 3.5 0 010 7H7zM7 12h7a3.5 3.5 0 010 7H7z" /></svg>
            </button>
            <button type="button" class="tb-btn" title="斜体 (Ctrl+I)" @mousedown.prevent @click="applyInsert('*', '*', '斜体文字')">
              <svg viewBox="0 0 24 24"><path d="M10 5h6M8 19h6M14 5l-4 14" /></svg>
            </button>
            <button type="button" class="tb-btn" title="删除线" @mousedown.prevent @click="applyInsert('~~', '~~', '删除线文字')">
              <svg viewBox="0 0 24 24"><path d="M5 12h14M8.5 8c0-1.8 1.6-3 3.7-3 2 0 3.5 1 3.8 2.6M8 15.5c.3 1.7 1.9 2.8 4 2.8 2.3 0 3.9-1.2 3.9-3 0-.5-.1-.9-.3-1.3" /></svg>
            </button>
          </div>
          <span class="tb-sep"></span>
          <div class="tb-group">
            <button type="button" class="tb-btn" title="引用" @mousedown.prevent @click="toggleLinePrefix('> ')">
              <svg viewBox="0 0 24 24"><path d="M7 7h4v4H8c0 2 1 3 3 3M15 7h4v4h-3c0 2 1 3 3 3" /></svg>
            </button>
            <button type="button" class="tb-btn" title="行内代码" @mousedown.prevent @click="applyInsert('`', '`', '代码')">
              <svg viewBox="0 0 24 24"><path d="M9 7l-4 5 4 5M15 7l4 5-4 5" /></svg>
            </button>
            <button type="button" class="tb-btn" title="代码块" @mousedown.prevent @click="applyInsert('\n```\n', '\n```\n', '在这里输入代码')">
              <svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M9.5 9.5L7 12l2.5 2.5M14.5 9.5L17 12l-2.5 2.5" /></svg>
            </button>
          </div>
          <span class="tb-sep"></span>
          <div class="tb-group">
            <button type="button" class="tb-btn" title="无序列表" @mousedown.prevent @click="toggleLinePrefix('- ')">
              <svg viewBox="0 0 24 24"><path d="M8 6h12M8 12h12M8 18h12" /><circle cx="4" cy="6" r="1" fill="currentColor" stroke="none" /><circle cx="4" cy="12" r="1" fill="currentColor" stroke="none" /><circle cx="4" cy="18" r="1" fill="currentColor" stroke="none" /></svg>
            </button>
            <button type="button" class="tb-btn tb-text" title="有序列表" @mousedown.prevent @click="toggleLinePrefix('1. ')">1.</button>
            <button type="button" class="tb-btn" title="任务列表" @mousedown.prevent @click="toggleLinePrefix('- [ ] ')">
              <svg viewBox="0 0 24 24"><path d="M4 7l1.6 1.6L8.2 6M4 16l1.6 1.6L8.2 15M11 7h9M11 16h9" /></svg>
            </button>
          </div>
          <span class="tb-sep"></span>
          <div class="tb-group">
            <button type="button" class="tb-btn" title="链接" @mousedown.prevent @click="insertLink">
              <svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 005.66 0l3-3a4 4 0 00-5.66-5.66l-1 1M14 10a4 4 0 00-5.66 0l-3 3a4 4 0 005.66 5.66l1-1" /></svg>
            </button>
            <button type="button" class="tb-btn" title="插入图片（也可直接粘贴截图）" :disabled="uploadingImage" @mousedown.prevent @click="imageInput?.click()">
              <svg v-if="!uploadingImage" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="8.5" cy="10" r="1.5" /><path d="M21 15.5l-5-5-8 8.5" /></svg>
              <span v-else class="tb-spin"></span>
            </button>
            <button type="button" class="tb-btn" title="表格" @mousedown.prevent @click="insertTable">
              <svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18M3 14.5h18M9 5v14M15 5v14" /></svg>
            </button>
            <button type="button" class="tb-btn" title="分割线" @mousedown.prevent @click="insertRaw('\n---\n')">
              <svg viewBox="0 0 24 24"><path d="M4 12h16" /></svg>
            </button>
          </div>
        </div>

        <!-- 编辑 / 预览 -->
        <div class="editor-panes" :class="'mode-' + mode">
          <textarea
            v-show="mode !== 'preview'"
            ref="contentRef"
            v-model="form.content"
            class="md-textarea"
            spellcheck="false"
            placeholder="开始书写 Markdown 正文…&#10;&#10;支持 # 标题、**加粗**、- 列表、> 引用、``` 代码块、| 表格 |，也可以直接粘贴截图上传图片"
            @keydown="onContentKeydown"
            @paste="onPaste"
          ></textarea>
          <div v-show="mode !== 'edit'" class="md-preview">
            <div v-if="form.content.trim()" class="md-body" v-html="previewHtml"></div>
            <div v-else class="preview-empty">
              <p>在左侧输入 Markdown，这里会实时预览排版效果</p>
            </div>
          </div>
        </div>

        <div class="editor-statusbar">
          <span>字数 {{ wordCount }} · 预计阅读 {{ readingTime }} 分钟 · Markdown</span>
          <span v-if="lastSavedAt">上次保存 {{ hhmmss(lastSavedAt) }}</span>
        </div>
      </div>

      <!-- 右侧：设置栏 -->
      <aside class="editor-side">
        <div class="side-card">
          <div class="side-title">发布设置</div>
          <div class="side-row">
            <span class="side-label">状态</span>
            <span class="pill" :class="form.status === 'published' ? 'pill-green' : 'pill-gray'">
              {{ form.status === 'published' ? '已发布' : '草稿' }}
            </span>
          </div>
          <div class="side-row">
            <span class="side-label">置顶</span>
            <el-switch v-model="form.pinned" />
          </div>
          <div class="side-row">
            <span class="side-label">搜索引擎隐藏</span>
            <el-switch v-model="form.noindex" />
          </div>
          <p class="side-hint">开启后前台不展示、不进 sitemap、不推送给百度，仅后台可见</p>
          <p v-if="publishedAt" class="side-hint">发布于 {{ fmtDateTime(publishedAt, '') }}</p>
          <div v-if="form.status === 'published'" class="mt-3">
            <button type="button" class="link-btn" @click="unpublish">转为草稿（从前台隐藏）</button>
          </div>
        </div>

        <div class="side-card">
          <div class="side-title">
            分类
            <button type="button" class="side-add" @click="quickAddCategory">+ 新建</button>
          </div>
          <el-select
            v-model="form.categoryId"
            popper-class="admin-tech"
            clearable
            placeholder="选择文章分类（可不选）"
            class="w-full"
          >
            <el-option v-for="c in categories" :key="c.id" :label="c.name" :value="c.id">
              <span class="flex items-center gap-2">
                <span class="opt-dot" :style="{ background: BLOG_COLORS[c.color]?.gradient || BLOG_COLORS.blue.gradient }"></span>
                {{ c.name }}
              </span>
            </el-option>
          </el-select>
        </div>

        <div class="side-card">
          <div class="side-title">标签 <span class="side-count">{{ form.tags.length }}/12</span></div>
          <div class="tag-list">
            <span v-for="t in form.tags" :key="t" class="tag-chip">
              # {{ t }}
              <button type="button" class="tag-x" title="移除" @click="removeTag(t)">×</button>
            </span>
            <input
              v-if="showTagInput"
              ref="tagInputRef"
              v-model="tagInput"
              class="tag-input"
              maxlength="20"
              placeholder="输入标签，回车确认"
              @keydown.enter.prevent="commitTag"
              @keydown.backspace="onTagBackspace"
              @blur="commitTag"
            />
            <button v-else type="button" class="tag-add" @click="openTagInput">+ 添加标签</button>
          </div>
        </div>

        <div class="side-card">
          <div class="side-title">封面图</div>
          <div v-if="form.cover" class="cover-preview">
            <img :src="imgUrl(form.cover, 800)" alt="封面预览" decoding="async" />
            <div class="cover-actions">
              <button type="button" class="row-mini" :disabled="uploadingCover" @click="coverInput?.click()">{{ uploadingCover ? '上传中…' : '更换' }}</button>
              <button type="button" class="row-mini row-mini-danger" @click="form.cover = ''">移除</button>
            </div>
          </div>
          <button v-else type="button" class="cover-upload" :disabled="uploadingCover" @click="coverInput?.click()">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="1.6" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M3 16.5V19a2 2 0 002 2h14a2 2 0 002-2v-2.5M12 15V3m0 0l-4 4m4-4l4 4" />
            </svg>
            <span>{{ uploadingCover ? '上传中…' : '点击上传封面图' }}</span>
            <span class="text-[11px] opacity-70">建议 16:9，不传则用渐变底色</span>
          </button>
          <input ref="coverInput" type="file" accept="image/*" class="hidden-input" @change="onCoverFile" />
          <el-input v-model="form.cover" size="small" placeholder="或粘贴图片 URL" class="mt-2.5" clearable />
        </div>

        <div class="side-card">
          <div class="side-title">B 站视频 <span class="side-count">可选</span></div>
          <el-input
            v-model="form.bilibiliUrl"
            placeholder="粘贴哔哩哔哩视频链接或 BV 号"
            clearable
            @blur="syncBilibiliMeta"
          />
          <p v-if="biliFetching" class="side-hint mt-2">正在识别 B 站视频信息…</p>
          <p v-else-if="form.bilibiliTitle" class="side-hint mt-2 truncate" :title="form.bilibiliTitle">已识别：{{ form.bilibiliTitle }}</p>
          <p class="side-hint mt-2">保存后文章页右上角会显示 B 站预览卡片，点击跳转 B 站；留空则不显示</p>
        </div>

        <div class="side-card">
          <div class="side-title">摘要 <span class="side-count">{{ form.summary.length }}/1000</span></div>
          <el-input
            v-model="form.summary"
            type="textarea"
            :rows="4"
            maxlength="1000"
            resize="none"
            placeholder="留空将自动截取正文前 140 字作为摘要"
          />
        </div>

        <div class="side-card">
          <div class="side-title">URL 别名</div>
          <el-input v-model="form.slug" placeholder="留空自动生成，如 hello-world" maxlength="80" />
          <p class="side-hint mono mt-2 truncate">/blog/{{ form.slug || '保存时自动生成' }}</p>
        </div>

        <div class="side-card">
          <div class="side-title">文章信息</div>
          <div class="info-row"><span>字数</span><b>{{ wordCount }}</b></div>
          <div class="info-row"><span>预计阅读</span><b>{{ readingTime }} 分钟</b></div>
          <div v-if="postId" class="info-row"><span>累计阅读</span><b>{{ viewCount }}</b></div>
        </div>
      </aside>
    </div>

    <input ref="imageInput" type="file" accept="image/*" class="hidden-input" @change="onImageFile" />
  </div>
</template>

<script setup>
import { ref, reactive, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter, onBeforeRouteLeave } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { blogApi, BLOG_COLORS } from '../api/blog'
import { renderMarkdown, countWords } from '../utils/markdown'
import { imgUrl } from '../utils/image'
import { fmtDateTime } from '../utils/format'
import { getServer } from '../api/server'
import '../assets/markdown.css'

const route = useRoute()
const router = useRouter()

const MODES = [
  { key: 'edit', label: '编辑' },
  { key: 'split', label: '分屏' },
  { key: 'preview', label: '预览' }
]

const NEW_DRAFT_KEY = 'tabhub_blog_new_draft'

const postId = ref(null)
const categories = ref([])
const loading = ref(true)
const saving = ref(false)
const savingAs = ref('')
const lastSavedAt = ref(null)
const publishedAt = ref(null)
const viewCount = ref(0)
const dirty = ref(false)
const lastSavedSnapshot = ref('')

const mode = ref('split')
const uploadingImage = ref(false)
const uploadingCover = ref(false)

const titleRef = ref(null)
const contentRef = ref(null)
const imageInput = ref(null)
const coverInput = ref(null)
const tagInputRef = ref(null)
const tagInput = ref('')
const showTagInput = ref(false)

const form = reactive({
  title: '',
  slug: '',
  summary: '',
  content: '',
  cover: '',
  categoryId: null,
  tags: [],
  status: 'draft',
  pinned: false,
  noindex: false,
  bilibiliUrl: '',
  bilibiliBvid: '',
  bilibiliTitle: '',
  bilibiliCover: ''
})

const biliFetching = ref(false)
let biliFetchSeq = 0

function extractBvid(text) {
  const m = String(text || '').trim().match(/BV[0-9A-Za-z]{10}/)
  return m ? m[0] : ''
}

/**
 * 通过 B 站公开接口的 JSONP 拿视频标题和封面（只在后台编辑器里调用，读者页面不加载第三方脚本）。
 * 服务端所在机房 IP 可能被 B 站风控（412），所以放到作者浏览器里取；失败则返回 null，不影响保存。
 */
function fetchBilibiliMetaClient(bvid) {
  return new Promise((resolve) => {
    const cbName = `__biliMeta_${Date.now()}_${Math.floor(Math.random() * 1e6)}`
    const script = document.createElement('script')
    let done = false
    const finish = (data) => {
      if (done) return
      done = true
      clearTimeout(timer)
      try {
        delete window[cbName]
      } catch {
        window[cbName] = undefined
      }
      script.remove()
      resolve(data || null)
    }
    const timer = setTimeout(() => finish(null), 6000)
    window[cbName] = (res) => {
      const d = res && res.code === 0 && res.data ? res.data : null
      if (!d) return finish(null)
      const pic = String(d.pic || '').replace(/^http:\/\//i, 'https://')
      finish({
        title: String(d.title || '').trim().slice(0, 120),
        cover: /^https?:\/\//i.test(pic) && pic.length <= 500 ? pic : ''
      })
    }
    script.onerror = () => finish(null)
    script.src = `https://api.bilibili.com/x/web-interface/view?bvid=${encodeURIComponent(bvid)}&jsonp=jsonp&callback=${cbName}`
    document.head.appendChild(script)
  })
}

/** 失焦时：纯 BV 号补全成链接；识别到新 BV 号则抓取标题/封面供预览卡片使用 */
async function syncBilibiliMeta() {
  const v = String(form.bilibiliUrl || '').trim()
  if (/^BV[0-9A-Za-z]{10}$/.test(v)) form.bilibiliUrl = `https://www.bilibili.com/video/${v}`
  const bvid = extractBvid(form.bilibiliUrl)
  if (!bvid) {
    biliFetchSeq += 1
    biliFetching.value = false
    form.bilibiliBvid = ''
    form.bilibiliTitle = ''
    form.bilibiliCover = ''
    return
  }
  if (bvid === form.bilibiliBvid && (form.bilibiliTitle || form.bilibiliCover)) return
  const seq = ++biliFetchSeq
  biliFetching.value = true
  const meta = await fetchBilibiliMetaClient(bvid)
  if (seq !== biliFetchSeq) return
  biliFetching.value = false
  form.bilibiliBvid = bvid
  form.bilibiliTitle = meta?.title || ''
  form.bilibiliCover = meta?.cover || ''
}

const previewHtml = computed(() => renderMarkdown(form.content))
const wordCount = computed(() => countWords(form.content))
const readingTime = computed(() => Math.max(1, Math.ceil(wordCount.value / 300)))

const saveHint = computed(() => {
  if (saving.value) return '保存中…'
  if (dirty.value) return '有未保存的修改'
  if (lastSavedAt.value) return '已保存'
  return postId.value ? '已加载' : '新文章'
})

function hhmmss(d) {
  if (!d) return ''
  const t = d instanceof Date ? d : new Date(d)
  if (Number.isNaN(t.getTime())) return ''
  const p = (n) => String(n).padStart(2, '0')
  return `${p(t.getHours())}:${p(t.getMinutes())}:${p(t.getSeconds())}`
}

function snapshot() {
  return JSON.stringify({
    title: form.title,
    slug: form.slug,
    summary: form.summary,
    content: form.content,
    cover: form.cover,
    categoryId: form.categoryId,
    tags: form.tags,
    status: form.status,
    pinned: form.pinned,
    noindex: form.noindex,
    bilibiliUrl: form.bilibiliUrl.trim(),
    bilibiliTitle: form.bilibiliTitle || '',
    bilibiliCover: form.bilibiliCover || ''
  })
}

watch(form, () => {
  dirty.value = snapshot() !== lastSavedSnapshot.value
})

/* ============================================================
   加载
   ============================================================ */

function resetForm() {
  postId.value = null
  Object.assign(form, { title: '', slug: '', summary: '', content: '', cover: '', categoryId: null, tags: [], status: 'draft', pinned: false, noindex: false, bilibiliUrl: '', bilibiliBvid: '', bilibiliTitle: '', bilibiliCover: '' })
  publishedAt.value = null
  viewCount.value = 0
  lastSavedAt.value = null
  lastSavedSnapshot.value = snapshot()
  dirty.value = false
}

/** 尝试恢复新建文章的本地草稿（仅浏览器本地，不落库） */
function restoreLocalDraft() {
  try {
    const raw = localStorage.getItem(NEW_DRAFT_KEY)
    if (!raw) return
    const d = JSON.parse(raw)
    if (!d || (!d.title && !d.content)) return
    Object.assign(form, {
      title: d.title || '',
      slug: d.slug || '',
      summary: d.summary || '',
      content: d.content || '',
      cover: d.cover || '',
      categoryId: d.categoryId ?? null,
      tags: Array.isArray(d.tags) ? d.tags.slice(0, 12) : [],
      pinned: !!d.pinned,
      noindex: !!d.noindex,
      bilibiliUrl: d.bilibiliUrl || '',
      bilibiliBvid: d.bilibiliBvid || '',
      bilibiliTitle: d.bilibiliTitle || '',
      bilibiliCover: d.bilibiliCover || ''
    })
    ElMessage.info('已恢复上次未保存的本地草稿')
  } catch {
    localStorage.removeItem(NEW_DRAFT_KEY)
  }
}

function persistLocalDraft() {
  if (postId.value) return
  if (!form.title.trim() && !form.content.trim()) {
    localStorage.removeItem(NEW_DRAFT_KEY)
    return
  }
  try {
    localStorage.setItem(NEW_DRAFT_KEY, JSON.stringify({
      title: form.title, slug: form.slug, summary: form.summary, content: form.content,
      cover: form.cover, categoryId: form.categoryId, tags: form.tags, pinned: form.pinned,
      noindex: form.noindex, bilibiliUrl: form.bilibiliUrl, bilibiliBvid: form.bilibiliBvid,
      bilibiliTitle: form.bilibiliTitle, bilibiliCover: form.bilibiliCover
    }))
  } catch { /* 存储满等异常忽略 */ }
}

function clearLocalDraft() {
  localStorage.removeItem(NEW_DRAFT_KEY)
}

let localDraftTimer = null
watch(form, () => {
  if (postId.value || loading.value) return
  clearTimeout(localDraftTimer)
  localDraftTimer = setTimeout(persistLocalDraft, 700)
})

function applyPost(data) {
  Object.assign(form, {
    title: data.title || '',
    slug: data.slug || '',
    summary: data.summary || '',
    content: data.content || '',
    cover: data.cover || '',
    categoryId: data.categoryId ?? data.category?.id ?? null,
    tags: Array.isArray(data.tags) ? data.tags : [],
    status: data.status || 'draft',
    pinned: !!data.pinned,
    noindex: !!data.noindex,
    bilibiliUrl: data.bilibiliUrl || '',
    bilibiliBvid: data.bilibiliBvid || '',
    bilibiliTitle: data.bilibiliTitle || '',
    bilibiliCover: data.bilibiliCover || ''
  })
  publishedAt.value = data.publishedAt || null
  viewCount.value = data.viewCount || 0
  lastSavedAt.value = data.updatedAt ? new Date(data.updatedAt) : new Date()
  nextTick(() => {
    lastSavedSnapshot.value = snapshot()
    dirty.value = false
  })
}

async function loadPost(id) {
  loading.value = true
  try {
    const { data } = await blogApi.adminGetPost(id)
    postId.value = id
    applyPost(data)
  } catch (e) {
    ElMessage.error(e?.response?.data?.error || '文章加载失败')
    router.replace('/admin/blog')
  } finally {
    loading.value = false
  }
}

async function loadCategories() {
  try {
    const { data } = await blogApi.adminListCategories()
    categories.value = Array.isArray(data) ? data : []
  } catch { categories.value = [] }
}

onMounted(async () => {
  await loadCategories()
  const idParam = route.params.id
  if (idParam) {
    const id = Number(idParam)
    if (Number.isInteger(id) && id > 0) {
      await loadPost(id)
    } else {
      ElMessage.error('文章地址不正确')
      router.replace('/admin/blog')
      return
    }
  } else {
    loading.value = true
    resetForm()
    restoreLocalDraft()
    nextTick(() => {
      lastSavedSnapshot.value = snapshot()
      dirty.value = false
    })
    loading.value = false
    titleRef.value?.focus()
  }
  window.addEventListener('beforeunload', onBeforeUnload)
  autosaveTimer = setInterval(runAutosave, 20000)
})

onUnmounted(() => {
  window.removeEventListener('beforeunload', onBeforeUnload)
  clearInterval(autosaveTimer)
  clearTimeout(localDraftTimer)
})

// 路由参数变化（一般只会出现：新建保存后 replace 到编辑地址；此时 postId 已就位，跳过重载）
watch(() => route.params.id, async (id) => {
  const nextId = id ? Number(id) : null
  if (nextId === postId.value) return
  if (nextId) {
    postId.value = nextId
    await loadPost(nextId)
  } else {
    resetForm()
  }
})

/* ============================================================
   保存 / 发布
   ============================================================ */

function buildPayload(status) {
  const payload = {
    title: form.title.trim(),
    content: form.content,
    summary: form.summary.trim(),
    cover: form.cover.trim(),
    categoryId: form.categoryId || null,
    tags: form.tags,
    slug: form.slug.trim(),
    pinned: form.pinned,
    noindex: form.noindex,
    bilibiliUrl: form.bilibiliUrl.trim(),
    bilibiliTitle: form.bilibiliTitle || '',
    bilibiliCover: form.bilibiliCover || ''
  }
  if (status) payload.status = status
  return payload
}

/**
 * 保存文章。
 * kind: 'draft' 存为草稿 | 'published' 发布 | 'keep' 保持当前状态更新 | 'auto' 后台静默自动保存
 */
async function save(kind) {
  if (saving.value) return
  if (!form.title.trim()) {
    ElMessage.warning('请先输入文章标题')
    titleRef.value?.focus()
    return
  }
  const silent = kind === 'auto'
  let targetStatus
  if (kind === 'draft') targetStatus = 'draft'
  else if (kind === 'published') targetStatus = 'published'
  else targetStatus = form.status

  if (!silent) saving.value = true
  savingAs.value = kind === 'auto' ? 'auto' : kind
  const payload = buildPayload(targetStatus)
  try {
    let data
    const isNew = !postId.value
    if (isNew) {
      data = (await blogApi.adminCreatePost(payload)).data
    } else {
      data = (await blogApi.adminUpdatePost(postId.value, payload)).data
    }

    // 更新本地状态（不回写 content/title，避免覆盖用户此刻正在输入的内容）
    if (data?.slug) form.slug = data.slug
    if (data?.status) form.status = data.status
    if (data?.publishedAt !== undefined) publishedAt.value = data.publishedAt || null
    if (data?.viewCount !== undefined) viewCount.value = data.viewCount
    lastSavedAt.value = data?.updatedAt ? new Date(data.updatedAt) : new Date()

    if (isNew && data?.id) {
      postId.value = data.id
      clearLocalDraft()
      // replace 到编辑地址：同一路由记录，组件复用；上面已先把 postId 设好，watcher 不会重复加载
      router.replace(`/admin/blog/edit/${data.id}`).catch(() => {})
    }

    nextTick(() => {
      lastSavedSnapshot.value = snapshot()
      dirty.value = false
    })

    if (!silent) {
      if (targetStatus === 'published') ElMessage.success(isNew ? '文章已发布' : '已更新发布')
      else ElMessage.success('草稿已保存')
      // 新发布 / 取消隐藏 / 换 slug 时后端会同步推送百度，把结果显示给用户
      const push = data?.baiduPush
      if (push && !push.skipped) {
        if (push.ok) {
          const r = push.result || {}
          ElMessage.success(`已自动提交百度收录${r.remain !== undefined ? `，今日剩余配额 ${r.remain}` : ''}`)
        } else {
          ElMessage.warning(`百度自动推送未成功：${push.error || '未知错误'}（稍后可点「推送到百度」重试）`)
        }
      }
    }
  } catch (e) {
    if (silent) {
      // 自动保存失败不打扰用户，保留 dirty 状态下次再试
    } else {
      const msg = e?.response?.data?.error || '保存失败，请稍后重试'
      ElMessage.error(msg)
    }
  } finally {
    if (!silent) saving.value = false
    savingAs.value = ''
  }
}

let autosaveTimer = null
function runAutosave() {
  if (!postId.value || !dirty.value || saving.value) return
  if (!form.title.trim()) return
  if (document.visibilityState !== 'visible') return
  save('auto')
}

async function unpublish() {
  try {
    await ElMessageBox.confirm('转为草稿后文章会从前台隐藏，阅读数据保留。确定吗？', '转为草稿', {
      confirmButtonText: '转为草稿', cancelButtonText: '取消', type: 'warning'
    })
  } catch { return }
  await save('draft')
}

function viewFront() {
  window.open(`${getServer()}/blog/${form.slug}`, '_blank', 'noopener')
}

function goBack() {
  router.push('/admin/blog')
}

/* 离开确认：有未保存修改时提示 */
onBeforeRouteLeave(async () => {
  if (!dirty.value || saving.value) return true
  try {
    await ElMessageBox.confirm('当前文章有未保存的修改，确定要离开吗？', '未保存提示', {
      confirmButtonText: '离开', cancelButtonText: '继续编辑', type: 'warning'
    })
    return true
  } catch {
    return false
  }
})

function onBeforeUnload(e) {
  if (!dirty.value) return
  e.preventDefault()
  e.returnValue = ''
}

/* ============================================================
   Markdown 工具栏操作
   ============================================================ */

/** 在光标处插入纯文本（保留浏览器的原生撤销栈） */
function insertRaw(text) {
  const el = contentRef.value
  if (!el) return
  if (mode.value === 'preview') mode.value = 'split'
  el.focus()
  let ok = false
  try {
    ok = document.execCommand('insertText', false, text)
  } catch { ok = false }
  if (!ok) form.content += text
}

/** 用前后缀包裹选中文字；没有选中时插入占位文字并选中它 */
function applyInsert(before, after = '', placeholder = '') {
  const el = contentRef.value
  if (!el) return
  if (mode.value === 'preview') mode.value = 'split'
  el.focus()
  const start = el.selectionStart
  const end = el.selectionEnd
  const selected = form.content.slice(start, end)
  const inner = selected || placeholder
  const text = before + inner + after

  let ok = false
  try {
    ok = document.execCommand('insertText', false, text)
  } catch { ok = false }
  if (!ok) {
    form.content = form.content.slice(0, start) + text + form.content.slice(end)
  }
  nextTick(() => {
    const t = contentRef.value
    if (!t) return
    t.focus()
    const innerStart = start + before.length
    if (!selected && inner) t.setSelectionRange(innerStart, innerStart + inner.length)
    else t.setSelectionRange(start + text.length, start + text.length)
  })
}

/** 行首标记（标题 / 引用 / 列表）切换：同一标记再点一次取消，不同标记互相替换 */
function toggleLinePrefix(prefix, heading = false) {
  const el = contentRef.value
  if (!el) return
  if (mode.value === 'preview') mode.value = 'split'
  el.focus()
  const content = form.content
  const start = el.selectionStart
  const lineStart = content.lastIndexOf('\n', start - 1) + 1
  const rest = content.slice(lineStart)
  const existingMatch = rest.match(/^(#{1,6}\s+|>\s+|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+\.\s+)/)
  const existing = existingMatch ? existingMatch[0] : ''
  let nextPrefix = prefix
  if (heading) {
    if (existing === prefix) nextPrefix = ''
  } else {
    if (existing === prefix) nextPrefix = ''
  }
  const replaceLen = existing.length
  const delta = nextPrefix.length - replaceLen

  el.setSelectionRange(lineStart, lineStart + replaceLen)
  let ok = false
  try {
    ok = document.execCommand('insertText', false, nextPrefix)
  } catch { ok = false }
  if (!ok) {
    form.content = content.slice(0, lineStart) + nextPrefix + content.slice(lineStart + replaceLen)
  }
  nextTick(() => {
    const t = contentRef.value
    if (!t) return
    const pos = Math.max(lineStart, start + delta)
    t.focus()
    t.setSelectionRange(pos, pos)
  })
}

function insertLink() {
  const el = contentRef.value
  if (!el) return
  if (mode.value === 'preview') mode.value = 'split'
  el.focus()
  const start = el.selectionStart
  const end = el.selectionEnd
  const selected = form.content.slice(start, end)
  const label = selected || '链接文字'
  const url = 'https://'
  insertRaw(`[${label}](${url})`)
  nextTick(() => {
    const t = contentRef.value
    if (!t) return
    t.focus()
    const urlStart = start + 1 + label.length + 2
    t.setSelectionRange(urlStart, urlStart + url.length)
  })
}

function insertTable() {
  insertRaw('\n| 列 1 | 列 2 | 列 3 |\n| --- | --- | --- |\n| 内容 | 内容 | 内容 |\n')
}

function onContentKeydown(e) {
  // Tab 插入两个空格
  if (e.key === 'Tab' && !e.shiftKey) {
    e.preventDefault()
    insertRaw('  ')
    return
  }
  const ctrl = e.ctrlKey || e.metaKey
  if (!ctrl) return
  const k = e.key.toLowerCase()
  if (k === 's') {
    e.preventDefault()
    save(form.status === 'published' ? 'keep' : 'draft')
  } else if (k === 'b') {
    e.preventDefault()
    applyInsert('**', '**', '加粗文字')
  } else if (k === 'i') {
    e.preventDefault()
    applyInsert('*', '*', '斜体文字')
  }
}

/** 粘贴截图 / 图片：直接上传并插入 Markdown */
function onPaste(e) {
  const items = e.clipboardData?.items || []
  for (const it of items) {
    if (it.kind === 'file' && it.type && it.type.startsWith('image/')) {
      const file = it.getAsFile()
      if (file) {
        e.preventDefault()
        uploadAndInsertImage(file)
        return
      }
    }
  }
}

/* ============================================================
   图片 / 封面上传
   ============================================================ */

async function uploadAndInsertImage(file) {
  if (!file) return
  if (!file.type.startsWith('image/')) {
    ElMessage.warning('请选择图片文件')
    return
  }
  if (file.size > 5 * 1024 * 1024) {
    ElMessage.warning('图片不能超过 5MB')
    return
  }
  uploadingImage.value = true
  try {
    const { data } = await blogApi.uploadImage(file)
    const alt = String(file.name || '图片').replace(/\.[^.]+$/, '').replace(/[\[\]]/g, '')
    insertRaw(`\n![${alt}](${data.url})\n`)
    ElMessage.success('图片已插入')
  } catch (e) {
    ElMessage.error(e?.response?.data?.error || '图片上传失败')
  } finally {
    uploadingImage.value = false
  }
}

function onImageFile(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  uploadAndInsertImage(file)
}

async function onCoverFile(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  if (!file.type.startsWith('image/')) {
    ElMessage.warning('请选择图片文件')
    return
  }
  if (file.size > 5 * 1024 * 1024) {
    ElMessage.warning('图片不能超过 5MB')
    return
  }
  uploadingCover.value = true
  try {
    const { data } = await blogApi.uploadImage(file)
    form.cover = data.url
    ElMessage.success('封面上传成功')
  } catch (e) {
    ElMessage.error(e?.response?.data?.error || '封面上传失败')
  } finally {
    uploadingCover.value = false
  }
}

/* ============================================================
   标签 & 快速新建分类
   ============================================================ */

function openTagInput() {
  if (form.tags.length >= 12) {
    ElMessage.warning('最多添加 12 个标签')
    return
  }
  showTagInput.value = true
  nextTick(() => tagInputRef.value?.focus())
}

function commitTag() {
  const raw = tagInput.value.trim()
  if (raw) {
    for (const part of raw.split(/[,，]/)) {
      const t = part.replace(/^#+/, '').trim().slice(0, 20)
      if (!t) continue
      if (form.tags.length >= 12) { ElMessage.warning('最多添加 12 个标签'); break }
      if (!form.tags.includes(t)) form.tags.push(t)
    }
  }
  tagInput.value = ''
  showTagInput.value = false
}

function onTagBackspace(e) {
  if (tagInput.value === '' && form.tags.length) {
    e.preventDefault()
    form.tags.pop()
  }
}

function removeTag(t) {
  form.tags = form.tags.filter((x) => x !== t)
}

async function quickAddCategory() {
  let name
  try {
    const res = await ElMessageBox.prompt('输入新分类名称（颜色、别名可稍后在「分类管理」里调整）', '新建分类', {
      confirmButtonText: '创建',
      cancelButtonText: '取消',
      inputPlaceholder: '如：技术笔记',
      inputValidator: (v) => (v && v.trim() ? true : '分类名称不能为空')
    })
    name = res.value.trim()
  } catch {
    return
  }
  try {
    const { data } = await blogApi.adminCreateCategory({ name })
    categories.value.push(data)
    form.categoryId = data.id
    ElMessage.success('分类已创建并选中')
  } catch (e) {
    ElMessage.error(e?.response?.data?.error || '创建分类失败')
  }
}
</script>

<style scoped>
.editor-page { min-width: 0; }

/* 顶部栏（不吸顶：后台 main 是滚动容器，sticky 会被下推压住下方内容） */
.editor-topbar {
  position: relative;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 10px 14px;
  margin-bottom: 14px;
  border-radius: 8px;
  background: #ffffff;
  border: 1px solid #e5e6eb;
  box-shadow: 0 1px 2px rgba(29, 33, 41, 0.04);
}
.back-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 6px 10px;
  border-radius: 4px;
  font-size: 13px;
  color: #4e5969;
  transition: all 0.15s;
}
.back-btn:hover { color: #165dff; background: #e8f3ff; }
.save-state {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  white-space: nowrap;
}
.save-state.is-saved { color: #00b42a; }
.save-state.is-dirty { color: #ff7d00; }
.save-state.is-saving { color: #165dff; }
.save-dot { width: 7px; height: 7px; border-radius: 50%; background: currentColor; }

.mode-tabs {
  display: inline-flex;
  padding: 3px;
  border-radius: 4px;
  background: #f2f3f5;
  margin-right: 4px;
}
.mode-tab {
  padding: 5px 12px;
  border-radius: 3px;
  font-size: 12.5px;
  color: #4e5969;
  transition: all 0.15s;
}
.mode-tab:hover { color: #1d2129; }
.mode-tab-active {
  background: #ffffff;
  color: #165dff;
  font-weight: 600;
  box-shadow: 0 1px 3px rgba(29, 33, 41, 0.1);
}

/* 布局 */
.editor-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 292px;
  gap: 16px;
  align-items: start;
}
@media (max-width: 1180px) {
  .editor-grid { grid-template-columns: minmax(0, 1fr); }
}

.editor-card {
  min-width: 0;
  display: flex;
  flex-direction: column;
  border-radius: 8px;
  overflow: hidden;
  background: #ffffff;
  border: 1px solid #e5e6eb;
  box-shadow: 0 1px 2px rgba(29, 33, 41, 0.04);
}

.title-wrap {
  padding: 18px 22px 12px;
  border-bottom: 1px solid #f2f3f5;
}
.title-input {
  width: 100%;
  background: transparent;
  border: none;
  outline: none;
  font-size: 26px;
  font-weight: 700;
  line-height: 1.35;
  color: #1d2129;
  letter-spacing: 0;
}
.title-input::placeholder { color: #c9cdd4; font-weight: 600; }

/* 工具栏 */
.editor-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 2px;
  padding: 7px 14px;
  border-bottom: 1px solid #e5e6eb;
  background: #f7f8fa;
}
.tb-group { display: inline-flex; align-items: center; gap: 2px; }
.tb-sep { width: 1px; height: 18px; margin: 0 7px; background: #e5e6eb; }
.tb-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 30px;
  border-radius: 4px;
  color: #4e5969;
  transition: all 0.15s;
}
.tb-btn:hover { color: #165dff; background: #e8f3ff; }
.tb-btn:disabled { opacity: 0.5; cursor: wait; }
.tb-btn svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.tb-text { font-size: 12.5px; font-weight: 600; width: auto; padding: 0 8px; }
.tb-spin {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 2px solid #e5e6eb;
  border-top-color: #165dff;
  animation: tb-rotate 0.7s linear infinite;
}
@keyframes tb-rotate { to { transform: rotate(360deg); } }

/* 编辑区 */
.editor-panes {
  display: flex;
  height: calc(100vh - 336px);
  min-height: 420px;
}
.md-textarea {
  flex: 1;
  min-width: 0;
  height: 100%;
  resize: none;
  border: none;
  outline: none;
  padding: 18px 22px;
  background: #ffffff;
  color: #1d2129;
  caret-color: #165dff;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, 'Courier New', monospace;
  font-size: 14.5px;
  line-height: 1.8;
  tab-size: 2;
}
.md-textarea::placeholder { color: #c9cdd4; }
.md-preview {
  flex: 1;
  min-width: 0;
  height: 100%;
  overflow-y: auto;
  padding: 18px 26px 30px;
  background: #fafbfc;
  border-left: 1px solid #e5e6eb;
}
.mode-edit .md-preview { display: none; }
.mode-preview .md-textarea { display: none; }
.mode-preview .md-preview { border-left: none; }
.preview-empty {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #86909c;
  font-size: 13.5px;
}

.editor-statusbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 7px 18px;
  font-size: 11.5px;
  color: #86909c;
  border-top: 1px solid #f2f3f5;
  background: #ffffff;
}

/* 右侧设置栏 */
.editor-side {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}
.side-card {
  padding: 14px 16px;
  border-radius: 8px;
  background: #ffffff;
  border: 1px solid #e5e6eb;
  box-shadow: 0 1px 2px rgba(29, 33, 41, 0.04);
}
.side-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
  font-size: 13px;
  font-weight: 600;
  color: #1d2129;
}
.side-count { font-size: 11px; font-weight: 400; color: #86909c; }
.side-add {
  font-size: 12px;
  font-weight: 500;
  color: #165dff;
  padding: 2px 6px;
  border-radius: 4px;
  transition: background 0.15s;
}
.side-add:hover { background: #e8f3ff; }
.side-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 5px 0;
}
.side-label { font-size: 13px; color: #4e5969; }
.side-hint { margin-top: 8px; font-size: 11.5px; color: #86909c; }
.link-btn { font-size: 12px; color: #ff7d00; padding: 2px 0; }
.link-btn:hover { color: #d25f00; text-decoration: underline; }

.pill {
  display: inline-flex;
  align-items: center;
  padding: 1px 9px;
  border-radius: 3px;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.6;
}
.pill-green { color: #009a29; background: #e8ffea; border: 1px solid #aff0b5; }
.pill-gray { color: #86909c; background: #f2f3f5; border: 1px solid #e5e6eb; }

.opt-dot { width: 9px; height: 9px; border-radius: 50%; display: inline-block; flex-shrink: 0; }

/* 标签 */
.tag-list { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.tag-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px 3px 10px;
  border-radius: 4px;
  font-size: 12px;
  color: #165dff;
  background: #e8f3ff;
  border: 1px solid #bedaff;
}
.tag-x { color: #4080ff; opacity: 0.75; font-size: 14px; line-height: 1; padding: 0 1px; }
.tag-x:hover { opacity: 1; color: #f53f3f; }
.tag-add {
  padding: 4px 10px;
  border-radius: 4px;
  font-size: 12px;
  color: #4e5969;
  border: 1px dashed #c9cdd4;
  transition: all 0.15s;
}
.tag-add:hover { color: #165dff; border-color: #165dff; background: #f2f7ff; }
.tag-input {
  width: 130px;
  padding: 4px 9px;
  border-radius: 4px;
  font-size: 12px;
  color: #1d2129;
  background: #ffffff;
  border: 1px solid #165dff;
  outline: none;
}

/* 封面 */
.cover-preview {
  position: relative;
  border-radius: 6px;
  overflow: hidden;
  border: 1px solid #e5e6eb;
  aspect-ratio: 16 / 9;
  background: #f7f8fa;
}
.cover-preview img { width: 100%; height: 100%; object-fit: cover; display: block; }
.cover-actions {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  justify-content: flex-end;
  gap: 6px;
  padding: 8px;
  background: linear-gradient(0deg, rgba(29, 33, 41, 0.62), transparent);
}
.row-mini {
  padding: 3px 10px;
  border-radius: 4px;
  font-size: 12px;
  color: #ffffff;
  background: rgba(29, 33, 41, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.25);
}
.row-mini:hover { color: #ffffff; background: rgba(29, 33, 41, 0.88); }
.row-mini-danger:hover { background: rgba(245, 63, 63, 0.9); }
.cover-upload {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 20px 10px;
  border-radius: 6px;
  font-size: 12.5px;
  color: #4e5969;
  background: #f7f8fa;
  border: 1px dashed #c9cdd4;
  transition: all 0.15s;
}
.cover-upload:hover { color: #165dff; border-color: #165dff; background: #f2f7ff; }
.cover-upload:disabled { opacity: 0.6; cursor: wait; }
.hidden-input { display: none; }

.info-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 0;
  font-size: 12.5px;
  color: #86909c;
}
.info-row b { color: #1d2129; font-weight: 600; font-variant-numeric: tabular-nums; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
</style>

