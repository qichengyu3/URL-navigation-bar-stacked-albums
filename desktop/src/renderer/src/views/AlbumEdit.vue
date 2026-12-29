<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import {
  getAlbum, createAlbum, updateAlbum, deleteAlbum,
  uploadCover, uploadPhoto, deletePhoto, updatePhoto
} from '../api/albums'
import { toast } from '../toast'
import { getImageUrl } from '../composables/useSettings'

const props = defineProps({
  albumId: { type: Number, default: null } // null = 新建
})
const emit = defineEmits(['back', 'saved'])

const currentId = ref(props.albumId)
const form = ref({ name: '', city: '', desc: '', cover: '', coverKey: '', dir: 'h', ar: '16 / 10' })
const photos = ref([])
const loading = ref(false)
const saving = ref(false)
const uploadingCover = ref(false)
const uploadingPhotos = ref(false)
const coverInput = ref(null)
const photoInput = ref(null)
const coverDragging = ref(false)
const photoDragging = ref(false)
let coverDragDepth = 0
let photoDragDepth = 0

const MAX_BYTES = 15 * 1024 * 1024

function isImageFile(f) {
  return !!(f && f.type && f.type.startsWith('image/'))
}

const isNew = computed(() => currentId.value == null)

async function loadAlbum() {
  if (currentId.value == null) return
  loading.value = true
  try {
    const res = await getAlbum(currentId.value)
    const a = res.album
    form.value = {
      name: a.name || '',
      city: a.city || '',
      desc: a.desc || '',
      cover: a.cover || '',
      coverKey: a.coverKey || '',
      dir: a.dir || 'h',
      ar: a.ar || '16 / 10'
    }
    photos.value = a.photos || []
  } catch (e) {
    toast(e.message || '加载失败', 'error')
  } finally {
    loading.value = false
  }
}

// 全局拦截拖放默认行为，避免图片被拖到非投放区时 Electron 直接打开文件
function blockBrowserDrop(e) {
  e.preventDefault()
}
onMounted(() => {
  loadAlbum()
  window.addEventListener('dragover', blockBrowserDrop)
  window.addEventListener('drop', blockBrowserDrop)
})
onUnmounted(() => {
  window.removeEventListener('dragover', blockBrowserDrop)
  window.removeEventListener('drop', blockBrowserDrop)
})

async function uploadCoverFile(file) {
  if (!isImageFile(file)) return toast('请选择图片文件', 'error')
  if (file.size > MAX_BYTES) return toast('图片不能超过 15MB', 'error')
  uploadingCover.value = true
  try {
    const r = await uploadCover(file, form.value.name)
    form.value.cover = r.url
    form.value.coverKey = r.key
    form.value.dir = r.dir
    form.value.ar = r.ar
    toast('封面上传成功')
  } catch (err) {
    toast(err.message || '上传失败', 'error')
  } finally {
    uploadingCover.value = false
  }
}

async function onPickCover(e) {
  const file = e.target.files?.[0]
  if (file) await uploadCoverFile(file)
  e.target.value = ''
}

function onCoverDragEnter(e) {
  e.preventDefault()
  coverDragDepth++
  coverDragging.value = true
}
function onCoverDragLeave(e) {
  e.preventDefault()
  coverDragDepth = Math.max(0, coverDragDepth - 1)
  if (!coverDragDepth) coverDragging.value = false
}
async function onCoverDrop(e) {
  e.preventDefault()
  coverDragDepth = 0
  coverDragging.value = false
  const file = e.dataTransfer?.files?.[0]
  if (file) await uploadCoverFile(file)
}

async function save() {
  if (!form.value.name.trim()) return toast('请输入相册名称', 'error')
  saving.value = true
  try {
    if (isNew.value) {
      const res = await createAlbum({
        name: form.value.name.trim(),
        city: form.value.city.trim(),
        desc: form.value.desc.trim(),
        cover: form.value.cover,
        coverKey: form.value.coverKey,
        dir: form.value.dir,
        ar: form.value.ar
      })
      currentId.value = res.album.id
      emit('saved')
      toast('相册已创建，可继续添加照片')
    } else {
      await updateAlbum(currentId.value, {
        name: form.value.name.trim(),
        city: form.value.city.trim(),
        desc: form.value.desc.trim(),
        cover: form.value.cover,
        coverKey: form.value.coverKey,
        dir: form.value.dir,
        ar: form.value.ar
      })
      emit('saved')
      toast('已保存')
    }
  } catch (e) {
    toast(e.message || '保存失败', 'error')
  } finally {
    saving.value = false
  }
}

