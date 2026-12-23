<template>
  <div class="max-w-2xl mx-auto">
    <div class="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-6">
      <h2 class="text-lg font-semibold text-slate-800 mb-1">桌面设置</h2>
      <p class="text-xs text-slate-400 mb-6">电脑端专属配置，不影响网站前台展示</p>

      <div class="space-y-6">
        <!-- 服务器地址 -->
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-2">服务器地址</label>
          <div class="flex items-center gap-3">
            <el-input v-model="server" placeholder="https://nav.example.com" class="flex-1" />
            <el-button type="primary" @click="saveServer">保存并重新登录</el-button>
          </div>
          <p class="text-xs text-slate-400 mt-1">后台接口所在地址；默认连 https://nav.example.com</p>
        </div>

        <!-- 全局快捷键 -->
        <div class="border-t border-slate-100 pt-6">
          <label class="block text-sm font-medium text-slate-700 mb-2">全局快捷键</label>
          <p class="text-xs text-slate-400 mb-3">在任何窗口按下，即可呼出本软件并切到「添加网址」</p>
          <div class="flex items-center gap-3">
            <el-input
              :model-value="recording ? '请按下组合键…' : shortcut"
              readonly
              class="flex-1 cursor-pointer"
              @click="startRecord"
            />
            <el-button type="primary" :disabled="recording || savingShortcut" @click="saveShortcut">应用</el-button>
          </div>
          <p v-if="recording" class="text-xs text-primary mt-1">请按下含 Ctrl / Alt / Shift 的组合键，如 Ctrl+Shift+A</p>
        </div>

        <!-- 开机自启动 -->
        <div class="border-t border-slate-100 pt-6">
          <div class="flex items-center justify-between">
            <div>
              <label class="block text-sm font-medium text-slate-700">开机自启动</label>
              <p class="text-xs text-slate-400 mt-1">开机后静默启动到托盘，随时用快捷键呼出</p>
            </div>
            <el-switch v-model="autoLaunch" @change="onToggleAutoLaunch" />
          </div>
        </div>
      </div>
    </div>

    <!-- 对象存储 -->
    <div class="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-6 mt-6">
      <div class="flex items-center justify-between mb-1">
        <h2 class="text-lg font-semibold text-slate-800">对象存储（腾讯云 COS）</h2>
        <span
          class="text-xs px-2 py-0.5 rounded"
          :class="cosConfigured ? 'text-emerald-600 bg-green-50' : 'text-slate-500 bg-slate-100'"
        >
          {{ cosConfigured ? '已配置' : '未配置' }}
        </span>
      </div>
      <p class="text-xs text-slate-400 mb-4">相册图片上传到腾讯云对象存储，密钥会加密保存到服务端</p>

      <div class="space-y-4">
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-2">SecretId</label>
          <el-input v-model="cos.secretId" placeholder="腾讯云 API 密钥 SecretId" />
        </div>
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-2">SecretKey</label>
          <el-input
            v-model="cos.secretKey"
            type="password"
            show-password
            :placeholder="cosHasKey ? '已设置（留空则不修改）' : '腾讯云 API 密钥 SecretKey'"
          />
        </div>
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-2">存储桶 Bucket</label>
          <el-input v-model="cos.bucket" placeholder="格式：bucket-name-1250000000" />
        </div>
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-2">地域 Region</label>
          <el-input v-model="cos.region" placeholder="如：ap-guangzhou" />
        </div>
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-2">CDN 加速域名（可选）</label>
          <el-input v-model="cos.cdnDomain" placeholder="如：https://cdn.example.com（不加末尾斜杠）" />
        </div>
      </div>

      <div class="mt-5 flex justify-end gap-3">
        <el-button :loading="cosTesting" @click="testCosConn">测试连接</el-button>
        <el-button type="primary" :loading="cosSaving" @click="saveCos">保存配置</el-button>
      </div>
    </div>

    <!-- 背景音乐 -->
    <div class="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-6 mt-6">
      <h2 class="text-lg font-semibold text-slate-800 mb-1">背景音乐</h2>
      <p class="text-xs text-slate-400 mb-4">网站相册页底部播放器的曲子，填浏览器可直接播放的音频直链（.mp3 / .flac / .m4a 等）</p>

      <div class="space-y-4">
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-2">曲名</label>
          <el-input v-model="music.title" placeholder="如：示例音乐" />
        </div>
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-2">音乐链接</label>
          <el-input v-model="music.url" placeholder="https://example.com/song.flac" />
        </div>
      </div>

      <div class="mt-5 flex justify-end gap-3">
        <el-button @click="resetMusic">恢复默认</el-button>
        <el-button type="primary" :loading="musicSaving" @click="saveMusic">保存</el-button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { api } from '../api/index'
import { settingsApi } from '../api/settings'
import { getServer, setServer } from '../api/server'
import { useAuthStore } from '../stores/auth'

const router = useRouter()
const authStore = useAuthStore()

// ---------- 服务器地址 ----------
const server = ref(getServer())

