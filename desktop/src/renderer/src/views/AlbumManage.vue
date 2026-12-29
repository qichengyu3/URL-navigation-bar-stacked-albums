<script setup>
import { ref, onMounted } from 'vue'
import { getAlbums } from '../api/albums'
import { getImageUrl } from '../composables/useSettings'
import { toast } from '../toast'
import AlbumEdit from './AlbumEdit.vue'

const albums = ref([])
const loading = ref(false)
const editingId = ref(null) // null=列表；数字=编辑；'new'=新建

function openCreate() {
  editingId.value = 'new'
}
function openEdit(a) {
  editingId.value = a.id
}
function back() {
  editingId.value = null
  load()
}
function onSaved() {
  // 保存后仍停留在编辑页（新建会切换成编辑态），返回列表时才刷新
}

async function load() {
  loading.value = true
  try {
    const res = await getAlbums()
    albums.value = res.albums || []
  } catch (e) {
    toast(e.message || '加载失败', 'error')
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <AlbumEdit
    v-if="editingId !== null"
    :album-id="editingId === 'new' ? null : editingId"
    @back="back"
    @saved="onSaved"
  />

  <div v-else class="manage-view">
    <header class="view-head">
      <h2>相册管理</h2>
      <button class="btn btn-primary" @click="openCreate">+ 添加相册</button>
    </header>

    <div v-if="loading" class="empty">加载中…</div>
    <div v-else-if="albums.length === 0" class="empty">还没有相册，点右上角「添加相册」创建</div>
    <div v-else class="album-grid">
      <div v-for="a in albums" :key="a.id" class="album-card" @click="openEdit(a)">
        <div class="thumb">
          <img v-if="a.cover" :src="getImageUrl(a.cover)" :alt="a.name" loading="eager" decoding="async" fetchpriority="high" />
          <div v-else class="thumb-empty">无封面</div>
          <span class="count">{{ a.count }} 张</span>
        </div>
        <div class="meta">
          <div class="name">{{ a.name }}</div>
          <div class="city">{{ a.city || '未分类' }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.manage-view {
  width: 100%;
  max-width: none;
  padding: 0 10%;
  box-sizing: border-box;
}
.view-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 22px;
}
.view-head h2 {
  font-size: 20px;
  font-weight: 600;
}

.empty {
  color: var(--text-3);
  text-align: center;
  padding: 60px 0;
  font-size: 14px;
}

.album-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(400px, 100%), 1fr));
  gap: 22px;
}
.album-card {
  border-radius: 8px;
  overflow: hidden;
  cursor: pointer;
  background: #ffffff;
  border: 1px solid #e5e6eb;
  box-shadow: 0 1px 2px rgba(29, 33, 41, 0.04);
  transition: transform 0.16s, box-shadow 0.16s;
}
.album-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(29, 33, 41, 0.08);
}
.thumb {
  position: relative;
  aspect-ratio: 16 / 10;
  background: #f2f3f5;
}
.thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.thumb-empty {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-3);
  font-size: 15px;
}
.count {
  position: absolute;
  right: 12px;
  bottom: 12px;
  font-size: 14px;
  color: #fff;
  background: rgba(0, 0, 0, 0.4);
  padding: 4px 14px;
  border-radius: 999px;
  backdrop-filter: blur(6px);
}
.meta {
  padding: 14px 18px 16px;
}
.name {
  font-weight: 500;
  color: var(--text);
  font-size: 17px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.city {
  margin-top: 4px;
  font-size: 14px;
  color: var(--text-3);
}
</style>
