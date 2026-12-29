<template>
  <div class="max-w-2xl mx-auto">
    <div class="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-6">
      <h2 class="text-lg font-semibold text-slate-800 mb-6">系统设置</h2>
      
      <div class="space-y-6">
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-2">网站名称</label>
          <el-input
            v-model="settings.siteName"
            placeholder="请输入网站名称"
            class="w-full"
          />
        </div>

        <div>
          <label class="block text-sm font-medium text-slate-700 mb-2">网站Logo</label>
          <div class="flex flex-col sm:flex-row items-start sm:items-center gap-4">
            <div class="relative">
              <div 
                class="w-20 h-20 rounded-lg border-2 border-dashed border-slate-300 flex items-center justify-center overflow-hidden bg-slate-50 cursor-pointer"
                @click="triggerLogoUpload"
              >
                <img 
                  v-if="settings.logo" 
                  :src="getImageUrl(settings.logo)" 
                  alt="Logo"
                  class="w-full h-full object-contain"
                />
                <span v-else class="text-slate-400 text-sm text-center px-2">点击上传</span>
              </div>
              <input 
                ref="logoInput"
                type="file" 
                accept="image/*" 
                class="hidden"
                @change="handleLogoUpload"
              />
            </div>
            <div class="flex-1">
              <p class="text-sm text-slate-500">支持 JPG、PNG、SVG 格式</p>
              <button 
                v-if="settings.logo"
                @click="removeLogo"
                class="mt-2 text-sm text-red-500 hover:text-red-600"
              >
                移除Logo
              </button>
            </div>
          </div>
        </div>

        <div>
          <label class="block text-sm font-medium text-slate-700 mb-2">网站副标题</label>
          <el-input
            v-model="settings.siteSubtitle"
            placeholder="显示在首页 Banner 标题的下方（可选）"
            class="w-full"
          />
        </div>

        <div>
          <label class="block text-sm font-medium text-slate-700 mb-2">Banner 标题</label>
          <el-input
            v-model="settings.bannerTitle"
            placeholder="显示在首页 Banner 上；留空则显示网站名称"
            class="w-full"
          />
        </div>

        <div>
          <label class="block text-sm font-medium text-slate-700 mb-2">Banner 图片</label>
          <div class="flex flex-col sm:flex-row items-start sm:items-center gap-4">
            <div class="relative">
              <div 
                class="w-full sm:w-40 h-24 rounded-lg border-2 border-dashed border-slate-300 flex items-center justify-center overflow-hidden bg-slate-50 cursor-pointer"
                @click="triggerBannerUpload"
              >
                <img 
                  v-if="settings.bannerImage" 
                  :src="getImageUrl(settings.bannerImage)" 
                  alt="Banner"
                  class="w-full h-full object-cover"
                />
                <span v-else class="text-slate-400 text-sm text-center px-2">点击上传</span>
              </div>
              <input 
                ref="bannerInput"
                type="file" 
                accept="image/*" 
                class="hidden"
                @change="handleBannerUpload"
              />
            </div>
            <div class="flex-1">
              <p class="text-sm text-slate-500">支持 JPG、PNG 格式，建议尺寸 1920x500</p>
              <button 
                v-if="settings.bannerImage"
                @click="removeBanner"
                class="mt-2 text-sm text-red-500 hover:text-red-600"
              >
                移除Banner图片
              </button>
            </div>
          </div>
        </div>

        <div>
          <label class="block text-sm font-medium text-slate-700 mb-2">热门搜索词</label>
          <el-input
            v-model="settings.hotSearches"
            type="textarea"
            :rows="2"
            placeholder="用逗号或换行分隔，例如：GitHub, 哔哩哔哩, 豆瓣（留空则自动用点击量最高的站点名）"
            class="w-full"
          />
          <p class="text-xs text-slate-400 mt-1">显示在首页搜索框下拉的"热门搜索"区域；首页搜索只按站点名称匹配，建议填站点名称</p>
        </div>

        <div class="border-t border-slate-100 pt-6 mt-6">
          <div class="flex items-center justify-between mb-4">
            <label class="block text-sm font-medium text-slate-700">公告轮播</label>
            <el-button type="primary" size="small" @click="addAnnouncement">添加公告</el-button>
          </div>
          <div class="space-y-3">
            <div
              v-for="(item, index) in announcements"
              :key="index"
              class="flex items-start gap-3 p-3 bg-slate-50 rounded-lg"
            >
              <div class="flex-1 space-y-2">
                <el-input
                  v-model="item.text"
                  placeholder="请输入公告内容"
                  size="small"
                />
                <el-input
                  v-model="item.url"
                  placeholder="点击跳转链接（可选）"
                  size="small"
                />
              </div>
              <el-button
                type="danger"
                size="small"
                :icon="Delete"
                @click="removeAnnouncement(index)"
                circle
              />
            </div>
            <p v-if="announcements.length === 0" class="text-sm text-slate-400 text-center py-4">
              暂无公告，点击"添加公告"创建
            </p>
          </div>
        </div>

        <!-- 站点合规与隐私 -->
        <div class="border-t border-slate-100 pt-6 mt-6 space-y-4">
          <h3 class="text-base font-semibold text-slate-800">站点合规与隐私</h3>

          <div>
            <label class="block text-sm font-medium text-slate-700 mb-2">ICP 备案号</label>
            <el-input
              v-model="settings.icpNumber"
              placeholder="例如：京ICP备2026000001号-1（留空不显示）"
              class="w-full"
            />
          </div>

          <div>
            <label class="block text-sm font-medium text-slate-700 mb-2">公安联网备案号</label>
            <el-input
              v-model="settings.policeRecord"
              placeholder="例如：京公网安备 11010502000001号（留空不显示）"
              class="w-full"
            />
          </div>

          <div>
            <label class="block text-sm font-medium text-slate-700 mb-2">自定义页脚声明</label>
            <el-input
              v-model="settings.footerText"
              type="textarea"
              :rows="2"
              placeholder="留空则展示默认版权与免责声明"
              class="w-full"
            />
          </div>

          <div>
            <label class="block text-sm font-medium text-slate-700 mb-2">访客 IP 存储策略</label>
            <el-select v-model="settings.privacyIpMode" class="w-full">
              <el-option label="完整记录 IP（默认）" value="full" />
              <el-option label="脱敏掩码存储（IPv4 末段归零 / IPv6 保留前 3 段）" value="masked" />
              <el-option label="仅保留离线归属地，不存储原始 IP" value="none" />
            </el-select>
            <p class="text-xs text-slate-400 mt-1">设置保存后 60 秒内全站生效，历史已入库明细不受影响</p>
          </div>
        </div>
      </div>

      <div class="mt-8 flex flex-col sm:flex-row justify-end gap-3">
        <el-button @click="resetSettings">重置</el-button>
        <el-button type="primary" @click="saveSettings">保存设置</el-button>
      </div>
    </div>

    <!-- 修改管理员密码 -->
    <div class="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-6 mt-6">
      <h2 class="text-lg font-semibold text-slate-800 mb-1">修改管理员密码</h2>
      <p class="text-xs text-slate-400 mb-4">
        修改成功后将立即吊销全部旧登录令牌，当前会话自动刷新为新令牌。
      </p>
      <div class="space-y-4">
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-2">当前密码</label>
          <el-input
            v-model="pwdForm.oldPassword"
            type="password"
            show-password
            placeholder="请输入当前密码"
            class="w-full"
          />
        </div>
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-2">新密码</label>
          <el-input
            v-model="pwdForm.newPassword"
            type="password"
            show-password
            placeholder="至少 8 位字符"
            class="w-full"
          />
        </div>
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-2">确认新密码</label>
          <el-input
            v-model="pwdForm.confirmPassword"
            type="password"
            show-password
            placeholder="再次输入新密码"
            class="w-full"
          />
        </div>
      </div>
      <div class="mt-6 flex justify-end">
        <el-button type="primary" :loading="changingPwd" @click="handleChangePassword">更新密码</el-button>
      </div>
    </div>

    <!-- 数据备份：快照落服务端，可选择性下载 / 直接恢复 -->
    <div class="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-6 mt-6">
      <div class="flex items-center justify-between mb-1">
        <h2 class="text-lg font-semibold text-slate-800">数据备份</h2>
        <el-button
          type="primary"
          size="small"
          :loading="creatingBackup"
          @click="handleCreateBackup"
        >
          立即备份
        </el-button>
      </div>
      <p class="text-xs text-slate-400 mb-4">
        v2.1 全量备份包含全部分类、网站、博客文章、相册与照片、专业软件与下载链接、非敏感站点设置、点击明细、访问日志与操作审计日志，使用 AES-256-GCM 加密后保存，可下载留存或一键恢复（不含 COS 敏感密钥、管理员账号与上传的图片文件）。
        系统每天凌晨 3:00 自动备份一次（带进程锁），服务端只保留最新 {{ maxBackups }} 份，超出后自动删除最旧的。
      </p>

      <div
        v-if="backups.length > 0"
        class="flex flex-wrap items-center gap-2 mb-3 pb-3 border-b border-slate-100"
      >
        <el-checkbox v-model="selectAll" :indeterminate="indeterminate">全选</el-checkbox>
        <span class="text-xs text-slate-500">已选 {{ selectedBackups.length }} 份</span>
        <div class="flex-1"></div>
        <el-button size="small" :disabled="!selectedBackups.length" @click="downloadSelected">
          下载所选
        </el-button>
        <el-button
          size="small"
          type="danger"
          plain
          :disabled="!selectedBackups.length"
          @click="deleteSelected"
        >
          删除所选
        </el-button>
      </div>

      <div v-if="backupsLoading" class="text-sm text-slate-400 py-6 text-center">加载中…</div>
      <div v-else-if="backups.length === 0" class="text-sm text-slate-400 py-6 text-center">
        还没有备份，点击「立即备份」创建第一份
      </div>
      <div v-else class="space-y-2 max-h-[420px] overflow-y-auto pr-1">
        <div
          v-for="item in backups"
          :key="item.filename"
          class="flex items-center gap-3 p-3 bg-slate-50 rounded-lg"
        >
          <el-checkbox v-model="selectedBackups" :value="item.filename" />
          <div class="flex-1 min-w-0">
            <div class="text-sm font-medium text-slate-700 truncate">
              {{ formatBackupTime(item.createdAt) }}
              <span v-if="item.label" class="ml-1 text-xs font-normal text-slate-400">· {{ item.label }}</span>
            </div>
            <div class="text-xs text-slate-400 mt-0.5">
              {{ item.categoryCount }} 个分类 · {{ item.siteCount }} 个网站 · {{ item.postCount || 0 }} 篇文章
              <template v-if="typeof item.albumCount === 'number'"> · {{ item.albumCount }} 个相册</template>
              <template v-if="typeof item.softwareCount === 'number'"> · {{ item.softwareCount }} 款软件</template>
              <template v-if="typeof item.visitLogCount === 'number'"> · {{ item.visitLogCount }} 条访问日志</template>
              <template v-if="typeof item.auditLogCount === 'number'"> · {{ item.auditLogCount }} 条审计</template>
              · {{ formatSize(item.size) }}
              <span v-if="item.encrypted" class="text-emerald-600 ml-1">· 已加密</span>
              <span v-if="item.corrupted" class="text-red-500 ml-1">（文件损坏）</span>
            </div>
          </div>
          <div class="flex-none flex gap-1">
            <el-button size="small" @click="downloadOne(item.filename)">下载</el-button>
            <el-button
              size="small"
              type="warning"
              plain
              :loading="restoring === item.filename"
              @click="restoreOne(item)"
            >
              恢复
            </el-button>
            <el-button size="small" type="danger" plain @click="deleteOne(item)">删除</el-button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Delete } from '@element-plus/icons-vue'