function saveServer() {
  const url = String(server.value || '').trim().replace(/\/+$/, '')
  if (!/^https?:\/\//i.test(url)) {
    ElMessage.error('服务器地址需以 http:// 或 https:// 开头')
    return
  }
  setServer(url)
  ElMessage.success('服务器地址已保存，请重新登录')
  authStore.logout()
  router.replace('/login')
}

// ---------- 全局快捷键 / 开机自启动 ----------
const shortcut = ref('Alt+S')
const recording = ref(false)
const autoLaunch = ref(false)
const savingShortcut = ref(false)

function startRecord() {
  recording.value = true
}

function onKeydown(e) {
  if (!recording.value) return
  e.preventDefault()
  e.stopPropagation()
  const mods = []
  if (e.ctrlKey) mods.push('Ctrl')
  if (e.altKey) mods.push('Alt')
  if (e.shiftKey) mods.push('Shift')
  if (e.metaKey) mods.push('Super')
  const key = e.key
  if (['Control', 'Alt', 'Shift', 'Meta'].includes(key)) return
  const main = key.length === 1 ? key.toUpperCase() : key
  if (mods.length === 0) {
    ElMessage.warning('需包含 Ctrl / Alt / Shift 修饰键')
    return
  }
  shortcut.value = [...mods, main].join('+')
  recording.value = false
}

async function saveShortcut() {
  if (!window.desktop) return
  savingShortcut.value = true
  try {
    const { ok } = await window.desktop.setShortcut(shortcut.value)
    if (ok) ElMessage.success('快捷键已更新')
    else ElMessage.error('快捷键注册失败，可能被其他程序占用')
  } catch {
    ElMessage.error('保存失败')
  } finally {
    savingShortcut.value = false
  }
}

async function onToggleAutoLaunch(value) {
  if (!window.desktop) return
  try {
    autoLaunch.value = await window.desktop.setAutoLaunch(!!value)
    ElMessage.success(autoLaunch.value ? '已开启开机自启动' : '已关闭开机自启动')
  } catch {
    ElMessage.error('设置失败')
  }
}

// ---------- 对象存储（腾讯云 COS） ----------
const cos = reactive({ secretId: '', secretKey: '', bucket: '', region: '', cdnDomain: '' })
const cosHasKey = ref(false)
const cosConfigured = ref(false)
const cosSaving = ref(false)
const cosTesting = ref(false)

async function loadCos() {
  try {
    const { data } = await api.get('/cos/config')
    cos.secretId = data.secretId || ''
    cos.bucket = data.bucket || ''
    cos.region = data.region || ''
    cos.cdnDomain = data.cdnDomain || ''
    cosHasKey.value = !!data.hasSecretKey
    cosConfigured.value = !!data.configured
  } catch {
    /* 后端未配置时静默 */
  }
}

async function saveCos() {
  cosSaving.value = true
  try {
    const payload = {
      secretId: cos.secretId,
      bucket: cos.bucket,
      region: cos.region,
      cdnDomain: cos.cdnDomain
    }
    if (cos.secretKey) payload.secretKey = cos.secretKey // 留空则由后端保留原值
    const { data } = await api.post('/cos/config', payload)
    cosConfigured.value = !!data.configured
    if (cos.secretKey) cosHasKey.value = true
    cos.secretKey = ''
    ElMessage.success('对象存储配置已保存')
  } catch (e) {
    ElMessage.error(e.response?.data?.error || '保存失败')
  } finally {
    cosSaving.value = false
  }
}

async function testCosConn() {
  cosTesting.value = true
  try {
    const { data } = await api.post('/cos/test')
    if (data.ok) ElMessage.success('连接成功')
    else ElMessage.error(`连接失败：${data.error || '未知错误'}`)
  } catch (e) {
    ElMessage.error(e.response?.data?.error || '测试失败')
  } finally {
    cosTesting.value = false
  }
}

// ---------- 背景音乐 ----------
const DEFAULT_MUSIC = {
  title: '示例音乐',
  url: ''
}
const music = reactive({ ...DEFAULT_MUSIC })
const musicSaving = ref(false)

async function loadMusic() {
  try {
    const { data } = await settingsApi.getAll()
    if (data['music.title']) music.title = data['music.title']
    if (data['music.url']) music.url = data['music.url']
  } catch {
    /* 保留默认曲目 */
  }
}

async function saveMusic() {
  musicSaving.value = true
  try {
    await settingsApi.save('music.title', music.title.trim())
    await settingsApi.save('music.url', music.url.trim())
    ElMessage.success('背景音乐已保存，网站刷新后生效')
  } catch (e) {
    ElMessage.error(e.response?.data?.error || '保存失败')
  } finally {
    musicSaving.value = false
  }
}

function resetMusic() {
  music.title = DEFAULT_MUSIC.title
  music.url = DEFAULT_MUSIC.url
}

onMounted(async () => {
  if (window.desktop && window.desktop.getSettings) {
    try {
      const s = await window.desktop.getSettings()
      shortcut.value = s.shortcut || 'Alt+S'
      autoLaunch.value = !!s.autoLaunch
    } catch {
      /* ignore */
    }
  }
  window.addEventListener('keydown', onKeydown)
  loadCos()
  loadMusic()
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
})
</script>