async function uploadPhotoFiles(list) {
  const files = Array.from(list || []).filter(isImageFile)
  if (!files.length) return toast('请选择图片文件', 'error')
  if (isNew.value) return toast('请先保存相册，再添加照片', 'error')
  uploadingPhotos.value = true
  let ok = 0
  try {
    for (const f of files) {
      if (f.size > MAX_BYTES) {
        toast(`「${f.name}」超过 15MB，已跳过`, 'error')
        continue
      }
      try {
        await uploadPhoto(currentId.value, f)
        ok++
      } catch (err) {
        toast(`「${f.name}」上传失败：${err.message}`, 'error')
      }
    }
    if (ok) toast(`已上传 ${ok} 张照片`)
    await loadAlbum()
  } finally {
    uploadingPhotos.value = false
  }
}

async function onPickPhotos(e) {
  const input = e.target
  await uploadPhotoFiles(input.files)
  input.value = ''
}

function onPhotoDragEnter(e) {
  e.preventDefault()
  photoDragDepth++
  photoDragging.value = true
}
function onPhotoDragLeave(e) {
  e.preventDefault()
  photoDragDepth = Math.max(0, photoDragDepth - 1)
  if (!photoDragDepth) photoDragging.value = false
}
async function onPhotoDrop(e) {
  e.preventDefault()
  photoDragDepth = 0
  photoDragging.value = false
  await uploadPhotoFiles(e.dataTransfer?.files)
}

async function removePhoto(p) {
  if (!confirm('删除这张照片？对象存储里的文件会保留，仅从相册移除。')) return
  try {
    await deletePhoto(currentId.value, p.id)
    photos.value = photos.value.filter((x) => x.id !== p.id)
    toast('已删除')
  } catch (e) {
    toast(e.message || '删除失败', 'error')
  }
}

async function onTitleChange(p) {
  try {
    await updatePhoto(currentId.value, p.id, { title: p.title || '' })
  } catch (e) {
    toast(e.message || '保存标题失败', 'error')
  }
}

async function removeAlbum() {
  if (!confirm('确定删除整个相册？对象存储里的图片会保留，仅删除后台记录。')) return
  try {
    await deleteAlbum(currentId.value)
    toast('相册已删除')
    emit('back')
  } catch (e) {
    toast(e.message || '删除失败', 'error')
  }
}
</script>

<template>
  <div class="edit-view">
    <header class="view-head">
      <button class="btn btn-ghost" @click="emit('back')">← 返回</button>
      <h2>{{ isNew ? '添加相册' : '编辑相册' }}</h2>
      <div class="head-actions">
        <button v-if="!isNew" class="btn btn-danger" @click="removeAlbum">删除相册</button>
        <button class="btn btn-primary" :disabled="saving" @click="save">保存</button>
      </div>
    </header>

    <div class="card card-flat">
      <div class="form-row">
        <div
          class="cover-box"
          :class="{ dragging: coverDragging }"
          @click="coverInput?.click()"
          @dragenter="onCoverDragEnter"
          @dragover.prevent
          @dragleave="onCoverDragLeave"
          @drop="onCoverDrop"
        >
          <img v-if="form.cover" :src="getImageUrl(form.cover)" alt="封面" />
          <div v-else class="cover-empty">
            {{ uploadingCover ? '上传中…' : coverDragging ? '松开即可上传' : '点击上传封面，或把图片拖进来' }}
          </div>
        </div>
        <input ref="coverInput" type="file" accept="image/*" hidden @change="onPickCover" />

        <div class="form-fields">
          <div class="field-group">
            <label>相册名称 <em>*</em></label>
            <input v-model="form.name" class="field" type="text" placeholder="如：青海湖环线" />
          </div>
          <div class="field-group">
            <label>城市 / 标签（前台卡片右侧文字）</label>
            <input v-model="form.city" class="field" type="text" placeholder="如：旅行、城市、美食" />
          </div>
          <div class="field-group">
            <label>描述（可选）</label>
            <textarea v-model="form.desc" class="field" rows="2" placeholder="一句话介绍这个相册"></textarea>
          </div>
        </div>
      </div>
    </div>

    <div
      class="card card-flat photos-card"
      :class="{ dragging: photoDragging }"
      @dragenter="onPhotoDragEnter"
      @dragover.prevent
      @dragleave="onPhotoDragLeave"
      @drop="onPhotoDrop"
    >
      <div class="photos-head">
        <h3>照片（{{ photos.length }} 张）</h3>
        <button class="btn btn-primary" :disabled="isNew || uploadingPhotos" @click="photoInput?.click()">
          {{ uploadingPhotos ? '上传中…' : '+ 添加照片' }}
        </button>
        <input ref="photoInput" type="file" accept="image/*" multiple hidden @change="onPickPhotos" />
      </div>
      <p v-if="isNew" class="hint">先保存相册，即可添加照片</p>
      <div v-else-if="photos.length === 0" class="empty">还没有照片，点「添加照片」上传，或把图片直接拖进来</div>
      <div v-else class="photo-grid">
        <div v-for="p in photos" :key="p.id" class="photo-item">
          <img :src="getImageUrl(p.url)" :alt="p.title || ''" loading="lazy" />
          <button class="photo-del" title="删除" @click="removePhoto(p)">×</button>
          <input
            class="photo-title"
            v-model="p.title"
            placeholder="照片标题（可选）"
            @change="onTitleChange(p)"
          />
        </div>
      </div>
      <div v-if="photoDragging && !isNew" class="drop-overlay">松开即可上传照片</div>
    </div>
  </div>