import { settingsApi } from '../api/settings'
import { api } from '../api/index'
import { backupApi } from '../api/backup'
import { getImageUrl, refreshSettings } from '../composables/useSettings'
import { useAuthStore } from '../stores/auth'

const EDITABLE_SETTING_KEYS = [
  'siteName',
  'siteSubtitle',
  'logo',
  'bannerImage',
  'bannerTitle',
  'hotSearches',
  'icpNumber',
  'policeRecord',
  'footerText',
  'privacyIpMode'
]

const authStore = useAuthStore()
const logoInput = ref(null)
const bannerInput = ref(null)
const settings = reactive({
  siteName: 'TabHub 导航',
  siteSubtitle: '',
  logo: '',
  bannerImage: '',
  bannerTitle: '',
  hotSearches: '',
  icpNumber: '',
  policeRecord: '',
  footerText: '',
  privacyIpMode: 'full'
})
const announcements = ref([])

const pwdForm = reactive({
  oldPassword: '',
  newPassword: '',
  confirmPassword: ''
})
const changingPwd = ref(false)

async function handleChangePassword() {
  if (!pwdForm.oldPassword) {
    ElMessage.warning('请输入当前密码')
    return
  }
  if (!pwdForm.newPassword || pwdForm.newPassword.length < 8) {
    ElMessage.warning('新密码长度至少 8 位')
    return
  }
  if (pwdForm.newPassword !== pwdForm.confirmPassword) {
    ElMessage.warning('两次输入的新密码不一致')
    return
  }
  changingPwd.value = true
  try {
    const res = await api.post('/auth/change-password', {
      oldPassword: pwdForm.oldPassword,
      newPassword: pwdForm.newPassword
    })
    if (res.data?.token) {
      authStore.updateSession(res.data.token, res.data.user || null)
    }
    pwdForm.oldPassword = ''
    pwdForm.newPassword = ''
    pwdForm.confirmPassword = ''
    ElMessage.success('密码修改成功，旧登录令牌已失效')
  } catch (err) {
    ElMessage.error(err.response?.data?.error || '修改密码失败')
  } finally {
    changingPwd.value = false
  }
}

const originalSettings = reactive({})
const originalAnnouncements = ref([])

// ---------- 数据备份 ----------
const backups = ref([])
const backupsLoading = ref(false)
const creatingBackup = ref(false)
const restoring = ref('')
const selectedBackups = ref([])
const maxBackups = ref(10)

const indeterminate = computed(
  () => selectedBackups.value.length > 0 && selectedBackups.value.length < backups.value.length
)
const selectAll = computed({
  get: () => backups.value.length > 0 && selectedBackups.value.length === backups.value.length,
  set: (val) => {
    selectedBackups.value = val ? backups.value.map((b) => b.filename) : []
  }
})

onMounted(() => {
  loadSettings()
  loadBackups()
})

async function loadBackups() {
  backupsLoading.value = true
  try {
    const res = await backupApi.list()
    backups.value = res.data?.backups || []
    maxBackups.value = res.data?.maxBackups || 10
    // 列表刷新后剔除已经不存在的选中项
    const valid = new Set(backups.value.map((b) => b.filename))
    selectedBackups.value = selectedBackups.value.filter((f) => valid.has(f))
  } catch (err) {
    ElMessage.error('获取备份列表失败')
  } finally {
    backupsLoading.value = false
  }
}

async function handleCreateBackup() {
  creatingBackup.value = true
  try {
    await backupApi.create('手动备份')
    ElMessage.success('备份已创建')
    await loadBackups()
  } catch (err) {
    ElMessage.error(err.response?.data?.error || '创建备份失败')
  } finally {
    creatingBackup.value = false
  }
}