</template>

<style scoped>
.edit-view {
  max-width: 900px;
  margin: 0 auto;
}
.view-head {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
}
.view-head h2 {
  font-size: 18px;
  font-weight: 600;
  flex: 1;
}
.head-actions {
  display: flex;
  gap: 10px;
}

.form-row {
  display: flex;
  gap: 20px;
}
.cover-box {
  width: 180px;
  height: 180px;
  flex-shrink: 0;
  border-radius: 8px;
  overflow: hidden;
  cursor: pointer;
  background: #f7f8fa;
  border: 1px dashed #c9cdd4;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: border-color 0.15s, background 0.15s, box-shadow 0.15s;
}
.cover-box:hover {
  border-color: var(--primary);
}
.cover-box.dragging {
  border-color: var(--primary);
  border-style: solid;
  background: rgba(22, 93, 255, 0.1);
  box-shadow: 0 0 0 4px rgba(22, 93, 255, 0.16);
}
.cover-box img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.cover-empty {
  color: var(--text-3);
  font-size: 13px;
  text-align: center;
  padding: 8px;
}
.form-fields {
  flex: 1;
  min-width: 0;
}
.field-group {
  margin-bottom: 12px;
}
.field-group:last-child {
  margin-bottom: 0;
}
.field-group label {
  display: block;
  font-size: 13px;
  color: var(--text-2);
  margin-bottom: 6px;
}
.field-group label em {
  color: var(--danger);
  font-style: normal;
}

.photos-card {
  position: relative;
  margin-top: 16px;
  transition: box-shadow 0.15s, border-color 0.15s;
}
.photos-card.dragging {
  box-shadow: 0 0 0 3px rgba(22, 93, 255, 0.22);
  border-color: rgba(22, 93, 255, 0.5);
}
.drop-overlay {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: rgba(255, 255, 255, 0.78);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  font-weight: 600;
  color: var(--primary);
  pointer-events: none;
  z-index: 6;
}
.photos-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}
.photos-head h3 {
  font-size: 15px;
  font-weight: 600;
}
.hint {
  font-size: 13px;
  color: var(--text-3);
  text-align: center;
  padding: 20px 0;
}
.empty {
  color: var(--text-3);
  text-align: center;
  padding: 28px 0;
  font-size: 13px;
}
.photo-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 12px;
}
.photo-item {
  position: relative;
  border-radius: 8px;
  overflow: hidden;
  background: #f7f8fa;
  border: 1px solid #e5e6eb;
}
.photo-item img {
  width: 100%;
  aspect-ratio: 4 / 3;
  object-fit: cover;
  display: block;
}
.photo-del {
  position: absolute;
  top: 6px;
  right: 6px;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: rgba(244, 63, 94, 0.9);
  color: #fff;
  font-size: 16px;
  line-height: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
}
.photo-del:hover {
  background: var(--danger);
}
.photo-title {
  width: 100%;
  border: none;
  outline: none;
  padding: 6px 8px;
  font-size: 12px;
  color: var(--text-2);
  background: #f7f8fa;
}
</style>