/** 把 blob 落成文件下载。备份接口返回的是带鉴权获取的 blob，不能直接用 URL 打开 */
function triggerDownload(data, filename) {
  const blob = data instanceof Blob
    ? data
    : new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

async function downloadOne(filename) {
  try {
    const res = await backupApi.download(filename)
    triggerDownload(res.data, filename)
  } catch (err) {
    ElMessage.error(err.response?.data?.error || '下载失败')
  }
}

async function downloadSelected() {
  if (!selectedBackups.value.length) return

  if (selectedBackups.value.length > 3) {
    try {
      await ElMessageBox.confirm(
        `将连续下载 ${selectedBackups.value.length} 个备份文件，浏览器可能会询问是否允许批量下载。`,
        '批量下载',
        { type: 'info', confirmButtonText: '继续下载', cancelButtonText: '取消' }
      )
    } catch {
      return
    }
  }

  for (const filename of [...selectedBackups.value]) {
    await downloadOne(filename)
    // 连续触发下载需要间隔，否则浏览器会吞掉后面的请求
    await new Promise((resolve) => setTimeout(resolve, 400))
  }
}

async function restoreOne(item) {
  const hasVisitAudit = typeof item.visitLogCount === 'number' || typeof item.auditLogCount === 'number'
  const hasV2 = item.version === '2.0' || item.version === '2.1' || typeof item.albumCount === 'number' || typeof item.softwareCount === 'number'
  const hasBlog = typeof item.postCount === 'number'
  let scope
  if (hasV2) {
    const parts = [
      `${item.categoryCount} 个分类`,
      `${item.siteCount} 个网站`,
      `${item.postCount || 0} 篇文章`
    ]
    if (typeof item.albumCount === 'number') parts.push(`${item.albumCount} 个相册`)
    if (typeof item.softwareCount === 'number') parts.push(`${item.softwareCount} 款软件`)
    if (typeof item.visitLogCount === 'number') parts.push(`${item.visitLogCount} 条访问日志`)
    if (typeof item.auditLogCount === 'number') parts.push(`${item.auditLogCount} 条操作审计`)
    scope = `当前的分类、网站、博客、相册、专业软件、非敏感站点设置、点击明细${hasVisitAudit ? '、访问日志与操作审计' : ''}（${parts.join(' / ')}；COS 敏感密钥不受影响）`
  } else if (hasBlog) {
    scope = `当前的分类、网站和博客文章（${item.categoryCount} 个分类 / ${item.siteCount} 个网站 / ${item.postCount} 篇文章）`
  } else {
    scope = `当前的分类和网站（${item.categoryCount} 个分类 / ${item.siteCount} 个网站；旧版备份不含博客/相册/软件，其他数据保持不变）`
  }
  try {
    await ElMessageBox.confirm(
      `将用「${formatBackupTime(item.createdAt)}」这份备份完整替换${scope}。\n\n` +
        `当前数据会先自动存一份快照，恢复后仍可退回。`,
      '确认恢复',
      { type: 'warning', confirmButtonText: '确认恢复', cancelButtonText: '取消' }
    )
  } catch {
    return
  }

  restoring.value = item.filename
  try {
    const res = await backupApi.restore(item.filename)
    const counts = res.data?.counts || {}
    const extras = []
    if (typeof counts.posts === 'number') extras.push(`${counts.posts} 篇文章`)
    if (typeof counts.albums === 'number') extras.push(`${counts.albums} 个相册`)
    if (typeof counts.softwares === 'number') extras.push(`${counts.softwares} 款软件`)
    if (typeof counts.visitLogs === 'number') extras.push(`${counts.visitLogs} 条访问日志`)
    if (typeof counts.auditLogs === 'number') extras.push(`${counts.auditLogs} 条操作审计`)
    const extraText = extras.length ? `、${extras.join('、')}` : ''
    ElMessage.success(`已恢复 ${counts.sites ?? 0} 个网站${extraText}`)
    await Promise.all([loadBackups(), loadSettings(), refreshSettings()])
  } catch (err) {
    ElMessage.error(err.response?.data?.error || '恢复失败')
  } finally {
    restoring.value = ''
  }
}

async function deleteOne(item) {
  try {
    await ElMessageBox.confirm(
      `确定删除「${formatBackupTime(item.createdAt)}」这份备份吗？删除后无法找回。`,
      '确认删除',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' }
    )
  } catch {
    return
  }

  try {
    await backupApi.remove(item.filename)
    ElMessage.success('已删除')
    await loadBackups()
  } catch (err) {
    ElMessage.error(err.response?.data?.error || '删除失败')
  }
}

async function deleteSelected() {
  if (!selectedBackups.value.length) return

  try {
    await ElMessageBox.confirm(
      `确定删除选中的 ${selectedBackups.value.length} 份备份吗？删除后无法找回。`,
      '确认删除',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' }
    )
  } catch {
    return
  }

  try {
    for (const filename of [...selectedBackups.value]) {
      await backupApi.remove(filename)
    }
    selectedBackups.value = []
    ElMessage.success('已删除')
  } catch (err) {
    ElMessage.error(err.response?.data?.error || '删除失败')
  } finally {
    await loadBackups()
  }
}

function formatBackupTime(iso) {
  if (!iso) return '未知时间'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return String(iso)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

function formatSize(bytes) {
  const n = Number(bytes) || 0
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1024 / 1024).toFixed(2)} MB`
}

async function loadSettings() {
  try {
    const res = await settingsApi.getAll()
    const data = res.data || {}
    for (const key of EDITABLE_SETTING_KEYS) {
      if (data[key] !== undefined && data[key] !== null) {
        settings[key] = data[key]
      }
      originalSettings[key] = settings[key]
    }
    if (data.announcements) {
      try {
        const parsed = JSON.parse(data.announcements)
        announcements.value = Array.isArray(parsed) ? parsed : []
      } catch {
        announcements.value = []
      }
    } else {
      announcements.value = []
    }
    originalAnnouncements.value = announcements.value.map((item) => ({
      text: item?.text || '',
      url: item?.url || ''
    }))
  } catch (err) {
    console.log('No settings found, using defaults')
  }
}

function addAnnouncement() {
  announcements.value.push({ text: '', url: '' })
}

function removeAnnouncement(index) {
  announcements.value.splice(index, 1)
}

function triggerLogoUpload() {
  logoInput.value?.click()
}

/**
 * 统一上传入口。
 * 走 axios 实例（相对路径 /api）而不是硬编码 http://localhost:3001，
 * 这样开发走 vite 代理、生产走 nginx 反代都能通，且自动带上登录 token。
 */
async function uploadImage(file, maxSize, sizeLabel) {
  if (file.size > maxSize) {
    ElMessage.error(`图片大小不能超过 ${sizeLabel}`)
    return null
  }

  const formData = new FormData()
  formData.append('file', file)

  try {
    const res = await api.post('/upload', formData)
    const data = res.data
    if (data?.url) return data.url
    ElMessage.error(data?.error || '上传失败')
    return null
  } catch (err) {
    ElMessage.error(err.response?.data?.error || '上传失败')
    return null
  }
}

async function handleLogoUpload(event) {
  const file = event.target.files?.[0]
  if (!file) return

  const url = await uploadImage(file, 500 * 1024, '500KB')
  if (url) settings.logo = url
  if (logoInput.value) logoInput.value.value = ''
}

function removeLogo() {
  settings.logo = ''
  if (logoInput.value) {
    logoInput.value.value = ''
  }
}

function triggerBannerUpload() {
  bannerInput.value?.click()
}

async function handleBannerUpload(event) {
  const file = event.target.files?.[0]
  if (!file) return

  const url = await uploadImage(file, 2 * 1024 * 1024, '2MB')
  if (url) settings.bannerImage = url
  if (bannerInput.value) bannerInput.value.value = ''
}

function removeBanner() {
  settings.bannerImage = ''
  if (bannerInput.value) {
    bannerInput.value.value = ''
  }
}

function resetSettings() {
  for (const key of EDITABLE_SETTING_KEYS) {
    if (originalSettings[key] !== undefined) {
      settings[key] = originalSettings[key]
    }
  }
  announcements.value = originalAnnouncements.value.map((item) => ({ ...item }))
  if (logoInput.value) {
    logoInput.value.value = ''
  }
  if (bannerInput.value) {
    bannerInput.value.value = ''
  }
  ElMessage.info('已重置为原始设置')
}

async function saveSettings() {
  try {
    const tasks = EDITABLE_SETTING_KEYS
      .filter((key) => settings[key] !== undefined && settings[key] !== null)
      .map((key) => settingsApi.save(key, String(settings[key])))
    tasks.push(settingsApi.save('announcements', JSON.stringify(announcements.value)))
    await Promise.all(tasks)
    for (const key of EDITABLE_SETTING_KEYS) {
      originalSettings[key] = settings[key]
    }
    originalAnnouncements.value = announcements.value.map((item) => ({
      text: item?.text || '',
      url: item?.url || ''
    }))
    await refreshSettings()
    ElMessage.success('设置保存成功')
  } catch (err) {
    ElMessage.error(err.response?.data?.error || '保存失败')
  }
}
</script>
